/** Puts several screenshots on one sheet. Usage: tsx scripts/sheet.ts out columns width a.png b.png ... (names inside shots/) */
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const [out, cols, width, ...files] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: Number(width), height: 400 } });
await page.setContent(`<style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;font:12px sans-serif;color:#fff}img{width:100%;display:block}</style>` +
  files.map((f) => `<div>${f}<img src="data:image/png;base64,${readFileSync(`shots/${f}.png`).toString("base64")}"></div>`).join(""));
await page.screenshot({ path: `shots/${out}.png`, fullPage: true });
await browser.close();
