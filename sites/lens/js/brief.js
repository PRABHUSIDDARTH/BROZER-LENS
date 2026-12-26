// Says in a few fixed sentences what a screen wants and what to do next. No AI: every
// sentence comes from a rule, so it is the same each time and works without a key.
import { visible } from "./guard/detect.js";
import { asksInEnglish, clausesOf } from "./asks.js";

const AMOUNT = /(?:₹|\brs\.?|\binr)\s*(\d[\d,]*(?:\.\d{1,2})?)|(?<![\d.,/-])(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{2})(?![\d,/-])/gi;
const TOTAL = /\b(?:grand total|total|amount (?:due|payable|to pay)|payable|net amount|you pay|to pay|bill amount)\b|மொத்த|செலுத்த வேண்டிய|कुल|देय/i;
const NOT_THE_PRICE = /\b(?:fine|penalty|balance|minimum|maximum|cashback|refund|save|discount|off|income|salary|receive|won|prize|limit)\b|அபராத|जुर्माना/i;
const DEADLINE = /\b(?:last date|last day|due(?: date| by| on)?|deadline|(?:on or )?before|pay by|until|till|valid (?:till|until|up ?to)|closes?|closing date|expires?)\b|கடைசி|இறுதி|अंतिम|आखिरी/i;
const MONTHS = [["jan", "ஜனவரி", "जनवरी"], ["feb", "பிப்ரவரி", "फरवरी", "फ़रवरी"], ["mar", "மார்ச்", "मार्च"], ["apr", "ஏப்ரல்", "अप्रैल"], ["may", "மே", "मई"], ["jun", "ஜூன்", "जून"], ["jul", "ஜூலை", "जुलाई"], ["aug", "ஆகஸ்ட்", "अगस्त"], ["sep", "செப்டம்பர்", "सितंबर", "सितम्बर"], ["oct", "அக்டோபர்", "अक्टूबर"], ["nov", "நவம்பர்", "नवंबर", "नवम्बर"], ["dec", "டிசம்பர்", "दिसंबर", "दिसम्बर"]];
const monthOf = (word) => MONTHS.findIndex((names) => names.some((name) => (name.length === 3 && /[a-z]/.test(name) ? word.toLowerCase().startsWith(name) : word === name))) + 1;

