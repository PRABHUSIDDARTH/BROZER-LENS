// The page: shows the picture, draws the markers and passes each press to LensState.
import { LensState } from "./lens-state.js";
import { EgressGuard } from "./guard/egress.js";
import { KIND_LABELS } from "./guard/detect.js";
import { boxOf } from "./layout.js";
import { Reader } from "./reader.js";
import { Words } from "./words.js";
import { Speaker } from "./speak.js";
import { canCapture, captureWindow, receiveShared } from "./capture.js";
import { COLLEGE, NIJAMA, askSite } from "./partners.js";
import { compareFee } from "./fee-check.js";

const $ = (id) => document.getElementById(id);
const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

export const lens = new LensState();

/** The language of the page, kept for the next visit. */
const remembered = () => { try { return localStorage.getItem("lens-language"); } catch { return null; } };
let words = new Words(remembered() ?? navigator.language.slice(0, 2));
const say = (key, values) => words.say(key, values);

// In front of what this page's scripts send, before the agent runtime loads.
new EgressGuard(lens.vault, (count) => {
  $("caught").textContent = count === 1 ? say("caught.one") : say("caught.many", { count });
  $("caught").hidden = false;
}).install();

class LensView {
  constructor() {
    this.reader = new Reader();
    this.busy = 0;
    this.draft = null;
    this.speaker = new Speaker(() => this.renderListen());
    this.setLanguage(words.language);
    $("page-language").addEventListener("change", () => this.setLanguage($("page-language").value));
    $("listen").addEventListener("click", () => this.listen());
    $("capture").hidden = !canCapture();
    $("capture").addEventListener("click", () => this.capture());
    receiveShared((file) => this.open(file));
    $("reveal").addEventListener("click", () => {
      const shown = $("reveal").getAttribute("aria-pressed") !== "true";
      $("reveal").setAttribute("aria-pressed", String(shown));
    });
    $("file").addEventListener("change", () => { this.open($("file").files[0]); $("file").value = ""; });
    document.addEventListener("paste", (event) => {
      const file = [...(event.clipboardData?.files ?? [])].find((candidate) => candidate.type.startsWith("image/"));
      if (file) { event.preventDefault(); this.open(file); }
    });
    for (const [name, over] of [["dragover", true], ["dragleave", false], ["drop", false]]) {
      $("drop").addEventListener(name, (event) => {
        event.preventDefault();
        $("drop").classList.toggle("over", over);
        if (name === "drop") this.open(event.dataTransfer.files[0]);
      });
    }
    for (const button of document.querySelectorAll("[data-sample]")) {
      button.addEventListener("click", async () => this.open(await (await fetch(`samples/${button.dataset.sample}.png`)).blob()));
    }
    $("approve").addEventListener("click", () => { lens.approve(); $("findings-title").focus(); });
    $("take-back").addEventListener("click", () => { this.speaker.stop(); lens.takeBack(); $("review-title").focus(); });
    $("another").addEventListener("click", () => this.startOver());
    $("save").addEventListener("click", () => this.save());
    $("remove-steps").addEventListener("click", () => lens.removeSteps());
    $("clear").addEventListener("click", () => { $("ns-newchat")?.click(); lens.clearEverything(); $("file").focus(); });
    $("asks").addEventListener("click", (event) => this.ask(event.target.closest("button")?.textContent));
    this.watchDrawing();
    lens.addEventListener("change", () => this.render());
    lens.addEventListener("clear", () => this.wipePicture());
    this.render();
  }

  /** Show the page in another language. The agents answer in the language of the question. */
  setLanguage(language) {
    words = new Words(language);
    this.speaker.stop();
    try { localStorage.setItem("lens-language", words.language); } catch { /* private window */ }
    document.documentElement.lang = words.language;
    $("page-language").value = words.language;
    for (const element of document.querySelectorAll("[data-t]")) element.textContent = say(element.dataset.t);
    if (words.language !== "en" && !lens.loaded) $("language").value = { ta: "eng+tam", hi: "eng+hin" }[words.language];
    $("other-answer").hidden = true;
    this.showAssistantState();
    this.render();
  }

