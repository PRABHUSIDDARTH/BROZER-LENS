// Turns the words read from a picture into numbered items, and marks the personal ones.
// Plain data in and out, so it runs in tests without a browser.
import { detect, isBareLabel, isPlaceholder, visible } from "./guard/detect.js";
import { buttonIn } from "./risk.js";

const height = (box) => box.y1 - box.y0;
const join = (boxes) => ({
  x0: Math.min(...boxes.map((box) => box.x0)), y0: Math.min(...boxes.map((box) => box.y0)),
  x1: Math.max(...boxes.map((box) => box.x1)), y1: Math.max(...boxes.map((box) => box.y1)),
});
const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

/** Words the reader made out of borders and icons. */
const isNoise = (word) => /^[|[\]{}()_~=—–-]+$/.test(word.text.trim()) || !/[\p{L}\p{N}₹$€£]/u.test(word.text) && word.confidence < 80;

/**
 * Split each line where a wide gap shows two separate things, such as two buttons or a
 * label and its value, and number the pieces in reading order.
 *
 * :param lines: Lists of words, each {text, confidence, box}.
 * :return: Items {n, text, box, words}, where each word has its start and end in text.
 */
export function toItems(lines) {
  const pieces = [];
  for (const line of lines) {
    const words = line.map((word) => ({ ...word, text: visible(word.text) })).filter((word) => word.text.trim() && !isNoise(word)).sort((a, b) => a.box.x0 - b.box.x0);
    if (!words.length) continue;
    const size = median(words.map((word) => height(word.box)));
    let piece = [words[0]];
    for (const word of words.slice(1)) {
      const gap = word.box.x0 - piece[piece.length - 1].box.x1;
      if (gap > size * 1.5) {
        pieces.push(piece);
        piece = [];
      }
      piece.push(word);
    }
    pieces.push(piece);
  }
  const items = pieces.map((piece) => {
    let text = "";
    const words = piece.map((word, index) => {
      // A large "Rs." is sometimes read as "5s.", which looks like part of the amount.
      if (/^\Ss\.?$/.test(word.text.trim()) && /^\d[\d,]*(?:\.\d+)?$/.test(piece[index + 1]?.text.trim() ?? "")) word = { ...word, text: "Rs." };
      const start = text ? text.length + 1 : 0;
      text += (text ? " " : "") + word.text.trim();
      return { ...word, start, end: text.length };
    });
    return { text, box: join(piece.map((word) => word.box)), words };
  });
  const rows = [];
  for (const item of items.sort((a, b) => a.box.y0 - b.box.y0)) {
    const middle = (item.box.y0 + item.box.y1) / 2;
    const row = rows.find((candidate) => middle > candidate.y0 && middle < candidate.y1);
    if (row) row.items.push(item);
    else rows.push({ y0: item.box.y0, y1: item.box.y1, items: [item] });
  }
  return rows.flatMap((row) => row.items.sort((a, b) => a.box.x0 - b.box.x0)).map((item, index) => ({ n: index + 1, ...item }));
}

