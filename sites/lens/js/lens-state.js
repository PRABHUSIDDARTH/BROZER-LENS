// What the page knows about one screenshot. No DOM here, so every rule can be tested.
// The assistant can read a screen only through getScreen(), and only after approve().
import { Vault } from "./guard/vault.js";
import { redactText } from "./guard/egress.js";
import { KIND_LABELS } from "./guard/detect.js";
import { toItems, markDetails, marksUnder } from "./layout.js";
import { assess } from "./risk.js";
import { briefOf, isJobOffer } from "./brief.js";
import { papersIn } from "./fee-check.js";

const MAX_ITEMS = 220;
const refuse = (reason) => ({ ok: false, reason });

export class LensState extends EventTarget {
  constructor(vault = new Vault()) {
    super();
    this.vault = vault;
    this.version = 0;
    this.#reset();
  }

  #reset() {
    this.items = [];
    this.marks = [];
    this.shapes = [];
    this.loaded = false;
    this.approved = false;
    this.pointer = null;
    this.steps = null;
    this.flags = [];
  }

  #changed() {
    this.version += 1;
    this.dispatchEvent(new Event("change"));
  }

  /** Take in the words read from a new picture. Nothing is approved yet. */
  load(lines) {
    for (const mark of this.marks) this.vault.forget(mark.value);
    this.#reset();
    this.loaded = true;
    this.items = toItems(lines).slice(0, MAX_ITEMS);
    this.marks = markDetails(this.items);
    // The pay in a job offer is the offer's, not the visitor's, and it helps to judge the offer.
    if (isJobOffer(this.items)) this.marks = this.marks.filter((mark) => mark.kind !== "MONEY");
    this.#syncVault();
    this.#changed();
  }

  #syncVault() {
    for (const mark of this.marks) mark.tag = this.vault.hide(mark.value, mark.kind);
  }

  /** Any change to what is hidden needs a new approval. */
  #revoke() {
    this.approved = false;
    this.pointer = null;
    this.flags = [];
    this.#syncVault();
    this.#changed();
  }

  uncover(id) {
    const mark = this.marks.find((candidate) => candidate.id === id);
    if (!mark) return;
    this.marks = this.marks.filter((candidate) => candidate !== mark);
    if (!this.marks.some((other) => other.tag === mark.tag)) this.vault.forget(mark.value);
    this.#revoke();
  }

  uncoverShape(index) {
    this.shapes.splice(index, 1);
    this.#revoke();
  }

  /** Hide what lies under a rectangle the visitor drew, words or not. */
  cover(rectangle) {
    const added = marksUnder(rectangle, this.items, this.marks);
    if (added.length) this.marks = [...this.marks, ...added].sort((a, b) => a.n - b.n || a.start - b.start);
    else this.shapes.push(rectangle);
    this.#revoke();
  }

  /** Hide the rest of one item. */
  coverItem(n) {
    const item = this.items[n - 1];
    if (item) this.cover(item.box);
  }

  approve() {
    if (!this.loaded) return;
    this.approved = true;
    this.#changed();
  }

  takeBack() { this.#revoke(); }

  /** One item as pieces {text} or {tag}: exactly what the assistant can read. */
  pieces(item) {
    const pieces = [];
    let from = 0;
    for (const mark of this.marks.filter((candidate) => candidate.n === item.n)) {
      if (mark.start > from) pieces.push({ text: this.vault.scrub(item.text.slice(from, mark.start)) });
      pieces.push({ tag: mark.tag, id: mark.id });
      from = mark.end;
    }
    if (from < item.text.length) pieces.push({ text: this.vault.scrub(item.text.slice(from)) });
    return pieces;
  }

  textOf(item) { return this.pieces(item).map((piece) => piece.tag ?? piece.text).join(""); }

  safeItems() { return this.items.map((item) => ({ n: item.n, text: this.textOf(item), box: item.box })); }

  /**
   * Buttons and warnings. The rules read the words as they are, on this device, so hiding
   * a word never hides a danger. The result holds only the safe text.
   */
  assessment() {
    const { buttons, warnings } = assess(this.items);
    return { buttons: buttons.map((button) => ({ ...button, text: this.textOf(this.items[button.item - 1]) })), warnings };
  }

  /**
   * The plain answer without AI: what the screen wants and what to do next. An amount or a
   * button's words that hold a hidden detail are replaced like everything else.
   */
  brief() {
    const brief = briefOf(this.items, assess(this.items));
    const safe = (line) => ({
      ...line,
      ...(line.amount ? { amount: this.vault.scrub(line.amount) } : {}),
      ...(line.button ? { button: this.textOf(this.items[line.button - 1]) } : {}),
    });
    return { ...brief, say: brief.say.map(safe), next: brief.next.map(safe) };
  }

  /** Which other sites could help with this screen, and what they would be asked. */
  otherSites() {
    const sites = [];
    if (this.items.some((item) => /kaveri valley/i.test(item.text))) sites.push({ site: "college", papers: papersIn(this.items) });
    if (isJobOffer(this.items)) sites.push({ site: "nijama", text: this.safeItems().map(({ text }) => text).join("\n").slice(0, 6000) });
    return sites;
  }

  /** What the assistant gets. */
  getScreen() {
    if (!this.loaded) return { status: "no_screen", tell: "There is no screenshot yet. Ask the visitor to add one or pick a sample on this page." };
    if (!this.approved) return { status: "waiting_for_visitor", tell: "The visitor is still checking what to hide. Ask them to press 'Let the assistant read this'." };
    const { buttons, warnings } = this.assessment();
    const { purpose, amount, deadline } = this.brief();
    return {
      status: "ready", version: this.version,
      items: this.safeItems().map(({ n, text }) => ({ item: n, text })),
      purpose, amount: amount && { item: amount.item, text: this.vault.scrub(amount.text) }, lastDate: deadline, buttons, warnings,
      hidden: [...new Set(this.marks.map((mark) => KIND_LABELS[mark.kind]))],
      markedByReviewer: this.flags, steps: this.steps, pointingAt: this.pointer,
    };
  }

  #check(item) {
    if (!this.approved) return refuse(this.getScreen().tell);
    if (item != null && !this.items[item - 1]) return refuse(`There is no item ${item}. Items run from 1 to ${this.items.length}.`);
    return null;
  }

  pointTo({ item, note }) {
    const refusal = this.#check(item);
    if (refusal) return refusal;
    this.pointer = { item, note };
    this.#changed();
    return { ok: true, pointingAt: this.pointer };
  }

  stopPointing() { this.pointer = null; this.#changed(); }

  writeSteps({ title, steps }) {
    const bad = steps.find((step) => step.item && this.#check(step.item));
    const refusal = this.#check(bad?.item);
    if (refusal) return refusal;
    this.steps = { title, steps: steps.map((step) => ({ text: step.text, item: step.item ?? null, done: false })) };
    this.#changed();
    return { ok: true, steps: this.steps };
  }

  tick(index, done) { if (this.steps?.steps[index]) { this.steps.steps[index].done = done; this.#changed(); } }

  removeSteps() { this.steps = null; this.#changed(); }

  markWarning({ item, reason }) {
    const refusal = this.#check(item);
    if (refusal) return refusal;
    this.flags = [...this.flags.filter((flag) => flag.item !== item), { item, reason }].slice(-6);
    this.#changed();
    return { ok: true, markedByReviewer: this.flags };
  }

  removeFlag(item) { this.flags = this.flags.filter((flag) => flag.item !== item); this.#changed(); }

  /** Forget the picture, the text and every hidden value. */
  clearEverything() {
    this.#reset();
    this.vault.clear();
    this.#changed();
    this.dispatchEvent(new Event("clear"));
    return { ok: true, cleared: "The screenshot, its text, the steps and every hidden value are gone. What was typed in the chat stays until the visitor presses New chat." };
  }

  /** Check a pasted piece of text. Shared with other sites, so it uses no page state. */
  static checkText(text, vault = new Vault()) {
    const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean).slice(0, 80);
    // The second pass catches a name that a later line gave away.
    const safe = lines.map((line) => redactText(line, vault)).map((line) => vault.scrub(line));
    const { buttons, warnings } = assess(lines.map((line, index) => ({ n: index + 1, text: line })));
    return { items: safe.map((line, index) => ({ item: index + 1, text: line })), buttons: buttons.map((button) => ({ ...button, text: safe[button.item - 1] })), warnings };
  }
}
