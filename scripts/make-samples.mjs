#!/usr/bin/env node
// Turns samples-src/*.html into the sample screenshots. Needs Playwright and Chrome.
import { readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ deviceScaleFactor: 1.5 });
for (const file of readdirSync("samples-src")) {
  await page.goto(pathToFileURL(resolve("samples-src", file)).href);
  const width = await page.evaluate(() => document.body.offsetWidth);
  await page.setViewportSize({ width, height: 400 });
  await page.screenshot({ path: `sites/lens/samples/${file.replace(".html", ".png")}`, fullPage: true });
}
await browser.close();
