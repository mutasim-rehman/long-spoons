import { clamp, rng } from "../../shared/math.ts";

/**
 * The instruments. No recordings: every sound is worked out here.
 *
 * Phones have to play this too, so anything costly is shared. Sounds that stand in the same place share
 * one set of wires, singers with the same size of head share a mouth, and strings are made in advance.
 */
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface Hit { at: number; gain?: number; pan?: number; /** How much goes to the far end of the room. */ room?: number }
export type Lead = "lute" | "glass" | "pipe" | "fiddle";

type Wave = Float32Array<ArrayBuffer>;
const RATE = 44100, STRINGS = [38, 43, 48, 53, 58, 63, 68, 73, 78, 84];
const stock = { bright: [] as Wave[], dull: [] as Wave[], glass: new Float32Array(0) as Wave, hiss: new Float32Array(0) as Wave };
function* forge() {
  const r = rng(77);
  for (const midi of STRINGS) {
    const raw = string(RATE, hz(midi), r);
    stock.bright.push(soften(raw, 5200));
    stock.dull.push(soften(raw, 2100));
    yield;
  }
  stock.glass = ting(RATE);
  yield;
  stock.hiss = Float32Array.from({ length: RATE * 2 }, () => r() * 2 - 1);
}
const work = forge();
/** Make the instruments while the title is on screen, one at a time, so the page never stutters. */
export function tuneUp() {
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(fn) : setTimeout(fn, 50));
  const go = () => { if (!work.next().done) idle(go); };
  idle(go);
}

export class Band {
  /** Everything goes through here. */
  readonly out: GainNode;
  private readonly room: ConvolverNode;
  private readonly strings: Record<"bright" | "dull", AudioBuffer[]>;
  private readonly glass: AudioBuffer;
  private readonly hiss: AudioBuffer;
  private readonly places = new Map<number, AudioNode>();
  private readonly waves: Record<"throat" | "pipe" | "fiddle", PeriodicWave>;

  constructor(readonly ctx: BaseAudioContext, to: AudioNode) {
    while (!work.next().done);
    this.out = ctx.createGain();
    // The last thing before the speaker: catches the moments when everything happens at once.
    const low = ctx.createBiquadFilter(), limit = ctx.createDynamicsCompressor();
    low.type = "highpass";
    low.frequency.value = 45;
    for (const [k, v] of Object.entries({ threshold: -14, knee: 8, ratio: 7, attack: 0.003, release: 0.16 })) (limit as unknown as Record<string, AudioParam>)[k].value = v;
    this.out.connect(low).connect(limit).connect(to);

    this.room = ctx.createConvolver();
    this.room.buffer = hall(ctx, rng(5));
    this.room.connect(this.out);

    const mono = (data: Wave) => {
      const b = ctx.createBuffer(1, data.length, RATE);
      b.copyToChannel(data, 0);
      return b;
    };
    this.strings = { bright: stock.bright.map(mono), dull: stock.dull.map(mono) };
    this.glass = mono(stock.glass);
    this.hiss = mono(stock.hiss);
    const wave = (n: number, level: (i: number) => number) => ctx.createPeriodicWave(new Float32Array(n), Float32Array.from({ length: n }, (_, i) => (i ? level(i) : 0)));
    this.waves = {
      // A voice before it reaches the mouth: many overtones, each a little weaker than the last.
      throat: wave(40, (i) => 1 / i ** 1.25),
      pipe: wave(7, (i) => [0, 1, 0.07, 0.2, 0.025, 0.06, 0.01][i]),
      fiddle: wave(22, (i) => (1 / i) * (i === 2 || i === 3 ? 1.35 : 1) * Math.exp(-i / 9)),
    };
  }

