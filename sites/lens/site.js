import { AssistantMount } from "./js/assistant-mount.js";
import { view } from "./js/app.js";

await new AssistantMount({
  greeting: "Add a screenshot, or paste a message you are unsure about, and ask me what it wants. I only see text you approved.",
  noKey: "Add your AI provider key in the settings below to ask your own questions.",
  dialogs: {
    clear_everything: { title: "Clear everything?", sentence: "The screenshot, its text, the steps and the hidden details will be forgotten. This cannot be undone. The chat stays until you press New chat.", confirm: "Clear everything", decline: "Keep it" },
  },
  details: () => ({}),
}).start();
view.showAssistantState();
new MutationObserver(() => view.showAssistantState()).observe(document.body, { attributes: true, attributeFilter: ["data-ai"] });
