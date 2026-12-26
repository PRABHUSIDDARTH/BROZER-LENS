#!/usr/bin/env node
// What a visitor gets without an AI key: the plain answer, three languages, checks with
// two other sites, reading aloud, and the two quicker ways to bring a screen in.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import { serve } from "../../scripts/serve.mjs";

const LENS = "http://127.0.0.1:8080/";
const servers = [serve("lens", "127.0.0.1", 8080), serve("portal", "localhost", 8081)];
const browser = await chromium.launch({ channel: "chrome", args: ["--auto-select-desktop-capture-source=Entire screen", "--use-fake-ui-for-media-stream"] });
const context = await browser.newContext({ viewport: { width: 1400, height: 950 }, serviceWorkers: "allow" });

// Nijama is another team's live site. Here a stand-in answers on its address, through the
// organisers' own bridge code, in the shape that Nijama's public files describe.
const asked = [];
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
await context.route("https://nijama.tnjobs.site/**", (route) => {
  const { pathname } = new URL(route.request().url());
  if (pathname === "/bridge/bridge-actions.js") {
    return route.fulfill({ contentType: "text/javascript", body: `export const registerActions = (actions) => actions.register({
      name: "check_offer_text", description: "Check an offer.", effect: "read", availability: "bridge", callerOrigins: ["*"],
      inputSchema: { type: "object", additionalProperties: false, required: ["text"], properties: { text: { type: "string", minLength: 10, maxLength: 6000 }, language: { type: "string", enum: ["ta", "en"] } } },
      execute: async (args) => { await fetch("/asked", { method: "POST", body: JSON.stringify(args) }); return { verdict: "do_not_pay", verdict_label: "Do not pay", verdict_says: "Signs of a scam.", reasons: [{ rule: "fee", level: "high", says: "It asks for money to join.", message_words: null }], pay_check: null, company_check: null, what_to_do: [] }; },
    });` });
  }
  if (pathname === "/asked") { asked.push(route.request().postDataJSON()); return route.fulfill({ status: 204 }); }
  return route.fulfill({ contentType: types[extname(pathname)] ?? "text/plain", body: readFileSync(join("dist/lens", pathname)) });
});

const page = await context.newPage();
const problems = [];
page.on("pageerror", (error) => problems.push(error.message));
page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
const step = async (name, run) => { await run(); console.log(`ok   ${name}`); };
const open = async (sample) => {
  if (await page.locator("#another").isVisible()) await page.click("#another");
  await page.click(`[data-sample="${sample}"]`);
  await page.waitForSelector("#review:not([hidden])", { timeout: 60_000 });
  await page.click("#approve");
};
const answered = () => page.waitForSelector('#other-answer:not([hidden]):not([data-verdict="asking"])', { timeout: 20_000 });

