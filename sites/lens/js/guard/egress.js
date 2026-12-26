// The last check before anything leaves the tab. It wraps fetch, so every request the
// agent runtime makes passes through it, whatever an agent was talked into writing.
import { detect, visible } from "./detect.js";

/** Replace the personal details in a piece of text with tags from the vault. */
export function redactText(text, vault) {
  let result = "";
  let from = 0;
  const source = visible(text);
  for (const span of detect(source)) {
    result += source.slice(from, span.start) + vault.hide(span.value, span.kind);
    from = span.end;
  }
  return vault.scrub(result + source.slice(from));
}

function mapStrings(value, change) {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, change));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, change)]));
  }
  return value;
}

/** Fields that name things for the router. A visitor's own word must never rewrite them. */
const WIRE_FIELDS = new Set(["role", "type", "id", "tool_call_id"]);

/** Change every text the model reads in one message, and nothing the router reads. */
function mapMessage(message, change) {
  if (!message || typeof message !== "object") return message;
  return Object.fromEntries(Object.entries(message).map(([key, value]) => {
    if (WIRE_FIELDS.has(key)) return [key, value];
    if (key === "tool_calls" && Array.isArray(value)) {
      return [key, value.map((call) => (call?.function
        ? { ...call, function: { ...call.function, arguments: mapStrings(call.function.arguments, change) } }
        : call))];
    }
    return [key, mapStrings(value, change)];
  }));
}

export class EgressGuard {
  /**
   * :param vault: The vault with the hidden values.
   * :param onHide: Called with the number of new details hidden in what the visitor typed.
   * :param home: This site's address. Its own files need no address check.
   */
  constructor(vault, onHide = () => {}, home = globalThis.location?.href) {
    this.vault = vault;
    this.home = home;
    this.onHide = onHide;
  }

  /** Clean one request body. What the visitor typed is also searched for new details. */
  cleanBody(body, url) {
    const scrub = (text) => this.vault.scrub(text, url);
    let data;
    try { data = JSON.parse(body); } catch { return scrub(body); }
    if (!data || typeof data !== "object") return scrub(body);
    if (Array.isArray(data.messages)) {
      const before = this.vault.size;
      // First read what the visitor typed, then clean every message: a detail typed late
      // may also stand in an earlier message.
      const read = data.messages.map((message) => (message?.role === "user"
        ? { ...message, content: mapStrings(message.content, (text) => this.#cleanTyped(text)) }
        : message));
      data.messages = read.map((message) => mapMessage(message, scrub));
      if (this.vault.size > before) this.onHide(this.vault.size - before);
      return JSON.stringify(data);
    }
    return JSON.stringify(mapStrings(data, scrub));
  }

  #cleanTyped(text) {
    return text.split("\n").map((line) => redactText(line, this.vault)).join("\n");
  }

  /** This site's own files, which are the same for every visitor. */
  #isOwnFile(url) {
    try { return new URL(url, this.home).origin === new URL(this.home).origin; } catch { return false; }
  }

  /** Wrap a fetch function. Requests it cannot check are refused, not passed on. */
  wrap(fetchFunction) {
    return async (input, init = {}) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!this.#isOwnFile(url) && this.vault.leaks(url, url)) {
        throw new TypeError("BROZER Lens stopped a request: its address held a hidden detail.");
      }
      const method = (init.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (method === "GET" || method === "HEAD") return fetchFunction(input, init);
      if (input instanceof Request) {
        const body = this.cleanBody(await input.clone().text(), url);
        return fetchFunction(new Request(input, { ...init, body }));
      }
      if (init.body == null) return fetchFunction(input, init);
      if (init.body instanceof URLSearchParams) {
        return fetchFunction(input, { ...init, body: new URLSearchParams(this.vault.scrub(init.body.toString(), url)) });
      }
      if (typeof init.body !== "string") {
        throw new TypeError("BROZER Lens stopped a request: it could not check the contents.");
      }
      return fetchFunction(input, { ...init, body: this.cleanBody(init.body, url) });
    };
  }

  /** Put the guard in front of the page's own fetch. */
  install(scope = globalThis) {
    scope.fetch = this.wrap(scope.fetch.bind(scope));
  }
}
