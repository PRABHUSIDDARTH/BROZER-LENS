// Turns a screen into dark letters on white. The reader skips light words on a coloured
// button and words boxed in by a border, and those are the words that matter most here.

/** A pixel this dark can be the fill of a button. */
const DARK = 175;
/** An area is filled when this share of it is dark. Even heavy letters cover less. */
const FILLED = 0.58;
/** A pixel darker than this can belong to a border. */
const LINE = 215;

/** Sums over any rectangle in four look-ups. */
function sumTable(width, height, value) {
  const wide = width + 1;
  const sums = new Float64Array(wide * (height + 1));
  for (let y = 0, at = 0; y < height; y += 1) {
    let row = 0;
    for (let x = 0; x < width; x += 1, at += 1) {
      row += value(at);
      sums[(y + 1) * wide + x + 1] = sums[y * wide + x + 1] + row;
    }
  }
  return (left, top, right, bottom) => sums[bottom * wide + right] - sums[top * wide + right] - sums[bottom * wide + left] + sums[top * wide + left];
}

/** Whiten the corners and edges of a filled area: the same flat colour, touching it. */
function spreadFill(grey, filled, out, width, size) {
  const queue = [];
  for (let at = 0; at < size; at += 1) if (filled[at] && out[at] > 240) queue.push(at);
  while (queue.length) {
    const from = queue.pop();
    for (const at of [from - 1, from + 1, from - width, from + width]) {
      if (at < 0 || at >= size || filled[at] || grey[at] >= DARK || Math.abs(grey[at] - grey[from]) > 8) continue;
      filled[at] = 1;
      out[at] = 255;
      queue.push(at);
    }
  }
}

/**
 * Change RGBA pixels in place.
 *
 * :param reach: Half the size of the area looked at around each pixel, about one letter.
 */
export function flatten(pixels, width, height, reach) {
  const size = width * height;
  const grey = new Uint8Array(size);
  for (let at = 0; at < size; at += 1) grey[at] = pixels[at * 4] * 0.299 + pixels[at * 4 + 1] * 0.587 + pixels[at * 4 + 2] * 0.114;
  const darkCount = sumTable(width, height, (at) => (grey[at] < DARK ? 1 : 0));
  const darkSum = sumTable(width, height, (at) => (grey[at] < DARK ? grey[at] : 0));
  const out = new Uint8Array(size);
  const filled = new Uint8Array(size);
  for (let y = 0, at = 0; y < height; y += 1) {
    const top = Math.max(0, y - reach);
    const bottom = Math.min(height, y + reach + 1);
    for (let x = 0; x < width; x += 1, at += 1) {
      const left = Math.max(0, x - reach);
      const right = Math.min(width, x + reach + 1);
      const dark = darkCount(left, top, right, bottom);
      if (dark / ((bottom - top) * (right - left)) > FILLED) {
        filled[at] = 1;
        const fill = darkSum(left, top, right, bottom) / dark;
        // How far this pixel stands out from the fill: a letter becomes dark, the fill white.
        // The power thins soft edges, which look heavier dark on white.
        out[at] = 255 * (1 - Math.min(1, Math.max(0, (grey[at] - fill) / (250 - fill))) ** 1.5);
      } else {
        out[at] = grey[at];
      }
    }
  }
  spreadFill(grey, filled, out, width, size);
  // No letter has a stroke this long, so it is a border. A joined underline can be long, a tall stroke cannot.
  const keep = Uint8Array.from(out);
  const wipe = (start, step, count, longest) => {
    let run = 0;
    for (let index = 0; index <= count; index += 1) {
      if (index < count && out[start + index * step] < LINE) { run += 1; continue; }
      if (run > longest) for (let back = 1; back <= run; back += 1) keep[start + (index - back) * step] = 255;
      run = 0;
    }
  };
  for (let y = 0; y < height; y += 1) wipe(y * width, 1, width, reach * 3.5);
  for (let x = 0; x < width; x += 1) wipe(x, width, height, reach * 2.4);
  for (let at = 0; at < size; at += 1) pixels[at * 4] = pixels[at * 4 + 1] = pixels[at * 4 + 2] = keep[at];
}
