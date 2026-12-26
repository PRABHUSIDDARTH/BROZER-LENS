// Reads the text in a picture on the visitor's own device. The engine and its language
// files come from this site; the picture is never uploaded.
import Tesseract from "../vendor/tesseract/tesseract.esm.min.js";
import { flatten } from "./flatten.js";
import { fixRupee } from "./rupee.js";

const FOLDER = new URL("../vendor/tesseract/", import.meta.url).href;

export class Reader {
  #worker = null;
  #languages = "";

  async #start(languages, onProgress) {
    if (this.#worker && this.#languages === languages) return this.#worker;
    await this.#worker?.terminate();
    this.#worker = null;
    this.#worker = await Tesseract.createWorker(languages.split("+"), 1, {
      workerPath: `${FOLDER}worker.min.js`, corePath: `${FOLDER}tesseract-core-simd-lstm.js`, langPath: FOLDER.replace(/\/$/, ""),
      workerBlobURL: false, logger: (message) => onProgress(message),
    });
    this.#languages = languages;
    // Page segmentation 11 finds scattered text, which suits a screen better than a book page.
    await this.#worker.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1" });
    return this.#worker;
  }

  /**
   * :param source: A canvas with the picture.
   * :return: Lines of words {text, confidence, box}, in the picture's own pixels.
   */
  async read(source, languages, onProgress = () => {}) {
    const worker = await this.#start(languages, onProgress);
    const { canvas, scale } = Reader.prepare(source);
    const { data } = await worker.recognize(canvas);
    const image = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
    const ink = (x, y) => image[(y * canvas.width + x) * 4];
    return data.lines.map((line) => line.words.map((word) => ({
      text: fixRupee(word, ink), confidence: word.confidence,
      box: { x0: word.bbox.x0 / scale, y0: word.bbox.y0 / scale, x1: word.bbox.x1 / scale, y1: word.bbox.y1 / scale },
    })));
  }

  /** Enlarge a small picture and clean it for reading. */
  static prepare(source) {
    const scale = Math.min(Math.max(1, 1900 / source.width), 2.5, 3800 / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(source.width * scale);
    canvas.height = Math.round(source.height * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    // A phone screenshot is narrow, so its letters are large for its width.
    const reach = Math.round(canvas.width / (source.height > source.width * 1.3 ? 30 : 62));
    flatten(image.data, canvas.width, canvas.height, reach);
    context.putImageData(image, 0, 0);
    return { canvas, scale };
  }
}
