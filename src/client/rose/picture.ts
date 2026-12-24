import { chronicle } from "../../shared/chronicle.ts";
import type { NightRecord } from "../../shared/protocol.ts";
import { Renderer } from "../gl/renderer.ts";
import { DISPLAY, TEXT } from "../glass/props.ts";
import { Rose } from "./rose.ts";
import { dateOf } from "./story.ts";

const W = 1080, H = 1350;

/** The window and its story as one picture, sized for a phone. */
export async function picture(n: NightRecord, you: number): Promise<Blob> {
  const glass = document.createElement("canvas"), R = new Renderer(glass), rose = new Rose(R);
  R.resize(W, H, 1);
  rose.hang(n, { w: W, h: H, x: W / 2, y: 476, r: 448 }, you, { done: true });
  rose.draw(0, 3.2);
  const out = document.createElement("canvas"), c = out.getContext("2d")!;
  out.width = W;
  out.height = H;
  c.drawImage(glass, 0, 0);
  R.close();

  const shade = c.createLinearGradient(0, 900, 0, 1010);
  shade.addColorStop(0, "rgba(5,5,9,0)");
  shade.addColorStop(1, "rgba(5,5,9,0.84)");
  c.fillStyle = shade;
  c.fillRect(0, 900, W, H - 900);
  const story = chronicle(n), foot = H - 40;
  c.textAlign = "center";
  c.shadowColor = "#000";
  c.shadowBlur = 8;
  const fit = (text: string, font: (s: number) => string, size: number, width: number) => {
    for (; ; size -= 2) {
      c.font = font(size);
      if (c.measureText(text).width <= width || size < 24) return size;
    }
  };
  const wrap = (size: number) => {
    c.font = `400 ${size}px ${TEXT}`;
    return story.lines.flatMap((l) => {
      const rows = [""];
      for (const word of l.split(" ")) {
        const next = `${rows.at(-1)} ${word}`.trim();
        if (c.measureText(next).width > W - 130) rows.push(word);
        else rows[rows.length - 1] = next;
      }
      return rows;
    });
  };
  let size = 32, rows = wrap(size);
  while (rows.length * size * 1.27 > foot - 1064 - 74 && size > 22) rows = wrap((size -= 1));
  const tall = rows.length * size * 1.27, start = 1012 + Math.max(0, (foot - 1064 - 74 - tall) / 2);
  fit(story.title, (s) => `700 ${s}px ${DISPLAY}`, 66, W - 90);
  c.fillStyle = "#f7c948";
  c.fillText(story.title, W / 2, start);
  c.fillStyle = "#fff3d2";
  c.font = `400 ${size}px ${TEXT}`;
  rows.forEach((l, i) => c.fillText(l, W / 2, start + 52 + i * size * 1.27));
  c.fillStyle = "#d9c48c";
  c.font = `600 27px ${DISPLAY}`;
  c.fillText("The Mouse", W / 2, start + 62 + rows.length * size * 1.27);
  c.fillStyle = "#b7ad94";
  c.font = `600 24px ${TEXT}`;
  c.fillText(`Long Spoons  ·  ${dateOf(n.at)}  ·  ${location.host}`, W / 2, foot);
  return new Promise((ok, no) => out.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
}
