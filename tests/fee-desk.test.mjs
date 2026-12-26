import test from "node:test";
import assert from "node:assert/strict";
import { FeeDesk } from "../sites/portal/js/fee-desk.js";

const on = (date) => new Date(`${date}T06:00:00Z`);

test("adds up the fee by hand", () => {
  assert.equal(FeeDesk.quote({ theoryPapers: 4, practicalPapers: 1 }, on("2027-01-05")).totalRupees, 1450);
  assert.equal(FeeDesk.quote({ theoryPapers: 5, practicalPapers: 2 }, on("2027-01-05")).total, "₹2,100");
  assert.equal(FeeDesk.quote({ theoryPapers: 1, practicalPapers: 4 }, on("2027-01-05")).totalRupees, 1900);
});

test("the fine starts the day after the last date and ends with the late date", () => {
  const total = (payDate) => FeeDesk.quote({ theoryPapers: 4, practicalPapers: 1, payDate });
  assert.equal(total("2027-01-25").totalRupees, 1450);
  assert.equal(total("2027-01-26").totalRupees, 1750);
  assert.equal(total("2027-02-01").totalRupees, 1750);
  assert.equal(total("2027-02-02").ok, false);
  assert.equal(total("2026-12-14").ok, false);
  assert.equal(total("2026-12-15").ok, true);
});

test("refuses impossible paper counts and dates", () => {
  for (const request of [{ theoryPapers: 0, practicalPapers: 0 }, { theoryPapers: 9, practicalPapers: 0 }, { theoryPapers: 1, practicalPapers: 5 }, { theoryPapers: 1, practicalPapers: 0, payDate: "soon" }]) {
    assert.equal(FeeDesk.quote(request, on("2027-01-05")).ok, false);
  }
});

test("knows today in India, not in UTC", () => {
  assert.equal(FeeDesk.today(new Date("2027-01-25T19:00:00Z")), "2027-01-26");
});
