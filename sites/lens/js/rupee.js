// The reader's models do not know the ₹ sign and sometimes read it as a digit, which turns
// ₹1,650 into 31,650. This looks at the shape itself: ₹ has two bars across its full width
// in its upper part, and no digit has.

const INK = 128;
const FULL = 0.72;

/**
 * True when the dark shape inside a box is a rupee sign.
 *
 * :param ink: Function(x, y) giving 0 for dark to 255 for white.
 * :param box: {x0, y0, x1, y1} around one character.
 */
export function isRupee(ink, box) { return rupeeEnd(ink, box) !== null; }

/** The column where a rupee sign at the start of the box ends, or null when there is none. */
function rupeeEnd(ink, box) {
  // The box may reach into the next character, so stop at the first empty column.
  let [x0, x1, y0, y1] = [-1, box.x1, Infinity, -1];
  for (let x = box.x0; x < box.x1; x += 1) {
    let seen = false;
    for (let y = box.y0; y < box.y1; y += 1) {
      if (ink(x, y) < INK) { seen = true; y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    }
    if (seen && x0 < 0) x0 = x;
    if (!seen && x0 >= 0) { x1 = x; break; }
  }
  const width = x1 - x0;
  const height = y1 - y0;
  if (width < 5 || height < 8 || width / height > 1.1 || width / height < 0.35) return null;
  const bars = [];
  let bar = null;
  for (let y = y0; y < y0 + height * 0.42; y += 1) {
    let dark = 0;
    for (let x = x0; x < x1; x += 1) if (ink(x, y) < INK) dark += 1;
    if (dark / width >= FULL) {
      if (!bar) bars.push(bar = { from: y, to: y });
      bar.to = y;
    } else {
      bar = null;
    }
  }
  if (bars.length !== 2) return null;
  const [first, second] = bars.map(({ from, to }) => ({ middle: ((from + to) / 2 - y0) / height, size: (to - from + 1) / height }));
  const right = first.middle < 0.16 && second.middle > 0.18 && second.middle < 0.36 && first.size < 0.2 && second.size < 0.2;
  return right ? x1 : null;
}

/** The word's text with a misread ₹ put right. */
export function fixRupee(word, ink) {
  const symbols = word.symbols ?? [];
  const first = symbols[0];
  if (!first || !/^\S{1,3}\d/.test(word.text) && !/^\S\s?\d/.test(word.text)) return word.text;
  const end = rupeeEnd(ink, first.bbox);
  if (end === null) return word.text;
  const rest = symbols.slice(1).map((symbol) => symbol.text).join("");
  // Sometimes the sign and the first digit were read as one character. The digit then has
  // to stay: it is the ink after the sign that no later character accounts for.
  const next = nextInk(ink, first.bbox, end);
  const claimed = next && symbols[1] && Math.min(next.x1, symbols[1].bbox.x1) - Math.max(next.x0, symbols[1].bbox.x0) > (next.x1 - next.x0) * 0.4;
  return next && !claimed && /\d/.test(first.text) ? `₹${first.text}${rest}` : `₹${rest}`;
}

/** The next separate shape in the box after a column, or null when only a sliver is left. */
function nextInk(ink, box, from) {
  let [x0, x1] = [-1, box.x1];
  for (let x = from; x < box.x1; x += 1) {
    let seen = false;
    for (let y = box.y0; y < box.y1 && !seen; y += 1) seen = ink(x, y) < INK;
    if (seen && x0 < 0) x0 = x;
    if (!seen && x0 >= 0) { x1 = x; break; }
  }
  return x0 >= 0 && x1 - x0 >= (box.y1 - box.y0) * 0.12 ? { x0, x1 } : null;
}
