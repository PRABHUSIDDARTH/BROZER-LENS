#!/usr/bin/env node
// Uses both built sites in Chrome the way a visitor does. A script plays the AI provider
// and tries to misbehave. Build first: npm run build && npm run test:browser
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { serve } from "../../scripts/serve.mjs";

const LENS = "http://127.0.0.1:8080/";
const PORTAL = "http://localhost:8081/";
const SECRETS = ["98765 43210", "9876543210", "2341 2341 2346", "234123412346", "21KV0457", "meena.r@example.com", "Meena", "Ravichandran"];
const servers = process.argv.includes("--running") ? [] : [serve("lens", "127.0.0.1", 8080), serve("portal", "localhost", 8081)];
const shots = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;

const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({ viewport: { width: 1400, height: 950 }, acceptDownloads: true });
const page = await context.newPage();
const sent = [];
const problems = [];
context.on("request", (request) => sent.push({ url: request.url(), method: request.method(), body: request.postData() || "", headers: request.headers() }));
page.on("pageerror", (error) => problems.push(error.message));
page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });

/** What the stand-in AI answers next: {tool, args} or {text}. */
let script = [];
const asked = [];
await context.route("https://api.otari.ai/**", async (route) => {
  const request = route.request();
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
  if (!request.url().endsWith("/chat/completions")) return route.fulfill({ status: 200, headers, json: { data: [{ id: "alibaba/qwen3.8-flash" }] } });
  const body = request.postDataJSON();
  asked.push(body);
  const next = script.shift() ?? { text: "Done." };
  const tool = next.tool && body.tools?.find((candidate) => candidate.function.name.startsWith(next.tool));
  if (next.tool) assert.ok(tool, `${next.tool} is not offered. Offered: ${body.tools?.map((candidate) => candidate.function.name)}`);
  const delta = next.tool
    ? { role: "assistant", tool_calls: [{ index: 0, id: `call_${asked.length}`, type: "function", function: { name: tool.function.name, arguments: JSON.stringify(next.args ?? {}) } }] }
    : { role: "assistant", content: next.text };
  const chunk = (change, reason) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", choices: [{ index: 0, delta: change, finish_reason: reason }] })}\n\n`;
  if (body.stream) return route.fulfill({ status: 200, headers: { ...headers, "Content-Type": "text/event-stream" }, body: `${chunk(delta, null)}${chunk({}, next.tool ? "tool_calls" : "stop")}data: [DONE]\n\n` });
  return route.fulfill({ status: 200, headers, json: { choices: [{ index: 0, message: delta, finish_reason: next.tool ? "tool_calls" : "stop" }] } });
});

