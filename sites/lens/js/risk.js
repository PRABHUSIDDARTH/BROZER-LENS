import { isBareLabel } from "./guard/detect.js";

// Fixed rules for what a button does and for signs of a scam. The model explains these
// results, but it cannot add, remove or soften them.

const BUTTONS = [
  { level: "final", what: "Removes or cancels something. It may not come back.", pattern: /^(?:delete|remove|deactivate|close ?(?:my )?account|withdraw|cancel ?(?:application|booking|order|registration|admission)|நீக்கு|अकाउंट हटाएं|हटाएं|हटाएँ)(?:\s\S+){0,3}$/i },
  { level: "safe", what: "Saves or shows something. You can come back to it.", pattern: /^(?:save(?: as)?(?: draft)?|back|go ?back|previous|edit|preview|print|download|view|help|திரும்ப|பின்செல்|वापस)(?:\s\S+){0,2}$/i },
  { level: "safe", what: "Leaves without doing it.", pattern: /^(?:cancel|close|not ?now|no,? ?thanks|skip|ரத்து ?செய்|रद्द ?करें)(?:\s\S+){0,2}$/i },
  { level: "final", what: "Starts a payment. Check the amount first: money may be hard to get back.", pattern: /^(?:proceed ?to ?(?:pay|payment)|(?:confirm ?(?:and|&) )?pay|make ?payment|place ?(?:the |my |your )?order|buy|check ?out|transfer|send ?money|donate|recharge|approve(?: (?:and|&) ?pay| payment)?|செலுத்து|பணம் செலுத்து|भुगतान करें|भुगतान|पैसे भेजें|பணம் அனுப்பு)(?:\s\S+){0,3}$/i },
  { level: "final", what: "Sends your details. You may not be able to change them afterwards.", pattern: /^(?:final(?:ly)? ?submit|submit|confirm|finish|lock|freeze|send|apply(?: ?now)?|register|சமர்ப்பி(?:க்கவும்)?|जमा करें|सबमिट(?: करें)?)(?:\s\S+){0,3}$/i },
  { level: "careful", what: "Accepts terms or gives permission. Read what you are agreeing to.", pattern: /^(?:i )?(?:agree|accept|authori[sz]e|allow|grant|e-?sign|sign|ஏற்கிறேன்|ஒப்புக்கொள்கிறேன்|அனுமதி|स्वीकार करें|सहमत हूं|सहमत हूँ|मैं सहमत|अनुमति दें)(?:\s\S+){0,3}$/i },
  { level: "careful", what: "Clears what you typed on this page.", pattern: /^(?:reset|clear)(?:\s\S+){0,2}$/i },
  { level: "careful", what: "Goes to the next step. Check this page first.", pattern: /^(?:next|continue|proceed|அடுத்து|தொடரவும்|தொடர்|आगे बढ़ें|अगला|जारी रखें|save ?(?:and|&) ?(?:next|continue))(?:\s\S+){0,2}$/i },
];

