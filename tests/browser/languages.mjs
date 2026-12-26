#!/usr/bin/env node
// Reads real pictures of Tamil and Hindi screens and checks what is hidden and flagged.
// Build first. node tests/browser/languages.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { serve } from "../../scripts/serve.mjs";

const server = process.argv.includes("--running") ? null : serve("lens", "127.0.0.1", 8080);
const font = (name, file) => `@font-face{font-family:${name};src:url(data:font/woff2;base64,${readFileSync(new URL(`../../sites/lens/fonts/${file}`, import.meta.url)).toString("base64")})}`;
const style = `${font("La", "anek-latin.woff2")}${font("Ta", "anek-tamil.woff2")}${font("Hi", "anek-devanagari.woff2")}
body{margin:0;padding:22px;font:17px/1.6 La,Ta,Hi}b{display:inline-block;padding:10px 24px;margin-right:60px;background:#1a5fb4;color:#fff}td{border:1px solid #bbb;padding:8px 14px}table{border-collapse:collapse}`;
const table = (rows) => `<table>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</table>`;

const SCREENS = [
  { name: "Tamil form", language: "eng+tam", hidden: ["அருண்", "முருகன்", "2341", "14/08/2005"], final: 1, warnings: [],
    body: `${table([["மாணவர் பெயர்", "அருண் செல்வம்"], ["பிறந்த தேதி", "14/08/2005"], ["தந்தை பெயர்", "செல்வம் முருகன்"], ["ஆதார் எண்", "2341 2341 2346"]])}<p>சமர்ப்பித்த பின் மாற்ற முடியாது.</p><b>சமர்ப்பிக்கவும்</b>` },
  { name: "Tamil scam message", language: "eng+tam", hidden: [], final: 1, warnings: ["pin-to-receive", "pressure", "share-code"],
    body: "<p>₹2,000 பெற உங்கள் UPI பின் எண்ணை உள்ளிடவும்.</p><p>10 நிமிடத்தில் உங்கள் கணக்கு முடக்கப்படும்.</p><p>OTP எண்ணை எங்கள் முகவரிடம் பகிரவும்.</p><b>பணம் செலுத்து</b>" },
  { name: "Hindi form", language: "eng+hin", hidden: ["राहुल", "महेश", "50100234567890", "14/08/2005"], final: 1, warnings: [],
    body: `${table([["आवेदक का नाम", "राहुल शर्मा"], ["जन्म तिथि", "14/08/2005"], ["पिता का नाम", "महेश शर्मा"], ["खाता संख्या", "50100234567890"]])}<p>सभी जानकारी जांच लें।</p><b>जमा करें</b>` },
  { name: "Hindi scam message", language: "eng+hin", hidden: [], final: 0, warnings: ["pin-to-receive", "pressure", "share-code"],
    body: "<p>₹2,000 पाने के लिए अपना UPI पिन डालें।</p><p>10 मिनट में आपका खाता बंद हो जाएगा।</p><p>OTP हमारे एजेंट को बताएं।</p><b>स्वीकार करें</b>" },
];

const browser = await chromium.launch({ channel: "chrome" });
try {
  const lens = await browser.newPage();
  await lens.goto("http://127.0.0.1:8080/");
  for (const screen of SCREENS) {
    const page = await browser.newPage({ viewport: { width: 720, height: 420 }, deviceScaleFactor: 1.5 });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>${style}</style>${screen.body}`);
    await page.evaluate(() => document.fonts.ready);
    const buffer = await page.screenshot({ fullPage: true });
    await page.close();
    await lens.selectOption("#language", screen.language);
    await lens.setInputFiles("#file", { name: "screen.png", mimeType: "image/png", buffer });
    await lens.waitForSelector("#review:not([hidden])", { timeout: 90_000 });
    const result = await lens.evaluate(async () => {
      const { lens: state } = await import("./js/app.js");
      const { buttons, warnings } = state.assessment();
      return { text: state.safeItems().map((item) => item.text).join("\n"), final: buttons.filter((button) => button.level === "final").length, warnings: warnings.map((warning) => warning.code).sort() };
    });
    for (const value of screen.hidden) assert.ok(!result.text.includes(value), `${screen.name}: ${value} is still readable in\n${result.text}`);
    assert.equal(result.final, screen.final, `${screen.name}: buttons`);
    assert.deepEqual(result.warnings, screen.warnings, screen.name);
    console.log(`ok   ${screen.name}`);
    await lens.click("#another");
  }
} catch (error) {
  console.error("FAIL", error.message);
  process.exitCode = 1;
} finally {
  await browser.close();
  server?.close();
}
