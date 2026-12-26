// The two reads that say only what the public page says. The page and the bridge both
// register them.
import { FeeDesk } from "./fee-desk.js";

export class SharedReads {
  static definitions(extra = {}) {
    return [
      {
        name: "get_fee_rules",
        description: "Read the college's official exam fee rules: today's date and status, last dates, late fine, fee per paper, the steps in order, which button cannot be undone, refunds, safety and contact. Changes nothing.",
        effect: "read",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
        execute: () => FeeDesk.rules(),
        ...extra,
      },
      {
        name: "quote_exam_fee",
        description: "Work out the official exam fee for a number of papers on a payment date. Returns each part and the total, or ok false with the reason. Changes nothing.",
        effect: "read",
        inputSchema: { type: "object", additionalProperties: false, required: ["theoryPapers", "practicalPapers"], properties: {
          theoryPapers: { type: "integer", minimum: 0, maximum: 50, description: "How many theory papers." },
          practicalPapers: { type: "integer", minimum: 0, maximum: 50, description: "How many practical papers." },
          payDate: { type: "string", format: "date", description: "Payment date as YYYY-MM-DD. Leave out for today." } } },
        execute: (args) => FeeDesk.quote(args),
        ...extra,
      },
    ];
  }
}
