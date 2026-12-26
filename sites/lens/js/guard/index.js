// The whole guard in one import, for any page with agents:
//   import { installGuard } from "https://brozer-lens.pages.dev/js/guard/index.js";
//   const vault = installGuard();   // before the agent runtime loads
//   vault.hide("98765 43210", "PHONE");
import { Vault } from "./vault.js";
import { EgressGuard } from "./egress.js";

export { Vault } from "./vault.js";
export { EgressGuard, redactText } from "./egress.js";
export { detect, KIND_LABELS } from "./detect.js";

/**
 * Stand in front of everything the page's scripts send.
 *
 * :param onHide: Called with the number of details found in what the visitor typed.
 * :return: The vault. Give it each value that must not leave.
 */
export function installGuard({ onHide = () => {} } = {}) {
  const vault = new Vault();
  new EgressGuard(vault, onHide).install();
  return vault;
}
