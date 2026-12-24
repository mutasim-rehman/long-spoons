import { clamp, smooth } from "../../shared/math.ts";
import type { StrangerId } from "../../shared/strangers.ts";
import { gust, STRANGER } from "../../shared/table.ts";
import type { World } from "../game/world.ts";
import { keep } from "../ui/dom.ts";
import { Band, hz, tuneUp, Voice } from "./band.ts";
import { type Chord, fit, type Scene, scale, STYLES, tune, WEIGHT } from "./score.ts";

/** Where each chair is, left to right, counted from yours. */
const PAN = [0, 0.4, 0.6, 0.3, -0.3, -0.6, -0.4];
/** A choir, spread by chair: your own voice is in the middle. */
const VOICE = [62, 55, 67, 74, 70, 50, 62], SIZE = [1.14, 0.94, 1.14, 1.14, 1.14, 0.94, 0.94];
const STRANGERS_VOICE: Record<StrangerId, number> = { moon: 74, wolf: 40, ghost: 76, king: 45, wind: 81, death: 36, baby: 74, mouse: 86, sun: 62 };

/** How each chair is doing, counted from yours. */
export interface Mouth { full: number; open: number; here: boolean; /** The stranger sits here. */ guest: boolean }

/**
 * Everything you hear.
 *
 * Each guest is a voice in a choir. Fed, they hum. Hungry, they fall silent. When a mouth opens on
 * screen, that voice opens too, and what comes out is "aah". So you can hear how the table is doing.
 */
export class Sound {
  quiet = keep.get("quiet") === "1";
  /** The mixing desk. The listening script turns these down one at a time to hear what is left. */
  readonly desk = { choir: 0.02, strings: 0.42, tune: 0.5, drums: 0.24, drone: 0.01, events: 1, master: 0.9 };
  private band: Band | null = null;
  private master: GainNode | null = null;
  private voices: Voice[] = [];
  private breeze: GainNode | null = null;
  private drone: GainNode | null = null;
  private scene: Scene = "door";
  private chord: Chord = "Dm";
  private step = 0;
  private next = 0;
  private song = tune(1);
  private tuneFor = "";
  private light = 0.5;
  private guest: StrangerId | null = null;
  /** Which chair the stranger has, counted from yours. */
  private chair = 6;
  private lastShape = 0;

