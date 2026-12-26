// Finds personal details in text. Pure functions, no network, no DOM.
//
// It works the safe way round. Known shapes (a phone number, a PAN) and labels name what
// they find, and then every number or word that is not clearly ordinary is hidden too. So
// a name or a town that no rule has heard of stays hidden until the visitor uncovers it.
import { spelledNumbers } from "./number-words.js";
import { PUBLIC_NAMES, isAlsoName, isLocalName, isOrdinary } from "./words/known.js";

/** What the page and the assistant call each kind of hidden detail. */
export const KIND_LABELS = {
  AADHAAR: "Aadhaar number",
  PAN: "PAN",
  UPI: "UPI ID",
  EMAIL: "Email",
  PHONE: "Phone number",
  CARD: "Card number",
  BANK: "Bank detail",
  OTP: "One-time code",
  SECRET: "Password or key",
  BIRTH: "Date of birth",
  NAME: "Name",
  ADDRESS: "Address",
  ID: "ID number",
  VEHICLE: "Vehicle number",
  PLACE: "PIN code",
  MONEY: "Balance or income",
  PRIVATE: "Private detail",
  NUMBER: "Long number",
  MAYBE: "Possible name",
  UNCLEAR: "Unclear text",
  MANUAL: "Hidden by you",
};

/** A tag that stands for a hidden detail. Only our own labels count: "[Priya 1]" is not a tag. */
export const TAGS = new RegExp(`\\[(?:${Object.values(KIND_LABELS).join("|")}|Hidden) \\d+\\]`, "gu");

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** True when 12 digits carry a valid Aadhaar check digit. */
export function isAadhaar(digits) {
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  let check = 0;
  [...digits].reverse().forEach((digit, index) => {
    check = VERHOEFF_D[check][VERHOEFF_P[index % 8][Number(digit)]];
  });
  return check === 0;
}

/** True when the digits pass the card check (Luhn). */
export function isCard(digits) {
  if (!/^\d{13,19}$/.test(digits) || /^(\d)\1+$/.test(digits)) return false;
  let sum = 0;
  [...digits].reverse().forEach((digit, index) => {
    const doubled = index % 2 ? Number(digit) * 2 : Number(digit);
    sum += doubled > 9 ? doubled - 9 : doubled;
  });
  return sum % 10 === 0;
}

const LOCAL_ZEROS = [0x0966, 0x0be6, 0xff10];

/**
 * Text as a reader sees it: without invisible characters, and with Hindi, Tamil and
 * full-width digits written as 0 to 9, so that neither can slip past a rule.
 */
export const visible = (text) => String(text ?? "")
  .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "")
  .replace(/[\u0966-\u096f\u0be6-\u0bef\uff10-\uff19]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - LOCAL_ZEROS.find((zero) => code >= zero && code < zero + 10));
  });

const digitsOf = (text) => text.replace(/\D/g, "");

