// What other agent sites may ask this portal. Both reads return only public facts, so
// every site may call them.
import { SharedReads } from "../js/shared-reads.js";

export function registerActions(actions) {
  for (const read of SharedReads.definitions({ availability: "bridge", callerOrigins: ["*"] })) actions.register(read);
}
