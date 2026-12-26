// Does a sentence ask for something, or warn against it? "Never share your OTP" and "Never
// worry. Share your OTP" hold the same words. A "never" or "don't" here cancels only the
// verb it belongs to, and never one in another clause.

/** Clauses of a text. A new clause starts a new thought, so a "don't" does not reach into it. */
export function clausesOf(text) {
  const plain = text.replace(/,?\s*\b(?:under any circumstances?|at any time|in any case)\b\s*,?/gi, " ");
  return plain.split(/(?<=[.!?।;:\n])\s+|\s+[–—-]\s+|,\s+|\s+(?:but|so|then|just|instead|otherwise|या फिर|लेकिन|बस|ஆனால்)\s+/iu).map((clause) => clause.trim()).filter(Boolean);
}

const ENGLISH_NOT = "(?<!\\bwhy )(?:never|not|don['’]?t|do not|won['’]?t|can['’]?t|cannot|shouldn['’]?t|mustn['’]?t|doesn['’]?t|didn['’]?t|no ?one|nobody|without|needn['’]?t)";
/** Words that may stand between "never" and its verb: "will never ask you to share". */
const BETWEEN = "(?:(?:ever|be|to|you|anyone|customers?|users?|for|need|needs|needed|have|has|has to|have to|required|call|calls|contact|message|please|also|and(?= asks?)|or|should|must|will|would|under any circumstances|asks?|asked|request|requests|requested|(?:tell|told)(?=\\s+\\w+\\s+to\\s)|your|the|a|any|this|with|by|phone|email|sms)\\s+)";
/** "Do not share it except with our agent" does ask for it. */
const EXCEPT = /\b(?:except|unless|other than|only (?:with|to)|apart from|but only)\b/i;

/**
 * True when a clause asks for one of these English verbs without cancelling it.
 *
 * :param verbs: A pattern source such as "share|tell|send".
 */
export function asksInEnglish(clause, verbs) {
  // "By message" and "on WhatsApp" name a way, not an action.
  const found = [...clause.matchAll(new RegExp(`\\b(?:${verbs})\\b`, "gi"))].filter((match) => !/\b(?:by|on|via|over|through|in|a|an|the|this|any|phone or|call or|sms or|email or)\s+$/i.test(clause.slice(0, match.index)));
  if (!found.length) return false;
  if (EXCEPT.test(clause)) return true;
  let cancelled = false;
  for (const match of found) {
    const before = clause.slice(0, match.index);
    const direct = new RegExp(`\\b${ENGLISH_NOT}\\s+${BETWEEN}{0,6}$`, "i").test(before);
    // "Never share your PIN or enter it anywhere": "or" carries the "never" along.
    const carried = cancelled && /\b(?:or|nor)\s+(?:\w+\s+){0,2}$/i.test(before);
    if (!direct && !carried) return true;
    cancelled = true;
  }
  return false;
}

/** True when a clause says a thing is not needed: "You do not need a PIN to receive money". */
export function isNotNeeded(clause) {
  return new RegExp(`\\b${ENGLISH_NOT}\\s+(?:\\w+\\s+){0,2}(?:need|needs|needed|required?|requires|necessary|ask|asks|asked)\\b(?!\\s+(?:to\\s+)?(?:worry|panic|fear|hesitate|wait|delay|visit|go|pay|call|be)\\b)|\\b(?:is|are) not (?:for|used|meant)\\b|\\bno\\s+(?:upi\\s+)?(?:pin|otp)\\b`, "i").test(clause) && !EXCEPT.test(clause);
}

const TAMIL_NOT = /^[\p{Script=Tamil}\p{M}]*(?:ாத(?:ீர்|ே|ு|ீங்க)|க்?கூடாது|வேண்டாம்|மாட்ட)|^[\p{Script=Tamil}\p{M}]*\s*(?:வேண்டாம்|கூடாது|வேண்டியதில்லை|தேவையில்லை|தேவை இல்லை)/u;

/** The same for Tamil, where the "not" comes straight after the verb. */
export function asksInTamil(clause, stems) {
  return [...clause.matchAll(new RegExp(`(?:${stems})`, "gu"))].some((match) => !TAMIL_NOT.test(clause.slice(match.index + match[0].length)));
}

/** The same for Hindi, where the "not" stands beside the verb. */
export function asksInHindi(clause, stems) {
  return [...clause.matchAll(new RegExp(`(?:${stems})`, "gu"))].some((match) => {
    const before = /(?:^|\s)(?:न|ना|मत|नहीं)\s+$/u.test(clause.slice(0, match.index));
    const after = /^[\p{Script=Devanagari}\p{M}]*\s+(?:न|ना|मत|नहीं)(?:\s|$)/u.test(clause.slice(match.index + match[0].length));
    return !before && !after;
  });
}