  /** Somewhere in the room: how far left or right, and how much echo. */
  place(pan = 0, room = 0.3): AudioNode {
    const p = Math.round(clamp(pan, -0.9, 0.9) * 5), w = room < 0.25 ? 1 : room < 0.48 ? 3 : room < 0.75 ? 6 : 9, key = p * 10 + w;
    let at = this.places.get(key);
    if (!at) {
      const { ctx } = this, side = ctx.createStereoPanner(), wet = ctx.createGain();
      side.pan.value = p / 5;
      wet.gain.value = w / 10;
      side.connect(this.out);
      side.connect(wet).connect(this.room);
      this.places.set(key, (at = side));
    }
    return at;
  }
  send(from: AudioNode, h: Partial<Hit>): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = h.gain ?? 1;
    from.connect(g).connect(this.place(h.pan, h.room));
    return g;
  }
  private play(buffer: AudioBuffer, speed: number, h: Hit, stop = 0) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = speed;
    this.send(s, h);
    s.start(h.at);
    if (stop) s.stop(h.at + stop);
  }

  /** A gut string, plucked with a finger or, if `bright`, with a quill. */
  pluck(midi: number, h: Hit, bright = false) {
    let k = 0;
    STRINGS.forEach((m, i) => { if (Math.abs(m - midi) < Math.abs(STRINGS[k] - midi)) k = i; });
    this.play(this.strings[bright ? "bright" : "dull"][k], 2 ** ((midi - STRINGS[k]) / 12), { room: 0.34, ...h });
  }
  /** A wine glass, struck with a spoon. */
  bell(midi: number, h: Hit, length = 0) {
    this.play(this.glass, hz(midi) / 1000, { room: 0.55, ...h }, length);
  }
  /** A skin drum, played with the fingers. */
  drum(h: Hit, pitch = 82, length = 0.26) {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(pitch * 1.9, h.at);
    o.frequency.exponentialRampToValueAtTime(pitch, h.at + 0.045);
    env(g.gain, h.at, 0.003, h.gain ?? 1, length);
    o.connect(g).connect(this.place(h.pan, h.room ?? 0.22));
    o.start(h.at);
    o.stop(h.at + length * 5);
    this.air({ ...h, gain: (h.gain ?? 1) * 0.3 }, { from: 1500, to: 700, length: 0.028, q: 0.8 });
  }
  /** Moving air: crumbs, wind, splats and breath, depending on the filter. */
  air(h: Hit, o: { from: number; to?: number; length: number; q?: number; attack?: number }) {
    const { ctx } = this, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), a = o.attack ?? 0.002;
    s.buffer = this.hiss;
    s.loop = true;
    f.type = "bandpass";
    f.Q.value = o.q ?? 1;
    f.frequency.automationRate = "k-rate";
    f.frequency.setValueAtTime(o.from, h.at);
    f.frequency.exponentialRampToValueAtTime(o.to ?? o.from, h.at + a + o.length * 2);
    env(g.gain, h.at, a, h.gain ?? 1, o.length);
    s.connect(f).connect(g).connect(this.place(h.pan, h.room ?? 0.15));
    s.start(h.at, (h.at * 7.3) % 1.7);
    s.stop(h.at + a + o.length * 5);
  }
  /** A wooden pipe or a small fiddle, for tunes. */
  lead(who: "pipe" | "fiddle", midi: number, h: Hit, length: number) {
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain(), f = hz(midi), gain = h.gain ?? 1, rise = who === "pipe" ? 0.03 : 0.055, end = h.at + Math.max(length, rise + 0.05);
    o.setPeriodicWave(this.waves[who]);
    // Players slide up into a note, and lean on the long ones.
    o.frequency.setValueAtTime(f * (who === "pipe" ? 0.985 : 0.97), h.at);
    o.frequency.setTargetAtTime(f, h.at, 0.016);
    if (length > 0.5) for (let k = 0, t = h.at + 0.24; t < end; k++, t += 0.095) o.frequency.setTargetAtTime(f * (k % 2 ? 0.9955 : 1.0045), t, 0.035);
    g.gain.setValueAtTime(0, h.at);
    g.gain.linearRampToValueAtTime(gain, h.at + rise);
    g.gain.setTargetAtTime(gain * 0.72, h.at + rise, 0.12);
    g.gain.setTargetAtTime(0, end, 0.035);
    o.connect(g).connect(this.place(h.pan, h.room ?? 0.4));
    o.start(h.at);
    o.stop(end + 0.25);
    if (who === "pipe") this.air({ ...h, gain: gain * 0.5 }, { from: f * 2.4, to: f * 1.5, length: 0.02, q: 2.5 });
  }
  /** One soft tone that can slide. For ghosts, wolves, fanfares and jokes. */
  tone(h: Hit, o: { notes: [time: number, midi: number][]; length: number; wave?: "sine" | "triangle" | "fiddle" | "throat"; attack?: number; release?: number; cut?: number; shake?: number; vowel?: boolean }) {
    const { ctx } = this, s = ctx.createOscillator(), g = ctx.createGain(), a = o.attack ?? 0.02, rel = o.release ?? 0.12, fall = h.at + Math.max(a, o.length - rel), gain = h.gain ?? 1;
    if (o.wave === "throat" || o.wave === "fiddle") s.setPeriodicWave(this.waves[o.wave]);
    else s.type = o.wave ?? "sine";
    o.notes.forEach(([t, m], i) => (i ? s.frequency.exponentialRampToValueAtTime(hz(m), h.at + t) : s.frequency.setValueAtTime(hz(m), h.at + t)));
    g.gain.setValueAtTime(0, h.at);
    g.gain.linearRampToValueAtTime(gain, h.at + a);
    g.gain.setValueAtTime(gain, fall);
    g.gain.linearRampToValueAtTime(0, fall + rel);
    if (o.shake) {
      const l = ctx.createOscillator(), d = ctx.createGain();
      l.frequency.value = 5.4;
      d.gain.value = o.shake;
      s.detune.automationRate = "k-rate";
      l.connect(d).connect(s.detune);
      l.start(h.at);
      l.stop(fall + rel);
    }
    if (o.vowel) this.mouth(s).connect(g);
    else {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.cut ?? 2400;
      s.connect(f).connect(g);
    }
    g.connect(this.place(h.pan, h.room ?? 0.4));
    s.start(h.at);
    s.stop(fall + rel + 0.05);
  }

  /** The shape of a mouth saying "aah". `size` above 1 is a smaller head. */
  mouth(from: AudioNode, size = 1): GainNode {
    const { ctx } = this, sum = ctx.createGain();
    for (const [f, q, level] of [[720, 4, 1], [1180, 7, 0.55], [2700, 9, 0.24]]) {
      const b = ctx.createBiquadFilter(), g = ctx.createGain();
      b.type = "bandpass";
      b.frequency.value = f * size;
      b.Q.value = q;
      g.gain.value = level;
      from.connect(b).connect(g).connect(sum);
    }
    return sum;
  }
  throat(o: OscillatorNode) {
    o.setPeriodicWave(this.waves.throat);
  }

  private readonly heads = new Map<number, { hum: AudioNode; aah: AudioNode }>();
  /** Singers with the same size of head share it. They only bring their own throat. */
  head(size: number) {
    let h = this.heads.get(size);
    if (!h) {
      const { ctx } = this, hum = ctx.createBiquadFilter(), aah = ctx.createGain(), both = ctx.createGain(), wet = ctx.createGain();
      hum.type = "lowpass";
      hum.frequency.value = 520 * size;
      hum.Q.value = 0.6;
      wet.gain.value = 0.6;
      hum.connect(both);
      this.mouth(aah, size).connect(both);
      both.connect(this.out);
      both.connect(wet).connect(this.room);
      this.heads.set(size, (h = { hum, aah }));
    }
    return h;
  }
}

