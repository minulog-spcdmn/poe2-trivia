// The sharp light: on a touch screen, the player auras' light laid on the
// page by a small canvas of its own over them (lib/fx/box.ts), drawn at
// BOX_PX device px to the CSS px where the effects' own canvas has one.
//
// Each aura's light is drawn here from its own shapes, the same quads with
// the same numbers in the same frame as the effects' canvas has them (core.ts
// hands them to both), by the same program (auraFs in renderer.ts), into a
// target as big as the canvas, then tone mapped onto it (SHARP_OUT_FS). The
// renderer draws the same light at its own size into a target of its own: its
// bloom takes that in, as it took in the aura's light before, and its
// composite leaves the aura's share out (COMPOSITE_FS), so the two canvases
// added are the light the page had, the aura's lines as fine as this one.
//
// An aura's light, its dark (shade.ts) and its glow come in together: its
// light waits for its program here (sharpHolds), as for its shade's. Without
// WebGL2 for a third context, with it lost, or a program that won't build,
// the renderer draws the aura as before (sharpReady says which).

import { AURA_FNS } from './auras/shaders';
import { BoxCanvas, type BoxAt } from './box';
import { buildPrograms, dropTarget, target, webgl2Refused, whenGpuCaughtUp, wrapProgram, type Build, type Program, type Target } from './gl';
import { BEHIND_UI, FULL_VS, MAX_HIDES, SHAPE_FLOATS, SHAPE_VS, SHARP_OUT_FS, ShapeType, auraFs, pageBlur, type DialogLight, type FxRenderer } from './renderer';

const F = SHAPE_FLOATS;
/** The most shapes drawn at once: every shape there is (core.ts, MAX_SHAPES). */
const MOST = 96;
/** How long after the last aura is gone the backing store is let go (ms). */
const REST_MS = 20_000;
/** The longest an aura's light waits for its program here (ms): past that it shows as before, and here once it's built. */
const HOLD_MS = 8000;

type Made = {
  gl: WebGL2RenderingContext;
  vao: WebGLVertexArrayObject;
  buf: WebGLBuffer;
  /** Each aura's light program by slot: null if it failed; being built while absent and in `building`. */
  progs: Map<number, Program | null>;
  building: Map<number, Build>;
  /** Laying the light on the canvas: null until built, or if it failed. */
  out: Program | null;
  coverTex: WebGLTexture;
  coverKey: string;
  /** An empty texture on the units the shapes' pictures would be read from (uSil, uSigil). */
  none: WebGLTexture;
  /** The light as drawn, before its tone map: as big as the canvas. */
  light: Target | null;
  float: boolean;
};

let canvas: HTMLCanvasElement | null = null;
let made: Made | null = null;
let coming: (() => void) | null = null;
let refused = false;
let lost = false;
let shown = false;
let rest: ReturnType<typeof setTimeout> | null = null;
let place = new BoxCanvas();
const settled = new Set<number>();
const heldSince = new Map<number, number>();
const spare = new Float32Array(MOST * F);
const slots: number[] = [];
const hideBoxes = new Float32Array(MAX_HIDES * 4);
const hideK = new Float32Array(MAX_HIDES * 2);

/** Whether this can lay an aura's light on at all: a canvas for it and WebGL2, not lost. */
export const sharpThere = () => !!canvas && !refused && !lost;

/** Whether the light of the aura in `slot` is drawn here, now: its program built. */
export function sharpReady(slot: number): boolean {
  if (!sharpThere()) return false;
  if (!made) {
    begin();
    return false;
  }
  return !!progOf(made, slot);
}

/**
 * Whether the light of the aura in `slot` should wait (FxRenderer.auraHold,
 * with shadeHolds): while its program here is on its way for the first time.
 * Never where this can't draw, nor once it's built or has failed, nor for
 * longer than HOLD_MS.
 */
export function sharpHolds(slot: number): boolean {
  if (!AURA_FNS[slot - 1] || settled.has(slot) || !sharpThere()) return false;
  if (!made) begin();
  else if (progOf(made, slot)) return false;
  const now = performance.now();
  let since = heldSince.get(slot);
  if (since === undefined) heldSince.set(slot, (since = now));
  if (now - since <= HOLD_MS) return true;
  settled.add(slot);
  return false;
}

function forget() {
  coming?.();
  coming = null;
  for (const b of made?.building.values() ?? []) b.cancel();
  made = null;
  if (rest) clearTimeout(rest);
  rest = null;
  if (shown && canvas) canvas.style.visibility = 'hidden';
  shown = false;
}

