// The portal's operations, as actions its assistant can call.
import { portal } from "./js/portal-page.js";
import { SharedReads } from "./js/shared-reads.js";

const none = { type: "object", properties: {}, additionalProperties: false };

export function registerActions(actions) {
  actions.register({
    name: "get_fee_form",
    description: "Read the fee form on this page: papers chosen, total, version, which personal boxes are filled (never what is in them), and the receipt. Call it before fill_papers or pay_exam_fee, in the same turn.",
    effect: "read", inputSchema: none,
    execute: () => portal.getState(),
  });
  for (const read of SharedReads.definitions()) actions.register(read);
  actions.register({
    name: "fill_papers",
    description: "Set the number of theory and practical papers in the form, when the visitor asks. Returns the new total and version. Does not pay.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["theoryPapers", "practicalPapers"], properties: {
      theoryPapers: { type: "integer", minimum: 0, maximum: 50, description: "How many theory papers." },
      practicalPapers: { type: "integer", minimum: 0, maximum: 50, description: "How many practical papers." } } },
    execute: ({ theoryPapers, practicalPapers }) => portal.setPapers(theoryPapers, practicalPapers),
  });
  actions.register({
    name: "pay_exam_fee",
    description: "Pay the exam fee for the form as it stands (demo, no money moves). Only when the visitor asks to pay. First call website_get_fee_form in this turn. The browser asks the visitor to confirm. Never ask for the register number, name or mobile number: the visitor types them in the form.",
    effect: "irreversible",
    inputSchema: { type: "object", additionalProperties: false, required: ["expectedTotalRupees", "expectedVersion"], properties: {
      expectedTotalRupees: { type: "integer", minimum: 0, description: "quote.totalRupees from website_get_fee_form." },
      expectedVersion: { type: "integer", minimum: 0, description: "version from website_get_fee_form in this turn." } } },
    execute: (args) => portal.pay(args),
  });
}
