// The portal's data and rules. The page, its assistant and the bridge for other sites all
// use this one class, so they can never give different answers.

const DAY_NAME = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const rupees = (amount) => `₹${amount.toLocaleString("en-IN")}`;
const readable = (date) => DAY_NAME.format(new Date(`${date}T00:00:00Z`));

export class FeeDesk {
  static EXAM = "April 2027 semester exams";
  static OPENS = "2026-12-15";
  static LAST_DATE = "2027-01-25";
  static LATE_LAST_DATE = "2027-02-01";
  static LATE_FINE = 300;
  static FORM_FEE = 50;
  static THEORY_FEE = 250;
  static PRACTICAL_FEE = 400;
  static MAX_THEORY = 8;
  static MAX_PRACTICAL = 4;
  static CONTACT = "Exam office, Block A, weekdays 10 am to 4 pm";
  static STEPS = [
    "Open the exam fee form and type your register number, name and mobile number.",
    "Choose how many theory and practical papers you are writing. The total updates by itself.",
    "Check the total and the number of papers. You cannot change them after paying.",
    "Press Pay. This is the only button that cannot be undone.",
    "Save the receipt number. Your hall ticket needs it.",
  ];

  /** Today in India, as YYYY-MM-DD. */
  static today(now = new Date()) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
  }

  /** Whether fees are taken on a day: not open, open, late or closed. */
  static statusOn(date) {
    if (date < FeeDesk.OPENS) return "not open yet";
    if (date <= FeeDesk.LAST_DATE) return "open";
    return date <= FeeDesk.LATE_LAST_DATE ? "open with a late fine" : "closed";
  }

  /** Everything the public page says about the exam fee. */
  static rules(now = new Date()) {
    const today = FeeDesk.today(now);
    return {
      college: "Kaveri Valley College (a made-up college for this demo)",
      exam: FeeDesk.EXAM,
      today: { date: today, readable: readable(today) },
      status: FeeDesk.statusOn(today),
      opens: { date: FeeDesk.OPENS, readable: readable(FeeDesk.OPENS) },
      lastDate: { date: FeeDesk.LAST_DATE, readable: readable(FeeDesk.LAST_DATE) },
      lastDateWithFine: { date: FeeDesk.LATE_LAST_DATE, readable: readable(FeeDesk.LATE_LAST_DATE) },
      lateFine: rupees(FeeDesk.LATE_FINE),
      fees: { form: rupees(FeeDesk.FORM_FEE), eachTheoryPaper: rupees(FeeDesk.THEORY_FEE), eachPracticalPaper: rupees(FeeDesk.PRACTICAL_FEE) },
      steps: FeeDesk.STEPS,
      refund: "The exam fee is non-refundable. If you paid twice, the exam office returns the second payment within 15 working days.",
      safety: "The college never asks for an OTP, a UPI PIN or a password, by phone or message.",
      contact: FeeDesk.CONTACT,
    };
  }

  /**
   * Work out the fee for a number of papers, paid on a given day.
   *
   * :return: {ok: true, ...} with each part of the total, or {ok: false, reason, field}.
   */
  static quote({ theoryPapers, practicalPapers, payDate }, now = new Date()) {
    const refuse = (field, reason) => ({ ok: false, field, reason });
    const date = payDate || FeeDesk.today(now);
    if (!Number.isInteger(theoryPapers) || theoryPapers < 0 || theoryPapers > FeeDesk.MAX_THEORY) return refuse("theoryPapers", `Choose 0 to ${FeeDesk.MAX_THEORY} theory papers.`);
    if (!Number.isInteger(practicalPapers) || practicalPapers < 0 || practicalPapers > FeeDesk.MAX_PRACTICAL) return refuse("practicalPapers", `Choose 0 to ${FeeDesk.MAX_PRACTICAL} practical papers.`);
    if (theoryPapers + practicalPapers === 0) return refuse("theoryPapers", "Choose at least one paper.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return refuse("payDate", "Give the date as YYYY-MM-DD.");
    const status = FeeDesk.statusOn(date);
    if (status === "not open yet") return refuse("payDate", `Fee payment opens on ${readable(FeeDesk.OPENS)}.`);
    if (status === "closed") return refuse("payDate", `Fee payment closed on ${readable(FeeDesk.LATE_LAST_DATE)}. Ask the exam office.`);
    const theory = theoryPapers * FeeDesk.THEORY_FEE;
    const practical = practicalPapers * FeeDesk.PRACTICAL_FEE;
    const fine = date > FeeDesk.LAST_DATE ? FeeDesk.LATE_FINE : 0;
    const total = FeeDesk.FORM_FEE + theory + practical + fine;
    return {
      ok: true, payDate: date, payDateReadable: readable(date), theoryPapers, practicalPapers,
      parts: { form: rupees(FeeDesk.FORM_FEE), theory: rupees(theory), practical: rupees(practical), lateFine: rupees(fine) },
      total: rupees(total), totalRupees: total,
    };
  }
}