/** What a value of each kind has to contain before a label alone can claim it. */
const LOOKS_LIKE = {
  NAME: /^[\p{Lu}\p{Script=Tamil}\p{Script=Devanagari}][\p{L}\p{M}.'’ -]*$/u,
  EMAIL: /@|\S\.(?:com|in|org|net|edu)\b/i,
  SECRET: /\S/,
  ADDRESS: /[\d,]/,
};

/**
 * The boxes a form label may point at: right beside it, or just below it. Forms use both,
 * so when both look right, both are hidden.
 */
function valuesOf(label, kind, items) {
  const size = height(label.box);
  const beside = items.filter((item) => item !== label && item.box.x0 >= label.box.x1
    && Math.abs((item.box.y0 + item.box.y1) - (label.box.y0 + label.box.y1)) / 2 < size * 0.9)
    .sort((a, b) => a.box.x0 - b.box.x0)[0];
  const below = items.filter((item) => item !== label && item.box.y0 >= label.box.y1 - size * 0.3
    && item.box.y0 - label.box.y1 < size * 3
    && item.box.x0 < label.box.x1 && item.box.x0 > label.box.x0 - size * 2)
    .sort((a, b) => a.box.y0 - b.box.y0)[0];
  const shape = LOOKS_LIKE[kind] ?? /\d/;
  // "Grant" or "Sign" can start a name, so only plain action buttons are ruled out.
  const isAction = (text) => ["final", "safe"].includes(buttonIn(text)?.level);
  const possible = [beside, below].filter((item) => item && !isBareLabel(item.text) && !isPlaceholder(item.text) && !isAction(item.text));
  // A sentence under an empty name box is not a name.
  const clear = possible.filter((item) => shape.test(item.text) && (kind !== "NAME" || item.text.split(" ").length <= 5));
  if (clear.length || !(kind in LOOKS_LIKE)) return clear;
  // Nothing beside or below looks right, so the value may have been read badly. Hide any
  // short text there rather than let half a name through.
  return possible.filter((item) => /[\p{L}\p{N}]/u.test(item.text) && item.text.split(" ").length <= 5);
}

/** An amount of money is what the visitor most needs to know, and it names nobody. */
const isAmount = (text) => /^\D{0,3}\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?\D{0,2}$/.test(text);

/**
 * Mark every personal detail in the items.
 *
 * :return: Marks {id, n, start, end, kind, value}. start and end count into the item's text.
 */
export function markDetails(items) {
  const marks = [];
  const add = (item, start, end, kind, value = item.text.slice(start, end)) => {
    if (marks.some((mark) => mark.n === item.n && start < mark.end && end > mark.start)) return;
    marks.push({ id: `${item.n}:${start}`, n: item.n, start, end, kind, value });
  };
  // Labels first: a value beside its label is hidden whole, whatever it looks like.
  for (const item of items) {
    const kind = isBareLabel(item.text);
    if (!kind) continue;
    for (const value of valuesOf(item, kind, items)) add(value, 0, value.text.length, kind);
  }
  for (const item of items) {
    for (const span of detect(item.text)) add(item, span.start, span.end, span.kind, span.value);
  }
  // Text that was hard to read may hide a number the rules would have caught.
  for (const item of items) {
    for (const word of item.words) {
      if (word.confidence < 50 && (word.text.match(/\d/g) || []).length >= 4 && !isAmount(word.text)) add(item, word.start, word.end, "UNCLEAR");
    }
  }
  return marks.sort((a, b) => a.n - b.n || a.start - b.start);
}

/** The words a mark covers, as one box per mark, with a small margin. */
export function boxOf(mark, items) {
  const item = items[mark.n - 1];
  const words = item.words.filter((word) => word.start < mark.end && word.end > mark.start);
  const box = join(words.map((word) => word.box));
  const margin = Math.max(3, height(box) * 0.18);
  return { x0: box.x0 - margin, y0: box.y0 - margin, x1: box.x1 + margin, y1: box.y1 + margin };
}

/** Marks for the words under a rectangle the visitor drew. */
export function marksUnder(rectangle, items, marks) {
  const added = [];
  for (const item of items) {
    let run = null;
    const close = () => {
      if (run && !marks.some((mark) => mark.n === item.n && run.start < mark.end && run.end > mark.start)) {
        added.push({ id: `${item.n}:${run.start}`, n: item.n, start: run.start, end: run.end, kind: "MANUAL", value: item.text.slice(run.start, run.end) });
      }
      run = null;
    };
    for (const word of item.words) {
      const across = Math.min(word.box.x1, rectangle.x1) - Math.max(word.box.x0, rectangle.x0);
      const down = Math.min(word.box.y1, rectangle.y1) - Math.max(word.box.y0, rectangle.y0);
      const taken = marks.some((mark) => mark.n === item.n && word.start < mark.end && word.end > mark.start);
      if (!taken && across > 0 && down > height(word.box) * 0.35) run = { start: run?.start ?? word.start, end: word.end };
      else close();
    }
    close();
  }
  return added;
}
