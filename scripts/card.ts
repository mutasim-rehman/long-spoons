/** Photographs the front door, without its buttons, as the picture people see when somebody shares a link. Usage: tsx scripts/card.ts [seconds] [seat of honour] */
import { statSync } from "node:fs";
import { launch, Robot } from "./robot.ts";
const after = Number(process.argv[2] ?? 9), guest = process.argv[3] ?? "fox", browser = await launch(), r = new Robot({ name: "You", size: [1200, 630] });
await r.open(browser, "http://localhost:5173/");
await r.page.evaluate((g) => localStorage.setItem("guest", g), guest);
await r.page.reload();
await r.page.waitForSelector("#door .pane");
await r.page.addStyleTag({ content: "#door .me, #door .go, #door .crowd, #tools { display: none } #door .rule { font-size: 31px; margin: 0; padding: 2px 6px 6px } #door .card { width: 590px; padding: 12px 14px 13px }" });
await r.page.waitForTimeout(after * 1000);
await r.page.screenshot({ path: "public/card.jpg", type: "jpeg", quality: 84 });
console.log(`public/card.jpg, ${(statSync("public/card.jpg").size / 1000).toFixed(0)} kB ${r.errors.join(" | ")}`);
await browser.close();
