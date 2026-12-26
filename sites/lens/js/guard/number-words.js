// Finds a number that is spelled out, such as "nine eight seven six five" or
// "double four", in English, Tamil and Hindi, also when typed in English letters.
const DIGIT_WORDS = {
  0: "zero oh nought பூஜ்யம் பூஜ்ஜியம் சுழியம் शून्य zero jeero poojyam shunya",
  1: "one ஒன்று ஒண்ணு एक onnu ondru ek",
  2: "two இரண்டு ரெண்டு दो rendu irandu do",
  3: "three மூன்று மூணு तीन moonu moondru teen",
  4: "four நான்கு நாலு चार naalu nalu naangu char chaar",
  5: "five ஐந்து அஞ்சு पांच पाँच anju ainthu aindhu paanch panch",
  6: "six ஆறு छह छः छे aaru aru chhe chhah che",
  7: "seven ஏழு सात ezhu elu saat sat",
  8: "eight எட்டு आठ ettu aath aat",
  9: "nine ஒன்பது नौ onbathu ombodhu ombathu nau",
};
const VALUE = new Map(Object.entries(DIGIT_WORDS).flatMap(([digit, words]) => words.split(" ").map((word) => [word, digit])));
const TIMES = new Map([["double", 2], ["triple", 3], ["டபுள்", 2], ["डबल", 2]]);

/**
 * Runs of digit words, read as digits.
 *
 * :return: Runs {start, end, digits} with at least four digits, two of them in words.
 */
export function spelledNumbers(text) {
  const runs = [];
  let run = null;
  let times = 1;
  const close = () => {
    if (run && run.digits.length >= 4 && run.words >= 2) runs.push({ start: run.start, end: run.end, digits: run.digits });
    run = null;
    times = 1;
  };
  for (const match of text.matchAll(/[\p{L}\p{M}]+|\d+|[^\p{L}\p{M}\d]+/gu)) {
    const [token] = match;
    const word = token.toLowerCase();
    if (/^[^\p{L}\p{M}\d]/u.test(token)) {
      if (token.length > 3 || /[.!?]\s/.test(token)) close();
      continue;
    }
    const start = run?.start ?? match.index;
    if (TIMES.has(word)) {
      times = TIMES.get(word);
      run ??= { start, end: match.index + token.length, digits: "", words: 0 };
      continue;
    }
    const digit = VALUE.get(word);
    if (digit === undefined && !(run && /^\d{1,5}$/.test(token))) { close(); continue; }
    run ??= { start, end: 0, digits: "", words: 0 };
    run.digits += (digit ?? token).repeat(times);
    run.words += digit === undefined ? 0 : 1;
    run.end = match.index + token.length;
    times = 1;
  }
  close();
  return runs;
}
