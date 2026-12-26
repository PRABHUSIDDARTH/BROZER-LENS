// Keeps hidden values in this tab's memory and gives each one a readable tag, such as
// "[Phone number 1]". Nothing here is stored, logged or sent.
//
// Two ideas are adapted from browser-use (MIT, Copyright (c) 2024 Gregor Zunic; see
// NOTICE): a value may be tied to the sites it is allowed on, and a value is also
// recognised when it is encoded, reversed or written in another case.
import { KIND_LABELS, TAGS, visible } from "./detect.js";
import { spelledNumbers } from "./number-words.js";
import { PUBLIC_NAMES, isOrdinary } from "./words/known.js";

/** Below this length, a value is matched only as a whole word: "12" must not eat "2012". */
const SHORT = 5;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const toBase64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const toHex = (text) => [...new TextEncoder().encode(text)].map((byte) => byte.toString(16).padStart(2, "0")).join("");

const TAG = new RegExp(`(${TAGS.source})`, "u");
const KEEP = new RegExp(`(${PUBLIC_NAMES.map(escapeRegExp).join("|")})`, "giu");

/** The base64 text a value leaves inside a longer encoded string, at each byte offset. */
function base64Cores(text) {
  const length = new TextEncoder().encode(text).length;
  return [0, 1, 2].map((offset) => {
    const encoded = toBase64("\0".repeat(offset) + text);
    return encoded.slice(Math.ceil((8 * offset) / 6), Math.floor((8 * (offset + length)) / 6));
  });
}

const GAP = "[^\\p{L}\\p{N}\\n]{0,3}";

/**
 * Patterns for every form of a value that must not leave: as written, in another case,
 * with other separators, encoded, reversed, and each part of a name on its own.
 *
 * :return: Patterns {pattern, size, exact}. exact marks forms that cannot be ordinary text.
 */
export function valuePatterns(value, kind = "") {
  const patterns = [];
  const whole = (body) => `(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`;
  const add = (body, { flags = "giu", exact = false, size = body.length } = {}) => patterns.push({ pattern: new RegExp(body, flags), size, exact });
  const digits = value.replace(/\D/g, "");
  const isNumber = digits.length >= 6 && digits.length >= value.replace(/[\s\p{P}\p{S}]/gu, "").length * 0.6;
  const exact = isNumber || value.includes("@");
  const compact = value.replace(/[\s\-().]/g, "");
  for (const base of new Set([value, compact, isNumber ? digits : ""])) {
    if (!base) continue;
    const body = escapeRegExp(base).replace(/\s+/g, "\\s+");
    add(base.length < SHORT || /^[\p{L}\s'’.-]+$/u.test(base) ? whole(body) : body, { exact });
    const inJson = JSON.stringify(base).slice(1, -1);
    if (inJson !== base) add(escapeRegExp(inJson), { exact });
    if (base.length < SHORT) continue;
    add(whole(escapeRegExp([...base].reverse().join(""))), { exact });
    const encoded = encodeURIComponent(base);
    if (encoded !== base) for (const form of [encoded, encoded.replace(/%20/g, "+")]) add(escapeRegExp(form), { exact: true });
    add(toHex(base), { exact: true });
    if (base.length >= 6) for (const core of base64Cores(base)) for (const form of new Set([core, core.replace(/\+/g, "-").replace(/\//g, "_")])) add(escapeRegExp(form), { flags: "g", exact: true });
  }
  if (isNumber) {
    // Any grouping: 98765.43210, 9876 543210, 98-76-54-32-10.
    for (const run of [digits, [...digits].reverse().join("")]) add(`(?<!\\d)${[...run].join(GAP)}(?!\\d)`, { exact: true, size: 200 });
    // A phone number is the same number without its country code.
    if (kind === "PHONE" && digits.length > 10) add(`(?<!\\d)${[...digits.slice(-10)].join(GAP)}(?!\\d)`, { exact: true, size: 150 });
  }
  if (["NAME", "MAYBE", "MANUAL", "ADDRESS"].includes(kind)) {
    for (const part of value.match(/[\p{L}\p{M}][\p{L}\p{M}'’]{2,}/gu) ?? []) if (!isOrdinary(part)) add(whole(escapeRegExp(part)));
  }
  return patterns;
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

  /**
   * Replace every hidden value, in any of its forms, with its tag.
   *
   * :param exactOnly: Leave out forms that could be an ordinary word. For places where a
   *   visitor's own word must not change how a request works, such as a field's name.
   */
  scrub(text, url = "", { exactOnly = false } = {}) {
    const source = visible(text);
    // A tag may hold a word that is hidden elsewhere, and public names are never hidden.
    return source.split(KEEP).map((part, index) => {
      if (index % 2) return part;
      let result = this.#scrubSpelled(part, url);
      for (const { pattern, exact, tag } of this.#forms()) {
        if ((exactOnly && !exact) || (url && this.reveal(tag, url) !== null)) continue;
        result = result.split(TAG).map((piece, at) => (at % 2 ? piece : piece.replace(pattern, () => tag))).join("");
      }
      return result;
    }).join("");
  }

  /** Replace a hidden number that is written out in words, whole or in a long part. */
  #scrubSpelled(text, url) {
    let result = "";
    let from = 0;
    for (const { start, end, digits } of spelledNumbers(text)) {
      const hit = [...this.#entries].find(([tag, { value }]) => {
        const hidden = value.replace(/\D/g, "");
        return hidden.length >= 4 && (digits.includes(hidden) || (digits.length >= 5 && hidden.includes(digits))) && !(url && this.reveal(tag, url) !== null);
      });
      if (!hit) continue;
      result += text.slice(from, start) + hit[0];
      from = end;
    }
    return result + text.slice(from);
  }

  /** True when the text still holds a hidden value in any form. */
  leaks(text, url = "", options = {}) {
    return this.scrub(text, url, options) !== visible(text);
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
      this.#matcher = [...this.#entries]
        .flatMap(([tag, entry]) => valuePatterns(entry.value, entry.kind).map((form) => ({ ...form, tag })))
        .sort((a, b) => b.size - a.size);
    }
    return this.#matcher;
  }
}