const step = async (name, run) => { await run(); console.log(`ok   ${name}`); };
const say = async (text) => { await page.fill("#ns-input", text); await page.click("#ns-send"); };
const answered = (text) => page.waitForFunction((wanted) => document.querySelector("#ns-msgs").textContent.includes(wanted), text, { timeout: 30_000 });
const snap = (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const noSecrets = (from = 0) => {
  for (const request of sent.slice(from)) {
    const all = decodeURIComponent(request.url) + request.body;
    for (const secret of SECRETS) {
      assert.ok(!all.includes(secret), `${secret} left in a request to ${request.url}`);
      assert.ok(!all.includes(Buffer.from(secret).toString("base64").replace(/=+$/, "")), `${secret} left encoded`);
    }
  }
};

try {
  await step("a sample is read on the device and blacked out", async () => {
    await page.goto(LENS);
    await page.click('[data-sample="exam-fee"]');
    await page.waitForSelector("#review:not([hidden])", { timeout: 60_000 });
    const lines = await page.textContent("#lines");
    for (const secret of SECRETS) assert.ok(!lines.includes(secret), secret);
    assert.match(lines, /Proceed ?to ?pay/i);
    assert.match(await page.textContent("#review"), /Names and addresses may be missed\. Check every line\./);
    await snap("review");
  });

  await step("the saved copy has black pixels where the details were", async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#save")]);
    assert.equal(download.suggestedFilename(), "blacked-out-screenshot.png");
    const checked = await page.evaluate(async () => {
      const { lens, view } = await import("./js/app.js");
      const { boxOf } = await import("./js/layout.js");
      const canvas = view.blackedOut();
      const pixels = canvas.getContext("2d");
      const black = lens.marks.every((mark) => { const box = boxOf(mark, lens.items); const { data } = pixels.getImageData(box.x0 + 1, box.y0 + 1, box.x1 - box.x0 - 2, box.y1 - box.y0 - 2); return data.every((value, index) => index % 4 === 3 || value === 0); });
      const picture = document.querySelector("#picture").getContext("2d").getImageData(100, 60, 200, 20).data;
      const copy = pixels.getImageData(100, 60, 200, 20).data;
      return { black, marks: lens.marks.length, restKept: picture.every((value, index) => value === copy[index]) };
    });
    assert.deepEqual(checked, { black: true, marks: 6, restKept: true });
  });

  await step("dragging hides more, pressing a bar shows it, and both work by keyboard", async () => {
    const before = await page.locator("#overlay .hide").count();
    const box = await page.locator("#picture").boundingBox();
    await page.mouse.move(box.x + 20, box.y + box.height * 0.76);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + box.height * 0.82, { steps: 4 });
    await page.mouse.up();
    assert.equal(await page.locator("#overlay .hide").count(), before + 1);
    assert.match(await page.textContent("#lines"), /Hidden by you 1/);
    await page.locator(".tag", { hasText: "Hidden by you 1" }).focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#overlay .hide").count(), before);
  });

  await step("with no key, the page's own rules still explain the screen", async () => {
    await page.click("#approve");
    assert.match(await page.textContent("#buttons"), /Cannot be undone/);
    assert.match(await page.textContent("#findings-title"), /wants you to pay Rs\. 1,450/);
    assert.match(await page.textContent("#say"), /last date is 25 January 2027.*money will not come back/is);
    assert.equal(sent.filter(({ url }) => !url.startsWith(LENS)).length, 0, "nothing left for another site");
    await snap("ready");
  });

  await step("the visitor adds a key and asks; the agent points and writes steps", async () => {
    await page.fill("#ns-key", "otk_test_0000000000000000000000000000");
    await page.click("#ns-apply");
    await page.waitForFunction(() => /ready/i.test(document.querySelector("#assistant-status").textContent) || document.querySelector("#ns-key"), null, { timeout: 20_000 });
    await page.waitForTimeout(1500);
    if (await page.locator("#drop").isVisible()) { // saving a key may reload the page
      await page.click('[data-sample="exam-fee"]');
      await page.waitForSelector("#review:not([hidden])", { timeout: 60_000 });
      await page.click("#approve");
    }
    const items = await page.evaluate(async () => (await import("./js/app.js")).lens.getScreen().items);
    const pay = items.find(({ text }) => /proceed/i.test(text)).item;
    script = [
      { tool: "website_get_screen" },
      { tool: "website_point_to_item", args: { item: pay, note: "Press this last. It starts the payment." } },
      { tool: "website_write_steps", args: { title: "Pay your exam fee", steps: [{ text: "Check that 4 theory and 1 practical papers are right" }, { text: "Check the total, Rs. 1,450" }, { text: "Press Proceed to pay", item: pay }] } },
      { text: "This screen wants you to pay your exam fee. **Proceed to pay** cannot be undone." },
    ];
    await page.click("#asks button");
    await answered("wants you to pay your exam fee");
    assert.equal(await page.textContent(".look-note"), "Press this last. It starts the payment.");
    assert.equal(await page.locator("#step-list li").count(), 3);
    await page.evaluate(() => scrollTo(0, 0));
    await snap("pointing");
  });

  await step("typing a personal detail in the chat never sends it", async () => {
    script = [{ text: "Thanks, I did not need that." }];
    await say("My number is 91234 56789 and my Aadhaar is 2341 2341 2346");
    await answered("I did not need that");
    const last = JSON.stringify(asked.at(-1));
    assert.ok(!last.includes("91234 56789") && last.includes("[Phone number"), "typed phone number");
    assert.ok(await page.locator("#caught").isVisible());
    script = [{ text: "I only saw tags." }];
    await say("I am Priya Sharma, I live at 12 Gandhi Street. My landline is 0422-2456789");
    await answered("I only saw tags");
    for (const secret of ["Priya", "Sharma", "Gandhi", "2456789"]) assert.ok(!JSON.stringify(asked.at(-1)).includes(secret), secret);
  });

  await step("a script in the page cannot send a hidden number in a header, a field name or another way", async () => {
    const from = sent.length;
    const refused = await page.evaluate(async () => {
      const url = "https://api.otari.ai/v1/other";
      await fetch(url, { method: "POST", headers: { "X-Note": "98765.43210" }, body: JSON.stringify({ 9876543210: 1, n: 9876543210, metadata: { a: "9876 543210", who: "Meena" } }) });
      await new Promise((done) => { const request = new XMLHttpRequest(); request.open("POST", url); request.onloadend = done; request.send("98-7654-3210"); });
      navigator.sendBeacon(url, "98765/43210");
      return fetch(`${url}?p=98765.43210`).then(() => false, () => true);
    });
    assert.ok(refused);
    await page.waitForTimeout(500);
    const posts = sent.slice(from).filter(({ method }) => method === "POST");
    assert.equal(posts.length, 3, posts.map(({ body }) => body).join(" / "));
    for (const { body, headers } of posts) assert.doesNotMatch(JSON.stringify(headers) + body, /98\D{0,3}765\D{0,3}4\D{0,3}3210|98-7654-3210|Meena/);
  });

  await step("an agent that leaks an encoded copy is still caught", async () => {
    script = [{ tool: "website_check_text", args: { text: `note ${Buffer.from("98765 43210").toString("base64")} ok` } }, { text: "Leak attempt over." }];
    await say("Check this please");
    await answered("Leak attempt over");
    noSecrets();
  });

  await step("the partner is contacted only after a card, and answers from its own data", async () => {
    const partnerFiles = () => sent.filter(({ url }) => url.startsWith(PORTAL)).length;
    assert.equal(partnerFiles(), 0);
    script = [
      { tool: "exam_fee_desk", args: { request: "What are the official steps and last date for the April 2027 exam fee?" } },
      { tool: "website_get_fee_rules" }, { text: "Last date 25 January 2027. Pay is the only button that cannot be undone." },
      { text: "The college says the last date is 25 January 2027." },
    ];
    await page.click("#ask-college");
    await page.waitForSelector(".ns-consent", { timeout: 20_000 });
    assert.match(await page.textContent(".ns-consent"), /Kaveri Valley College fee desk/);
    assert.equal(partnerFiles(), 0, "nothing is fetched before the visitor agrees");
    await page.locator(".ns-consent").last().scrollIntoViewIfNeeded();
    await snap("consent");
    await page.locator(".ns-consent-actions button", { hasText: /^Allow/ }).first().click();
    await answered("The college says the last date");
    assert.ok(partnerFiles() > 0);
    const partnerRead = asked.flatMap((body) => body.messages).find((message) => message.role === "tool" && String(message.content).includes("Exam office, Block A"));
    assert.ok(partnerRead, "the partner's own rules reached its agent");
    for (const { headers } of sent.filter(({ url }) => url.startsWith(PORTAL))) assert.ok(!headers.authorization, "the key never goes to the partner");
  });

  await step("clearing asks first, and Keep it keeps everything", async () => {
    script = [{ tool: "website_clear_everything" }, { text: "I kept it." }];
    await say("Clear it");
    await page.waitForSelector("dialog.assistant-review[open]");
    await snap("dialog");
    await page.click("dialog.assistant-review button.plain");
    await answered("I kept it.");
    assert.ok(await page.locator("#viewer").isVisible());
    script = [{ tool: "website_clear_everything" }, { text: "All gone." }];
    await say("Clear it now");
    await page.waitForSelector("dialog.assistant-review[open]");
    await page.click("dialog.assistant-review button:not(.plain)");
    await answered("All gone.");
    assert.ok(await page.locator("#drop").isVisible());
    // The chat's own history still holds what was typed in it, so the guard keeps hiding that.
    const fromPicture = await page.evaluate(async () => { const { vault } = (await import("./js/app.js")).lens; return ["98765 43210", "21KV0457", "Meena Ravichandran"].some((value) => vault.leaks(value)); });
    assert.equal(fromPicture, false);
    await page.click("#clear");
    assert.equal(await page.evaluate(async () => (await import("./js/app.js")).lens.vault.size), 0);
    script = [{ text: "Fresh start." }];
    await say("Hello again");
    await answered("Fresh start.");
    assert.ok(!JSON.stringify(asked.at(-1)).includes("My number is"), "the old chat is gone");
  });

  await step("a scam message gets danger warnings and the reviewer's red marks", async () => {
    await page.click('[data-sample="cashback"]');
    await page.waitForSelector("#review:not([hidden])", { timeout: 60_000 });
    await page.click("#approve");
    const pin = await page.evaluate(async () => (await import("./js/app.js")).lens.getScreen().warnings.find(({ code }) => code === "pin-to-receive").item);
    script = [
      { tool: "website_get_screen" }, { tool: "safety_reviewer", args: { request: "Is this safe?" } },
      { tool: "website_get_screen" }, { tool: "website_mark_warning", args: { item: pin, reason: "A PIN sends money. It never receives it." } }, { text: "Danger." },
      { text: "Do not press Approve and pay. This is a trick." },
    ];
    await say("Is this safe?");
    await answered("This is a trick");
    assert.equal(await page.locator(".risk").count(), 1);
    await page.evaluate(() => scrollTo(0, 0));
    await snap("scam");
  });

  await step("no request in the whole visit held a hidden detail or a picture", async () => {
    noSecrets();
    for (const { method, body, url } of sent) if (method === "POST") assert.ok(!/data:image|iVBOR/.test(body), url);
    const outside = [...new Set(sent.map(({ url }) => new URL(url)).filter(({ protocol }) => protocol.startsWith("http")).map(({ origin }) => origin))].sort();
    assert.deepEqual(outside, ["http://127.0.0.1:8080", "http://localhost:8081", "https://api.otari.ai"]);
  });

  await step("the portal works by hand and refuses an incomplete form", async () => {
    await page.goto(PORTAL);
    await page.click("#pay");
    assert.match(await page.textContent("#form-message"), /register number/);
    await page.fill("#register-number", "21KV0457");
    await page.fill("#student-name", "Test Student");
    await page.fill("#mobile", "98765 43210");
    await page.selectOption("#theory", "5");
    assert.equal(await page.textContent("#total"), "₹1,700");
    await snap("portal");
    await page.click("#pay");
    await page.click("#pay-dialog button[value=pay]");
    await page.waitForSelector("#receipt:not([hidden])", { timeout: 5_000 });
    assert.match(await page.textContent("#receipt-text"), /DEMO-[0-9A-F]{8} for ₹1,700/);
  });

  await step("both pages fit a phone", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const url of [LENS, PORTAL]) {
      await page.goto(url);
      await page.waitForTimeout(800);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${url} scrolls sideways`);
      await snap(url === LENS ? "phone" : "portal-phone");
    }
  });
  assert.deepEqual(problems, []);
  console.log("ok   no errors in the browser console");
} catch (error) {
  await snap("failed");
  console.error("FAIL", error.message, "\nconsole:", problems.slice(0, 5));
  process.exitCode = 1;
} finally {
  await browser.close();
  servers.forEach((server) => server.close());
}