  /** Called when the agent runtime has loaded or got a key. Until then the page's own line stays. */
  showAssistantState() {
    const { ai } = document.body.dataset;
    if (ai) $("assistant-status").textContent = say(ai === "on" ? "ask.ready" : "ask.no-key");
  }

  async capture() {
    try {
      this.open(await captureWindow());
    } catch (error) {
      if (error.name === "NotAllowedError") return; // the visitor closed the list
      $("reading").hidden = false;
      $("reading").textContent = say("no-capture");
    }
  }

  /** Read a picture. Nothing is shown to the assistant until the visitor approves. */
  async open(file) {
    if (!file) return;
    const run = ++this.busy;
    lens.clearEverything();
    const reading = $("reading");
    reading.hidden = false;
    try {
      reading.textContent = say("opening");
      const bitmap = await createImageBitmap(file).catch(() => { throw new Error("bad-file"); });
      if (run !== this.busy) return;
      const picture = $("picture");
      picture.width = bitmap.width;
      picture.height = bitmap.height;
      picture.getContext("2d").drawImage(bitmap, 0, 0);
      bitmap.close();
      // Until it is read, nobody looking at the screen should see it plain either.
      $("drop").hidden = true;
      $("viewer").hidden = false;
      $("overlay").replaceChildren(this.block({ x0: 0, y0: 0, x1: picture.width, y1: picture.height }, "div", "hide"));
      $("hint").textContent = say("covered");
      const lines = await this.reader.read(picture, $("language").value, ({ status, progress }) => {
        if (run !== this.busy) return;
        reading.textContent = status === "recognizing text" ? say("reading", { percent: Math.round(progress * 100) }) : say("starting");
      });
      if (run !== this.busy) return;
      reading.hidden = true;
      lens.load(lines);
      if (!lens.items.length) {
        reading.hidden = false;
        reading.textContent = say("no-text");
      } else {
        $("review-title").focus();
      }
    } catch (error) {
      if (run !== this.busy) return;
      this.startOver();
      reading.hidden = false;
      reading.textContent = say(error.message === "bad-file" ? "bad-file" : "failed");
      console.error("Reading failed", error);
    }
  }

  startOver() {
    this.busy += 1;
    $("reading").hidden = true;
    lens.clearEverything();
  }

  wipePicture() {
    $("picture").width = 1;
    $("picture").height = 1;
    $("viewer").hidden = true;
    $("drop").hidden = false;
    $("caught").hidden = true;
    $("other-answer").hidden = true;
    this.speaker.stop();
  }

  /** Put an element over part of the picture, in percent, so it follows the picture's size. */
  block(box, tag, className, properties = {}) {
    const { width, height } = $("picture");
    const element = make(tag, { className, ...properties });
    Object.assign(element.style, { left: `${(box.x0 / width) * 100}%`, top: `${(box.y0 / height) * 100}%`, width: `${((box.x1 - box.x0) / width) * 100}%`, height: `${((box.y1 - box.y0) / height) * 100}%` });
    return element;
  }

  render() {
    const stage = !lens.loaded ? "empty" : lens.approved ? "ready" : "review";
    $("bench").dataset.stage = stage;
    $("review").hidden = stage !== "review";
    $("findings").hidden = stage !== "ready";
    $("steps").hidden = !lens.steps;
    $("asks").hidden = stage !== "ready";
    if (stage === "empty") return;
    this.renderPicture(stage);
    if (stage === "review") this.renderReview();
    else this.renderFindings();
    if (lens.steps) this.renderSteps();
  }

