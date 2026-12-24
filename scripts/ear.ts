/**
 * The part of `listen.ts` that runs inside the browser. It plays a scene into memory instead of a speaker,
 * much faster than real time, and then measures what came out.
 */
import { Sound } from "../src/client/audio/sound.ts";
import type { World } from "../src/client/game/world.ts";
import { rng } from "../src/shared/math.ts";
import type { StrangerId } from "../src/shared/strangers.ts";

const RATE = 44100;
export interface Heard { name: string; seconds: number; loud: number; peak: number; clipped: number; low: number; mid: number; high: number; left: number; tail: number; png: string; wav: string }
export interface Take {
  name: string;
  seconds: number;
  scene: "door" | "dusk" | "dawn" | "grey" | "waiting" | StrangerId;
  /** How well fed the table is at the start and the end. */
  fed?: [number, number];
  /** Leave only these channels up. */
  solo?: ("choir" | "strings" | "tune" | "drums" | "drone" | "events")[];
  /** Method names and arguments, by the second. */
  events?: [at: number, name: string, ...args: unknown[]][];
  /** Mouths that open, by the second. */
  opens?: [at: number, chair: number][];
  picture?: boolean;
  wav?: boolean;
}

export async function hear(take: Take): Promise<Heard> {
  const r = rng(5);
  Math.random = r;
  const ctx = new OfflineAudioContext(2, Math.ceil(take.seconds * RATE), RATE);
  let t = 0;
  const sound = new Sound(ctx, () => t);
  sound.quiet = false;
  if (take.solo) for (const k of ["choir", "strings", "tune", "drums", "drone", "events"] as const) if (!take.solo.includes(k)) sound.desk[k] = 0;
  const [a, b] = take.fed ?? [0.6, 0.85], events = [...(take.events ?? [])].sort((x, y) => x[0] - y[0]);
  const who = (["door", "dusk", "dawn", "grey", "waiting"].includes(take.scene) ? (take.scene === "waiting" ? "king" : null) : take.scene) as StrangerId | null;
  const mouths = Array.from({ length: 7 }, (_, i) => ({ full: 0, open: 0, here: i < 6 || !!who, guest: i === 6 }));
  for (; t < take.seconds; t += 1 / 60) {
    const level = a + (b - a) * (t / take.seconds);
    mouths.forEach((m, i) => {
      m.full = Math.max(0, Math.min(1, level + ((i * 37) % 7 - 3) * 0.05));
      const open = take.opens?.some(([at, chair]) => chair === i && t > at && t < at + 0.7) ? 1 : 0;
      m.open += (open - m.open) * 0.15;
    });
    const w = {
      phase: take.scene === "dawn" || take.scene === "grey" ? "window" : "supper", code: "ear", hour: 1, hours: [], stranger: who, sated: false,
      kingWaits: take.scene === "waiting", record: { strangers: [{ fed: take.scene === "dawn" ? 1 : 0.4 }] }, light: level, clock: t, faces: mouths,
    } as unknown as World;
    sound.mood(w, take.scene !== "door", mouths);
    while (events.length && events[0][0] <= t) {
      const [, name, ...args] = events.shift()!;
      (sound as unknown as Record<string, (...a: unknown[]) => void>)[name](...args);
    }
  }
  const out = await ctx.startRendering(), L = out.getChannelData(0), R = out.getChannelData(1);
  return { name: take.name, seconds: take.seconds, ...(await measure(out)), png: take.picture ? picture(L, R, take.name) : "", wav: take.wav ? wav(L, R) : "" };
}

