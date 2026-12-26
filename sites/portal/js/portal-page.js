// The fee form. The buttons and the assistant call the same methods.
import { FeeDesk } from "./fee-desk.js";

const $ = (id) => document.getElementById(id);

export class PortalPage {
  constructor() {
    this.version = 0;
    this.receipt = null;
    this.render();
    for (const id of ["theory", "practical"]) $(id).addEventListener("change", () => this.setPapers(Number($("theory").value), Number($("practical").value)));
    for (const id of ["register-number", "student-name", "mobile"]) $(id).addEventListener("input", () => { this.version += 1; $("form-message").textContent = ""; });
    $("fee-form").addEventListener("submit", (event) => {
      event.preventDefault();
      this.payFromForm();
    });
  }

  papers() { return { theoryPapers: Number($("theory").value), practicalPapers: Number($("practical").value) }; }

  /** Which personal boxes are filled. Never what is in them. */
  filled() {
    return {
      registerNumber: /^[A-Z0-9]{6,12}$/i.test($("register-number").value.trim()),
      name: $("student-name").value.trim().length > 1,
      mobile: /^[6-9]\d{9}$/.test($("mobile").value.replace(/[\s-]/g, "")),
    };
  }

  getState() {
    return { version: this.version, form: { ...this.papers(), personalBoxesFilled: this.filled() }, quote: FeeDesk.quote(this.papers()), receipt: this.receipt, rules: FeeDesk.rules() };
  }

  setPapers(theoryPapers, practicalPapers) {
    const quote = FeeDesk.quote({ theoryPapers, practicalPapers });
    if (!quote.ok && quote.field !== "payDate") {
      if (theoryPapers + practicalPapers === 0) { this.version += 1; this.render(); }
      return quote;
    }
    $("theory").value = String(theoryPapers);
    $("practical").value = String(practicalPapers);
    this.version += 1;
    this.render();
    return { ...quote, version: this.version };
  }

  /** Every reason the payment would be refused. Changes nothing. */
  checkPayment({ expectedTotalRupees, expectedVersion }) {
    if (this.receipt) return { ok: false, reason: "This form is already paid. Reload the page to start a new one." };
    if (expectedVersion !== this.version) return { ok: false, reason: "The form changed since you last read it. Read it again." };
    const filled = this.filled();
    if (!filled.registerNumber) return { ok: false, field: "register-number", reason: "Type your register number in the form: 6 to 12 letters and numbers." };
    if (!filled.name) return { ok: false, field: "student-name", reason: "Type your name in the form." };
    if (!filled.mobile) return { ok: false, field: "mobile", reason: "Type a 10-digit mobile number in the form." };
    const quote = FeeDesk.quote(this.papers());
    if (!quote.ok) return quote;
    if (quote.totalRupees !== expectedTotalRupees) return { ok: false, reason: `The total is now ${quote.total}. Check it again.` };
    return quote;
  }

  pay(request) {
    const check = this.checkPayment(request);
    if (!check.ok) return check;
    const number = `DEMO-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    this.receipt = { number, total: check.total, theoryPapers: check.theoryPapers, practicalPapers: check.practicalPapers, note: "Demo receipt. No money was taken." };
    this.version += 1;
    this.render();
    return { ok: true, receipt: this.receipt };
  }

  payFromForm() {
    const quote = FeeDesk.quote(this.papers());
    const request = { expectedTotalRupees: quote.totalRupees, expectedVersion: this.version };
    const check = this.checkPayment(request);
    $("form-message").textContent = check.ok ? "" : check.reason;
    if (!check.ok) return $(check.field)?.focus();
    const dialog = $("pay-dialog");
    $("pay-text").textContent = `${check.total} for ${check.theoryPapers} theory and ${check.practicalPapers} practical papers. You cannot change this afterwards.`;
    dialog.returnValue = "";
    dialog.onclose = () => { if (dialog.returnValue === "pay") this.pay(request); };
    dialog.showModal();
  }

  render() {
    const quote = FeeDesk.quote(this.papers());
    const rules = FeeDesk.rules();
    $("status").textContent = { open: `Open. Last date ${rules.lastDate.readable}`, "open with a late fine": `Open with a ${rules.lateFine} fine until ${rules.lastDateWithFine.readable}`, closed: "Closed", "not open yet": `Opens ${rules.opens.readable}` }[rules.status];
    $("total").textContent = quote.ok ? quote.total : "₹0";
    $("breakdown").textContent = quote.ok
      ? `Form ${quote.parts.form}, theory ${quote.parts.theory}, practical ${quote.parts.practical}${quote.parts.lateFine === "₹0" ? "" : `, late fine ${quote.parts.lateFine}`}`
      : quote.reason;
    $("pay").textContent = quote.ok ? `Pay ${quote.total}` : "Pay";
    $("pay").disabled = !quote.ok || Boolean(this.receipt);
    $("receipt").hidden = !this.receipt;
    if (this.receipt) $("receipt-text").textContent = `Receipt ${this.receipt.number} for ${this.receipt.total}. ${this.receipt.note}`;
  }
}

export const portal = new PortalPage();
