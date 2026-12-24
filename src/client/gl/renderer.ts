import { type Rng, rng, TAU } from "../../shared/math.ts";
import { type Ctx, Glazier } from "../glass/glazier.ts";
import { DOWN_FS, FINAL_FS, FULL_VS, GROUND_FS, GROUND_VS, RAYS_FS, SPRITE_FS, SPRITE_VS, UP_FS } from "./shaders.ts";

/** A drawing kept in the atlas. Sizes and origin are in design units. */
export interface Sprite {
  w: number; h: number; ox: number; oy: number;
  u0: number; v0: number; u1: number; v1: number;
}
export interface Fx {
  turn?: number; sx?: number; sy?: number;
  /** Cold light: how much of the sky comes through. */
  light?: number;
  /** Warm light from within: how well fed someone looks. */
  warm?: number;
  alpha?: number; add?: boolean; tint?: readonly [number, number, number];
}
/** Everything about the light behind the window. */
export interface Sky {
  top: [number, number, number]; low: [number, number, number];
  sun: [number, number, number, number]; sunColour: [number, number, number];
  snow: number; candle: [number, number, number, number];
  bloom: number; rays: number; exposure: number; fade: number;
  /** The colour of the glass around the table: what it was, what it is turning into, and how far that has spread, in CSS pixels. */
  dye?: { was: Dye; now: Dye; x: number; y: number; r: number; edge: number; light: [number, number, number] };
}
/** Two shades to replace the blue ones with, and how strongly. */
export interface Dye { dark: readonly number[]; bright: readonly number[]; on: number }

interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number }
interface Program { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }

const PAGE = 2048;
/** Screens with more pixels than this get a sheet twice as tall, because everything on it is bigger. */
const BIG = 1.9e6;
const FLOATS = 11;
const MAX_QUADS = 3000;
const WHITE = [1, 1, 1] as const;

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  /** CSS pixels. */
  width = 1; height = 1;
  /** Device pixels per CSS pixel. */
  dpr = 1;
  time = 0;
  readonly panes = new Float32Array(32).fill(1);
  readonly warmth = new Float32Array(32);
  /** How far along each group of panes is, from 0 to 1. Above 1 the whole group is lit. */
  readonly build = new Float32Array(32).fill(3);
  /** Counts how often the atlas has been wiped, so others know to draw their sprites again. */
  wiped = 0;
  /** Which still picture is behind everything: the table or the finished window. */
  scene = 0;
  /** Phones that run short of memory take the picture away, and sometimes give it back. Everything has to be painted again. */
  onLost: () => void = () => {};
  onRestore: () => void = () => {};

  private hdr = true;
  private ground!: Program; private sprites!: Program; private down!: Program; private up!: Program;
  private raysP!: Program; private final!: Program;
  private noise!: WebGLTexture;
  private readonly grounds: ([WebGLTexture, WebGLTexture] | null)[] = [null, null];
  private lit!: Target; private chain: Target[] = []; private rays!: Target; private targets: Target[] = [];
  private fullVao!: WebGLVertexArrayObject; private spriteVao!: WebGLVertexArrayObject;
  private vbo!: WebGLBuffer;
  private verts = new Float32Array(MAX_QUADS * 4 * FLOATS);
  private quads = 0;
  private atlasTex: [WebGLTexture, WebGLTexture] | null = null;
  private tall = PAGE;
  private shelf = { x: 0, y: 0, h: 0 };
  private scratch: [Ctx, Ctx];

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    const make = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 4;
      return c.getContext("2d")!;
    };
    this.scratch = [make(), make()];
    this.setup();
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      // What was on the card is gone, so there is nothing left to throw away.
      this.grounds.fill(null);
      this.atlasTex = null;
      this.targets = [];
      this.onLost();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.setup();
      this.onRestore();
    });
  }

  private setup() {
    const gl = this.gl;
    this.hdr = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    gl.getExtension("OES_texture_float_linear");
    this.ground = program(gl, GROUND_VS, GROUND_FS);
    this.sprites = program(gl, SPRITE_VS, SPRITE_FS);
    this.down = program(gl, FULL_VS, DOWN_FS);
    this.up = program(gl, FULL_VS, UP_FS);
    this.raysP = program(gl, FULL_VS, RAYS_FS);
    this.final = program(gl, FULL_VS, FINAL_FS);
    this.noise = texture(gl, gl.REPEAT, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise(256));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

    this.fullVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.fullVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.spriteVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.spriteVao);
    this.vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.byteLength, gl.DYNAMIC_DRAW);
    let at = 0;
    for (const [name, size] of [["aPos", 2], ["aUv", 2], ["aTint", 3], ["aFx", 4]] as const) {
      const loc = gl.getAttribLocation(this.sprites.p, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, FLOATS * 4, at * 4);
      at += size;
    }
    const index = new Uint16Array(MAX_QUADS * 6);
    for (let i = 0; i < MAX_QUADS; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.clearAtlas();
    this.grounds.fill(null);
  }

  resize(w: number, h: number, dpr: number) {
    this.width = w; this.height = h; this.dpr = dpr;
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    this.canvas.width = pw;
    this.canvas.height = ph;
    // Counts from the next time the sheet is wiped, which is part of every change of size.
    this.tall = pw * ph > BIG && (this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number) >= PAGE * 2 ? PAGE * 2 : PAGE;
    for (const t of this.targets) this.drop(t);
    this.lit = this.target(pw, ph);
    this.chain = [];
    for (let i = 0, cw = pw >> 1, ch = ph >> 1; i < 5 && cw > 4 && ch > 4; i++, cw >>= 1, ch >>= 1) this.chain.push(this.target(cw, ch));
    this.rays = this.target(Math.max(1, pw >> 2), Math.max(1, ph >> 2));
    this.targets = [this.lit, this.rays, ...this.chain];
  }

  /* ---------------------------------------------------------------- art in */

  /** Paint a still picture at full screen resolution. */
  paintGround(seed: number, draw: (g: Glazier, w: number, h: number) => void, scene = 0) {
    const pair = this.sheet(Math.round(this.width * this.dpr), Math.round(this.height * this.dpr), this.dpr, 0, 0);
    draw(new Glazier(pair[0], pair[1], rng(seed)), this.width, this.height);
    const gl = this.gl;
    this.grounds[scene]?.forEach((t) => gl.deleteTexture(t));
    this.grounds[scene] = pair.map((c) => {
      const t = texture(gl, gl.CLAMP_TO_EDGE, gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas as HTMLCanvasElement);
      return t;
    }) as [WebGLTexture, WebGLTexture];
  }

  clearAtlas() {
    const gl = this.gl;
    if (this.atlasTex) this.atlasTex.forEach((t) => gl.deleteTexture(t));
    this.wiped++;
    this.atlasTex = [0, 1].map(() => {
      const t = texture(gl, gl.CLAMP_TO_EDGE, gl.LINEAR);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, PAGE, this.tall);
      return t;
    }) as [WebGLTexture, WebGLTexture];
    this.shelf = { x: 0, y: 0, h: 0 };
  }

  /** How much of the sheet is used, from 0 to 1. */
  get used() {
    return (this.shelf.y + this.shelf.h) / this.tall;
  }

  /** Draw a sprite once and keep it. `scale` is device pixels per design unit. */
  bake(w: number, h: number, ox: number, oy: number, scale: number, seed: number | Rng, draw: (g: Glazier) => void): Sprite {
    const pad = 2;
    const pw = Math.ceil(w * scale) + pad * 2;
    const ph = Math.ceil(h * scale) + pad * 2;
    const s = this.shelf;
    if (s.x + pw > PAGE) { s.x = 0; s.y += s.h; s.h = 0; }
    if (s.y + ph > this.tall) {
      console.info("The sheet of pictures is full.");
      return { w: 0, h: 0, ox: 0, oy: 0, u0: 0, v0: 0, u1: 0, v1: 0 };
    }
    const pair = this.sheet(pw, ph, scale, ox * scale + pad, oy * scale + pad);
    draw(new Glazier(pair[0], pair[1], typeof seed === "number" ? rng(seed) : seed));
    const gl = this.gl, atlas = this.atlasTex;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    // While the picture is lost there is nowhere to put this. Everything is painted again when it comes back.
    if (atlas) pair.forEach((c, i) => {
      gl.bindTexture(gl.TEXTURE_2D, atlas[i]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, s.x, s.y, gl.RGBA, gl.UNSIGNED_BYTE, c.canvas as HTMLCanvasElement);
    });
    const out = {
      w, h, ox, oy,
      u0: (s.x + pad) / PAGE, v0: (s.y + pad) / this.tall,
      u1: (s.x + pad + w * scale) / PAGE, v1: (s.y + pad + h * scale) / this.tall,
    };
    s.x += pw;
    s.h = Math.max(s.h, ph);
    return out;
  }

  private sheet(w: number, h: number, scale: number, tx: number, ty: number): [Ctx, Ctx] {
    for (const k of this.scratch) {
      k.canvas.width = w;
      k.canvas.height = h;
      k.setTransform(scale, 0, 0, scale, tx, ty);
    }
    return this.scratch;
  }

  /* -------------------------------------------------------------- draw calls */

  begin(time: number) {
    this.time = time;
    this.quads = 0;
  }

  /** Place a sprite with its origin at x, y. `scale` is CSS pixels per design unit. */
  sprite(s: Sprite, x: number, y: number, scale: number, f: Fx = {}) {
    const sx = scale * (f.sx ?? 1);
    const sy = scale * (f.sy ?? 1);
    const l = -s.ox * sx, r = (s.w - s.ox) * sx, t = -s.oy * sy, b = (s.h - s.oy) * sy;
    const c = Math.cos(f.turn ?? 0), n = Math.sin(f.turn ?? 0);
    this.quad(
      x + l * c - t * n, y + l * n + t * c, s.u0, s.v0,
      x + r * c - t * n, y + r * n + t * c, s.u1, s.v0,
      x + l * c - b * n, y + l * n + b * c, s.u0, s.v1,
      x + r * c - b * n, y + r * n + b * c, s.u1, s.v1, f,
    );
  }

  quad(
    x0: number, y0: number, u0: number, v0: number, x1: number, y1: number, u1: number, v1: number,
    x2: number, y2: number, u2: number, v2: number, x3: number, y3: number, u3: number, v3: number, f: Fx,
  ) {
    if (this.quads >= MAX_QUADS) return;
    const [tr, tg, tb] = f.tint ?? WHITE;
    const li = f.light ?? 1, gl = f.warm ?? 0, al = f.alpha ?? 1, ad = f.add ? 1 : 0;
    const v = this.verts;
    let o = this.quads * 4 * FLOATS;
    const put = (x: number, y: number, u: number, w: number) => {
      v[o] = x; v[o + 1] = y; v[o + 2] = u; v[o + 3] = w; v[o + 4] = tr; v[o + 5] = tg; v[o + 6] = tb;
      v[o + 7] = li; v[o + 8] = gl; v[o + 9] = al; v[o + 10] = ad;
      o += FLOATS;
    };
    put(x0, y0, u0, v0); put(x1, y1, u1, v1); put(x2, y2, u2, v2); put(x3, y3, u3, v3);
    this.quads++;
  }

  /** Light everything drawn since `begin` and put it on screen. */
  end(sky: Sky) {
    const gl = this.gl;
    if (gl.isContextLost() || !this.atlasTex) return;
    const pw = this.canvas.width, ph = this.canvas.height;
    gl.disable(gl.BLEND);
    this.into(this.lit);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const ground = this.grounds[this.scene];
    if (ground) {
      this.light(this.ground, sky, ground);
      gl.uniform1fv(this.ground.u.uPane, this.panes);
      gl.uniform1fv(this.ground.u.uGlow, this.warmth);
      gl.uniform1fv(this.ground.u.uBuild, this.build);
      const d = sky.dye, u = this.ground.u;
      if (d) {
        gl.uniform3fv(u.uDye, [...d.was.dark, ...d.was.bright, ...d.now.dark, ...d.now.bright]);
        gl.uniform2f(u.uDyeOn, d.was.on, d.now.on);
        gl.uniform3fv(u.uDyeLight, d.light);
        gl.uniform4f(u.uDyeAt, d.x * this.dpr, d.y * this.dpr, d.r * this.dpr, d.edge);
      } else gl.uniform4f(u.uDyeAt, 0, 0, -1, 0);
      gl.bindVertexArray(this.fullVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    if (this.quads) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.light(this.sprites, sky, this.atlasTex);
      gl.uniform2f(this.sprites.u.uView, this.width, this.height);
      gl.bindVertexArray(this.spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.verts, 0, this.quads * 4 * FLOATS);
      gl.drawElements(gl.TRIANGLES, this.quads * 6, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(this.fullVao);
    let from = this.lit;
    this.chain.forEach((t, i) => {
      this.pass(this.down, t, from);
      gl.uniform1f(this.down.u.uKnee, i === 0 ? 0.55 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      from = t;
    });
    if (sky.rays > 0.001) {
      this.pass(this.raysP, this.rays, this.chain[1] ?? this.lit);
      gl.uniform2f(this.raysP.u.uFrom, sky.sun[0] / (pw / ph), 1 - sky.sun[1]);
      gl.uniform1f(this.raysP.u.uSeed, this.time % 7);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.chain.length - 1; i > 0; i--) {
      this.pass(this.up, this.chain[i - 1], this.chain[i]);
      gl.uniform1f(this.up.u.uGain, 0.85);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, pw, ph);
    const f = this.final;
    gl.useProgram(f.p);
    this.bind(0, this.lit.tex, f.u.uTex);
    this.bind(1, (this.chain[0] ?? this.lit).tex, f.u.uBloom);
    this.bind(2, this.rays.tex, f.u.uRaysTex);
    gl.uniform1f(f.u.uBloomGain, sky.bloom);
    gl.uniform1f(f.u.uRaysGain, sky.rays);
    gl.uniform1f(f.u.uExposure, sky.exposure * (this.hdr ? 1 : 1.4));
    gl.uniform1f(f.u.uFade, sky.fade);
    gl.uniform1f(f.u.uSeed, this.time % 13);
    gl.uniform1f(f.u.uAspect, pw / ph);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private light(p: Program, sky: Sky, tex: [WebGLTexture, WebGLTexture]) {
    const gl = this.gl;
    gl.useProgram(p.p);
    this.bind(0, tex[0], p.u.uColour);
    this.bind(1, tex[1], p.u.uMaterial);
    this.bind(2, this.noise, p.u.uNoise);
    gl.uniform2f(p.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(p.u.uTime, this.time);
    gl.uniform3fv(p.u.uSkyTop, sky.top);
    gl.uniform3fv(p.u.uSkyLow, sky.low);
    gl.uniform4fv(p.u.uSun, sky.sun);
    gl.uniform3fv(p.u.uSunColour, sky.sunColour);
    gl.uniform1f(p.u.uSnow, sky.snow);
    const [x, y, r, s] = sky.candle;
    gl.uniform4f(p.u.uCandle, x * this.dpr, y * this.dpr, r * this.dpr, s);
  }

  private pass(p: Program, to: Target, from: Target) {
    const gl = this.gl;
    this.into(to);
    gl.useProgram(p.p);
    this.bind(0, from.tex, p.u.uTex);
    gl.uniform2f(p.u.uTexel, 1 / from.w, 1 / from.h);
  }
  private into(t: Target) {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, t.fbo);
    this.gl.viewport(0, 0, t.w, t.h);
  }
  private bind(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    this.gl.uniform1i(loc, unit);
  }
  private target(w: number, h: number): Target {
    const gl = this.gl;
    const tex = texture(gl, gl.CLAMP_TO_EDGE, gl.LINEAR);
    if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }
  /** Give the graphics card its memory back. For renderers that only take one picture. */
  close() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  private drop(t: Target) {
    this.gl.deleteTexture(t.tex);
    this.gl.deleteFramebuffer(t.fbo);
  }
}

function texture(gl: WebGL2RenderingContext, wrap: number, filter: number): WebGLTexture {
  const t = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  return t;
}

function program(gl: WebGL2RenderingContext, vs: string, fs: string): Program {
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader failed");
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, "aPos");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? "link failed");
  const u: Program["u"] = {};
  const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const name = gl.getActiveUniform(p, i)!.name.replace("[0]", "");
    u[name] = gl.getUniformLocation(p, name)!;
  }
  return { p, u };
}

/**
 * One tiling picture that holds four kinds of texture:
 * red = soft clouds, green = streaks in the glass, blue = bubbles, alpha = snowflakes.
 */
function noise(n: number): Uint8Array {
  const r = rng(1204);
  const layer = (cells: number, sx = 1, sy = 1) => {
    const gx = cells * sx, gy = cells * sy;
    const g = Float32Array.from({ length: gx * gy }, () => r());
    return (x: number, y: number) => {
      const u = (x / n) * gx, v = (y / n) * gy;
      const i = Math.floor(u), j = Math.floor(v);
      const f = (t: number) => t * t * (3 - 2 * t);
      const a = f(u - i), b = f(v - j);
      const at = (p: number, q: number) => g[(q % gy) * gx + (p % gx)];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const cloud = [4, 8, 16, 32].map((c) => layer(c));
  const streak = [layer(3, 1, 5), layer(5, 1, 6), layer(16)];
  const dots = (count: number, lo: number, hi: number) => {
    const out = new Float32Array(n * n);
    for (let k = 0; k < count; k++) {
      const cx = r() * n, cy = r() * n, rad = lo + r() * (hi - lo), power = 0.5 + r() * 0.5;
      for (let dy = -Math.ceil(rad); dy <= rad; dy++)
        for (let dx = -Math.ceil(rad); dx <= rad; dx++) {
          const d = Math.hypot(dx, dy) / rad;
          if (d < 1) out[((Math.floor(cy + dy) + n) % n) * n + ((Math.floor(cx + dx) + n) % n)] += (1 - d * d) ** 2 * power;
        }
    }
    return out;
  };
  const bubbles = dots(70, 1.2, 3), snow = dots(60, 1.6, 4.2);
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const warp = Math.round(Math.sin((y / n) * TAU) * 6 + n) % n;
      out[i * 4] = 255 * (cloud[0](x, y) * 0.5 + cloud[1](x, y) * 0.27 + cloud[2](x, y) * 0.15 + cloud[3](x, y) * 0.08);
      out[i * 4 + 1] = 255 * (streak[0]((x + warp) % n, y) * 0.55 + streak[1]((x + warp) % n, y) * 0.3 + streak[2](x, y) * 0.15);
      out[i * 4 + 2] = Math.min(255, 255 * bubbles[i]);
      out[i * 4 + 3] = Math.min(255, 255 * snow[i]);
    }
  return out;
}
