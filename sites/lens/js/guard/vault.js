// Keeps hidden values in this tab's memory and gives each one a readable tag, such as
// "[Phone number 1]". Nothing here is stored, logged or sent.
//
// Two ideas are adapted from browser-use (MIT, Copyright (c) 2024 Gregor Zunic; see
// NOTICE): a value may be tied to the sites it is allowed on, and a value is also
// recognised when it is encoded, reversed or written in another case.
import { KIND_LABELS, visible } from "./detect.js";

/** Below this length, a value is matched only as a whole word: "12" must not eat "2012". */
const SHORT = 5;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toBase64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const toHex = (text) => [...new TextEncoder().encode(text)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

/** The base64 text a value leaves inside a longer encoded string, at each byte offset. */
function base64Cores(text) {
  const length = new TextEncoder().encode(text).length;
  return [0, 1, 2].map((offset) => {
    const encoded = toBase64("\0".repeat(offset) + text);
    return encoded.slice(Math.ceil((8 * offset) / 6), Math.floor((8 * (offset + length)) / 6));
  });
}

/** Every form of a value that must not leave: as written, compact, encoded, reversed. */
export function valueForms(value) {
  const forms = new Set();
  const compact = value.replace(/[\s\-().]/g, "");
  for (const base of new Set([value, compact])) {
    if (!base) continue;
    forms.add(base).add(base.toLowerCase()).add(base.toUpperCase());
    forms.add(JSON.stringify(base).slice(1, -1));
    if (base.length < SHORT) continue;
    forms.add([...base].reverse().join(""));
    forms.add(encodeURIComponent(base)).add(encodeURIComponent(base).replace(/%20/g, "+"));
    forms.add(toHex(base)).add(toHex(base).toUpperCase());
    if (base.length >= 6) base64Cores(base).forEach((core) => forms.add(core).add(core.replace(/\+/g, "-").replace(/\//g, "_")));
  }
  forms.delete("");
  return [...forms];
}

/**
 * True when a URL is on a site the pattern names. "site.com" means https on exactly that
 * host; "*.site.com" adds its subdomains; "http://localhost:8080" names a scheme and port.
 */
export function siteMatches(url, pattern) {
  let target;
  try { target = new URL(url); } catch { return false; }
  const [scheme, rest] = pattern.includes("://") ? pattern.split("://") : ["https", pattern];
  const [host, port = ""] = rest.toLowerCase().split("/")[0].split(":");
  if (target.protocol !== `${scheme}:` || (port && target.port !== port)) return false;
  if (host.startsWith("*.")) return target.hostname === host.slice(2) || target.hostname.endsWith(host.slice(1));
  return host !== "" && !host.includes("*") && target.hostname === host;
}

export class Vault {
  #entries = new Map();
  #counts = new Map();
  #matcher = null;

  static #key(value) { return String(value).trim().toLowerCase().replace(/[\s-]/g, ""); }

  /** Hide a value and return its tag. The same value always gets the same tag. */
  hide(value, kind) {
    const text = String(value).trim();
    const key = Vault.#key(text);
    for (const [tag, entry] of this.#entries) if (entry.key === key) return tag;
    const count = (this.#counts.get(kind) || 0) + 1;
    this.#counts.set(kind, count);
    const tag = `[${KIND_LABELS[kind] || "Hidden"} ${count}]`;
    this.#entries.set(tag, { key, value: text, kind, sites: [] });
    this.#matcher = null;
    return tag;
  }

  /** Let one value go to one site, such as the portal it belongs to. Off by default. */
  allow(tag, sitePattern) {
    const entry = this.#entries.get(tag);
    if (!entry) throw new Error("There is no hidden value with that tag.");
    entry.sites.push(sitePattern);
    this.#matcher = null;
  }

  /** The value behind a tag, only for a site it was allowed on. Otherwise null. */
  reveal(tag, url) {
    const entry = this.#entries.get(tag);
    return entry && entry.sites.some((pattern) => siteMatches(url, pattern)) ? entry.value : null;
  }

  /** The tags and kinds, never the values. */
  list() {
    return [...this.#entries].map(([tag, { kind }]) => ({ tag, kind: KIND_LABELS[kind] || "Hidden" }));
  }

  get size() { return this.#entries.size; }

  /** Replace every hidden value, in any of its forms, with its tag. */
  scrub(text, url = "") {
    let result = visible(text);
    for (const [pattern, tag] of this.#forms()) {
      if (url && this.reveal(tag, url) !== null) continue;
      result = result.replace(pattern, () => tag);
    }
    return result;
  }

  /** True when the text still holds a hidden value in any form. */
  leaks(text, url = "") {
    return this.scrub(text, url) !== visible(text);
  }

  /** Stop hiding one value, when the visitor uncovers it. */
  forget(value) {
    const key = Vault.#key(value);
    for (const [tag, entry] of this.#entries) if (entry.key === key) this.#entries.delete(tag);
    this.#matcher = null;
  }

  clear() {
    this.#entries.clear();
    this.#counts.clear();
    this.#matcher = null;
  }

  /** Never hand the values to JSON.stringify or a log. */
  toJSON() { return { hidden: this.#entries.size }; }

  #forms() {
    if (!this.#matcher) {
      const forms = [];
      for (const [tag, entry] of this.#entries) {
        for (const form of valueForms(entry.value)) forms.push([form, tag]);
      }
      forms.sort((a, b) => b[0].length - a[0].length);
      this.#matcher = forms.map(([form, tag]) => {
        const body = escapeRegExp(form);
        return [form.length < SHORT ? new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, "gu") : new RegExp(body, "g"), tag];
      });
    }
    return this.#matcher;
  }
}
