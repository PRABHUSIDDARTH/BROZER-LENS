// Asks another agentic site one question without AI, through the action bridge that the
// site itself publishes. The caller shows the visitor what leaves and asks first.
import { ActionBridgeClient } from "../runtime/action-transport.js";

export const COLLEGE = { name: "Kaveri Valley College", origin: "__PORTAL_ORIGIN__" };
export const NIJAMA = { name: "Nijama", origin: "https://nijama.tnjobs.site" };

/**
 * Run read actions that a site shares with every caller.
 *
 * :param site: {name, origin}. Only the two sites above are allowed by the page's policy.
 * :param calls: Calls {name, args}, run in order over one connection.
 * :return: The results, in the same order.
 */
export async function askSite(site, calls) {
  const client = new ActionBridgeClient(`${site.origin}/bridge/action-bridge.html`, site.name);
  try {
    await client.connect();
    const catalog = await client.request("catalog");
    const results = [];
    for (const { name, args } of calls) {
      // Lens only ever reads from another site.
      if (!catalog.some((action) => action.name === name && action.effect === "read")) throw new Error(`${site.name} does not share ${name}.`);
      results.push(await client.request("execute", { name, args, requestId: crypto.randomUUID(), slyData: {} }));
    }
    return results;
  } finally {
    client.dispose();
  }
}