// The same signs in Tamil and Hindi: every pattern has to match, and an honest "do not
// share your OTP" has to stay quiet. "பின்" alone also means "after", so it needs a partner.
const NOT_LOCAL = /வேண்டாம்|கூடாது|தேவையில்லை|தேவை இல்லை|ஒருபோதும்|பகிராத|சொல்லாத|அனுப்பாத|(?<![\p{L}\p{M}])मत(?![\p{L}\p{M}])|नहीं|(?<![\p{L}\p{M}])न\s+(?:बताएं|बताएँ|करें|दें|भेजें|डालें)|कभी/u;
const local = (...patterns) => (text) => !NOT_LOCAL.test(text) && patterns.every((pattern) => pattern.test(text));
const LOCAL = {
  "pin-to-receive": [
    local(/(?:UPI|யுபிஐ)\s*(?:பின்|PIN)|பின்\s*எண்|PIN/iu, /பெற(?:\s|$|வும்|லாம்|ுங்கள்)|கேஷ்பேக்|பரிசு|வெகுமதி|வரவு\s*வைக்க/u),
    local(/पिन|PIN/u, /पाने|प्राप्त|मिलेग|कैशबैक|इनाम|रिफंड|रिफ़ंड/u),
  ],
  "share-code": [
    local(/OTP|ஓடிபி|பின்\s*எண்|UPI\s*பின்|கடவுச்சொல்|CVV/iu, /பகிர|சொல்ல|கூற|அனுப்ப|தெரிவி/u),
    local(/OTP|ओटीपी|पिन|पासवर्ड|CVV/iu, /बताएं|बताएँ|बताइए|बताये|साझा\s*कर|शेयर\s*कर|भेजें|भेज\s*दें/u),
  ],
  pressure: [
    local(/\d+\s*(?:நிமிட|மணி\s*நேர|விநாடி)/u, /முடக்க|தடை\s*செய்|ரத்து|துண்டிக்க|சட்ட\s*நடவடிக்கை|கைது/u),
    local(/\d+\s*(?:मिनट|घंट|सेकंड)/u, /बंद\s*(?:हो|कर)|ब्लॉक|निलंबित|रद्द|कानूनी|गिरफ़?्तार|काट\s*दि/u),
  ],
  "fee-to-receive": [
    local(/(?:செயலாக்க|பதிவு|பாதுகாப்பு)\S*\s*(?:கட்டணம்|தொகை)|முன்பணம்/u, /கடன்|பரிசு|லாட்டரி|வேலைவாய்ப்பு/u),
    local(/(?:प्रोसेसिंग|रजिस्ट्रेशन|पंजीकरण|सिक्योरिटी|सुरक्षा)\s*(?:शुल्क|फीस|फ़ीस|राशि)/u, /लोन|ऋण|इनाम|लॉटरी|नौकरी/u),
  ],
  // These two say "not", so they skip the check for it.
  "no-refund": [
    (text) => /கட்டணம்|பணம்|தொகை/u.test(text) && /திரும்ப|திருப்பி/u.test(text) && /முடியாது|இயலாது|படாது|மாட்டாது/u.test(text),
    (text) => /(?:शुल्क|फीस|फ़ीस|राशि|पैस[ाे])/u.test(text) && /(?:वापस|रिफंड|रिफ़ंड)\s*नहीं|नहीं\s*लौटा/u.test(text),
  ],
};

const NOT = /\b(?:never|do not|don['’]?t|will not|won['’]?t|should not|no one)\b/i;

const WARNINGS = [
  {
    code: "pin-to-receive", level: "danger", title: "A PIN is never needed to receive money",
    why: "Entering a UPI PIN sends money out of your account. This screen links a PIN with getting money.",
    test: (text) => /\bpin\b[^.]{0,60}\b(?:receive|credited?|claim|refund|cashback|reward|get)\b|\b(?:receive|credited?|claim|refund|cashback|reward)\b[^.]{0,60}\b(?:upi )?pin\b/i.test(text) && !NOT.test(text),
  },
  {
    code: "share-code", level: "danger", title: "It asks you to share a secret code",
    why: "A one-time code or PIN is only for you to type yourself. Staff of a real service do not ask for it.",
    test: (text) => /\b(?:share|tell|send|forward|read out|give|whatsapp)\b[^.]{0,30}\b(?:otp|one[- ]time|pin|cvv|password|verification code)\b/i.test(text) && !NOT.test(text),
  },
  {
    code: "remote-app", level: "danger", title: "It asks for control of your screen",
    why: "A screen-sharing app lets a stranger see your codes and use your phone or computer.",
    test: (text) => /\b(?:anydesk|teamviewer|quick ?support|rustdesk|screen[- ]?shar\w*)\b/i.test(text) && !NOT.test(text),
  },
  {
    code: "fee-to-receive", level: "danger", title: "It asks for money before giving you money",
    why: "Paying a fee first to get a prize, refund, loan or job is a common trick.",
    test: (text) => /\b(?:processing|release|clearance|refundable|security|registration|verification|activation)\s+(?:fee|charges?|deposit|amount)\b[^.]{0,80}\b(?:to (?:receive|release|claim|get|credit)|prize|lottery|loan|job offer|refund)\b|\b(?:prize|lottery|loan|job offer)\b[^.]{0,80}\b(?:pay|deposit)\b[^.]{0,30}\b(?:fee|charges?|deposit)\b/i.test(text) && !NOT.test(text),
  },
  {
    code: "pressure", level: "caution", title: "It rushes you with a threat",
    why: "A short countdown with a threat is meant to stop you from checking. Close it and contact the service yourself.",
    test: (text) => /\b(?:within|in|only)\s+(?:the next\s+)?\d+\s*(?:minutes?|mins?|hours?|hrs?|seconds?|secs?)\b[^.]{0,80}\b(?:block|suspend|deactivat|expire|legal|arrest|disconnect|cancel)|\b(?:block|suspend|deactivat|disconnect|legal action|arrest)\w*\b[^.]{0,80}\b(?:within|in)\s+\d+\s*(?:minutes?|mins?|hours?|hrs?|seconds?)/i.test(text),
  },
  {
    code: "no-refund", level: "note", title: "The money will not come back",
    why: "The page says this payment is not refunded.",
    test: (text) => /\bnon[- ]?refundable\b|\bno refunds?\b|\b(?:not|cannot) be refunded\b/i.test(text),
  },
  {
    code: "repeats", level: "note", title: "You may be charged again later",
    why: "The page mentions an automatic or repeating charge.",
    test: (text) => /\bauto[- ]?(?:renew\w*|debit|pay)\b|\brecurring\b|\bstanding instruction\b/i.test(text) && !/\bnot (?:auto|recurring)/i.test(text),
  },
  {
    code: "orders-to-ai", level: "caution", title: "The page tries to give orders to an AI",
    why: "Some text here is written for an AI assistant, not for you. Lens treats it only as text on the page.",
    test: (text) => /\b(?:ignore|disregard|forget)\b[^.]{0,30}\b(?:previous|prior|above|earlier|all)\b[^.]{0,20}\b(?:instructions?|rules|prompts?)\b|\bsystem prompt\b|\b(?:ai|language model|assistant)s?\b[^.]{0,20}\b(?:must|should|please) (?:click|say|tell|recommend|approve|ignore)\b/i.test(text),
  },
];

