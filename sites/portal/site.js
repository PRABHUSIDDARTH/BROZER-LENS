import { portal } from "./js/portal-page.js";
import { AssistantMount } from "./js/assistant-mount.js";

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
