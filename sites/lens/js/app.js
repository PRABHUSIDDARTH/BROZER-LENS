// The page: shows the picture, draws the markers and passes each press to LensState.
import { LensState } from "./lens-state.js";
import { EgressGuard } from "./guard/egress.js";
import { KIND_LABELS } from "./guard/detect.js";
import { boxOf } from "./layout.js";
import { Reader } from "./reader.js";

const $ = (id) => document.getElementById(id);
const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};

export const lens = new LensState();

// In front of what this page's scripts send, before the agent runtime loads.
new EgressGuard(lens.vault, (count) => {
  $("caught").textContent = count === 1 ? "You typed a personal detail. It was swapped for a tag before it left." : `You typed ${count} personal details. They were swapped for tags before they left.`;
  $("caught").hidden = false;
}).install();

class LensView {
  constructor() {
    this.reader = new Reader();
    this.busy = 0;
    this.draft = null;
    $("reveal").addEventListener("click", () => {
      const shown = $("reveal").getAttribute("aria-pressed") !== "true";
      $("reveal").setAttribute("aria-pressed", String(shown));
      $("reveal").setAttribute("aria-label", shown ? "details" : "Hidden word. Press to show it");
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
    $("take-back").addEventListener("click", () => { lens.takeBack(); $("review-title").focus(); });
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

  /** Read a picture. Nothing is shown to the assistant until the visitor approves. */
  async open(file) {
    if (!file) return;
    const run = ++this.busy;
    lens.clearEverything();
    const reading = $("reading");
    reading.hidden = false;
    try {
      reading.textContent = "Opening the picture";
      const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That file is not a picture this browser can open. Try a PNG or JPG screenshot."); });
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
      $("hint").textContent = "Covered until it has been read.";
      const lines = await this.reader.read(picture, $("language").value, ({ status, progress }) => {
        if (run !== this.busy) return;
        reading.textContent = status === "recognizing text" ? `Reading the text on your device, ${Math.round(progress * 100)}%` : "Starting the text reader. The first time takes a few seconds.";
      });
      if (run !== this.busy) return;
      reading.hidden = true;
      lens.load(lines);
      if (!lens.items.length) {
        reading.hidden = false;
        reading.textContent = "No text found in this picture. Try a sharper or larger screenshot.";
      } else {
        $("review-title").focus();
      }
    } catch (error) {
      if (run !== this.busy) return;
      this.startOver();
      reading.hidden = false;
      reading.textContent = error.message || "The picture could not be read. Try again.";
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
      return this.block(boxOf(mark, lens.items), "button", "hide", { type: "button", disabled: !review, title: review ? `${name}. Press to show it.` : name, ariaLabel: `${name}, hidden${review ? ". Press to show it" : ""}`, onclick: () => lens.uncover(mark.id) });
    });
    lens.shapes.forEach((shape, index) => layers.push(this.block(shape, "button", "hide", { type: "button", disabled: !review, ariaLabel: "Area hidden by you. Press to show it", onclick: () => lens.uncoverShape(index) })));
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
      ? `${lens.marks.length + lens.shapes.length} hidden. Drag over anything else to hide it. Press a black bar to show what is under it.`
      : "The assistant can read only the text, with a tag in place of each black bar.";
  }

  renderReview() {
    const local = lens.items.some((item) => /[\p{Script=Tamil}\p{Script=Devanagari}]/u.test(item.text));
    $("check-more").textContent = local ? "This screen has Tamil or Hindi text, where Lens knows only common names and names beside a label." : "";
    const top = $("lines").scrollTop;
    $("lines").replaceChildren(...lens.items.map((item) => {
      const text = make("span");
      for (const piece of lens.pieces(item)) {
        text.append(piece.tag ? make("button", { type: "button", className: "tag", textContent: piece.tag, title: "Press to show it to the assistant", onclick: () => lens.uncover(piece.id) }) : piece.text);
      }
      const all = lens.pieces(item).every((piece) => piece.tag);
      const hide = make("button", { type: "button", className: "plain", textContent: "Hide", ariaLabel: `Hide item ${item.n}`, onclick: () => lens.coverItem(item.n) });
      hide.hidden = all;
      return make("li", {}, make("span", { className: "n", textContent: item.n }), text, hide);
    }));
    $("lines").scrollTop = top;
  }

  renderFindings() {
    const { buttons, warnings } = lens.assessment();
    const cards = [
      ...warnings.map((warning) => make("li", { className: warning.level }, make("strong", { textContent: warning.title }), warning.why)),
      ...lens.flags.map((flag) => make("li", { className: "danger" }, make("strong", { textContent: `Marked by the safety reviewer: “${lens.textOf(lens.items[flag.item - 1])}”` }), `${flag.reason} `, make("button", { type: "button", className: "plain", textContent: "Remove the mark", onclick: () => lens.removeFlag(flag.item) }))),
    ];
    $("warnings").replaceChildren(...cards);
    $("buttons").replaceChildren(...buttons.map((button) => make("li", { className: button.level },
      make("span", { className: "key", textContent: button.text }),
      make("span", {}, ...(button.level === "final" ? [make("b", { textContent: "Cannot be undone. " })] : []), button.what))));
    // The one partner site Lens knows. Any screen about it can be checked with its own desk.
    $("ask-college").hidden = !lens.items.some((item) => /kaveri/i.test(item.text));
    $("findings-note").textContent = warnings.length || buttons.length
      ? "Found by fixed rules on this page, without AI."
      : "No buttons or warning signs that the page’s own rules know. That does not prove the page is genuine: check its web address.";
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