const db = (x: number) => 10 * Math.log10(x + 1e-12);
async function measure(b: AudioBuffer) {
  const L = b.getChannelData(0), R = b.getChannelData(1), n = L.length;
  let peak = 0, clipped = 0, el = 0, er = 0, last = 0;
  for (let i = 2; i < n; i++) {
    const x = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    peak = Math.max(peak, x);
    if (x >= 0.999) clipped++;
    el += L[i] * L[i];
    er += R[i] * R[i];
    if (x > 0.003) last = i;
  }
  // Loudness the way radio stations measure it: ears are deaf to rumble and sharp around 3 kHz, and silence does not count.
  const k = new OfflineAudioContext(2, n, b.sampleRate), s = k.createBufferSource(), hi = k.createBiquadFilter(), lo = k.createBiquadFilter();
  s.buffer = b;
  hi.type = "highshelf"; hi.frequency.value = 1500; hi.gain.value = 4;
  lo.type = "highpass"; lo.frequency.value = 38; lo.Q.value = 0.5;
  s.connect(hi).connect(lo).connect(k.destination);
  s.start();
  const w = await k.startRendering(), wl = w.getChannelData(0), wr = w.getChannelData(1), block = Math.floor(b.sampleRate * 0.4), hop = block >> 2, blocks: number[] = [];
  for (let i = 0; i + block < n; i += hop) {
    let e = 0;
    for (let j = i; j < i + block; j++) e += wl[j] * wl[j] + wr[j] * wr[j];
    blocks.push(e / block);
  }
  const mean = (list: number[]) => list.reduce((p, c) => p + c, 0) / (list.length || 1), heard = blocks.filter((e) => db(e) > -70), gate = mean(heard) / 10;
  const loud = db(mean(heard.filter((e) => e > gate))) - 0.69;
  const f = bands(L);
  return { loud, peak: 2 * db(peak), clipped, ...f, left: db(el) - db(er), tail: last / b.sampleRate };
}

/** A fast Fourier transform, in place. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, half = len >> 1;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(ang * k), s = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
        re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
      }
    }
  }
}
const SIZE = 4096;
function frames(x: Float32Array, hop: number, each: (power: Float64Array, i: number) => void) {
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE), p = new Float64Array(SIZE / 2);
  for (let i = 0, f = 0; i + SIZE <= x.length; i += hop, f++) {
    for (let j = 0; j < SIZE; j++) { re[j] = x[i + j] * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / SIZE)); im[j] = 0; }
    fft(re, im);
    for (let j = 0; j < SIZE / 2; j++) p[j] = re[j] * re[j] + im[j] * im[j];
    each(p, f);
  }
}
function bands(x: Float32Array) {
  let low = 0, mid = 0, high = 0;
  frames(x, SIZE, (p) => p.forEach((e, j) => { const f = (j * RATE) / SIZE; if (f < 250) low += e; else if (f < 2000) mid += e; else high += e; }));
  const all = low + mid + high || 1;
  return { low: low / all, mid: mid / all, high: high / all };
}

/** Time runs left to right, pitch runs up, brightness is loudness. Faint lines mark every D. */
function picture(L: Float32Array, R: Float32Array, name: string): string {
  const x = L.map((v, i) => (v + R[i]) / 2), hop = Math.floor(x.length / 900), H = 230, c = document.createElement("canvas");
  c.width = 900; c.height = H;
  const g = c.getContext("2d")!, img = g.createImageData(900, H), lowest = 55, octaves = 7.4;
  frames(x, hop, (p, f) => {
    for (let y = 0; y < H; y++) {
      const hz = lowest * 2 ** ((1 - y / H) * octaves), bin = (hz * SIZE) / RATE, wide = Math.max(1, (bin * octaves * 0.7) / H);
      let e = 0, n = 0;
      for (let j = Math.floor(bin); j <= bin + wide && j < SIZE / 2; j++, n++) e += p[j];
      const v = Math.max(0, Math.min(1, (db(e / n) + 4) / 58)), k = (y * 900 + f) * 4;
      if (f >= 900) continue;
      img.data[k] = 255 * Math.min(1, v * 1.7); img.data[k + 1] = 255 * Math.max(0, v * 1.5 - 0.35); img.data[k + 2] = 255 * Math.max(0.09, v < 0.5 ? v * 0.8 : 0.4 + (v - 0.5) * 1.2); img.data[k + 3] = 255;
    }
  });
  g.putImageData(img, 0, 0);
  g.fillStyle = "#ffffff22";
  for (let m = 38; m < 120; m += 12) g.fillRect(0, H * (1 - Math.log2((440 * 2 ** ((m - 69) / 12)) / lowest) / octaves), 900, 1);
  g.fillStyle = "#fff";
  g.font = "13px sans-serif";
  g.fillText(name, 8, 16);
  return c.toDataURL("image/png");
}

function wav(L: Float32Array, R: Float32Array): string {
  const n = L.length, b = new DataView(new ArrayBuffer(44 + n * 4)), text = (at: number, s: string) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); b.setUint32(4, 36 + n * 4, true); text(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true);
  b.setUint32(24, RATE, true); b.setUint32(28, RATE * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); text(36, "data"); b.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (const [k, ch] of [L, R].entries()) b.setInt16(44 + i * 4 + k * 2, Math.max(-1, Math.min(1, ch[i])) * 32767, true);
  let s = "";
  const u = new Uint8Array(b.buffer);
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
}