/** The first full date in a text as YYYY-MM-DD, or null. Days come before months, as in India. */
export function dateIn(text) {
  const numbers = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/.exec(text);
  const dayFirst = /(?<!\d)(\d{1,2})(?:st|nd|rd|th)?[\s-]+([\p{L}\p{M}]+)\.?,?[\s-]+(\d{4})(?!\d)/u.exec(text);
  const monthFirst = /([\p{L}\p{M}]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/u.exec(text);
  const [day, month, year] = numbers ? [numbers[1], Number(numbers[2]), numbers[3]]
    : dayFirst && monthOf(dayFirst[2]) ? [dayFirst[1], monthOf(dayFirst[2]), dayFirst[3]]
      : monthFirst && monthOf(monthFirst[1]) ? [monthFirst[2], monthOf(monthFirst[1]), monthFirst[3]] : [];
  if (!day || month < 1 || month > 12 || Number(day) < 1 || Number(day) > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Amounts of money in a text, as {rupees, text}. */
export function amountsIn(text) {
  return [...text.matchAll(AMOUNT)].map((match) => ({ rupees: Number((match[1] ?? match[2]).replace(/,/g, "")), text: match[0].trim() }));
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

/** The value of a line that has a label, on the line itself or on the next one or two. */
function valueNear(items, index, read) {
  for (const item of items.slice(index, index + 3)) {
    const value = read(item.text);
    if (value) return { value, item: item.n };
  }
  return null;
}

/** A sentence that asks for money, as messages do instead of a button: "Pay Rs. 1,500 today". */
const asksToPay = (text) => clausesOf(text).find((clause) => amountsIn(clause).length && asksInEnglish(clause, "pay|transfer|deposit|send"));

function findAmount(items, buttons) {
  if (!buttons.some(({ code }) => code === "pay")) {
    const asking = items.find((item) => asksToPay(item.text));
    if (asking) return { value: amountsIn(asksToPay(asking.text))[0], item: asking.n, onButton: null };
  }
  const total = items.findIndex((item) => TOTAL.test(item.text) && !NOT_THE_PRICE.test(item.text) && !buttons.some((button) => button.item === item.n));
  const labelled = total >= 0 ? valueNear(items, total, (text) => amountsIn(text).at(-1)) : null;
  const pay = buttons.filter((button) => button.code === "pay").map((button) => ({ value: amountsIn(items.find((item) => item.n === button.item).text)[0], item: button.item })).find(({ value }) => value);
  if (labelled) return { ...labelled, onButton: pay?.value ?? null };
  if (pay) return { ...pay, onButton: pay.value };
  const plain = items.filter((item) => !NOT_THE_PRICE.test(item.text)).flatMap((item) => amountsIn(item.text).map((value) => ({ value, item: item.n })));
  return new Set(plain.map(({ value }) => value.rupees)).size === 1 ? { ...plain[0], onButton: null } : null;
}

function findDeadline(items) {
  for (const [index, item] of items.entries()) {
    if (!DEADLINE.test(item.text)) continue;
    const found = valueNear(items, index, dateIn);
    if (found) return { date: found.value, item: found.item, passed: found.value < today() };
  }
  return null;
}

/** What the screen is for, from its buttons first and its words second. */
function findPurpose(items, buttons, warnings) {
  if (warnings.some(({ level }) => level === "danger")) return "trick";
  const has = (code) => buttons.some((button) => button.code === code);
  const text = items.map((item) => item.text).join("\n");
  if (has("remove")) return "remove";
  if (has("pay")) return "pay";
  if (/\b(?:log ?in|sign ?in)\b|உள்நுழை|लॉग ?इन|लॉगिन/i.test(text) && /\b(?:password|otp|username|user id)\b|கடவுச்சொல்|पासवर्ड/i.test(text)) return "login";
  if (items.some((item) => asksToPay(item.text))) return "pay";
  if (has("send")) return "send";
  if (has("accept")) return "accept";
  if (has("next")) return "next";
  return warnings.some(({ level }) => level === "caution") ? "pressure" : "unknown";
}

/**
 * :param items: Items {n, text} as read from the screen.
 * :param assessment: {buttons, warnings} from risk.js.
 * :return: {purpose, amount, deadline, say, next}. say and next are lists of {code, ...values},
 *   which words.js turns into sentences. Amounts and dates are kept because they are not private.
 */
export function briefOf(items, { buttons, warnings }) {
  const read = items.map((item) => ({ ...item, text: visible(item.text) }));
  const purpose = findPurpose(read, buttons, warnings);
  const amount = findAmount(read, buttons);
  const deadline = findDeadline(read);
  const final = buttons.filter((button) => button.level === "final" && button.code !== "remove" || purpose === "remove" && button.code === "remove").at(-1);
  const safe = buttons.find((button) => button.code === "safe" && /save|draft|சேமி|सहेज|सेव/i.test(button.text));
  const noRefund = warnings.some(({ code }) => code === "no-refund");
  const mismatch = amount?.onButton && amount.onButton.rupees !== amount.value.rupees;
  const say = [{ code: purpose === "pay" && amount ? "pay-amount" : purpose, amount: amount?.value.text }];
  if (mismatch) say.push({ code: "mismatch", amount: amount.value.text, other: amount.onButton.text });
  if (deadline && purpose !== "trick") say.push({ code: deadline.passed ? "deadline-passed" : "deadline", date: deadline.date });
  if (noRefund && purpose === "pay") say.push({ code: "no-refund" });
  const next = [];
  if (purpose === "trick") next.push({ code: "do-not" }, { code: "own-way" }, { code: "helpline" });
  else {
    if (mismatch || deadline?.passed) next.push({ code: "ask-first" });
    if (purpose === "login") next.push({ code: "check-address" }, { code: "own-code" });
    if (purpose === "pay") next.push({ code: "check-address" }, amount ? { code: "check-amount", amount: amount.value.text } : { code: "find-amount" });
    if (purpose === "send") next.push({ code: "check-details" });
    if (purpose === "accept") next.push({ code: "read-terms" });
    if (purpose === "remove") next.push({ code: "keep-copy" });
    if (purpose === "pressure") next.push({ code: "own-way" });
    if (safe && final) next.push({ code: "save-first", button: safe.item });
    if (final) next.push({ code: "press-last", button: final.item });
    if (purpose === "unknown" || purpose === "next") next.push({ code: "check-page" });
  }
  return { purpose, amount: amount && { ...amount.value, item: amount.item }, deadline, say, next };
}

/** True when a screen looks like a job offer, so a job-scam checker can help. */
export function isJobOffer(items) {
  const text = items.map((item) => item.text).join("\n");
  const signs = [/\b(?:jobs?|vacanc(?:y|ies)|hiring|part[- ]time|work from home|recruit\w*)\b|வேலை|नौकरी|काम/i, /\b(?:salary|earn|per (?:day|month)|a month|stipend)\b|சம்பள|ஊதிய|वेतन|सैलरी|कमाई/i, /\b(?:interview|joining|offer letter|hr|selected|shortlisted|experience)\b|நேர்காணல்|अनुभव|इंटरव्यू/i];
  return signs[0].test(text) && signs.slice(1).some((sign) => sign.test(text));
}
