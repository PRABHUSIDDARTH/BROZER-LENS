#!/usr/bin/env node
// Builds both sites into dist/, ready to upload.
//   node scripts/build.mjs --lens https://lens.example --portal https://portal.example
// Without addresses it builds for this computer (see scripts/serve.mjs).
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const option = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  const url = new URL(at > 0 ? process.argv[at + 1] : fallback);
  if (url.pathname !== "/") throw new Error(`--${name} must be a site address without a path. The two sites need their own hosts.`);
  return url.origin;
};
const addresses = { __LENS_ORIGIN__: option("lens", "http://127.0.0.1:8080"), __PORTAL_ORIGIN__: option("portal", "http://localhost:8081") };
if (new Set(Object.values(addresses)).size < 2) throw new Error("The two sites need two different addresses.");

const TEXT = new Set([".html", ".js", ".json", ".hocon", ".css", ""]);
function fillAddresses(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) { if (!["runtime", "vendor"].includes(entry.name)) fillAddresses(path); continue; }
    if (!TEXT.has(extname(entry.name))) continue;
    const text = readFileSync(path, "utf8");
    const filled = Object.entries(addresses).reduce((result, [name, value]) => result.replaceAll(name, value), text);
    if (filled !== text) writeFileSync(path, filled);
  }
}

for (const [site, network] of [["portal", "exam_fee_desk"], ["lens", "screen_guide"]]) {
  const out = join(root, "dist", site);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(root, "sites", site), out, { recursive: true });
  cpSync(join(root, "tools/agentify/runtime"), join(out, "runtime"), { recursive: true });
  mkdirSync(join(out, "js"), { recursive: true });
  // The mount imports ./runtime/index.js relative to the page root, so point it there.
  writeFileSync(join(out, "js/assistant-mount.js"), readFileSync(join(root, "sites/shared/assistant-mount.js"), "utf8").replace('"./runtime/index.js"', '"../runtime/index.js"'));
  cpSync(join(root, "sites/shared/assistant.css"), join(out, "assistant.css"));
  // The college runs the guard that Lens shares.
  if (site === "portal") cpSync(join(root, "sites/lens/js/guard"), join(out, "js/guard"), { recursive: true });
  fillAddresses(out);
  console.log(`\n== ${site}: ${addresses[site === "lens" ? "__LENS_ORIGIN__" : "__PORTAL_ORIGIN__"]}`);
  execFileSync(process.execPath, [join(root, "tools/agentify/scripts/build_network.mjs"), join(out, `${network}.hocon`), "--manifest", join(out, "agent-manifest.json")], { stdio: "inherit" });
}
