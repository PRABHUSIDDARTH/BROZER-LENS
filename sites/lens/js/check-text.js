// A read that needs no screenshot. The page's agents and other agent sites both use it.
import { LensState } from "./lens-state.js";

export class CheckText {
  static definition(extra = {}) {
    return {
      name: "check_text",
      description: "Check a piece of text from a page or message by fixed rules: what each button line does and whether it can be undone, and signs of a scam. One line per button or sentence. Personal details are replaced with tags in the result. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["text"], properties: {
        text: { type: "string", minLength: 1, maxLength: 4000, description: "The text, one line per button or sentence, without personal details." } } },
      execute: ({ text }) => LensState.checkText(text),
      ...extra,
    };
  }
}