  /** Tests hand in their own clock and a place to record. */
  constructor(private ctx: BaseAudioContext | null = null, private readonly clock: () => number = () => this.ctx?.currentTime ?? 0) {
    if (ctx) return this.open(ctx), this;
    tuneUp();
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) void this.live?.suspend();
      else if (!this.quiet) void this.live?.resume();
    });
  }
  /** The real thing, not a recording. A few browsers have no web audio at all, not even the word for it. */
  private get live() { return typeof AudioContext !== "undefined" && this.ctx instanceof AudioContext ? this.ctx : null; }

  /**
   * Browsers keep pages silent until somebody touches them, so this is called on every touch.
   * The first time, the page stands still for up to half a second. `soon`: do only what has to be done during the touch itself,
   * and come back when nothing on the screen is moving.
   */
  wake(soon = false) {
    // Chrome allows sound at any time after the first touch. Others do not promise that, so there the line to the speaker opens at once.
    if (this.quiet || (soon && "userAgentData" in navigator)) return;
    try {
      this.ctx ??= new AudioContext({ latencyHint: "interactive" });
      if (!this.band && !soon) this.open(this.ctx);
    } catch {
      this.quiet = true;
    }
    if (this.live && this.live.state !== "running") void this.live.resume();
  }
  hush(quiet: boolean) {
    this.quiet = quiet;
    keep.set("quiet", quiet ? "1" : "0");
    if (!quiet) this.wake();
    this.master?.gain.setTargetAtTime(quiet ? 0 : this.desk.master, this.clock(), 0.08);
  }
  private open(ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.master.gain.value = this.desk.master;
    this.master.connect(ctx.destination);
    this.band = new Band(ctx, this.master);
    const at = this.clock();
    this.voices = VOICE.map((note, i) => {
      const v = new Voice(this.band!, { pan: PAN[i] * 0.8, size: SIZE[i], at, sway: 4.6 + i * 0.19 });
      v.sing(note, at);
      return v;
    });
    this.drone = this.wheel(at);
    this.next = at + 0.15;
    this.step = 0;
  }
  /** Two low notes that never stop, like the wheel of a hurdy-gurdy. When everyone is hungry, this is all that is left. */
  private wheel(at: number): GainNode {
    const { ctx } = this.band!, dull = ctx.createBiquadFilter(), turn = ctx.createOscillator(), depth = ctx.createGain(), body = ctx.createGain();
    dull.type = "lowpass";
    dull.frequency.value = 420;
    for (const [m, cents] of [[38, -4], [45, 3], [50, 5]]) {
      const o = ctx.createOscillator();
      this.band!.throat(o);
      o.frequency.value = hz(m);
      o.detune.value = cents;
      o.connect(dull);
      o.start(at);
    }
    turn.frequency.value = 0.55;
    depth.gain.value = 0.22;
    turn.connect(depth).connect(body.gain);
    turn.start(at);
    dull.connect(body);
    return this.band!.send(body, { gain: 0, room: 0.4 });
  }

  /* ------------------------------------------------------------------- music */

  /** Called every frame. Works out what kind of night it is and keeps the band a moment ahead. */
  mood(w: World | null, playing: boolean, mouths: Mouth[]) {
    if (!this.band) return;
    const t = this.clock(), who = w?.stranger ?? null;
    const scene: Scene = !w ? "door" : w.phase === "window" ? ((w.record?.strangers.at(-1)?.fed ?? 0) > 0.99 ? "dawn" : "grey") : !playing ? "door" : w.kingWaits ? "waiting" : who && w.sated ? (who === "sun" ? "dawn" : "supper") : who ?? "supper";
    this.guest = who;
    this.chair = Math.max(0, mouths.findIndex((m) => m.guest));
    this.light = w ? w.light : 0;
    if (scene !== this.scene) {
      // Finish the bar you are in, unless something has just happened that everyone felt.
      this.scene = scene;
      if (scene === "waiting" || scene === "dawn" || scene === "sun") this.step = Math.ceil(this.step / 12) * 12;
    }
    const song = w ? `${w.code}${w.hour}${w.hours[1]?.stranger}${w.hours[2]?.stranger}` : "";
    if (song !== this.tuneFor) {
      this.tuneFor = song;
      let seed = 7;
      for (const c of song) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
      this.song = tune(seed);
    }
    if (this.next < t - 0.5) this.next = t + 0.05;
    while (this.next < t + 0.24) {
      this.beat(this.step++, this.next);
      this.next += STYLES[this.scene].beat;
    }
    if (t - this.lastShape < 0.05) return;
    this.lastShape = t;
    const { choir } = STYLES[this.scene];
    this.voices.forEach((v, i) => {
      const m = mouths[i], here = !!w && !!m?.here;
      const sung = here ? smooth(m.guest ? 0.05 : 0.2, m.guest ? 1 : 0.88, m.full) : 0;
      v.shape(here ? this.desk.choir * (sung * choir + (playing ? m.open * 0.9 : 0)) : 0, here ? clamp(m.open * (playing ? 1 : 0.4) + (this.scene === "dawn" ? 0.45 : 0)) : 0, t);
    });
    this.drone?.gain.setTargetAtTime(w ? this.desk.drone * (this.scene === "baby" || this.scene === "ghost" ? 0.5 : 1) : 0, t, 0.6);
    const blow = who === "wind" && w && !w.sated ? Math.hypot(gust(w.clock, 1).x, gust(w.clock, 1).y) * (1 - 0.6 * w.faces[STRANGER].full) : 0;
    if (blow > 0 && !this.breeze) this.breeze = this.wind();
    this.breeze?.gain.setTargetAtTime(blow > 0 ? 0.05 + blow * 0.2 : 0, t, 0.3);
  }
  private wind(): GainNode {
    const { ctx } = this.band!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), n = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    s.buffer = n;
    s.loop = true;
    f.type = "bandpass";
    f.frequency.value = 520;
    f.Q.value = 1.6;
    s.connect(f);
    s.start(this.clock());
    return this.band!.send(f, { gain: 0, room: 0.5 });
  }

  private beat(n: number, at: number) {
    const b = this.band!, s = STYLES[this.scene], { desk } = this, i = n % 12, life = clamp(this.light * 1.35), hand = () => 0.8 + Math.random() * 0.3, late = () => at + Math.random() * 0.012;
    if (i === 0) {
      this.chord = s.chords[Math.floor(n / 12) % s.chords.length];
      this.voices.forEach((v, k) => v.sing(k === this.chair ? fit(this.chord, STRANGERS_VOICE[this.guest ?? "sun"]) : fit(this.chord, VOICE[k], k), at, 0.06 + k * 0.012));
    }
    // Strings: a low note where the foot falls, and the chord picked apart above it.
    const busy = s.busy * (0.55 + life * 0.45);
    if (s.busy && (i === 0 || (i === 6 && busy > 0.4))) b.pluck(i ? fit(this.chord, 45) : fit(this.chord, 40, 0), { at: late(), gain: desk.strings * (i ? 0.8 : 1.15) * hand(), pan: -0.1 });
    if (busy > 1 - WEIGHT[i] + Math.random() * 0.12) b.pluck(fit(this.chord, [57, 65, 62, 69, 65, 62, 57, 65, 69, 74, 69, 65][i]), { at: late(), gain: desk.strings * (i % 3 ? 0.55 : 0.7) * hand(), pan: i % 2 ? 0.4 : -0.4 });
    // The tune belongs to a table that is doing well. As people get hungry it loses its small notes, then its big ones.
    const note = this.song[n % this.song.length];
    if (note && s.tune * (0.3 + life * 0.75) > 1 - Math.max(WEIGHT[i], note.long / 5)) {
      const bright = this.scene === "dawn" || this.chord === "A", plain = scale(note.step, bright), m = i % 6 === 0 || note.long > 2 ? fit(this.chord, plain) : plain;
      const h = { at: late(), gain: desk.tune * (i % 6 ? (i % 3 ? 0.72 : 0.85) : 1) * hand(), pan: 0.12 }, long = note.long * s.beat * 0.92;
      if (s.lead === "glass") b.bell(m + 12, { ...h, gain: h.gain * 0.5 });
      else if (s.lead === "lute") b.pluck(m, h, true);
      else b.lead(s.lead, s.lead === "pipe" ? m + 12 : m, { ...h, gain: h.gain * (s.lead === "pipe" ? 0.17 : 0.17) }, long);
    }
    if (s.drums[i]) b.drum({ at: late(), gain: desk.drums * s.drums[i] * (0.4 + life * 0.6) * hand() }, i % 6 ? 128 : 78, i % 6 ? 0.06 : 0.12);
  }

  /* ------------------------------------------------------------------ events */

  private play(fn: (b: Band, t: number) => void) {
    if (this.band && !this.quiet && this.desk.events) fn(this.band, this.clock() + 0.005);
  }
  begin() {
    this.step = 0;
    this.play((b, t) => {
      [0, 0.13, 0.26, 0.39].forEach((d, i) => b.drum({ at: t + d, gain: 0.1 + i * 0.03 }, 150 - i * 14, 0.07));
      for (const [i, m] of [38, 50, 57, 62].entries()) b.pluck(m, { at: t + 0.52 + i * 0.03, gain: 0.5 }, true);
    });
  }
  nibble() {
    this.play((b, t) => b.tone({ at: t, gain: 0.018, pan: Math.random() - 0.5, room: 0.1 }, { notes: [[0, 95 + Math.random() * 5], [0.035, 90]], length: 0.05, attack: 0.004, release: 0.03, cut: 6000 }));
  }
  scoop(food: number) {
    this.play((b, t) => {
      b.bell(fit(this.chord, 82 + (food % 5)), { at: t, gain: 0.1, room: 0.2 }, 0.22);
      b.air({ at: t, gain: 0.09 }, { from: 2600, to: 1500, length: 0.014 });
      b.tone({ at: t + 0.01, gain: 0.14 }, { notes: [[0, 57], [0.05, 69]], length: 0.075, attack: 0.006, release: 0.04 });
    });
  }
  spill(gain = 1) {
    this.play((b, t) => {
      b.air({ at: t + 0.03, gain: 0.3 * gain }, { from: 1300, to: 260, length: 0.05, q: 0.7 });
      b.drum({ at: t + 0.03, gain: 0.2 * gain }, 105, 0.045);
      if (gain >= 1) b.tone({ at: t, gain: 0.1 }, { notes: [[0, 76], [0.22, 57]], length: 0.24, wave: "triangle", attack: 0.01 });
    });
  }
  eat(slot: number, good: boolean, mine: boolean, byMe: boolean) {
    this.play((b, t) => {
      const near = mine || byMe ? 1 : 0.32, pan = PAN[slot], hi = fit(this.chord, 74 + ((slot * 5) % 9));
      b.air({ at: t, gain: 0.16 * near, pan }, { from: 1500, to: 520, length: 0.03, q: 1.2 });
      for (let i = 1; i < 4; i++) b.air({ at: t + i * 0.125 + Math.random() * 0.02, gain: 0.05 * near, pan }, { from: 2300, to: 1000, length: 0.016 });
      if (!good) return b.pluck(fit(this.chord, 57), { at: t + 0.03, gain: 0.5 * near, pan });
      b.bell(hi, { at: t + 0.03, gain: 0.26 * near, pan });
      b.bell(fit(this.chord, hi + 5), { at: t + 0.12, gain: 0.22 * near, pan });
      if (!mine) return;
      b.pluck(fit(this.chord, 50, 0), { at: t + 0.02, gain: 0.5 });
      b.pluck(fit(this.chord, 62), { at: t + 0.09, gain: 0.45 });
      b.bell(fit(this.chord, hi + 10), { at: t + 0.22, gain: 0.1, pan });
    });
  }
  /** "Mm-mm." */
  refuse() {
    this.play((b, t) => [0, 0.19].forEach((d, i) => b.tone({ at: t + d, gain: 0.12, room: 0.2 }, { notes: [[0, 60 - i * 2], [0.12, 59 - i * 2]], length: 0.15, wave: "throat", cut: 620, attack: 0.02, release: 0.05 })));
  }
  /** The sound of a plan not working. */
  tooLong() {
    this.play((b, t) => {
      b.tone({ at: t, gain: 0.26 }, { notes: [[0, 62], [0.16, 62], [0.24, 61], [0.42, 61], [0.62, 55]], length: 0.72, wave: "throat", vowel: true, attack: 0.03, release: 0.2, shake: 24 });
      b.pluck(43, { at: t + 0.42, gain: 0.5 });
    });
  }
  half() {
    this.play((b, t) => b.tone({ at: t, gain: 0.13, room: 0.9, pan: PAN[this.chair] }, { notes: [[0, 74], [1.5, 81]], length: 1.7, attack: 0.18, release: 0.4, shake: 16 }));
  }
  howl() {
    this.play((b, t) => {
      b.tone({ at: t, gain: 0.34, room: 0.8, pan: PAN[this.chair] }, { notes: [[0, 50], [0.5, 67], [1.15, 66], [2, 54]], length: 2, wave: "throat", vowel: true, attack: 0.14, release: 0.7, shake: 26 });
      b.drum({ at: t, gain: 0.2 }, 70, 0.2);
    });
  }
  heart(mine: boolean) {
    this.play((b, t) => { for (const [i, m] of [81, 88].entries()) b.bell(m, { at: t + i * 0.1, gain: mine ? 0.17 : 0.06 }); });
  }
  beg(slot: number) {
    this.play((b, t) => b.tone({ at: t, gain: slot ? 0.14 : 0.2, pan: PAN[slot] }, { notes: [[0, VOICE[slot] + 5], [0.28, VOICE[slot] + 12]], length: 0.4, wave: "throat", vowel: true, attack: 0.05, release: 0.14 }));
  }
  /** A real person sits down, or goes home. */
  company(slot: number, came: boolean) {
    this.play((b, t) => {
      const notes = came ? [62, 69, 74] : [69, 65, 62], pan = PAN[slot];
      notes.forEach((m, i) => b.pluck(m, { at: t + i * 0.11, gain: 0.4, pan }, came));
      if (came) b.bell(81, { at: t + 0.33, gain: 0.12, pan });
    });
  }
  /** Two spoons touch. `pan` is where on the screen, from -1 to 1. */
  clink(pan: number, hard: number) {
    this.play((b, t) => {
      b.bell(95 + Math.random() * 1.5, { at: t, gain: 0.05 + 0.1 * hard, pan, room: 0.35 }, 0.28);
      b.bell(102 + Math.random(), { at: t + 0.004, gain: 0.03 + 0.05 * hard, pan, room: 0.35 }, 0.16);
      b.air({ at: t, gain: 0.05 + 0.08 * hard, pan }, { from: 5200, to: 3600, length: 0.008 });
    });
  }
  cheers(pan: number) {
    this.play((b, t) => [0, 5, 10, 17].forEach((up, i) => b.bell(fit(this.chord, 74 + up), { at: t + i * 0.06, gain: 0.2 - i * 0.02, pan })));
  }
  squeak() {
    this.play((b, t) => b.tone({ at: t, gain: 0.07, pan: 0.1, room: 0.2 }, { notes: [[0, 90], [0.05, 97], [0.12, 94]], length: 0.15, attack: 0.008, release: 0.05, cut: 7000 }));
  }
  knock() {
    this.play((b, t) => [0, 0.27, 0.54].forEach((d) => {
      const h = { at: t + d, room: 0.6, pan: PAN[this.chair] };
      b.drum({ ...h, gain: 0.26 }, 128, 0.05);
      b.tone({ ...h, gain: 0.3 }, { notes: [[0, 67], [0.05, 62]], length: 0.07, wave: "triangle", attack: 0.002, release: 0.06 });
      b.air({ ...h, gain: 0.9 }, { from: 900, to: 560, length: 0.022, q: 2.4 });
    }));
  }
  arrive(who: StrangerId) {
    this.play((b, t) => {
      const pan = PAN[this.chair], bells = (notes: number[], gap: number, gain = 0.19) => notes.forEach((m, i) => b.bell(m, { at: t + i * gap, gain, pan }));
      if (who === "moon") bells([93, 88, 86, 81, 74], 0.17);
      else if (who === "wolf") {
        b.tone({ at: t, gain: 0.5, pan }, { notes: [[0, 45], [0.9, 40]], length: 1.1, wave: "throat", vowel: true, attack: 0.1, release: 0.5, shake: 110 });
        [0, 0.24, 0.36].forEach((d) => b.drum({ at: t + d, gain: 0.24 }, 92, 0.12));
      } else if (who === "ghost") b.tone({ at: t, gain: 0.13, room: 0.95, pan }, { notes: [[0, 69], [0.8, 81], [1.9, 76]], length: 2.1, attack: 0.3, release: 0.8, shake: 22 });
      else if (who === "king") [[0, 57], [0.27, 57], [0.36, 57], [0.45, 62], [0.72, 57], [0.99, 69]].forEach(([d, m], i) => {
        for (const x of [0, -12]) b.tone({ at: t + d, gain: x ? 0.07 : 0.11, pan }, { notes: [[0, m + x]], length: i === 5 ? 0.75 : i === 1 || i === 2 ? 0.09 : 0.25, wave: "fiddle", cut: 1900, attack: 0.02, release: 0.07 });
        b.drum({ at: t + d, gain: 0.25 }, 90, 0.07);
      });
      else if (who === "wind") b.air({ at: t, gain: 1.2, pan, room: 0.6 }, { from: 260, to: 1300, length: 0.55, q: 1.5, attack: 0.5 });
      else if (who === "death") {
        for (const [m, g] of [[50, 0.2], [53, 0.1], [62, 0.22], [69, 0.1], [74, 0.08]]) b.bell(m, { at: t, gain: g, pan });
        b.air({ at: t, gain: 0.2, pan }, { from: 1900, to: 900, length: 0.02 });
      } else if (who === "baby") {
        bells([84, 88, 91, 88, 84], 0.14, 0.1);
        b.tone({ at: t + 0.85, gain: 0.14, pan }, { notes: [[0, 76], [0.14, 80], [0.5, 74]], length: 0.55, wave: "throat", vowel: true, attack: 0.03, release: 0.15, shake: 30 });
      } else if (who === "mouse") {
        // Small feet across the table, a pause to straighten his waistcoat, and a word.
        for (let i = 0; i < 9; i++) b.air({ at: t + i * 0.062, gain: 0.22, pan: -pan + (i / 8) * 2 * pan }, { from: 3200 + (i % 2) * 900, to: 1800, length: 0.01 });
        [74, 77, 81].forEach((m, i) => b.pluck(m, { at: t + 0.72 + i * 0.09, gain: 0.55, pan }, true));
        b.tone({ at: t + 1.12, gain: 0.075, pan }, { notes: [[0, 91], [0.06, 97], [0.16, 93]], length: 0.2, attack: 0.01, release: 0.06, cut: 7000 });
      } else for (const [i, m] of [50, 57, 62, 65, 69, 74].entries()) b.pluck(m, { at: t + i * 0.1, gain: 0.6, pan }, true);
    });
  }
  sated(sun: boolean) {
    this.play((b, t) => {
      const run = sun ? [50, 57, 62, 66, 69, 74, 78, 81, 86] : [50, 57, 62, 66, 69, 74];
      run.forEach((m, i) => {
        b.pluck(m, { at: t + i * 0.062, gain: 0.62, pan: (i % 3) * 0.3 - 0.3 }, true);
        if (i > 2) b.bell(m + 12, { at: t + i * 0.062 + 0.02, gain: 0.12, pan: 0.3 - (i % 3) * 0.3 });
      });
      b.drum({ at: t, gain: 0.2 }, 82, 0.14);
      b.drum({ at: t + run.length * 0.062, gain: 0.26 }, 74, 0.2);
      if (sun) for (const [i, m] of [38, 50, 57, 62, 66, 69, 74].entries()) b.tone({ at: t + 0.55 + i * 0.03, gain: 0.085, pan: PAN[i], room: 0.8 }, { notes: [[0, m]], length: 3.2, wave: "throat", vowel: true, attack: 0.5, release: 1.4, shake: 12 });
    });
  }
  leave() {
    this.play((b, t) => [62, 60, 57, 53, 50].forEach((m, i) => b.pluck(m, { at: t + i * 0.17, gain: 0.4, pan: PAN[this.chair] })));
  }
  /** The lights go down at the end of the night. */
  curtain() {
    this.play((b, t) => { for (let i = 0; i < 13; i++) b.pluck(scale(13 - i), { at: t + i * 0.045, gain: 0.26, pan: 0.6 - i * 0.09 }, true); });
  }
  /** Another few panes go into the window. */
  pane(guest: number, along: number) {
    const climb = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88, 90, 93];
    this.play((b, t) => b.bell(climb[Math.min(13, Math.floor(along * 11) + (guest % 3))], { at: t, gain: 0.17, pan: PAN[guest] }));
  }
  sunrise(fed: boolean) {
    this.play((b, t) => {
      const notes = fed ? [38, 50, 57, 62, 66, 69, 74, 78, 81] : [38, 45, 50, 53, 57];
      notes.forEach((m, i) => b.pluck(m, { at: t + i * 0.04, gain: 0.38, pan: (i % 3) * 0.4 - 0.4 }, true));
      if (fed) for (const [i, m] of [86, 90, 93].entries()) b.bell(m, { at: t + 0.36 + i * 0.07, gain: 0.14 });
    });
  }
}