/** One guest's voice. It hums with the mouth shut and sings "aah" as the mouth opens. */
export class Voice {
  private readonly pitch: AudioParam[] = [];
  private readonly hum: GainNode;
  private readonly aah: GainNode;
  note = 0;

  constructor(band: Band, o: { pan: number; size: number; at: number; sway: number }) {
    const { ctx } = band, side = ctx.createStereoPanner(), sway = ctx.createOscillator(), depth = ctx.createGain(), head = band.head(o.size);
    side.pan.value = o.pan;
    sway.frequency.value = o.sway;
    depth.gain.value = 11;
    sway.connect(depth);
    sway.start(o.at);
    // Two throats a hair apart: one singer sounds like a buzzer, two sound like a person.
    for (const cents of [-6, 7]) {
      const s = ctx.createOscillator();
      band.throat(s);
      s.detune.value = cents;
      s.detune.automationRate = "k-rate";
      depth.connect(s.detune);
      s.connect(side);
      s.start(o.at);
      this.pitch.push(s.frequency);
    }
    this.hum = ctx.createGain();
    this.aah = ctx.createGain();
    this.hum.gain.value = this.aah.gain.value = 0;
    side.connect(this.hum).connect(head.hum);
    side.connect(this.aah).connect(head.aah);
  }
  sing(midi: number, at: number, glide = 0.09) {
    for (const p of this.pitch) if (this.note) p.setTargetAtTime(hz(midi), at, glide); else p.setValueAtTime(hz(midi), at);
    this.note = midi;
  }
  /** `loud` from 0, `open` 0 (shut) to 1 (wide). */
  shape(loud: number, open: number, at: number) {
    this.hum.gain.setTargetAtTime(loud * (1 - open * 0.7), at, 0.1);
    this.aah.gain.setTargetAtTime(loud * open * 1.5, at, 0.055);
  }
}