  renderPicture(stage) {
    const review = stage === "review";
    const layers = lens.marks.map((mark) => {
      const name = KIND_LABELS[mark.kind];
      const label = review ? `${name}. ${say("show-tip")}` : name;
      return this.block(boxOf(mark, lens.items), "button", "hide", { type: "button", disabled: !review, title: label, ariaLabel: label, onclick: () => lens.uncover(mark.id) });
    });
    lens.shapes.forEach((shape, index) => layers.push(this.block(shape, "button", "hide", { type: "button", disabled: !review, ariaLabel: `${KIND_LABELS.MANUAL}. ${say("show-tip")}`, onclick: () => lens.uncoverShape(index) })));
    const grow = (box, by) => ({ x0: box.x0 - by, y0: box.y0 - by, x1: box.x1 + by, y1: box.y1 + by });
    for (const flag of lens.flags) layers.push(this.block(grow(lens.items[flag.item - 1].box, 7), "div", "risk"));
    if (lens.pointer) {
      const { box } = lens.items[lens.pointer.item - 1];
      const { width, height } = $("picture");
      const note = make("div", { className: "look-note", textContent: lens.pointer.note });
      const right = box.x0 > width * 0.55;
      Object.assign(note.style, right ? { right: `${(1 - box.x1 / width) * 100}%` } : { left: `${(box.x0 / width) * 100}%` });
      Object.assign(note.style, box.y1 > height * 0.8 ? { bottom: `${(1 - (box.y0 - (box.y1 - box.y0) * 0.7 - 6) / height) * 100}%` } : { top: `${((box.y1 + (box.y1 - box.y0) * 0.7 + 6) / height) * 100}%` });
      layers.push(this.block(grow(box, Math.max(8, (box.y1 - box.y0) * 0.45)), "div", "look"), note);
    }
    $("overlay").replaceChildren(...layers);
    $("hint").textContent = review
      ? say("hint.review", { count: lens.marks.length + lens.shapes.length })
      : say("hint.ready");
  }

  renderReview() {
    const local = lens.items.some((item) => /[\p{Script=Tamil}\p{Script=Devanagari}]/u.test(item.text));
    $("check-more").textContent = local ? say("review.local") : "";
    const top = $("lines").scrollTop;
    $("lines").replaceChildren(...lens.items.map((item) => {
      const text = make("span");
      for (const piece of lens.pieces(item)) {
        text.append(piece.tag ? make("button", { type: "button", className: "tag", textContent: piece.tag, title: say("show-tip"), onclick: () => lens.uncover(piece.id) }) : piece.text);
      }
      const all = lens.pieces(item).every((piece) => piece.tag);
      const hide = make("button", { type: "button", className: "plain", textContent: say("hide"), ariaLabel: `${say("hide")} ${item.n}`, onclick: () => lens.coverItem(item.n) });
      hide.hidden = all;
      return make("li", {}, make("span", { className: "n", textContent: item.n }), text, hide);
    }));
    $("lines").scrollTop = top;
  }

  /** The plain answer as sentences: {title, lines, next}. */
  answer() {
    const brief = lens.brief();
    const sentence = (kind) => (line) => say(`${kind}.${line.code}`, { ...line, date: line.date && words.date(line.date) });
    const [title, ...lines] = brief.say.map(sentence("say"));
    return { brief, title, lines, next: brief.next.map(sentence("do")) };
  }

  renderFindings() {
    const { brief, title, lines, next } = this.answer();
    const { buttons, warnings } = lens.assessment();
    $("findings").dataset.purpose = brief.purpose;
    $("findings-title").textContent = title;
    $("say").replaceChildren(...lines.map((line, index) => make("li", { className: brief.say[index + 1].code }, line)));
    $("next").replaceChildren(...next.map((line) => make("li", {}, line)));
    const said = new Set(brief.say.map(({ code }) => code));
    const cards = [
      ...warnings.filter(({ code }) => !said.has(code)).map((warning) => {
        const [heading, why] = words.warning(warning);
        return make("li", { className: warning.level }, make("strong", { textContent: heading }), why);
      }),
      ...lens.flags.map((flag) => make("li", { className: "danger" }, make("strong", { textContent: say("reviewer", { text: lens.textOf(lens.items[flag.item - 1]) }) }), `${flag.reason} `, make("button", { type: "button", className: "plain", textContent: say("unmark"), onclick: () => lens.removeFlag(flag.item) }))),
    ];
    $("warnings").replaceChildren(...cards);
    $("warnings-title").hidden = !cards.length;
    $("buttons").replaceChildren(...buttons.map((button) => make("li", { className: button.level },
      make("span", { className: "key", textContent: button.text }),
      make("span", {}, ...(button.level === "final" ? [make("b", { textContent: `${say("undone")} ` })] : []), words.what(button)))));
    $("buttons-title").hidden = !buttons.length;
    $("other-sites").replaceChildren(...lens.otherSites().map((request) => make("button", { type: "button", className: "button", textContent: say(`check.${request.site}`), onclick: () => this.askOther(request) })));
    // The agents can ask the college too, once there is a key.
    $("ask-college").hidden = !lens.otherSites().some(({ site }) => site === "college");
    this.renderListen();
  }