/** The sharp light is drawn on `c` (FxLayer.svelte's) from now on: nothing is made on it yet. Returns what lets go of it. */
export function attachSharp(c: HTMLCanvasElement | null): () => void {
  if (!c) return () => {};
  canvas = c;
  // (A new canvas has none of the old one's place written on it.)
  place = new BoxCanvas();
  refused = false;
  lost = false;
  const onLost = (e: Event) => {
    e.preventDefault();
    forget();
    lost = true;
  };
  const onRestored = () => {
    lost = false;
  };
  c.addEventListener('webglcontextlost', onLost);
  c.addEventListener('webglcontextrestored', onRestored);
  return () => {
    c.removeEventListener('webglcontextlost', onLost);
    c.removeEventListener('webglcontextrestored', onRestored);
    if (canvas !== c) return;
    const gl = made?.gl;
    forget();
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas = null;
  };
}

function begin() {
  if (made || coming || refused || lost || !canvas) return;
  if (typeof WebGL2RenderingContext === 'undefined' || webgl2Refused()) {
    refused = true;
    return;
  }
  const c = canvas;
  let ran = false;
  const cancel = whenGpuCaughtUp(() => {
    ran = true;
    coming = null;
    if (canvas !== c) return;
    try {
      make(c);
    } catch (e) {
      console.warn(e);
      refused = true;
    }
  });
  if (!ran) coming = cancel;
}

function make(c: HTMLCanvasElement) {
  const gl = c.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: 'default',
  });
  if (!gl) {
    refused = true;
    return;
  }
  if (gl.isContextLost()) {
    lost = true;
    return;
  }
  const quad = gl.createBuffer()!;
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const buf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, MOST * F * 4, gl.DYNAMIC_DRAW);
  for (let k = 0; k < F / 4; k++) {
    gl.enableVertexAttribArray(1 + k);
    gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, F * 4, k * 16);
    gl.vertexAttribDivisor(1 + k, 1);
  }
  gl.bindVertexArray(null);
  const blank = () => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  gl.activeTexture(gl.TEXTURE3);
  const coverTex = blank();
  gl.activeTexture(gl.TEXTURE2);
  const none = blank();
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, none);
  gl.activeTexture(gl.TEXTURE0);
  gl.disable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  const float = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const m: Made = { gl, vao, buf, progs: new Map(), building: new Map(), out: null, coverTex, coverKey: '', none, light: null, float };
  made = m;
  buildPrograms(gl, [{ vs: FULL_VS, fs: SHARP_OUT_FS, label: 'FX program “sharp light, laid on”' }], (progs) => {
    m.out = progs ? wrapProgram(gl, progs[0]) : null;
    if (!progs && !gl.isContextLost()) refused = true;
  });
}

function progOf(m: Made, slot: number): Program | null {
  const have = m.progs.get(slot);
  if (have !== undefined || m.building.has(slot)) return (m.out && have) || null;
  const light = AURA_FNS[slot - 1];
  if (!light) {
    m.progs.set(slot, null);
    return null;
  }
  const build = buildPrograms(m.gl, [{ vs: SHAPE_VS, fs: auraFs(light), label: `FX program “sharp aura ${slot}”` }], (progs) => {
    m.building.delete(slot);
    if (progs || !m.gl.isContextLost()) m.progs.set(slot, progs ? wrapProgram(m.gl, progs[0]) : null);
    settled.add(slot);
  });
  m.building.set(slot, build);
  return null;
}

/** Clears the canvas and hides it, once: then nothing until there's an aura to draw. */
export function clearSharp() {
  if (!shown) return;
  shown = false;
  if (canvas) canvas.style.visibility = 'hidden';
  const m = made;
  if (!m || m.gl.isContextLost()) return;
  m.gl.bindFramebuffer(m.gl.FRAMEBUFFER, null);
  m.gl.clear(m.gl.COLOR_BUFFER_BIT);
  if (rest) clearTimeout(rest);
  rest = setTimeout(() => {
    rest = null;
    if (shown || made !== m || !canvas || m.gl.isContextLost()) return;
    dropTarget(m.gl, m.light);
    m.light = null;
    canvas.width = canvas.height = 1;
    place.w = place.h = 0;
  }, REST_MS);
}

/**
 * Draws this frame's auras' light: of the `n` shapes in `shapes`, the auras'
 * whose slot `boxed` takes, where `at` says (core.ts, sharpBox), on a screen
 * of `view` (CSS px). `r`, the renderer, has the exposure and the UI's mask.
 */
