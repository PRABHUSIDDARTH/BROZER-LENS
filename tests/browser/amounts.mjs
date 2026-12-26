#!/usr/bin/env node
// Measures how often an amount is read wrong, over fonts, sizes and weights.
// Build first. node tests/browser/amounts.mjs
import { chromium } from "playwright";
import { serve } from "../../scripts/serve.mjs";

const servers = process.argv.includes("--running") ? [] : [serve("lens", "127.0.0.1", 8080)];
const AMOUNTS = ["1,650", "300", "2,000", "12,500", "499", "799.00", "1,45,000", "3,300", "31,650", "7,350", "5,725", "8,088", "21,650", "935"];
const FONTS = ["Anek Latin", "Inter", "DejaVu Sans", "Noto Sans", "Liberation Sans", "Liberation Serif", "Ubuntu", "Roboto"];
const browser = await chromium.launch({ channel: "chrome" });
const lens = await browser.newPage();
await lens.goto("http://127.0.0.1:8080/");
const total = { sign: 0, plain: 0 };
const wrong = { sign: [], plain: [] };
for (const sign of ["₹", ""]) {
  for (const font of FONTS) {
    for (const [size, weight, look] of [[15, 400, ""], [17, 700, ""], [30, 700, ""], [16, 700, "background:#1a73e8;color:#fff;"]]) {
      const page = await browser.newPage({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 1.5 });
      await page.goto("http://127.0.0.1:8080/favicon.svg");
      const other = await browser.newPage({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 1.5 });
      await other.setContent(`<style>body{font:${weight} ${size}px "${font}";padding:16px}p{margin:0 0 12px;padding:9px;${look}}</style>${AMOUNTS.map((amount) => `<p>Total to pay ${sign}${amount}</p>`).join("")}`);
      const picture = await other.screenshot({ fullPage: true });
      await page.close();
      await other.close();
      await lens.setInputFiles("#file", { name: "a.png", mimeType: "image/png", buffer: picture });
      await lens.waitForSelector("#review:not([hidden])", { timeout: 60_000 });
      const read = await lens.evaluate(async () => (await import("./js/app.js")).lens.items.map((item) => item.text));
      AMOUNTS.forEach((amount) => {
        const kind = sign ? "sign" : "plain";
        total[kind] += 1;
        const at = AMOUNTS.indexOf(amount);
        const got = (read[at] ?? "").replace(/^.*pay\s*/i, "");
        if (got.replace(/[^\d.,]/g, "").replace(/[.,]$/, "") !== amount) wrong[kind].push(`${font} ${size}/${weight}${look ? " button" : ""}: ${sign}${amount} read as "${got}"`);
      });
      await lens.click("#another");
    }
  }
}
await browser.close();
servers.forEach((server) => server.close());
for (const kind of ["sign", "plain"]) console.log(`${kind === "sign" ? "With ₹" : "Without"}: ${total[kind] - wrong[kind].length} of ${total[kind]} right`);
console.log([...wrong.sign, ...wrong.plain].slice(0, 40).join("\n"));