try {
  await step("a fee screen that differs from the college's own site is caught, after a card", async () => {
    await page.goto(LENS);
    await open("fake-fee");
    await page.click("#other-sites button");
    assert.match(await page.textContent("dialog"), /http:\/\/localhost:8081.*4 theory, 1 practical.*Nothing else/s);
    await page.click("dialog .plain");
    assert.ok(await page.locator("#other-answer").isHidden(), "saying no asks nobody");
    await page.click("#other-sites button");
    await page.click("dialog .button");
    await answered();
    assert.equal(await page.getAttribute("#other-answer", "data-verdict"), "different");
    assert.match(await page.textContent("#other-answer"), /Rs\. 4,450₹1,450Different/);
  });

  await step("the real fee screen matches", async () => {
    await open("exam-fee");
    await page.click("#other-sites button");
    await page.click("dialog .button");
    await answered();
    assert.equal(await page.getAttribute("#other-answer", "data-verdict"), "same");
  });

  await step("a job offer goes to Nijama without the visitor's details", async () => {
    await open("job-offer");
    assert.match(await page.textContent("#findings-title"), /looks like a trick/);
    await page.click("#other-sites button");
    const card = await page.textContent("dialog pre");
    await page.click("dialog .button");
    await answered();
    assert.match(await page.textContent("#other-answer"), /Do not pay.*asks for money to join/s);
    assert.equal(asked.length, 1);
    assert.equal(asked[0].text, card, "what is sent is what the card showed");
    assert.match(asked[0].text, /28,000/);
    for (const secret of ["Karthik", "Rakesh", "90031"]) assert.ok(!asked[0].text.includes(secret), secret);
  });

  await step("the page and the answer change to Tamil and Hindi, and stay so", async () => {
    await page.selectOption("#page-language", "ta");
    assert.match(await page.textContent("#findings-title"), /ஏமாற்று/);
    assert.match(await page.textContent("#warnings"), /பணம் கேட்கிறது/);
    await page.reload();
    assert.equal(await page.getAttribute("html", "lang"), "ta");
    assert.equal(await page.inputValue("#language"), "eng+tam");
    await page.selectOption("#page-language", "hi");
    assert.match(await page.textContent("#review-title"), /जाँचें/);
    const english = await page.evaluate(() => [...document.querySelectorAll("[data-t]")].filter((element) => element.textContent.length > 12 && !/[\u0900-\u097f]/.test(element.textContent)).map((element) => element.dataset.t));
    assert.deepEqual(english, []);
    await page.selectOption("#page-language", "en");
  });

  await step("reading aloud uses only a voice on the device", async () => {
    await page.addInitScript(() => {
      const engine = new EventTarget();
      engine.spoken = [];
      engine.getVoices = () => globalThis.testVoices ?? [];
      engine.cancel = () => {};
      engine.speak = (speech) => engine.spoken.push(speech.text);
      Object.defineProperty(globalThis, "speechSynthesis", { value: engine });
      globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    });
    await page.reload();
    await page.selectOption("#language", "eng");
    await page.evaluate(() => { globalThis.testVoices = [{ lang: "en-IN", localService: false }]; });
    await open("cashback");
    assert.ok(await page.locator("#listen").isHidden(), "a voice on a server is not offered");
    await page.evaluate(() => { globalThis.testVoices = [{ lang: "en-IN", localService: true }]; speechSynthesis.dispatchEvent(new Event("voiceschanged")); });
    await page.click("#listen");
    assert.match((await page.evaluate(() => speechSynthesis.spoken))[0], /^Stop\. This looks like a trick\. What to do now Do not pay/);
  });

  await step("a screenshot shared from another app opens, once, and is not kept", async () => {
    await page.goto(LENS);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.evaluate(async () => {
      const picture = await (await fetch("samples/cashback.png")).blob();
      const files = new DataTransfer();
      files.items.add(new File([picture], "screen.png", { type: "image/png" }));
      const form = Object.assign(document.createElement("form"), { method: "post", action: "share", enctype: "multipart/form-data" });
      const field = Object.assign(document.createElement("input"), { type: "file", name: "screen" });
      field.files = files.files;
      form.append(field);
      document.body.append(form);
      form.submit();
    });
    await page.waitForSelector("#review:not([hidden])", { timeout: 60_000 });
    assert.equal(page.url(), LENS);
    assert.equal(await page.evaluate(async () => (await caches.keys()).length), 0);
    await page.goto(`${LENS}?shared`);
    await page.waitForTimeout(1500);
    assert.ok(await page.locator("#drop").isVisible(), "a second visit finds nothing");
  });

  await step("a captured window is read like a screenshot, and the capture stops", async () => {
    await page.evaluate(async () => {
      const picture = await createImageBitmap(await (await fetch("samples/fake-fee.png")).blob());
      const canvas = Object.assign(document.createElement("canvas"), { width: picture.width, height: picture.height });
      const draw = () => canvas.getContext("2d").drawImage(picture, 0, 0);
      draw();
      setInterval(draw, 50);
      navigator.mediaDevices.getDisplayMedia = async () => (globalThis.testStream = canvas.captureStream(20));
    });
    await page.click("#capture");
    await page.waitForSelector("#review:not([hidden])", { timeout: 60_000 });
    assert.match(await page.textContent("#lines"), /Total to pay Rs\. 4,450/);
    assert.ok(await page.evaluate(() => globalThis.testStream.getTracks().every((track) => track.readyState === "ended")));
  });

  await step("the college's page runs the same guard", async () => {
    await page.goto("http://localhost:8081/");
    await page.fill("#student-name", "Meena Ravichandran");
    await page.fill("#mobile", "98765 43210");
    await page.press("#mobile", "Tab");
    const refused = await page.evaluate(() => fetch("https://api.otari.ai/x?who=9876543210").then(() => false, (error) => /hidden detail/.test(error.message)));
    assert.ok(refused);
  });

  await step("no errors in the browser console", async () => assert.deepEqual(problems, []));
} catch (error) {
  console.error("FAIL", error.message, problems);
  await page.screenshot({ path: "/tmp/without-key-failed.png" }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  servers.forEach((server) => server.close());
}
