import test from "node:test";
import assert from "node:assert/strict";
import { amountsIn, briefOf, dateIn, isJobOffer } from "../sites/lens/js/brief.js";
import { compareFee, papersIn } from "../sites/lens/js/fee-check.js";
import { FeeDesk } from "../sites/portal/js/fee-desk.js";
import { LensState } from "../sites/lens/js/lens-state.js";
import { assess } from "../sites/lens/js/risk.js";
import { Words } from "../sites/lens/js/words.js";

const items = (...texts) => texts.map((text, index) => ({ n: index + 1, text }));
const brief = (...texts) => briefOf(items(...texts), assess(items(...texts)));
const codes = (lines) => lines.map(({ code }) => code);

test("says what a payment screen wants, how much and by when", () => {
  const answer = brief("Exam fee", "Late fine of Rs. 300 after 25/01/2999", "Last date 25 January 2999", "Total to pay Rs. 1,450", "Save draft", "Proceed to pay");
  assert.equal(answer.purpose, "pay");
  assert.equal(answer.amount.rupees, 1450);
  assert.deepEqual(answer.deadline, { date: "2999-01-25", item: 3, passed: false });
  assert.deepEqual(codes(answer.say), ["pay-amount", "deadline"]);
  assert.deepEqual(codes(answer.next), ["check-address", "check-amount", "save-first", "press-last"]);
});

test("notices two amounts that differ and a date that has passed", () => {
  const answer = brief("Amount payable ₹1,450", "Due date 01/02/2020", "Pay ₹4,450");
  assert.deepEqual(codes(answer.say), ["pay-amount", "mismatch", "deadline-passed"]);
  assert.equal(answer.next[0].code, "ask-first");
});

test("finds the amount beside or below its label, and in a message with no button", () => {
  assert.equal(brief("Total payable", "₹2,300.00", "Pay now").amount.rupees, 2300);
  assert.equal(brief("Please pay Rs. 500 to the class fund by Friday").amount.rupees, 500);
  assert.equal(brief("Balance ₹84,210", "Pay now").amount, null);
});

test("a danger always comes first", () => {
  assert.deepEqual(codes(brief("Enter your UPI PIN to receive Rs. 2,000", "Approve and pay").next), ["do-not", "own-way", "helpline"]);
});

test("reads dates the way they are written in India", () => {
  for (const [text, date] of [["25 January 2027", "2027-01-25"], ["25/01/2027", "2027-01-25"], ["Jan 25, 2027", "2027-01-25"], ["25 ஜனவரி 2027", "2027-01-25"], ["25 जनवरी 2027", "2027-01-25"], ["45/01/2027", null], ["Room 25 Block 2027", null]]) assert.equal(dateIn(text), date, text);
  assert.deepEqual(amountsIn("Rs. 1,45,000 or ₹300.50").map(({ rupees }) => rupees), [145000, 300.5]);
});

test("the plain answer never holds a hidden detail", () => {
  const lens = new LensState();
  lens.items = items("Pay Rs. 4,821 to Priya", "Pay now Priya");
  lens.vault.hide("4,821", "MANUAL");
  lens.vault.hide("Priya", "NAME");
  assert.doesNotMatch(JSON.stringify([lens.brief().say, lens.brief().next]), /4,821|Priya/);
});

test("compares a fee screen with the college's own figures", () => {
  const now = new Date("2026-12-26T06:00:00Z");
  const check = (...texts) => compareFee(brief(...texts), FeeDesk.rules(now), papersIn(items(...texts)) && FeeDesk.quote(papersIn(items(...texts)), now)).verdict;
  assert.equal(check("4 theory, 1 practical", "Last date 25 January 2027", "Total to pay Rs. 1,450", "Pay now"), "same");
  assert.equal(check("4 theory, 1 practical", "Last date 25 January 2027", "Total to pay Rs. 4,450", "Pay now"), "different");
  assert.equal(check("Exam fee", "Pay now"), "cannot-compare");
  assert.deepEqual(papersIn(items("Theory papers: 3")), { theoryPapers: 3, practicalPapers: 0 });
});

test("knows a job offer from other messages", () => {
  assert.ok(isJobOffer(items("You are selected for a packing job", "Salary Rs. 28,000 per month")));
  assert.ok(!isJobOffer(items("Exam fee", "Total to pay Rs. 1,450")));
});

test("every sentence, warning and button exists in Tamil and Hindi", () => {
  const warnings = ["pin-to-receive", "share-code", "remote-app", "fake-police", "scan-to-receive", "fee-to-receive", "id-by-message", "token-payment", "blocked-account", "easy-money", "bank-details", "new-number", "pressure", "no-refund", "repeats", "orders-to-ai"];
  for (const language of ["ta", "hi"]) {
    assert.deepEqual(Words.missing(language), []);
    const words = new Words(language);
    for (const code of warnings) assert.notEqual(words.warning({ code, title: "x", why: "y" })[0], "x", code);
    for (const code of ["remove", "safe", "leave", "pay", "send", "accept", "clear", "next"]) assert.notEqual(words.what({ code, what: "x" }), "x", code);
    for (const key of ["say.pay-amount", "say.mismatch", "do.press-last", "consent.papers", "hint.review"]) assert.deepEqual((words.say(key).match(/\{\w+\}/g) ?? []).sort(), (new Words("en").say(key).match(/\{\w+\}/g) ?? []).sort(), key);
  }
});