export function drawSharp(
  r: FxRenderer,
  view: readonly [number, number],
  shapes: Float32Array,
  n: number,
  dialog: DialogLight,
  at: BoxAt,
  boxed: (slot: number) => boolean,
) {
  const m = made;
  if (!canvas || !m || !m.out || m.gl.isContextLost()) return clearSharp();
  const gl = m.gl;
  slots.length = 0;
  for (let i = 0; i < n; i++) {
    if (Math.round(shapes[i * F + 4]) !== ShapeType.Aura) continue;
    const slot = Math.round(shapes[i * F + 20]);
    if (boxed(slot) && !slots.includes(slot)) slots.push(slot);
  }
  if (!slots.length) return clearSharp();
  place.fit(canvas, at.box, view, at.px, at.dpr, at.page);
  const w = place.w;
  const h = place.h;
  if (!m.light || m.light.w !== w || m.light.h !== h) {
    dropTarget(gl, m.light);
    const float = m.float && r.exposure === 1;
    m.light = target(gl, w, h, float ? gl.RGBA16F : gl.RGBA8, float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE);
  }
  const crop = place.crop(view);
  const b = dialog.box;
  const nHides = Math.min(MAX_HIDES, dialog.hides?.length ?? 0);
  for (let i = 0; i < nHides; i++) {
    const hd = dialog.hides![i];
    hideBoxes.set([hd.box.left, hd.box.top, hd.box.right, hd.box.bottom], i * 4);
    hideK.set([hd.radius, hd.amount], i * 2);
  }
  // The light, added up as the renderer's HDR target adds it.
  gl.bindFramebuffer(gl.FRAMEBUFFER, m.light.fbo);
  gl.viewport(0, 0, w, h);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.bindVertexArray(m.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.buf);
  for (const slot of slots) {
    const p = m.progs.get(slot)!;
    let count = 0;
    let behindUi = false;
    for (let i = 0; i < n; i++) {
      const o = i * F;
      if (Math.round(shapes[o + 4]) !== ShapeType.Aura || Math.round(shapes[o + 20]) !== slot) continue;
      spare.set(shapes.subarray(o, o + F), F * count++);
      behindUi ||= shapes[o + 11] >= BEHIND_UI;
    }
    if (!count) continue;
    gl.useProgram(p.prog);
    gl.uniform2f(p.u('uView'), view[0], view[1]);
    gl.uniform4f(p.u('uCrop'), crop[0], crop[1], crop[2], crop[3]);
    if (b) gl.uniform4f(p.u('uDialogBox'), b.left, b.top, b.right, b.bottom);
    else gl.uniform4f(p.u('uDialogBox'), -1, -1, -1, -1);
    gl.uniform1f(p.u('uDialogR'), dialog.radius);
    gl.uniform1i(p.u('uHideN'), nHides);
    if (nHides) {
      gl.uniform4fv(p.u('uHideBox'), hideBoxes);
      gl.uniform2fv(p.u('uHideK'), hideK);
    }
    gl.uniform1f(p.u('uBlur'), pageBlur(dialog));
    const mask = behindUi ? r.coverMask : null;
    if (mask && mask.key !== m.coverKey) {
      m.coverKey = mask.key;
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, m.coverTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, mask.canvas);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1i(p.u('uCover'), 3);
    gl.uniform1f(p.u('uCoverOn'), mask ? 1 : 0);
    gl.uniform2f(p.u('uCoverView'), mask?.view[0] ?? 1, mask?.view[1] ?? 1);
    gl.uniform2f(p.u('uCoverShift'), mask?.shift[0] ?? 0, mask?.shift[1] ?? 0);
    gl.uniform1i(p.u('uSil'), 2);
    gl.uniform1i(p.u('uSigil'), 4);
    gl.uniform1f(p.u('uSilOn'), 0);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, spare, 0, count * F);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
  // Then tone mapped onto the canvas.
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  const out = m.out;
  gl.useProgram(out.prog);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, m.light.tex);
  gl.uniform1i(out.u('uSrc'), 0);
  gl.uniform1f(out.u('uExposure'), r.exposure);
  gl.uniform1f(out.u('uDim'), dialog.amount);
  gl.uniform4f(out.u('uAt'), place.left, place.top, place.k, 0);
  gl.uniform1f(out.u('uH'), h);
  if (b) gl.uniform4f(out.u('uDialogBox'), b.left, b.top, b.right, b.bottom);
  else gl.uniform4f(out.u('uDialogBox'), -1, -1, -1, -1);
  gl.uniform1f(out.u('uDialogR'), dialog.radius);
  gl.uniform1i(out.u('uHideN'), 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.bindVertexArray(null);
  if (rest) clearTimeout(rest);
  rest = null;
  if (!shown) {
    shown = true;
    canvas.style.visibility = 'visible';
  }
}
