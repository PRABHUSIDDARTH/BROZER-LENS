// What the agents can do on this page. Everything they read has been approved and has
// its personal details replaced.
import { lens } from "./js/app.js";
import { CheckText } from "./js/check-text.js";

const none = { type: "object", properties: {}, additionalProperties: false };
const item = { type: "integer", minimum: 1, maximum: 400, description: "Item number from website_get_screen." };
const object = (required, properties) => ({ type: "object", additionalProperties: false, required, properties });

export function registerActions(actions) {
  actions.register({
    name: "get_screen", effect: "read", inputSchema: none,
    description: "Read the screen the visitor approved: numbered text items in reading order, what each button does by fixed rules, warnings, and which kinds of details are hidden. Tags such as [Phone number 1] stand for hidden values. Call it first in every turn about the screen: the visitor can change it at any time.",
    execute: () => lens.getScreen(),
  });
  actions.register({
    name: "point_to_item", effect: "write",
    description: "Draw a yellow marker over one item on the picture, with a short note, so the visitor sees where to look. Replaces the last marker.",
    inputSchema: object(["item", "note"], { item, note: { type: "string", minLength: 1, maxLength: 120, description: "A few words on what to do there, in the visitor's language." } }),
    execute: (args) => lens.pointTo(args),
  });
  actions.register({
    name: "write_steps", effect: "write",
    description: "Put a short checklist beside the picture for the visitor to tick off. Replaces the last one. Use it when the task needs three or more steps.",
    inputSchema: object(["title", "steps"], {
      title: { type: "string", minLength: 1, maxLength: 80, description: "What the steps achieve." },
      steps: { type: "array", minItems: 1, maxItems: 8, description: "The steps in order.", items: object(["text"], { text: { type: "string", minLength: 1, maxLength: 200, description: "One thing to do." }, item }) },
    }),
    execute: (args) => lens.writeSteps(args),
  });
  actions.register({
    name: "mark_warning", effect: "write",
    description: "Put a red mark on one risky item, with the reason. For the safety reviewer only.",
    inputSchema: object(["item", "reason"], { item, reason: { type: "string", minLength: 1, maxLength: 160, description: "Why it is risky, in plain words." } }),
    execute: (args) => lens.markWarning(args),
  });
  actions.register(CheckText.definition());
  actions.register({
    name: "clear_everything", effect: "irreversible", inputSchema: none,
    description: "Forget the screenshot, its text, the steps and all hidden values. Only when the visitor asks. The browser asks the visitor to confirm.",
    execute: () => lens.clearEverything(),
  });
}
