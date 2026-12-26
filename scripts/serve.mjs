#!/usr/bin/env node
// Serves dist/ on this computer with the same headers a host reads from _headers:
// the Lens on http://127.0.0.1:8080 and the portal on http://localhost:8081.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "../dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".woff2": "font/woff2" };

function readRules(site) {
  const rules = [];
  for (const line of readFileSync(join(dist, site, "_headers"), "utf8").split("\n")) {
    if (/^\S/.test(line)) rules.push({ path: line.trim(), headers: [] });
    else if (line.trim()) rules[rules.length - 1].headers.push(line.trim().split(/:\s(.*)/s).slice(0, 2));
  }
  return rules;
}

export function serve(site, host, port) {
  const rules = readRules(site);
  return createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
    const file = normalize(join(dist, site, path.endsWith("/") ? `${path}index.html` : path));
    for (const rule of rules) {
      if (rule.path === path || (rule.path.endsWith("*") && path.startsWith(rule.path.slice(0, -1)))) {
        for (const [name, value] of rule.headers) response.setHeader(name, value);
      }
    }
    if (!file.startsWith(join(dist, site)) || !existsSync(file) || statSync(file).isDirectory()) return response.writeHead(404).end("Not found");
    response.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-store" }).end(readFileSync(file));
  }).listen(port, host, () => console.log(`${site}: http://${host}:${port}/`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  serve("lens", "127.0.0.1", 8080);
  serve("portal", "localhost", 8081);
}
