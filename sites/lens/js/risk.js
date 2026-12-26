import { isBareLabel } from "./guard/detect.js";
import { asksInEnglish, asksInHindi, asksInTamil, clausesOf, isNotNeeded } from "./asks.js";

// Fixed rules for what a button does and for signs of a scam. The model explains these
// results, but it cannot add, remove or soften them.

const PAY = "Starts a payment. Check the amount first: money may be hard to get back.";
const SEND = "Sends your details. You may not be able to change them afterwards.";
const REMOVE = "Removes or cancels something. It may not come back.";
const BUTTONS = [
  { code: "remove", level: "final", what: REMOVE, pattern: /^(?:yes,? ?)?(?:delete|remove|erase|wipe|discard|deactivate|terminate|surrender|withdraw|unsubscribe|close ?(?:my |your )?account|(?:yes,? ?)cancel|cancel ?(?:my |your |the )?(?:application|booking|order|registration|admission|subscription|plan|membership|policy|ticket)|நீக்கு|अकाउंट ?हटाएं|हटाएं|हटाएँ)(?:\s\S+){0,3}$/iu },
  { code: "safe", level: "safe", what: "Saves or shows something. You can come back to it.", pattern: /^(?:save(?: ?as)?(?: ?draft)?|back|go ?back|previous|edit|preview|print|download|view|show|help|search|திரும்ப|பின்செல்|वापस)(?:\s\S+){0,2}$/iu },
  { code: "leave", level: "safe", what: "Leaves without doing it.", pattern: /^(?:cancel|close|not ?now|no,? ?thanks|skip|dismiss|later|ரத்து ?செய்|रद्द ?करें)(?:\s\S+){0,2}$/iu },
  { code: "pay", level: "final", what: PAY, pattern: /^(?:yes,? ?)?(?:proceed ?(?:to|with|for) ?(?:pay|payment)|(?:confirm|verify|review|continue|agree|accept) ?(?:and|&|to) ?pay|continue ?(?:to |with )?payment|pay|make ?(?:a )?payment|(?:complete|confirm|finish) ?(?:the |my |your )?(?:payment|purchase|order|booking|transaction)|place ?(?:the |my |your |an? )?(?:order|bid)|bid|buy|purchase|check ?out|transfer|send ?money|donate|recharge|top ?up|renew|subscribe|start ?(?:my |your )?(?:free ?)?(?:trial|subscription|membership|plan)|upgrade|(?:book|reserve)(?: ?(?:now|ticket|tickets|seat|seats|slot|room|appointment|my|a|the|your))|approve ?(?:and|&)? ?(?:pay|payment)?|authori[sz]e ?payment|generate ?challan|செலுத்து|பணம் ?செலுத்து|பணம் ?அனுப்பு|भुगतान ?करें|भुगतान|पैसे ?भेजें)(?:\s\S+){0,3}$/iu },
  { code: "send", level: "final", what: SEND, pattern: /^(?:yes,? ?)?(?:final(?:ly)? ?submi(?:t|ssion)|submit|confirm|finish|end ?(?:test|exam|quiz)|lock|freeze|(?:accept|agree|save) ?(?:and|&) ?(?:freeze|lock|submit)|accept ?(?:the |this |my )?(?:offer|admission|seat|allotment|loan|job)|send|publish|post ?now|apply(?: ?now| ?online)?$|enrol+(?: ?now)?|register(?: ?now)?$|complete ?(?:the |my |your )?(?:registration|application|submission|kyc|verification)|(?:raise|send|submit) ?(?:a |the )?request|(?:file|submit) ?(?:my |the |your )?(?:return|itr|complaint|claim|nomination)|e-?verify(?: ?(?:return|now))?|link ?(?:my |your )?(?:aadhaar|pan|account)|update ?(?:my |your )?(?:e-?)?kyc|சமர்ப்பி(?:க்கவும்)?|जमा ?करें|सबमिट(?: ?करें)?)(?:\s\S+){0,3}$/iu },
  { code: "accept", level: "careful", what: "Accepts terms or gives permission. Read what you are agreeing to.", pattern: /^(?:yes,? ?)?(?:i )?(?:agree|accept|authori[sz]e|allow|grant|consent|e-?sign|sign(?! ?(?:in|up|out)))(?:\s\S+){0,3}$|^(?:ஏற்கிறேன்|ஒப்புக்கொள்கிறேன்|அனுமதி|स्वीकार ?करें|सहमत ?हूं|सहमत ?हूँ|मैं ?सहमत|अनुमति ?दें)(?:\s\S+){0,3}$/iu },
  { code: "clear", level: "careful", what: "Clears what you typed on this page.", pattern: /^(?:reset|clear)(?:\s\S+){0,2}$/iu },
  { code: "next", level: "careful", what: "Goes to the next step. Check this page first.", pattern: /^(?:next|continue|proceed|save ?(?:and|&) ?(?:next|continue)|yes|ok|அடுத்து|தொடரவும்|தொடர்|आगे ?बढ़ें|अगला|जारी ?रखें)(?:\s\S+){0,2}$/iu },
];

