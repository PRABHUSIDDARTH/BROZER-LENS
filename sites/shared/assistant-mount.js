// Starts the agent runtime in the page and owns the dialog before any action that cannot
// be undone. Adapted from the agentify-website skill's templates/site.js (Apache-2.0,
// Cognizant AI Lab): the words and details now come from each site as options.

export class AssistantMount {
  /**
   * :param options: {greeting, noKey, dialogs, details}. dialogs maps an action name to
   *   {title, sentence, confirm, decline}. details(action, args) returns readable details
   *   by label, or {refusal: reason} when the site would refuse the call.
   */
  constructor(options) {
    this.options = options;
    this.engine = null;
  }

  async start() {
    const status = document.querySelector("#assistant-status");
    const base = new URL("./", document.baseURI).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
      this.engine = engine;
      // The page shows its question buttons only when there is a model to answer them.
      const mark = () => { const state = this.needsKey() ? "off" : "on"; if (document.body.dataset.ai !== state) document.body.dataset.ai = state; };
      mark();
      new MutationObserver(mark).observe(document.querySelector("#agent-app"), { childList: true, subtree: true });
      this.defaultReview = engine.onActionConfirm;
      engine.onActionConfirm = (items) => this.review(items);
      const consent = engine.onConsent;
      engine.onConsent = async (info) => {
        const answer = consent(info);
        this.focusConsentCard();
        const decision = await answer;
        this.keepFocusInChat();
        return decision;
      };
      if (this.needsKey()) {
        status.textContent = this.options.noKey;
      } else {
        status.textContent = "Assistant ready.";
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = this.options.greeting;
      }
      return engine;
    } catch (error) {
      status.textContent = "The assistant could not load. The rest of the page still works.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /** The same test as the runtime's own "API key required" badge. */
  needsKey() {
    const { engine } = this;
    return !engine || (!engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo"));
  }

  /** Ask before an action runs. This site's own actions get this site's dialog. */
  async review(items) {
    const { dialogs } = this.options;
    const own = (item) => item.origin === location.origin && Object.hasOwn(dialogs, item.action);
    if (items.length > 1 && items.some(own)) {
      throw new Error("Nothing ran. An action that cannot be undone needs its own confirmation, so ask for it on its own.");
    }
    let confirmed;
    if (own(items[0])) {
      const details = this.options.details(items[0].action, items[0].arguments);
      if (details.refusal) throw new Error(details.refusal);
      confirmed = await this.ask(dialogs[items[0].action], details, items[0]);
    } else {
      confirmed = await this.defaultReview(items);
    }
    this.keepFocusInChat();
    return confirmed;
  }

  ask(words, details, item) {
    const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    // Focus starts on the heading, so a stray Enter confirms nothing.
    const heading = Object.assign(make("h2", words.title), { id: "assistant-review-title", tabIndex: -1, autofocus: true });
    const list = document.createElement("dl");
    for (const [label, value] of Object.entries(details)) list.append(make("dt", label), make("dd", String(value)));
    const exact = document.createElement("details");
    exact.append(make("summary", "Technical details"), make("pre", `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`));
    const confirm = make("button", words.confirm);
    const decline = Object.assign(make("button", words.decline), { className: "plain" });
    confirm.addEventListener("click", () => dialog.close("confirm"));
    decline.addEventListener("click", () => dialog.close("decline"));
    dialog.append(heading, make("p", words.sentence), list, exact, confirm, decline);
    document.body.append(dialog);
    return new Promise((resolve) => {
      dialog.addEventListener("close", () => { dialog.remove(); resolve(dialog.returnValue === "confirm"); });
      dialog.showModal();
    });
  }

  /** Name the newest consent card and move focus to it, unless the visitor is typing elsewhere. */
  focusConsentCard() {
    const card = [...document.querySelectorAll("#ns-msgs .ns-consent")].pop();
    const title = card?.querySelector(".ns-consent-title");
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) return;
    title.tabIndex = -1;
    title.focus();
  }

  keepFocusInChat() {
    if (document.activeElement === document.body || !document.activeElement) document.querySelector("#ns-input")?.focus();
  }
}
