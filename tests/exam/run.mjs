// Scores the rules on lines that were written before the rules and never used to tune them.
// It reports; it does not pass or fail. Run: node tests/exam/run.mjs
import { readFileSync } from "node:fs";
import { Vault } from "../../sites/lens/js/guard/vault.js";
import { redactText } from "../../sites/lens/js/guard/egress.js";
import { assess, buttonIn } from "../../sites/lens/js/risk.js";

const exam = JSON.parse(readFileSync(new URL("./exam.json", import.meta.url), "utf8"));
const report = (name, right, total, wrong) => console.log(`${name}: ${right} of ${total}${wrong.length ? `\n  ${wrong.join("\n  ")}` : ""}`);

for (const [name, typed] of [["details", false], ["chat", true]]) {
  const total = { hide: 0, keep: 0 };
  const wrong = { hide: [], keep: [] };
  for (const { text, hide = [], keep = [] } of exam[name]) {
    const shown = redactText(text, new Vault(), { typed });
    for (const part of hide) { total.hide += 1; if (shown.includes(part)) wrong.hide.push(`still readable: "${part}" in "${text}"`); }
    for (const part of keep) { total.keep += 1; if (!shown.includes(part)) wrong.keep.push(`hidden for nothing: "${part}" in "${text}"`); }
  }
  report(`${name}, private parts hidden`, total.hide - wrong.hide.length, total.hide, wrong.hide);
  report(`${name}, useful parts readable`, total.keep - wrong.keep.length, total.keep, wrong.keep);
}
for (const risky of [true, false]) {
  const lines = exam.buttons.filter((button) => button.risky === risky);
  const wrong = lines.filter(({ text }) => (buttonIn(text)?.level === "final") !== risky);
  report(risky ? "risky buttons marked as final" : "harmless text not marked as final", lines.length - wrong.length, lines.length, wrong.map(({ text }) => text));
}
for (const scam of [true, false]) {
  const lines = exam.messages.filter((message) => message.scam === scam);
  const wrong = lines.filter(({ text }) => assess([{ n: 1, text }]).warnings.some(({ level }) => level === "danger" || level === "caution") !== scam);
  report(scam ? "scam messages warned about" : "honest messages without a warning", lines.length - wrong.length, lines.length, wrong.map(({ text }) => text));
}