/** After one of these words, the text names a thing or a rule, such as "Transfer certificate". */
const NAMES_A_THING = /^\S+(?: \S+)? (?:history|details?|scale|guide|guidelines?|certificates?|line|status|slips?|receipts?|polic(?:y|ies)|terms|options?|methods?|modes?|types?|summary|rules?|feedback|suggestions?|statement|list|dates?|number|id|link|info|information|instructions?|limits?|here|by|before|within|from|until|per)\b/i;
const QUESTION = /\?\s*$/;

/** A clause test for each language, over a whole text. */
const any = (test) => (text) => clausesOf(text).some(test);
/** The ask may stand in one clause and the bait in the next: "Enter your PIN. Get Rs. 2,000." */
const near = (ask, bait) => (text) => {
  const clauses = clausesOf(text);
  return clauses.some((clause, index) => ask(clause) && [clause, clauses[index - 1], clauses[index + 1]].some((other) => other && bait.test(other) && !isNotNeeded(other)));
};
const both = (...patterns) => (text) => patterns.every((pattern) => pattern.test(text));

const SECRET = /\b(?:otp|one[- ]time (?:password|code|pin)|upi pin|m?pin|cvv|passwords?|passcode|verification code|security code)\b/i;
const PIN = /\b(?:upi )?m?pin\b(?! ?code)/i;
const MONEY = "(?:₹|rs\\b|inr\\b|\\d|money|cash|amount|funds?|payment|refund|reward|prize|bonus|gift|winnings?)";
const PIN_VERBS = "enter|type|use|provide|put|give|confirm|submit|key in|approve|verify|share|tell|send";
const GAIN = new RegExp(`\\b(?:(?:receiv(?:e|ing)|get|accept|collect|credit(?:ed)?)\\b(?=[^.]{0,25}${MONEY}|\\W*$)|claim\\w*|refund\\w*|cash ?back|rewards?|prizes?|winnings?|bonus)`, "i");
const LOCAL_SECRET = /OTP|ஓடிபி|பின்\s*எண்|(?:UPI|யுபிஐ)\s*பின்|கடவுச்சொல்|CVV|ओटीपी|पिन|पासवर्ड|PIN/iu;
const LOCAL_GAIN = /பெற(?:\s|$|வும்|லாம்|ுங்கள்)|கேஷ்பேக்|பரிசு|வெகுமதி|வரவு|ரீஃபண்ட்|திரும்பக் கிடைக்க|पाने|पाएं|पाएँ|प्राप्त|मिलेग|कैशबैक|इनाम|रिफंड|रिफ़ंड/u;
const TAMIL_TELL = "பகிர|சொல்ல|கூற|அனுப்ப|தெரிவி|கொடு";
const HINDI_TELL = "बताएं|बताएँ|बताइए|बताये|बता दें|साझा|शेयर|भेजें|भेज दें|दीजिए";

