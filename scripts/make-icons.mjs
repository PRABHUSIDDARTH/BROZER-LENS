#!/usr/bin/env node
// Draws the app icons from the mark. Needs Playwright and Chrome.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

mkdirSync("sites/lens/icons", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:#fff"><svg viewBox="0 0 100 100" width="${size}" height="${size}" style="display:block"><rect width="100" height="100" fill="#fff"/><rect x="24" y="33" width="52" height="7" rx="1.5" fill="#0b6b3a"/><rect x="20" y="45" width="60" height="17" rx="3" transform="rotate(-3 50 53)"/><rect x="24" y="68" width="34" height="7" rx="1.5" fill="#0b6b3a"/></svg>`);
  await page.screenshot({ path: `sites/lens/icons/${size}.png` });
}
await browser.close();
