// Finds personal details in text. Pure functions, no network, no DOM.
// The rules lean towards hiding too much: a visitor can uncover a wrong mark, but nobody
// can take back a detail that was sent.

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
  NUMBER: "Long number",
  UNCLEAR: "Unclear text",
  MANUAL: "Hidden by you",
};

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

/** Remove characters nobody can see. They would let a label or a number slip past a rule. */
export const visible = (text) => String(text ?? "").replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "");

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
  ["ID", /\b(?:roll|reg(?:ister|istration|n)?|enrol?ment|application|applicant|student|customer|consumer|admission|hall ticket|passport|licen[cs]e|voter|policy|employee|folio|reference|transaction|ticket|booking|pnr)(?:\s+(?:id|no|number|num|ref))\b\.?/i],
];

const SEPARATOR = /^\s*(?:\(.*?\)\s*)?\*?\s*[:=\-–]\s*/;
// A label followed by ordinary words, such as "Email us for help", names no value.
const PROSE = /^(?:us|the|a|an|and|or|for|to|is|are|was|will|must|should|has|have|not|on|in|of|your|you|we|our|with|by|from|if|when|can|may|here|required|optional|sent|never|do|does|below|above|field)\b/i;

/** Shapes that a value of each kind must have before a label without ":" claims it. */
const VALUE_SHAPE = {
  NAME: /^\p{Lu}[\p{L}.'’-]*(?:\s+\p{Lu}[\p{L}.'’-]*){0,4}$|^[\p{Script=Tamil}\p{Script=Devanagari}\p{M}\s.]+$/u,
  ADDRESS: /\d|,/,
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

/**
 * Find every personal detail in a piece of text.
 *
 * :param text: One line or field of text.
 * :return: Spans {start, end, kind, value}, in order and without overlaps.
 */
export function detect(text) {
  const source = String(text ?? "");
  const found = [];
  const claim = (start, end, kind) => {
    if (end > start && !found.some((span) => start < span.end && end > span.start)) {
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
  return found.sort((a, b) => a.start - b.start);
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
