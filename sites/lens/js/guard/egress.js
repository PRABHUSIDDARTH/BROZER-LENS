// The last check before anything leaves the tab. It stands in front of the ways this page
// can send data: fetch, XMLHttpRequest, sendBeacon, WebSocket and EventSource.
//
// It does not see pictures, links, form posts, workers or frames. The page's Content
// Security Policy limits those, and a page that reuses this guard needs such a policy too.
import { detect, visible } from "./detect.js";

/**
 * Replace the personal details in a piece of text with tags from the vault.
 *
 * :param typed: True for what a visitor typed (see detect).
 */
export function redactText(text, vault, { typed = false } = {}) {
  let result = "";
  let from = 0;
  const source = visible(text);
  for (const span of detect(source, { typed })) {
    result += source.slice(from, span.start) + vault.hide(span.value, span.kind);
    from = span.end;
  }
  return vault.scrub(result + source.slice(from));
}

/** Values that steer the router. An ordinary word that the visitor hid must not change them. */
const STEERING = new Set(["model", "role", "type", "id", "tool_call_id", "object"]);
/** The chat format's own field names. */
const FIELDS = new Set([...STEERING, "messages", "content", "text", "tool_calls", "function", "arguments", "name", "tools", "functions", "tool_choice", "stream", "stream_options", "temperature", "top_p", "max_tokens", "max_completion_tokens", "stop", "metadata", "response_format"]);
/** Parts that hold the site's own tool definitions. */
const SCHEMAS = new Set(["tools", "functions", "tool_choice", "response_format"]);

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
    let data;
    try { data = JSON.parse(body); } catch { return this.vault.scrub(body, url); }
    if (!data || typeof data !== "object" || Array.isArray(data)) return JSON.stringify(this.#clean(data, url));
    if (Array.isArray(data.messages)) {
      // First read what the visitor typed, then clean every message: a detail typed late
      // may also stand in an earlier message.
      const before = this.vault.size;
      data.messages = data.messages.map((message) => (message?.role === "user" ? { ...message, content: this.#readTyped(message.content) } : message));
      if (this.vault.size > before) this.onHide(this.vault.size - before);
    }
    return JSON.stringify(Object.fromEntries(Object.entries(data).map(([key, value]) => {
      const isSetting = key === "model" || typeof value === "number";
      const place = SCHEMAS.has(key) ? "schema" : key === "messages" ? "chat" : isSetting ? "setting" : "data";
      return [this.#cleanKey(key, url), this.#clean(value, url, place)];
    })));
  }

  #readTyped(value) {
    if (typeof value === "string") return value.split("\n").map((line) => redactText(line, this.vault, { typed: true })).join("\n");
    if (Array.isArray(value)) return value.map((item) => this.#readTyped(item));
    if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, STEERING.has(key) ? item : this.#readTyped(item)]));
    return value;
  }

  #cleanKey(key, url, place = "data") {
    return this.vault.scrub(key, url, { exactOnly: FIELDS.has(key) || place === "schema" || place === "arguments" });
  }

  /**
   * Clean every text, number and field name.
   *
   * :param place: Where the value stands. "data" is cleaned fully. In "chat" the format's
   *   own fields, in "schema" everything but descriptions, and in "setting" the whole value
   *   lose only forms that cannot be an ordinary word. "arguments" keeps ordinary field names.
   */
  #clean(value, url, place = "data") {
    const exactOnly = place === "schema" || place === "setting";
    if (typeof value === "string") return this.vault.scrub(value, url, { exactOnly });
    if (typeof value === "number") {
      const text = String(value);
      const cleaned = this.vault.scrub(text, url, { exactOnly: exactOnly || text.length < 4 });
      return cleaned === text ? value : cleaned;
    }
    if (Array.isArray(value)) return value.map((item) => this.#clean(item, url, place));
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [this.#cleanKey(key, url, place), this.#cleanField(key, item, url, place)]));
  }

  #cleanField(key, item, url, place) {
    if (place === "schema") return this.#clean(item, url, key === "description" && typeof item === "string" ? "data" : "schema");
    if (place === "function") {
      if (key === "name") return this.#clean(item, url, "setting");
      try { if (key === "arguments") return JSON.stringify(this.#clean(JSON.parse(item), url, "arguments")); } catch { /* not JSON: cleaned as text below */ }
      return this.#clean(item, url);
    }
    if (place === "chat") return this.#clean(item, url, STEERING.has(key) ? "setting" : key === "function" ? "function" : "chat");
    return this.#clean(item, url, place);
  }

  /** Headers with hidden values replaced. A credential is never rewritten, so it stops the request. */
  #cleanHeaders(headers, url) {
    const cleaned = new Headers();
    for (const [name, value] of new Headers(headers ?? {})) {
      if (this.vault.leaks(name, url, { exactOnly: true })) this.#refuse("a header's name held a hidden detail");
      if (/^(?:authorization|cookie|x-api-key|api-key)$/i.test(name)) {
        if (this.vault.leaks(value, url, { exactOnly: true })) this.#refuse("a credential held a hidden detail");
        cleaned.set(name, value);
      } else {
        cleaned.set(name, /^(?:content-type|accept)$/i.test(name) ? this.vault.scrub(value, url, { exactOnly: true }) : this.vault.scrub(value, url));
      }
    }
    return cleaned;
  }

  #refuse(reason) { throw new TypeError(`BROZER Lens stopped a request: ${reason}.`); }

  /** This site's own files, which are the same for every visitor. */
  #isOwnFile(url) {
    try { return new URL(url, this.home).origin === new URL(this.home).origin; } catch { return false; }
  }

  #checkAddress(url) {
    if (!this.#isOwnFile(url) && this.vault.leaks(url, url)) this.#refuse("its address held a hidden detail");
  }

  /** Clean a body of any kind that holds text. Anything else cannot be checked. */
  #cleanAnyBody(body, url) {
    if (body == null) return body;
    if (typeof body === "string") return this.cleanBody(body, url);
    if (body instanceof URLSearchParams) return new URLSearchParams([...body].map(([key, value]) => [this.vault.scrub(key, url), this.vault.scrub(value, url)]));
    return this.#refuse("it could not check the contents");
  }

  /** Wrap a fetch function. Requests it cannot check are refused, not passed on. */
  wrap(fetchFunction) {
    return async (input, init = {}) => {
      const request = input instanceof Request ? input : null;
      const url = String(request ? request.url : input);
      this.#checkAddress(url);
      if (this.#isOwnFile(url) && !request && !init?.body) return fetchFunction(input, init);
      const method = (init?.method || request?.method || "GET").toUpperCase();
      const headers = this.#cleanHeaders(init?.headers ?? request?.headers, url);
      if (method === "GET" || method === "HEAD") return fetchFunction(request ? new Request(request, { ...init, headers }) : input, { ...init, headers });
      if (request) {
        const body = init?.body !== undefined ? this.#cleanAnyBody(init.body, url) : this.cleanBody(await request.clone().text(), url);
        return fetchFunction(new Request(request, { ...init, headers, body }));
      }
      return fetchFunction(input, { ...init, headers, body: this.#cleanAnyBody(init?.body, url) });
    };
  }

  /** Put the guard in front of every way the page's own scripts can send data. */
  install(scope = globalThis) {
    const guard = this;
    scope.fetch = this.wrap(scope.fetch.bind(scope));
    const { XMLHttpRequest: Xhr, WebSocket: Socket, EventSource: Source, navigator } = scope;
    if (Xhr) {
      const { open, send, setRequestHeader } = Xhr.prototype;
      const addresses = new WeakMap();
      Xhr.prototype.open = function guardedOpen(method, url, ...rest) {
        guard.#checkAddress(String(url));
        addresses.set(this, String(url));
        return open.call(this, method, url, ...rest);
      };
      Xhr.prototype.setRequestHeader = function guardedHeader(name, value) {
        const [[cleanName, cleanValue]] = guard.#cleanHeaders([[name, value]], addresses.get(this));
        return setRequestHeader.call(this, cleanName, cleanValue);
      };
      Xhr.prototype.send = function guardedSend(body) { return send.call(this, guard.#cleanAnyBody(body, addresses.get(this))); };
    }
    if (Socket) {
      scope.WebSocket = class extends Socket {
        constructor(url, protocols) { guard.#checkAddress(String(url)); super(url, protocols); }
        send(data) { super.send(guard.#cleanAnyBody(data, this.url)); }
      };
    }
    if (Source) scope.EventSource = class extends Source { constructor(url, options) { guard.#checkAddress(String(url)); super(url, options); } };
    if (navigator?.sendBeacon) {
      const beacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (url, data) => { guard.#checkAddress(String(url)); return beacon(url, guard.#cleanAnyBody(data, String(url))); };
    }
  }
}
