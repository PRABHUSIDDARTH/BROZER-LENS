// Compares a fee screen with the official figures of the college's own site.

/** The number of papers on a fee screen, such as "4 theory, 1 practical", or null. */
export function papersIn(items) {
  const text = items.map((item) => item.text).join("\n");
  const count = (word) => {
    const match = new RegExp(`(?<!\\d)(\\d)\\s*${word}|${word}(?:\\s*papers?)?\\s*[:=-]?\\s*(\\d)(?!\\d)`, "i").exec(text);
    return match ? Number(match[1] ?? match[2]) : null;
  };
  const papers = { theoryPapers: count("theory"), practicalPapers: count("practical") };
  return papers.theoryPapers === null && papers.practicalPapers === null ? null : { theoryPapers: papers.theoryPapers ?? 0, practicalPapers: papers.practicalPapers ?? 0 };
}

/**
 * Compare a fee screen with what the college's own site says.
 *
 * :param brief: What briefOf found on the screen.
 * :param rules: The result of get_fee_rules.
 * :param quote: The result of quote_exam_fee, or null.
 * :return: {verdict: "same" | "different" | "cannot-compare", rows}
 */
export function compareFee(brief, rules, quote) {
  const rows = [];
  const official = quote?.ok ? quote.total : null;
  rows.push({ code: "row.amount", screen: brief.amount?.text ?? null, official, same: official && brief.amount ? brief.amount.rupees === quote.totalRupees : null });
  rows.push({ code: "row.date", screenDate: brief.deadline?.date ?? null, officialDate: rules.lastDate.date, same: brief.deadline ? brief.deadline.date === rules.lastDate.date : null });
  const checked = rows.filter((row) => row.same !== null);
  return { rows, verdict: checked.some((row) => !row.same) ? "different" : checked.length ? "same" : "cannot-compare" };
}
