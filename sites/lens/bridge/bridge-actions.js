// What other agent sites may ask Lens. It works on the text it is given and nothing else,
// so every site may call it.
import { CheckText } from "../js/check-text.js";

export function registerActions(actions) {
  actions.register(CheckText.definition({ availability: "bridge", callerOrigins: ["*"] }));
}