/** A quick rise and a natural fall. */
export function env(p: AudioParam, at: number, attack: number, peak: number, fall: number) {
  p.setValueAtTime(0, at);
  p.linearRampToValueAtTime(peak, at + attack);
  p.setTargetAtTime(0, at + attack, fall);
}

/** A plucked string: a burst of noise chasing its own tail (Karplus and Strong, 1983). */
function string(rate: number, freq: number, r: () => number): Wave {
  const seconds = freq > 500 ? 1.2 : 1.9, out = new Float32Array(Math.floor(rate * seconds)), soft = 0.42;
  const period = rate / freq, n = Math.floor(period - soft - 0.1), frac = period - soft - n, c = (1 - frac) / (1 + frac);
  const keep = 10 ** (-3 / ((freq > 500 ? 1.1 : 2.1) * freq)), line = new Float32Array(n), where = Math.max(1, Math.floor(n * 0.21));
  let smooth = 0;
  for (let i = 0; i < n; i++) line[i] = smooth += ((r() * 2 - 1) - smooth) * 0.55;
  // Plucking near one end thins out some overtones, which is what makes it sound like a lute.
  const raw = line.slice();
  for (let i = 0; i < n; i++) line[i] = raw[i] - 0.75 * raw[(i - where + n) % n];
  let at = 0, last = 0, x1 = 0, y1 = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[at], damp = keep * ((1 - soft) * x + soft * last), y = c * damp + x1 - c * y1;
    last = x; x1 = damp; y1 = y;
    line[at] = y;
    at = (at + 1) % n;
    out[i] = x;
  }
  return out;
}
/** Take the edge off, then make every string equally loud over its first third of a second. */
function soften(raw: Wave, cut: number): Wave {
  const out = new Float32Array(raw.length), k = 1 - Math.exp((-2 * Math.PI * cut) / RATE), fade = Math.floor(RATE * 0.12), first = Math.floor(RATE * 0.33);
  let a = 0, b = 0, sum = 0;
  for (let i = 0; i < out.length; i++) {
    a += (raw[i] - a) * k;
    b += (a - b) * k;
    out[i] = b;
    if (i < first) sum += b * b;
  }
  const level = 0.13 / Math.sqrt(sum / first);
  for (let i = 0; i < out.length; i++) out[i] *= level * Math.min(1, i / 40) * Math.min(1, (out.length - i) / fade);
  return out;
}

/** A struck glass at 1000 Hz. */
function ting(rate: number): Wave {
  const out = new Float32Array(Math.floor(rate * 2));
  for (const [ratio, level, fall] of [[1, 1, 0.5], [1.003, 0.4, 0.6], [2.32, 0.34, 0.26], [4.25, 0.2, 0.13], [6.63, 0.09, 0.06]]) {
    const w = (2 * Math.PI * 1000 * ratio) / rate;
    for (let i = 0; i < out.length; i++) out[i] += Math.sin(w * i) * level * Math.exp(-i / rate / fall);
  }
  for (let i = 0; i < out.length; i++) out[i] *= 0.42 * Math.min(1, i / (rate * 0.002)) * Math.min(1, (out.length - i) / (rate * 0.1));
  return out;
}

/** The echo of a stone dining hall, made from noise that gets darker as it fades. */
function hall(ctx: BaseAudioContext, r: () => number): AudioBuffer {
  const { sampleRate: rate } = ctx, n = Math.floor(rate * 1.5), b = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let y = 0, sum = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate, bright = 0.6 * Math.exp(-t * 2.4) + 0.06, start = Math.min(1, t / 0.016);
      y += (r() * 2 - 1 - y) * bright;
      d[i] = y * start * Math.exp(-t * 3.9) * Math.min(1, (n - i) / (rate * 0.2));
      sum += d[i] * d[i];
    }
    for (const t of [0.013, 0.019, 0.029, 0.037, 0.048]) d[Math.floor((t + ch * 0.0023) * rate)] += (r() < 0.5 ? -1 : 1) * 0.35;
    const k = 0.6 / Math.sqrt(sum);
    for (let i = 0; i < n; i++) d[i] *= k;
  }
  return b;
}
