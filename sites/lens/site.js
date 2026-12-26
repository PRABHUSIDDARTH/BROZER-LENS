import { AssistantMount } from "./js/assistant-mount.js";

await new AssistantMount({
  greeting: "Add a screenshot, or paste a message you are unsure about, and ask me what it wants. I only see text you approved.",
  noKey: "To chat, add your own AI provider key in the settings below. Reading, blacking out and the rule checks work without one.",
  dialogs: {
    clear_everything: { title: "Clear everything?", sentence: "The screenshot, its text, the steps and the hidden details will be forgotten. This cannot be undone. The chat stays until you press New chat.", confirm: "Clear everything", decline: "Keep it" },
  },
  details: () => ({}),
}).start();