// Fixed shapes. Order matters: when two rules claim the same text, the first one names it.
const SHAPES = [
  ["SECRET", /\b(?:sk-[\w-]{16,}|xox[baprs]-[\w-]{10,}|gh[pousr]_\w{16,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,})/g],
  ["SECRET", /[?&](?:api_?key|access_token|auth_token|token|secret|password|pwd|sig(?:nature)?)=([^&\s"'<>]+)/gi],
  ["EMAIL", /[\p{L}\d._%+-]+\s?@\s?[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}\b/giu],
  ["UPI", /[a-z\d][a-z\d.\-_]{1,}@[a-z]{2,}\b(?!\.[a-z])/gi],
  ["PAN", /\b[A-Z]{5}\s?\d{4}\s?[A-Z]\b/g],
  ["BANK", /\b[A-Z]{4}0[A-Z\d]{6}\b/g],
  ["CARD", /(?<![\d.])\d(?:[ -]?\d){12,18}(?![\d.])/g, (digits) => isCard(digits)],
  ["AADHAAR", /(?<![\d.])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![\d.])/g, (digits) => isAadhaar(digits)],
  ["PHONE", /(?<![\d.])(?:\+\s?91|0091|91|0)[\s-]?[6-9](?:[\s-]?\d){9}(?!\d)/g],
  ["PHONE", /(?<![\d.])[6-9](?:[\s-]?\d){9}(?![\s-]?\d)/g],
  ["PHONE", /\+\d(?:[\s-]?\d){7,13}(?!\d)/g],
  ["PHONE", /(?<!\d)\(?\d{3}\)[\s-]?\d{3}[\s-]?\d{4}(?!\d)/g],
  ["BANK", /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/g],
  ["VEHICLE", /\b[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{1,3}[ -]?\d{4}\b/g],
  ["ID", /\b[A-Z]{2}[ -]?\d{2}[ -]?(?:19|20)\d{2}[ -]?\d{7}\b/g],
  ["BANK", /(?:[x*•X]{2,}[\s-]*)+\d{2,6}\b/g],
  ["BANK", /\b(?:ending|ends|ending (?:in|with)|ends (?:in|with)|last (?:4|four) digits?)\s*:?\s*(\d{3,6})\b/gi],
  ["PHONE", /(?<!\d)0\d{2,4}[\s-]?\d{6,8}(?!\d)/g],
  ["ID", /(?<![\p{L}\d.])@[\p{L}\d_][\p{L}\d_.]{2,}/gu],
  ["ID", /(?<![\p{L}\d_])[\p{L}\d]+(?:_[\p{L}\d]+)+(?![\p{L}\d_])/gu],
  ["ID", /\b(?:[a-z\d-]+\.)+[a-z]{2,}\/([^\s"'<>]+)/gi],
  ["PLACE", /(?<![\d.,₹])(?<!(?:rs|inr)\.?\s?)[1-9]\d{2} \d{3}(?![\d.,])/gi],
  ["NUMBER", /(?<![\d.])\d{4}[ -]\d{4}[ -]\d{4}(?:[ -]\d{1,7})?(?![\d.])/g],
  ["NUMBER", /(?<![\d.,])\d{9,}(?![\d.,]\d)/g],
];

// Labels whose value is personal. The value is the rest of the line, or the box below.
const LABELS = [
  ["SECRET", /\b(?:password|passcode|pass\s?phrase|mpin|upi pin|atm pin|cvv|cvc)\b/i],
  ["OTP", /\b(?:otp|one[- ]time (?:password|code|pin)|verification code|security code)\b/i],
  ["AADHAAR", /\b(?:aadhaar|aadhar|uid)(?: card)?(?: (?:no|number))?\b|ஆதார்(?: எண்)?|आधार(?: (?:संख्या|नंबर))?/i],
  ["PAN", /\bpan(?: card)?(?: (?:no|number))\b/i],
  ["BIRTH", /\b(?:date of birth|d\.?o\.?b\.?|birth date)\b|பிறந்த தேதி|जन्म तिथि/i],
  ["EMAIL", /\be-?mail(?: (?:id|address))?\b/i],
  ["PHONE", /\b(?:mobile|phone|contact|whatsapp)(?: (?:no|number))?\b|கைபேசி(?: எண்)?|मोबाइल(?: (?:नंबर|संख्या))?/i],
  ["BANK", /\b(?:account|a\/c|acct)\.? ?(?:no|number|holder)\b|\bifsc(?: code)?\b/i],
  ["NAME", /\b(?:(?:full|first|last|middle|student|applicant|candidate|customer|patient|passenger|holder|user|father|mother|guardian|parent|spouse|nominee|beneficiary)(?:['’]?s)?\s+name|name of (?:the )?(?:student|applicant|candidate|father|mother|account holder)|account holder|name)\b|பெயர்|नाम/i],
  // "Student name", "father's name" and so on: in Tamil and Hindi the word for name comes last.
  ["NAME", /(?:[\p{Script=Tamil}\p{M}]+\s+){0,2}பெயர்(?![\p{L}\p{M}])|(?:[\p{Script=Devanagari}\p{M}]+\s+){0,3}नाम(?![\p{L}\p{M}])/u],
  ["SECRET", /கடவுச்சொல்|पासवर्ड|(?:UPI|யுபிஐ|यूपीआई)\s*(?:பின்|पिन)(?:\s*எண்)?(?=\s*[:=])/iu],
  ["OTP", /(?:ஓடிபி|ओटीपी)(?=\s*[:=])/u],
  ["EMAIL", /மின்னஞ்சல்(?:\s*முகவரி)?|ई-?मेल(?:\s*(?:पता|आईडी))?/u],
  ["PAN", /பான்\s*(?:எண்|அட்டை(?:\s*எண்)?)|पैन\s*(?:नंबर|संख्या|कार्ड(?:\s*(?:नंबर|संख्या))?)/u],
  ["BANK", /கணக்கு\s*எண்|खाता\s*(?:संख्या|नंबर)/u],
  ["ID", /(?:பதிவு|விண்ணப்ப|தேர்வு)\s*எண்|(?:पंजीकरण|आवेदन|अनुक्रमांक|रोल|परीक्षा)\s*(?:संख्या|नंबर|क्रमांक)/u],
  ["ADDRESS", /\b(?:residential |postal |home |permanent |delivery |billing |shipping )?address(?: line \d)?\b|முகவரி|पता/i],
  ["ID", /\b(?:user ?(?:id|name)|username|log ?in id|handle)\b/i],
  ["MONEY", /\b(?:(?:available|account|current|closing|opening|total|wallet)\s+)?balance\b|\b(?:monthly|annual|gross|net|basic)?\s*(?:salary|income|ctc|stipend)(?: (?:a|per) (?:year|month)|\s*\(.*?\))?/i],
  ["PRIVATE", /\b(?:cgpa|gpa|sgpa|marks(?: obtained| scored)?|percentile|rank|age|weight|height|blood (?:group|type)|caste|community|religion|gender|marital status|disability)\b/i],
  ["ID", /\b(?:roll|reg(?:ister|istration|n)?|enrol?ment|application|applicant|student|customer|consumer|admission|hall ticket|passport|licen[cs]e|voter|policy|employee|folio|reference|transaction|ticket|booking|pnr)(?:\s+(?:id|no|number|num|ref))\b\.?/i],
];

const SEPARATOR = /^\s*(?:\(.*?\)\s*)?\*?\s*[:=\-–]\s*/;
// A label followed by ordinary words, such as "Email us for help", names no value.
const PROSE = /^(?:us|the|a|an|and|or|for|to|is|are|was|will|must|should|has|have|not|on|in|of|your|you|we|our|with|by|from|if|when|can|may|here|required|optional|sent|never|do|does|below|above|field)\b/i;

/** Shapes that a value of each kind must have before a label without ":" claims it. */
const VALUE_SHAPE = {
  NAME: /^\p{Lu}[\p{L}.'’-]*(?:\s+\p{Lu}[\p{L}.'’-]*){0,4}$|^[\p{Script=Tamil}\p{Script=Devanagari}\p{M}\s.]+$/u,
  ADDRESS: /^(?=.{4,})(?=.*[\d,])/s,
  MONEY: /^(?:is|of)?\s*(?:₹|rs\.?|inr)?\s*\d/i,
  PRIVATE: /^\d|^(?:A|B|AB|O)\s?(?:[+-]|\+ve|-ve|positive|negative)/i,
};

/** Find the label at the start or end of a piece of text: {kind, label, rest} or null. */
export function labelIn(text) {
  let best = null;
  for (const [kind, pattern] of LABELS) {
    const match = pattern.exec(text);
    if (match && match.index <= 24 && (!best || match.index < best.index)) {
      best = { kind, index: match.index, end: match.index + match[0].length };
    }
  }
  return best;
}

/**
 * True when the text is only a form label, such as "Mobile number *", so its value sits
 * in the box beside or below it.
 */
export function isBareLabel(text) {
  const label = labelIn(text);
  if (!label) return null;
  // In Tamil and Hindi the word for name ends the label, so a badly read first word
  // ("applicant's", "father's") does not matter.
  if (label.kind === "NAME" && /(?:பெயர்|नाम)[\s*:]*$/u.test(text) && text.trim().split(/\s+/).length <= 6) return "NAME";
  const rest = `${text.slice(0, label.index)} ${text.slice(label.end)}`
    .replace(/\(.*?\)/g, " ").replace(/\b(?:enter|your|registered|as per|on|in|the|marksheet|records?|10th|linked)\b/gi, " ")
    .replace(/[\s:*.\-–_|]+/g, "");
  return rest.length <= 2 ? label.kind : null;
}

/** True for text a form shows in an empty box, such as "Enter mobile number". */
export function isPlaceholder(text) {
  return /^(?:enter|type|select|choose|e\.?g\.?|example|optional|dd|mm|yyyy|--)/i.test(text.trim());
}

const STREET = "(?:street|road|rd|nagar|colony|layout|lane|avenue|salai|marg|apartments?|residency|villas?|enclave|towers?|cross|sector|phase|taluk|village|puram|garden(?:s)?|block)";
const ADDRESS_LINES = [
  // "12, Gandhi Nagar, ..." and "45/2 Lake View Road".
  new RegExp(`(?<![\\p{L}\\d.,₹])\\d+[\\w/-]*,?\\s+(?:[\\p{L}.'’]+\\s+){0,4}${STREET}(?![\\p{L}])(?:\\s*,[^.\\n]*)?`, "giu"),
  // "Flat 7B, ..." and "Room 214".
  /\b(?:flat|door|plot|house|villa|room|d\.?\s?no|h\.?\s?no)\.?\s*(?:no\.?\s*)?[\w/-]*\d[\w/-]*(?:\s*,[^.\n]*)?/giu,
];
/** Words that a person's name follows. The name may be made of ordinary words, such as Grant Rose. */
const NAME_FOLLOWS = /(?:\b(?:mr|mrs|ms|dr|shri|smt|kumari)\.?|\b[sdwc]\/o\.?|\b(?:paid|sent|transferred|delivered|addressed|assigned|issued) to|\b(?:received|payment|request|call|message) from|\b(?:booked|paid|reviewed|approved|created|submitted|verified) by|\bmy name is|\bbeneficiary)\s*:?\s+((?:\p{Lu}[\p{L}'’]*\.?)(?:\s+\p{Lu}[\p{L}'’]*\.?){0,3})/giu;

/** The same in Tamil and Hindi: after a title, "my name is" or "dear". */
const LOCAL_NAME_FOLLOWS = /(?<![\p{L}\p{M}])(?:(?:திரு|திருமதி|செல்வி|என் பெயர்|எனது பெயர்|श्री|श्रीमती|सुश्री|कुमारी|मेरा नाम)\.?\s*:?\s+)((?!(?:க்கு|வாடிக்கையாளர|மாணவ|ग्राहक|छात्र|मान|आवेदक))[\p{Script=Tamil}\p{Script=Devanagari}\p{M}]{2,}\.?(?:\s+(?!(?:है|हूं|हूँ|ने|को|से|का|की|के|நான்|என்)(?:\s|$|।))[\p{Script=Tamil}\p{Script=Devanagari}\p{M}]{1,}\.?)?)/gu;

const THIS_YEAR = new Date().getFullYear();
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
const DATES = new RegExp(`(?<!\\d)(?:\\d{1,2}[\\/.-]\\d{1,2}[\\/.-](\\d{4})|(\\d{4})[\\/.-]\\d{1,2}[\\/.-]\\d{1,2}|\\d{1,2}(?:st|nd|rd|th)?[\\s-]${MONTH}\\.?,?[\\s-](\\d{4})|${MONTH}\\.? \\d{1,2},? (\\d{4}))(?!\\d)`, "gi");
const MONEY_AMOUNT = /(?:₹|\brs\.?|\binr|\$|€|£)\s*\d[\d,]*(?:\.\d{1,2})?|(?<![\d.,])\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?(?![\d,])|(?<![\d.])\d{1,4}\.\d{2}(?![\d.])|\d+(?:\.\d+)?\s*(?:%|percent|rupees|lakhs?|crores?)/gi;
const ORDINARY_NUMBER = /^(?:(?:19|20)\d{2}(?:\s?-\s?(?:\d{2}|(?:19|20)\d{2}))?|\d{1,2}:\d{2}(?::\d{2})?|\d{1,3}|\d{1,3}[x/.:-]\d{1,3})$/;
const ORDINARY_MIX = /^(?:\d+(?:st|nd|rd|th|am|pm|kb|mb|gb|tb|kg|g|km|cm|mm|m|hrs?|h|mins?|s|secs?|days?|px|k|x\d*)|covid-?19|mp[34]|web3|24x7|[a-z]\d)$/i;

/** True when most Latin words are ordinary English, so a strange one stands out. */
function isMostlyEnglish(text) {
  const words = text.match(/[a-z][a-z'’]+/gi) ?? [];
  return words.length > 0 && words.filter(isOrdinary).length / words.length >= 0.6;
}

/** Numbers and mixed codes that are not a date, an amount, a time or a small count. */
function claimNumbers(source, claim) {
  const fine = [];
  for (const match of source.matchAll(DATES)) {
    const year = Number(match[1] ?? match[2] ?? match[3] ?? match[4]);
    // Nobody pays a bill dated ten years ago, so an old date is about a person.
    if (year < THIS_YEAR - 10) claim(match.index, match.index + match[0].length, "BIRTH");
    fine.push([match.index, match.index + match[0].length]);
  }
  for (const match of source.matchAll(MONEY_AMOUNT)) fine.push([match.index, match.index + match[0].length]);
  const isFine = (start, end) => fine.some(([from, to]) => start < to && end > from);
  for (const match of source.matchAll(/(?<![\p{L}\d])\d(?:[\s.\-/()_·]{0,2}\d)*(?![\p{L}\d])/gu)) {
    const end = match.index + match[0].length;
    if (isFine(match.index, end)) continue;
    const parts = match[0].split(/\s+/);
    if (digitsOf(match[0]).length >= 7 && !parts.every((part) => ORDINARY_NUMBER.test(part))) {
      claim(match.index, end, "NUMBER");
      continue;
    }
    let from = match.index;
    for (const part of parts) {
      const start = source.indexOf(part, from);
      from = start + part.length;
      if (digitsOf(part).length >= 4 && !ORDINARY_NUMBER.test(part)) claim(start, from, "NUMBER");
    }
  }
  for (const match of source.matchAll(/(?<![\p{L}\d@])(?=[\p{L}\d_.\/-]*\d)(?=[\p{L}\d_.\/-]*[a-z])[a-z\d][a-z\d_.\/-]*[a-z\d]/giu)) {
    const [text] = match;
    if (ORDINARY_MIX.test(text) || isFine(match.index, match.index + text.length) || /\.[a-z]{2,}$/i.test(text)) continue;
    if (text.length >= 5 || (/^[A-Z\d]+$/.test(text) && text.length >= 4)) claim(match.index, match.index + text.length, "ID");
  }
}

/** Words that are not ordinary, joined with the name-like words and initials around them. */
function claimStrangeWords(source, claim, isTaken, typed) {
  for (const name of source.matchAll(/[\p{Script=Tamil}\p{Script=Devanagari}\p{M}]+/gu)) {
    if (isLocalName(name[0])) claim(name.index, name.index + name[0].length, "NAME");
  }
  const shielded = PUBLIC_NAMES.flatMap((name) => [...source.matchAll(new RegExp(escapeForRegExp(name), "gi"))].map((match) => [match.index, match.index + name.length]));
  const english = !typed || isMostlyEnglish(source);
  const words = [...source.matchAll(/[\p{Script=Latin}][\p{Script=Latin}\p{M}'’]*(?:-[\p{Script=Latin}]+)*/gu)].map((match) => {
    const start = match.index;
    const end = start + match[0].length;
    const text = match[0].replace(/['’]+$/, "");
    const inAddress = /^\.[a-z]{2,}/i.test(source.slice(end)) || /[a-z\d]\.$/i.test(source.slice(0, start)) && /^[a-z]{2,}$/.test(text);
    const skip = inAddress || shielded.some(([from, to]) => start < to && end > from) || isTaken(start, end) || /[\d_]/.test(source[start - 1] ?? "") || /[\d_]/.test(source[end] ?? "");
    const capital = /^\p{Lu}/u.test(text);
    let strange = !skip && text.length > 2 && !isOrdinary(text);
    if (typed && strange) {
      // People type in Tanglish and make typing mistakes, so a small letter is no sign of a name.
      const first = /(?:^|[.!?\n]\s*)$/.test(source.slice(0, start));
      const introduced = /\b(?:my name is|name is|call me|i am|i['’]m|from|live (?:in|at)|stay(?:ing)? (?:in|at))\s+(?:\p{L}+\s+)?$/iu.test(source.slice(0, start));
      strange = introduced || (capital && (!first || english));
    }
    return { start, end, text, capital, skip, strange };
  });
  const near = (a, b) => a && b && /^[\s.]{1,3}$/.test(source.slice(a.end, b.start));
  // Grow each strange word over its neighbours: "Grant" beside "Qureshi", or the "R" in "Meena R".
  for (let changed = true; changed;) {
    changed = false;
    words.forEach((word, index) => {
      if (word.strange || word.skip || !word.capital) return;
      const beside = [words[index - 1], words[index + 1]].filter((other, side) => other && (side ? near(word, other) : near(other, word)));
      const initial = word.text.length <= 2 && !/^(?:To|By|Of|In|On|At|Is|Or|No|My|We|Hi|Mr|Dr|Ms|Rs|ID|OK|If|It|As|An|Up|Go|Do|I|A)$/.test(word.text);
      if ((initial || isAlsoName(word.text)) && beside.some((other) => other.strange)) { word.strange = true; changed = true; }
      if (isAlsoName(word.text) && beside.some((other) => other.capital && !other.skip && isAlsoName(other.text))) { word.strange = true; changed = true; }
    });
  }
  let run = null;
  words.forEach((word, index) => {
    if (word.strange) run = run && near(words[index - 1], word) ? { ...run, end: word.end } : (run && claim(run.start, run.end, "MAYBE"), { start: word.start, end: word.end });
    else if (run) { claim(run.start, run.end, "MAYBE"); run = null; }
  });
  if (run) claim(run.start, run.end, "MAYBE");
}

const escapeForRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Find every personal detail in a piece of text.
 *
 * :param text: One line or field of text.
 * :param typed: True for what the visitor typed, where odd words are often just another
 *   language or a typing mistake.
 * :return: Spans {start, end, kind, value}, in order and without overlaps.
 */
export function detect(text, { typed = false } = {}) {
  const source = String(text ?? "");
  const found = [];
  // Tags that already stand for hidden details.
  const tags = [...source.matchAll(TAGS)].map((match) => [match.index, match.index + match[0].length]);
  const isTaken = (start, end) => tags.some(([from, to]) => start < to && end > from) || found.some((span) => start < span.end && end > span.start);
  const claim = (start, end, kind) => {
    if (end > start && !tags.some(([from, to]) => start < to && end > from) && !found.some((span) => start < span.end && end > span.start)) {
      found.push({ start, end, kind, value: source.slice(start, end) });
    }
  };
  for (const [kind, pattern, accept] of SHAPES) {
    for (const match of source.matchAll(pattern)) {
      if (accept && !accept(digitsOf(match[0]))) continue;
      const value = match[1] ?? match[0];
      const start = match.index + match[0].indexOf(value);
      claim(start, start + value.length, kind);
    }
  }
  const code = /\b(?:otp|one[- ]time (?:password|code|pin)|verification code|security code|code)\b[^\d\n]{0,24}(\d{4,8})\b|\b(\d{4,8})\b(?=[^\d\n]{0,16}\b(?:is (?:your|the)|otp|one[- ]time)\b)/gi;
  for (const match of source.matchAll(code)) {
    const value = match[1] ?? match[2];
    const start = match.index + match[0].lastIndexOf(value);
    claim(start, start + value.length, "OTP");
  }
  const greeting = /\b(?:dear|hello|hi|welcome|logged in as|signed in as)\b[,:]?\s+((?:(?:mr|mrs|ms|dr)\.?\s+)?\p{Lu}[\p{L}'’.]+(?:\s+\p{Lu}[\p{L}'’.]*){0,3})/giu;
  for (const match of source.matchAll(greeting)) {
    const value = match[1];
    if (/^(?:student|customer|user|sir|madam|applicant|candidate|parent|to|back|guest)/i.test(value)) continue;
    // The i flag lets \p{Lu} match small letters, so check the capital here.
    const words = value.split(/\s+/);
    const kept = [];
    for (const word of words) {
      if (!/^\p{Lu}/u.test(word)) break;
      kept.push(word);
    }
    if (!kept.length) continue;
    const start = match.index + match[0].lastIndexOf(value);
    claim(start, start + value.indexOf(kept[kept.length - 1]) + kept[kept.length - 1].length, "NAME");
  }
  for (const pattern of ADDRESS_LINES) {
    for (const match of source.matchAll(pattern)) claimRest(found, claim, match.index, match.index + match[0].trimEnd().length, "ADDRESS");
  }
  for (const match of source.matchAll(NAME_FOLLOWS)) {
    const start = match.index + match[0].lastIndexOf(match[1]);
    // The i flag also lets small letters through, so keep only the capitalised words.
    const kept = /^\p{Lu}[\p{L}'’]*\.?(?:\s+\p{Lu}[\p{L}'’]*\.?)*/u.exec(match[1])?.[0];
    if (kept && !/^(?:You|Your|The|A|An|My|Our|This|Us|Me|Bank|Account|Date|Seller|Customer|Student)\b/.test(kept)) claimRest(found, claim, start, start + kept.length, "NAME");
  }
  const label = labelIn(source);
  if (label) {
    const after = source.slice(label.end);
    const separator = SEPARATOR.exec(after);
    const start = label.end + (separator ? separator[0].length : after.length - after.trimStart().length);
    const value = source.slice(start).trimEnd();
    const shape = VALUE_SHAPE[label.kind];
    const looksRight = shape ? shape.test(value) : /\d/.test(value) || Boolean(separator);
    const prose = PROSE.test(value) || isPlaceholder(value);
    if (/[\p{L}\p{N}]/u.test(value) && !prose && (separator || looksRight) && value.length <= 120) {
      claimRest(found, claim, start, start + value.length, label.kind);
    }
  }
  for (const { start, end, digits } of spelledNumbers(source)) if (digits.length >= 7) claim(start, end, "NUMBER");
  for (const match of source.matchAll(LOCAL_NAME_FOLLOWS)) {
    const start = match.index + match[0].lastIndexOf(match[1]);
    claimRest(found, claim, start, start + match[1].length, "NAME");
  }
  claimNumbers(source, claim);
  claimStrangeWords(source, claim, isTaken, typed);
  // Pieces of one address or name that touch become one bar.
  return found.sort((a, b) => a.start - b.start).reduce((spans, span) => {
    const last = spans[spans.length - 1];
    if (last && last.kind === span.kind && ["ADDRESS", "NAME", "MAYBE"].includes(span.kind) && /^[\s,.]*$/.test(source.slice(last.end, span.start))) {
      last.end = span.end;
      last.value = source.slice(last.start, last.end);
      return spans;
    }
    return [...spans, { ...span }];
  }, []);
}

/** Hide the parts of a labelled value that no fixed shape has already claimed. */
function claimRest(found, claim, start, end, kind) {
  const inside = found.filter((span) => span.start < end && span.end > start).sort((a, b) => a.start - b.start);
  let from = start;
  for (const span of inside) {
    if (span.start - from > 1) claim(from, span.start, kind);
    from = Math.max(from, span.end);
  }
  if (from === start || end - from > 1) claim(from, end, kind);
}