  renderListen() {
    $("listen").hidden = !lens.approved || !this.speaker.voice(words.language);
    $("listen").textContent = say(this.speaker.speaking ? "stop" : "listen");
  }

  listen() {
    if (this.speaker.speaking) { this.speaker.stop(); this.renderListen(); return; }
    const { title, lines, next } = this.answer();
    this.speaker.say([title, ...lines, say("now"), ...next].join(" "), words.language);
  }

  /** Show exactly what would leave, and ask. */
  consent(site, sentence, text) {
    const dialog = make("dialog", { className: "assistant-review" });
    const heading = make("h2", { textContent: say("consent.title", { site: site.name }), tabIndex: -1, autofocus: true, id: "consent-title" });
    dialog.setAttribute("aria-labelledby", "consent-title");
    const yes = make("button", { type: "button", className: "button", textContent: say("consent.yes"), onclick: () => dialog.close("yes") });
    const no = make("button", { type: "button", className: "plain", textContent: say("consent.no"), onclick: () => dialog.close("no") });
    dialog.append(heading, make("p", { textContent: say("consent.where", { origin: site.origin }) }), make("p", { textContent: sentence }), ...(text ? [make("pre", { textContent: text })] : []), make("p", { className: "actions" }, yes, " ", no));
    document.body.append(dialog);
    return new Promise((resolve) => {
      dialog.addEventListener("close", () => { dialog.remove(); resolve(dialog.returnValue === "yes"); });
      dialog.showModal();
    });
  }

  /** Ask another site, without AI, and show its answer. */
  async askOther({ site: name, papers, text }) {
    const site = name === "college" ? COLLEGE : NIJAMA;
    const sentence = name === "nijama" ? say("consent.text") : papers ? say("consent.papers", { theory: papers.theoryPapers, practical: papers.practicalPapers }) : say("consent.nothing");
    if (!await this.consent(site, sentence, text)) return;
    const { version } = lens;
    const box = $("other-answer");
    box.hidden = false;
    box.dataset.verdict = "asking";
    box.replaceChildren(make("p", { textContent: say("check.asking", { site: site.name }) }));
    try {
      const calls = name === "nijama"
        ? [{ name: "check_offer_text", args: { text: lens.vault.scrub(text, site.origin), ...(words.language === "ta" ? { language: "ta" } : { language: "en" }) } }]
        : [{ name: "get_fee_rules", args: {} }];
      const [first] = await askSite(site, calls);
      const quote = papers && name === "college" ? (await askSite(site, [{ name: "quote_exam_fee", args: { ...papers, payDate: first.today.date <= first.lastDate.date && first.today.date >= first.opens.date ? first.today.date : first.lastDate.date } }]))[0] : null;
      if (version !== lens.version) { box.hidden = true; return; } // the screen changed meanwhile
      if (name === "nijama") this.showOffer(box, first);
      else this.showFee(box, first, quote);
    } catch (error) {
      console.warn("The other site did not answer", error);
      box.dataset.verdict = "failed";
      box.replaceChildren(make("p", { textContent: say("check.failed", { site: site.name }) }));
    }
  }

