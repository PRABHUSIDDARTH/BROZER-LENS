// Reads the plain answer aloud with a voice that lives on this device. Some browsers also
// offer voices that send the text to a server; those are never used.
import { SPEECH } from "./words.js";

export class Speaker {
  constructor(onChange = () => {}) {
    this.engine = globalThis.speechSynthesis ?? null;
    this.engine?.addEventListener?.("voiceschanged", onChange);
    this.onChange = onChange;
    this.speaking = false;
  }

  voice(language) {
    const [short] = SPEECH[language].split("-");
    const voices = (this.engine?.getVoices() ?? []).filter((voice) => voice.localService && voice.lang.toLowerCase().replace("_", "-").startsWith(short));
    return voices.find((voice) => voice.lang.endsWith("IN")) ?? voices[0] ?? null;
  }

  say(text, language) {
    const voice = this.voice(language);
    if (!voice) return;
    this.stop();
    const speech = Object.assign(new SpeechSynthesisUtterance(text), { voice, lang: voice.lang, rate: 0.95 });
    const done = () => { this.speaking = false; this.onChange(); };
    speech.onend = done;
    speech.onerror = done;
    this.speaking = true;
    this.engine.speak(speech);
    this.onChange();
  }

  stop() {
    this.engine?.cancel();
    this.speaking = false;
  }
}