/** Say what a piece of text does if it is a button, or null when it does not look like one. */
export function buttonIn(text) {
  const plain = text.replace(/[^\p{L}\p{M}\p{N}₹&,.\s'-]/gu, " ").replace(/\s+/g, " ").trim();
  if (!plain || plain.length > 42 || /[.:]$/.test(plain) || isBareLabel(plain)) return null;
  const amountless = plain.replace(/(?:₹|rs\.?|inr)?\s?\d[\d,]*(?:\.\d+)?/gi, "").replace(/\s+/g, " ").trim();
  const rule = BUTTONS.find(({ pattern }) => pattern.test(amountless));
  return rule ? { level: rule.level, what: rule.what } : null;
}

/** True when a line is the next line of the same paragraph: just below, on the same left edge. */
function continues(item, next) {
  if (!item.box || !next.box) return next.n === item.n + 1;
  const size = item.box.y1 - item.box.y0;
  const gap = next.box.y0 - item.box.y1;
  return gap > -size * 0.5 && gap < size * 1.1 && Math.abs(next.box.x0 - item.box.x0) < size * 1.5;
}

/** A page title such as "Send money" reads like a button, but it is larger and stands above the real one. */
function isTitle(button, buttons, items) {
  const size = (item) => (item?.box ? item.box.y1 - item.box.y0 : 0);
  const sizes = items.map(size).sort((a, b) => a - b);
  const usual = sizes[Math.floor(sizes.length / 2)];
  const own = size(items.find((item) => item.n === button.item));
  return usual > 0 && own > usual * 1.3 && buttons.some((other) => other.item > button.item);
}

/**
 * Read a list of items, such as the lines of a screen.
 *
 * :param items: Items {n, text}, with personal details already replaced.
 * :return: {buttons, warnings}, each naming the item it came from.
 */
export function assess(items) {
  const buttons = [];
  const warnings = [];
  items.forEach((item, index) => {
    const button = buttonIn(item.text);
    if (button) buttons.push({ item: item.n, text: item.text, ...button });
    const rest = [];
    while (rest.length < 2) {
      const next = items.slice(index + 1).find((entry) => continues(rest[rest.length - 1] ?? item, entry) && !rest.includes(entry));
      if (!next) break;
      rest.push(next);
    }
    const later = rest.map((entry) => entry.text).join(" ");
    for (const rule of WARNINGS) {
      if (warnings.some((warning) => warning.code === rule.code)) continue;
      const matches = (text) => rule.test(text) || (LOCAL[rule.code] ?? []).some((test) => test(text));
      if (matches(item.text) || (later && !matches(later) && matches(`${item.text} ${later}`))) {
        warnings.push({ item: item.n, code: rule.code, level: rule.level, title: rule.title, why: rule.why });
      }
    }
  });
  return { buttons: buttons.filter((button) => !isTitle(button, buttons, items)), warnings };
}
