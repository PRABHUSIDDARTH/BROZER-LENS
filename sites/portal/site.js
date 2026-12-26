import { portal } from "./js/portal-page.js";
import { installGuard } from "./js/guard/index.js";
import { AssistantMount } from "./js/assistant-mount.js";

// The same guard as BROZER Lens, copied here by the build. What the visitor types in the
// form is swapped for a tag if it ever turns up in something an agent sends.
const vault = installGuard();
const personal = { "register-number": "ID", "student-name": "NAME", mobile: "PHONE" };
const typed = {};
for (const [id, kind] of Object.entries(personal)) {
  document.getElementById(id).addEventListener("change", ({ target }) => {
    if (typed[id]) vault.forget(typed[id]);
    typed[id] = target.value.trim();
    if (typed[id].length > 1) vault.hide(typed[id], kind);
  });
}

await new AssistantMount({
  greeting: "I can tell you the exam fee dates, amounts and steps, and set the number of papers in the form.",
  noKey: "Add your AI provider key in the settings below to start.",
  dialogs: {
    pay_exam_fee: { title: "Pay the exam fee?", sentence: "This is a demo, so no money is taken. You cannot change the form afterwards.", confirm: "Pay", decline: "Go back" },
  },
  details(action, args) {
    const check = portal.checkPayment(args);
    return check.ok ? { Total: check.total, "Theory papers": check.theoryPapers, "Practical papers": check.practicalPapers } : { refusal: check.reason };
  },
}).start();