  showFee(box, rules, quote) {
    const { rows, verdict } = compareFee(lens.brief(), rules, quote);
    box.dataset.verdict = verdict;
    const cell = (row, side) => row[side] ?? (row[`${side}Date`] ? words.date(row[`${side}Date`]) : say("not-found"));
    box.replaceChildren(
      make("p", { className: "verdict", textContent: say(verdict) }),
      make("table", {},
        make("thead", {}, make("tr", {}, make("td"), make("th", { scope: "col", textContent: say("col.screen") }), make("th", { scope: "col", textContent: say("col.official") }), make("td"))),
        make("tbody", {}, ...rows.map((row) => make("tr", { className: row.same === false ? "off" : "" }, make("th", { scope: "row", textContent: say(row.code) }), make("td", { textContent: cell(row, "screen") }), make("td", { textContent: cell(row, "official") }), make("td", { textContent: row.same === null ? "" : say(row.same ? "is-same" : "is-different") }))))),
      make("p", { className: "quiet", textContent: say("answer-from", { site: COLLEGE.origin.replace(/^https?:\/\//, "") }) }),
    );
  }

  /** Nijama's own words. They are another site's text, so they are shown and never followed. */
  showOffer(box, answer) {
    const list = (values) => make("ul", {}, ...values.slice(0, 6).map((value) => make("li", { textContent: String(value).slice(0, 400) })));
    box.dataset.verdict = answer.verdict === "do_not_pay" ? "different" : answer.verdict === "be_careful" ? "careful" : "cannot-compare";
    box.replaceChildren(
      make("p", { className: "verdict", textContent: `${NIJAMA.name}: ${answer.verdict_label ?? answer.reason ?? ""}` }),
      ...(answer.reasons?.length ? [list(answer.reasons.map((reason) => reason.says))] : []),
      ...(answer.pay_check ? [make("p", { textContent: String(answer.pay_check).slice(0, 400) })] : []),
      make("p", { className: "quiet", textContent: say("answer-from", { site: "nijama.tnjobs.site" }) }),
    );
  }

  renderSteps() {
    $("steps-title").textContent = lens.steps.title;
    $("step-list").replaceChildren(...lens.steps.steps.map((step, index) => {
      const box = make("input", { type: "checkbox", checked: step.done, onchange: () => lens.tick(index, box.checked) });
      return make("li", {}, make("label", {}, box, make("span", { className: step.done ? "done" : "", textContent: step.text })));
    }));
  }

  /** Let the visitor drag a black bar over anything. */
  watchDrawing() {
    const sheet = $("sheet");
    const at = (event) => {
      const area = $("picture").getBoundingClientRect();
      const within = (value, size) => Math.min(Math.max(value, 0), size);
      return { x: within(((event.clientX - area.left) / area.width) * $("picture").width, $("picture").width), y: within(((event.clientY - area.top) / area.height) * $("picture").height, $("picture").height) };
    };
    const rectangle = (a, b) => ({ x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) });
    let from = null;
    sheet.addEventListener("pointerdown", (event) => {
      if (event.button || !lens.loaded || lens.approved || event.target.closest("button")) return;
      from = at(event);
      sheet.setPointerCapture(event.pointerId);
    });
    sheet.addEventListener("pointermove", (event) => {
      if (!from) return;
      this.draft?.remove();
      this.draft = this.block(rectangle(from, at(event)), "div", "draft");
      $("overlay").append(this.draft);
    });
    const end = (event) => {
      if (!from) return;
      const drawn = rectangle(from, at(event));
      from = null;
      this.draft?.remove();
      this.draft = null;
      if (event.type === "pointerup" && drawn.x1 - drawn.x0 > 6 && drawn.y1 - drawn.y0 > 6) lens.cover(drawn);
    };
    sheet.addEventListener("pointerup", end);
    sheet.addEventListener("pointercancel", end);
  }

  /** The picture with solid bars drawn into its pixels, safe to send to a helper. */
  blackedOut() {
    const canvas = make("canvas", { width: $("picture").width, height: $("picture").height });
    const context = canvas.getContext("2d");
    context.drawImage($("picture"), 0, 0);
    context.fillStyle = "#000";
    for (const box of [...lens.marks.map((mark) => boxOf(mark, lens.items)), ...lens.shapes]) context.fillRect(Math.floor(box.x0), Math.floor(box.y0), Math.ceil(box.x1 - box.x0) + 1, Math.ceil(box.y1 - box.y0) + 1);
    return canvas;
  }

  save() {
    this.blackedOut().toBlob((blob) => {
      const link = make("a", { href: URL.createObjectURL(blob), download: "blacked-out-screenshot.png" });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    }, "image/png");
  }

  /** Put a ready question in the chat and send it. */
  ask(question) {
    const input = $("ns-input");
    if (!question || !input) return;
    input.value = question;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    $("ns-send").click();
    input.scrollIntoView({ block: "center" });
  }
}

export const view = new LensView();