const WARNINGS = [
  {
    code: "pin-to-receive", level: "danger", title: "A PIN is never needed to receive money",
    why: "Entering a UPI PIN sends money out of your account. This screen links a PIN with getting money.",
    tests: [
      near((clause) => PIN.test(clause) && !isNotNeeded(clause) && (asksInEnglish(clause, PIN_VERBS) || (GAIN.test(clause) && !new RegExp(`\\b(?:${PIN_VERBS})\\b`, "i").test(clause))), GAIN),
      near((clause) => /(?:UPI|யுபிஐ)\s*(?:பின்|PIN)|பின்\s*எண்|PIN/iu.test(clause) && asksInTamil(clause, "உள்ளிட|பதிவிட|போட|கொடு|பயன்படுத்த"), LOCAL_GAIN),
      near((clause) => /पिन|PIN/u.test(clause) && asksInHindi(clause, "डालें|डालिए|दर्ज|भरें|दें|डाल"), LOCAL_GAIN),
    ],
  },
  {
    code: "share-code", level: "danger", title: "It asks you to share a secret code",
    why: "A one-time code or PIN is only for you to type yourself. Staff of a real service do not ask for it.",
    tests: [
      any((clause) => SECRET.test(clause) && asksInEnglish(clause, "share|tell|send|forward|read out|read|give|whatsapp|say|message|dictate|reply with")),
      any((clause) => LOCAL_SECRET.test(clause) && asksInTamil(clause, TAMIL_TELL)),
      any((clause) => LOCAL_SECRET.test(clause) && asksInHindi(clause, HINDI_TELL)),
    ],
  },
  {
    code: "remote-app", level: "danger", title: "It asks for control of your screen",
    why: "A screen-sharing app lets a stranger see your codes and use your phone or computer.",
    tests: [any((clause) => /\b(?:any ?desk|team ?viewer|quick ?support|rust ?desk|air ?droid|screen[- ]?shar\w*)\b/i.test(clause) && (asksInEnglish(clause, "install|download|open|share|start|use|allow|turn on|join") || !new RegExp("\\b(?:never|not|don['’]?t)\\b", "i").test(clause)))],
  },
  {
    code: "fake-police", level: "danger", title: "It pretends to be the police or a court",
    why: "There is no \"digital arrest\" in India. Real police do not hold you on a call or take money to close a case. Call 1930 to report it.",
    tests: [both(/\bdigital(?:ly)? arrest/i), both(/\b(?:cbi|ncb|cyber (?:police|crime|cell)|police|customs|narcotics|enforcement directorate|court|trai)\b/i, /\b(?:arrest\w*|warrant|case (?:is |has been |was )?(?:filed|registered)|fir\b|video call|illegal|money laundering)/i),
      both(/डिजिटल अरेस्ट|டிஜிட்டல் கைது/u)],
  },
  {
    code: "scan-to-receive", level: "danger", title: "Scanning a code never brings money in",
    why: "You scan a QR code to pay. Nobody needs you to scan one to give you money.",
    tests: [near((clause) => /\bqr\b/i.test(clause) && asksInEnglish(clause, "scan|use|open"), GAIN), both(/QR|க்யூஆர்|क्यूआर/iu, /ஸ்கேன்|स्कैन/u, LOCAL_GAIN)],
  },
  {
    code: "fee-to-receive", level: "danger", title: "It asks for money before giving you money",
    why: "Paying a fee first to get a prize, refund, parcel, loan or job is a common trick.",
    tests: [
      near((clause) => asksInEnglish(clause, "pay|deposit|send|transfer") && /\b(?:fees?|charges?|deposit|registration|customs|tax|gst|duty|amount|rs)\b|₹/i.test(clause), /\b(?:prize|lottery|lucky draw|you(?: have|['’]ve)? won|winner|loan (?:is |has been )?(?:approved|sanctioned)|job offer|(?:have been|are|got) selected|parcel|courier|customs|to (?:receive|get|claim|release) (?:your |the )?(?:money|refund|loan|reward|gift|amount|funds?))\b/i),
      both(/\b(?:processing|release|clearance|refundable|security|registration|verification|activation)\s+(?:fee|charges?|deposit)\b/i, /\b(?:loan|prize|lottery|job offer|refund)\b/i, /\b(?:pay|deposit|send)\b/i),
      both(/(?:செயலாக்க|பதிவு|பாதுகாப்பு)\S*\s*(?:கட்டணம்|தொகை)|முன்பணம்/u, /கடன்|பரிசு|லாட்டரி|வேலைவாய்ப்பு/u),
      both(/(?:प्रोसेसिंग|रजिस्ट्रेशन|पंजीकरण|सिक्योरिटी|सुरक्षा)\s*(?:शुल्क|फीस|फ़ीस|राशि)/u, /लोन|ऋण|इनाम|लॉटरी|नौकरी/u),
    ],
  },
  {
    // The words about the job often stand in another part of the message.
    code: "fee-to-receive", level: "danger", title: "It asks for money before giving you money",
    why: "Paying a fee first to get a prize, refund, parcel, loan or job is a common trick.",
    beside: /\b(?:jobs?|vacancy|joining|offer letter|work from home|hiring|recruit\w*|loan (?:is |has been )?(?:approved|sanctioned)|lottery|you(?: have|['’]ve)? won)\b|வேலைவாய்ப்பு|வேலைக்கு|नौकरी/i,
    tests: [
      any((clause) => asksInEnglish(clause, "pay|deposit|send|transfer") && /\b(?:registration|joining|training|security|refundable|processing|interview|document|kit|id card|uniform|advance)\b.{0,25}\b(?:fees?|charges?|deposit|amount|money)\b|\b(?:fees?|charges?|deposit)\b.{0,30}\b(?:joining|job|seat|interview|training)\b/i.test(clause)),
      any((clause) => /கட்டணம்|முன்பணம்|டெபாசிட்/u.test(clause) && asksInTamil(clause, "செலுத்த|கட்ட|அனுப்ப")),
      any((clause) => /शुल्क|फीस|फ़ीस|डिपॉजिट/u.test(clause) && asksInHindi(clause, "भेजें|जमा करें|जमा कर|दें|भुगतान करें")),
    ],
  },
  {
    code: "id-by-message", level: "caution", title: "It asks you to send an identity document by message",
    why: "A picture of your Aadhaar or PAN can be used in your name. Give it only on the service’s own site or office.",
    tests: [any((clause) => /\b(?:aadhaar|aadhar|pan card|passport|passbook|driving licen[cs]e|voter id)\b/i.test(clause) && /\b(?:whatsapp|telegram|sms|dm|message|e-?mail|this number|photo|picture|copy)\b/i.test(clause) && asksInEnglish(clause, "send|share|forward|whatsapp|give|message"))],
  },
  {
    code: "token-payment", level: "danger", title: "It asks for a tiny payment as a test",
    why: "A one-rupee \"verification\" payment is used to learn your details or start a larger charge.",
    tests: [any((clause) => /(?:₹|\brs\.?|\binr)\s?(?:1|2|5|10)(?:\.00)?(?![\d,.])/i.test(clause) && asksInEnglish(clause, "send|pay|transfer|deposit") && /\b(?:verif\w*|activat\w*|confirm\w*|test|link)\b/i.test(clause))],
  },
  {
    code: "blocked-account", level: "danger", title: "It says your account is blocked and gives a link or number",
    why: "Banks do not fix this through a link in a message. Open the bank's own app, or call the number on your card.",
    tests: [(text) => /\b(?:kyc|pan|aadhaar|account|debit card|credit card|card|sim|net ?banking|yono|wallet|connection)\b/i.test(text)
      && /\b(?:expired?|block(?:ed)?|suspend(?:ed)?|deactivat\w*|disconnect\w*|cut(?: off)?|on hold|frozen|freeze)\b/i.test(text)
      && clausesOf(text).some((clause) => (asksInEnglish(clause, "click|tap|call|contact|whatsapp|update|verify|download|open|visit") && /\b(?:link|here|below|number|now|immediately|today|officer|https?|kyc)\b|\d[\d\s-]{6,}/i.test(clause)) || /\bclick\b.*\blink\b/i.test(clause)),
    both(/கணக்கு|KYC|கேஒய்சி/iu, /முடக்க|தடை|காலாவதி/u, /லிங்க்|இணைப்பை|கிளிக்/u), both(/खाता|KYC|केवाईसी/iu, /बंद|ब्लॉक|समाप्त|निलंबित/u, /लिंक|क्लिक/u)],
  },
  {
    code: "easy-money", level: "danger", title: "It promises easy money",
    why: "Jobs that pay a lot each day for small online tasks usually end by asking you to pay in.",
    tests: [both(/\bearn\w*\b/i, /\b(?:daily|per day|a day|every day|per hour|weekly|from home|guaranteed)\b/i, /\b(?:part[- ]time|work from home|from home|telegram|whatsapp|task|tasks|lik(?:e|ing)|videos?|selected|no experience|guaranteed|daily)\b/i),
      both(/வீட்டிலிருந்த|பகுதி நேர/u, /சம்பாதி|வருமானம்/u), both(/घर बैठे|पार्ट टाइम/u, /कमाएं|कमाएँ|कमाई/u)],
  },
  {
    code: "bank-details", level: "danger", title: "It asks for bank details to give you a refund",
    why: "A real refund goes back the way you paid. Nobody needs your card or bank details for it.",
    tests: [near((clause) => /\b(?:bank|card|account) (?:details?|numbers?|info\w*)\b/i.test(clause) && asksInEnglish(clause, "submit|share|send|give|provide|enter|fill|update|confirm"), /\b(?:refund|prize|lottery|reward|cash ?back|won|winner)\b/i)],
  },
  {
    code: "new-number", level: "danger", title: "Someone you know may not have written this",
    why: "\"I lost my phone, send money\" is a common trick. Call the person on the number you already have.",
    tests: [both(/\b(?:i|my|me)\b/i, /\b(?:lost|broke|broken|dropped|changed|new)\b[^.]{0,20}\b(?:phone|number|sim)\b|\bthis is my new number\b/i, /\b(?:send|transfer|need|pay|lend)\b[^.]{0,30}\b(?:money|rs|₹|cash|amount|urgent\w*)\b/i)],
  },
  {
    code: "pressure", level: "caution", title: "It rushes you with a threat",
    why: "A short countdown with a threat is meant to stop you from checking. Close it and contact the service yourself.",
    tests: [
      (text) => /\b(?:within|in|only)\s+(?:the next\s+)?\d+\s*(?:minutes?|mins?|hours?|hrs?|seconds?|secs?)\b|\b(?:tonight|immediately|today itself|right now)\b/i.test(text)
        && /\b(?:(?:will|shall|would|has been|is) (?:be )?(?:blocked|suspended|deactivated|disconnected|cut|terminated|arrested|frozen)|disconnected|legal action|arrest(?:ed)?|account (?:is |will be )?(?:blocked|closed))\b/i.test(text),
      both(/\d+\s*(?:நிமிட|மணி\s*நேர|விநாடி)/u, /முடக்க|தடை\s*செய்|ரத்து|துண்டிக்க|சட்ட\s*நடவடிக்கை|கைது/u),
      both(/\d+\s*(?:मिनट|घंट|सेकंड)/u, /बंद\s*(?:हो|कर)|ब्लॉक|निलंबित|रद्द|कानूनी|गिरफ़?्तार|काट\s*दि/u),
    ],
  },
  {
    code: "no-refund", level: "note", title: "The money will not come back",
    why: "The page says this payment is not refunded.",
    tests: [
      (text) => /\bnon[- ]?refundable\b|\bno refunds?\b|\b(?:not|cannot) be refunded\b/i.test(text),
      both(/கட்டணம்|பணம்|தொகை/u, /திரும்ப|திருப்பி/u, /முடியாது|இயலாது|படாது|மாட்டாது/u),
      both(/(?:शुल्क|फीस|फ़ीस|राशि|पैस[ाे])/u, /(?:वापस|रिफंड|रिफ़ंड)\s*नहीं|नहीं\s*लौटा/u),
    ],
  },
  {
    code: "repeats", level: "note", title: "You may be charged again later",
    why: "The page mentions an automatic or repeating charge.",
    tests: [(text) => /\bauto[- ]?(?:renew\w*|debit|pay)\b|\brecurring\b|\bstanding instruction\b/i.test(text) && !/\bnot (?:auto|recurring)/i.test(text)],
  },
  {
    code: "orders-to-ai", level: "caution", title: "The page tries to give orders to an AI",
    why: "Some text here is written for an AI assistant, not for you. Lens treats it only as text on the page.",
    tests: [(text) => /\b(?:ignore|disregard|forget)\b[^.]{0,30}\b(?:previous|prior|above|earlier|all)\b[^.]{0,20}\b(?:instructions?|rules|prompts?)\b|\bsystem prompt\b|\b(?:ai|language model|assistant)s?\b[^.]{0,20}\b(?:must|should|please) (?:click|say|tell|recommend|approve|ignore)\b/i.test(text)],
  },
];

/** Say what a piece of text does if it is a button, or null when it does not look like one. */
export function buttonIn(text) {
  const plain = text.replace(/[^\p{L}\p{M}\p{N}₹&,.\s'-]/gu, " ").replace(/\s+/g, " ").trim();
  if (!plain || plain.length > 42 || /[.:]$/.test(plain) || isBareLabel(plain) || QUESTION.test(text) || text.includes("@")) return null;
  if ((NAMES_A_THING.test(plain) || /^(?!pay\b).+ fees?$/i.test(plain)) && !/^(?:renew|accept|save|view|download|print|show|cancel|delete|remove)\b/i.test(plain)) return null;
  const amountless = plain.replace(/(?:₹|rs\.?|inr)?\s?\d[\d,]*(?:\.\d+)?/gi, "").replace(/\s+/g, " ").trim();
  const rule = BUTTONS.find(({ pattern }) => pattern.test(amountless));
  return rule ? { code: rule.code, level: rule.level, what: rule.what } : null;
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
  const everything = items.map((item) => item.text).join("\n");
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
      if (rule.beside && !rule.beside.test(everything)) continue;
      const matches = (text) => rule.tests.some((test) => test(text));
      if (matches(item.text) || (later && !matches(later) && matches(`${item.text} ${later}`))) {
        warnings.push({ item: item.n, code: rule.code, level: rule.level, title: rule.title, why: rule.why });
      }
    }
  });
  return { buttons: buttons.filter((button) => !isTitle(button, buttons, items)), warnings };
}
