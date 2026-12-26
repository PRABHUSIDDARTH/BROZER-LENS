import test from "node:test";
import assert from "node:assert/strict";
import { LensState } from "../sites/lens/js/lens-state.js";

const word = (text, x, y) => ({ text, confidence: 95, box: { x0: x, y0: y, x1: x + text.length * 10, y1: y + 20 } });
const row = (y, text, x = 10) => text.split(" ").reduce((words, part) => [...words, word(part, words.length ? words[words.length - 1].box.x1 + 8 : x, y)], []);
const SCREEN = [row(10, "Exam fee"), row(60, "Mobile number"), row(95, "98765 43210"), row(150, "Pay ₹1,450")];
const SECRET = /98765|43210|9876543210/;

function ready() { const state = new LensState(); state.load(SCREEN); state.approve(); return state; }

test("the assistant reads nothing before the visitor approves", () => {
  const state = new LensState();
  assert.equal(state.getScreen().status, "no_screen");
  state.load(SCREEN);
  const waiting = state.getScreen();
  assert.equal(waiting.status, "waiting_for_visitor");
  assert.equal(waiting.items, undefined);
  for (const refusal of [state.pointTo({ item: 1, note: "x" }), state.writeSteps({ title: "t", steps: [{ text: "a" }] }), state.markWarning({ item: 1, reason: "x" })]) assert.equal(refusal.ok, false);
});

test("the approved screen holds tags, never values", () => {
  const screen = ready().getScreen();
  assert.equal(screen.status, "ready");
  assert.doesNotMatch(JSON.stringify(screen), SECRET);
  assert.equal(screen.items[2].text, "[Phone number 1]");
  assert.deepEqual(screen.hidden, ["Phone number"]);
  assert.equal(screen.buttons[0].level, "final");
});

test("changing what is hidden takes the approval back", () => {
  const state = ready();
  state.uncover(state.marks[0].id);
  assert.equal(state.approved, false);
  assert.equal(state.vault.size, 0);
  state.coverItem(1);
  state.approve();
  assert.equal(state.getScreen().items[0].text, "[Hidden by you 1]");
  state.takeBack();
  assert.equal(state.getScreen().status, "waiting_for_visitor");
});

test("a rectangle over a photo is kept as a shape", () => {
  const state = ready();
  state.cover({ x0: 500, y0: 500, x1: 600, y1: 600 });
  assert.equal(state.shapes.length, 1);
  assert.equal(state.approved, false);
});

test("a hidden word is hidden everywhere it appears", () => {
  const state = new LensState();
  state.load([row(10, "Name: Meena Ravi"), row(200, "Receipt for Meena Ravi today")]);
  state.approve();
  assert.doesNotMatch(JSON.stringify(state.getScreen()), /Meena/);
});

test("page tools refuse items that do not exist and change nothing", () => {
  const state = ready();
  assert.equal(state.pointTo({ item: 99, note: "x" }).ok, false);
  assert.equal(state.pointer, null);
  assert.equal(state.writeSteps({ title: "t", steps: [{ text: "a", item: 2 }, { text: "b", item: 99 }] }).ok, false);
  assert.equal(state.steps, null);
  assert.ok(state.writeSteps({ title: "t", steps: [{ text: "a", item: 2 }] }).ok);
  assert.ok(state.markWarning({ item: 4, reason: "r" }).ok);
});

test("clearing forgets the screen and the values", () => {
  const state = ready();
  state.clearEverything();
  assert.equal(state.vault.size, 0);
  assert.equal(state.getScreen().status, "no_screen");
});

test("a new picture drops the old one's approval and values", () => {
  const state = ready();
  state.load([row(10, "Hello")]);
  assert.equal(state.approved, false);
  assert.equal(state.vault.size, 0);
});

test("the shared text check redacts and rates each line", () => {
  const result = LensState.checkText("Share the OTP 482913 with our agent\nPay now\nSave draft");
  assert.doesNotMatch(JSON.stringify(result), /482913/);
  assert.equal(result.warnings[0].code, "share-code");
  assert.deepEqual(result.buttons.map((button) => button.level), ["final", "safe"]);
});
