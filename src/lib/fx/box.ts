// The player auras' own small canvases on a touch screen: their light
// (lib/fx/sharp.ts) and their dark (lib/fx/shade.ts), each a canvas only as
// big as the box round the auras, at up to BOX_PX device px to the CSS px
// (boxPx), laid over the effects' own canvas, which draws at one. An
// iPhone stretched an aura's fine lines three times over at one, pixelated
// (December 2026); a whole canvas at two kept them sharp but cost a game's
// moves seconds once the phone was warm. Only the box round the auras is
// drawn finer here; everything else is as it was.

import { SHAPE_FLOATS } from './renderer';

/** The most device px per CSS px an aura's light and dark are drawn at, over the effects' own (sharp.ts, shade.ts). */
export const BOX_PX = 2;

/**
 * The px per CSS px the small canvases draw a box at, on a screen of `view`
 * (CSS px) with `dpr` device px to the CSS px, or 0 for none (the auras
 * drawn as before, on the effects' own canvas): BOX_PX for a box of up to
 * a quarter of the screen, 1.5 for one of up to 4/9 of it, so neither
 * canvas ever has more px than the effects' own at one; never more than the
 * screen has, and none where that's no more than one. `last`, what the box
 * had the frame before, is kept a little past its line, so a box on it
 * isn't made anew at the other each frame.
 */
export function boxPx(box: ScreenBox, view: readonly [number, number], dpr: number, last: number): number {
  const share = ((box[2] - box[0]) * (box[3] - box[1])) / Math.max(1, view[0] * view[1]);
  // (`last` as it was returned, so no more than the screen has.)
  const keep = (px: number) => (last === Math.min(px, dpr) ? 1.12 : 1);
  const px = share <= keep(BOX_PX) / 4 ? BOX_PX : share <= (keep(1.5) * 4) / 9 ? 1.5 : 0;
  return Math.min(px, dpr) > 1 ? Math.min(px, dpr) : 0;
}

/** How long a canvas stays much bigger than its box before it's made to fit it again (ms): a box that grows a moment (a token moving from one place to another) leaves no big canvas behind. */
const SHRINK_MS = 2000;

/** A box on the screen, CSS px: left, top, right, bottom. */
export type ScreenBox = [number, number, number, number];

/** Where this frame's auras are drawn on the small canvases: their box, at `px` px per CSS px (boxPx), on a screen of `dpr` device px per CSS px, set in the page at `page` (CSS px; null while fixed to the screen). */
export type BoxAt = { box: ScreenBox; px: number; dpr: number; page: readonly [number, number] | null };

/**
 * The box (CSS px) the quads of the shapes `pick` takes (each at its offset
 * in `shapes`) cover on the screen, corner by corner as SHAPE_VS places
 * them, a CSS px to spare, within `view`: the whole of it if one bends too
 * far to tell, null if none is on it.
 */
export function quadsBox(view: readonly [number, number], shapes: Float32Array, n: number, pick: (o: number) => boolean): ScreenBox | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const o = i * SHAPE_FLOATS;
    if (!pick(o)) continue;
    for (let c = 0; c < 4; c++) {
      const px = (c & 1 ? 1 : -1) * shapes[o + 2];
      const py = (c & 2 ? 1 : -1) * shapes[o + 3];
      const w = 1 + shapes[o + 32] * px + shapes[o + 33] * py;
      if (!(w > 0.05)) return [0, 0, view[0], view[1]];
      const x = shapes[o] + (shapes[o + 28] * px + shapes[o + 30] * py) / w;
      const y = shapes[o + 1] + (shapes[o + 29] * px + shapes[o + 31] * py) / w;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  const box: ScreenBox = [Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(view[0], x1 + 1), Math.min(view[1], y1 + 1)];
  return box[2] > box[0] && box[3] > box[1] ? box : null;
}

/**
 * One small canvas's backing store and place: grown as the box asks, a
 * quarter to spare (a box that grows as its auras move makes few), made
 * smaller once the box has been much smaller for a while (SHRINK_MS), and
 * laid where it covers the box, inside the screen.
 */
export class BoxCanvas {
  /** Its backing store, px. */
  w = 0;
  h = 0;
  /** Where it lies on the screen, CSS px (its top-left corner), and its CSS px per px. */
  left = 0;
  top = 0;
  k = 1;
  private placed = '';
  /** Since when (ms) it's been much bigger than the box needs, or -1. */
  private overSince = -1;

  /**
   * Fits `c` to `box` at `px` device px per CSS px on a screen of `view`
   * (CSS px), with `dpr` device px per CSS px: its backing store at least
   * the box's, its place over it (on whole device px), set in the page at
   * `page` (CSS px) where the effects' canvas is (core.ts, placeCanvas).
   */
  fit(c: HTMLCanvasElement, box: ScreenBox, view: readonly [number, number], px: number, dpr: number, page: readonly [number, number] | null) {
    const most = (v: number) => Math.max(1, Math.floor(v * px));
    const step = (v: number, cap: number) => Math.min(cap, Math.max(1, Math.ceil((v * 1.25) / 32) * 32));
    const needW = Math.min(most(view[0]), Math.ceil((box[2] - box[0]) * px));
    const needH = Math.min(most(view[1]), Math.ceil((box[3] - box[1]) * px));
    const fitW = step(needW, most(view[0]));
    const fitH = step(needH, most(view[1]));
    const now = performance.now();
    // (Never bigger than the screen, at once: a phone turned leaves a store wider than it is now.)
    const capW = most(view[0]);
    const capH = most(view[1]);
    if (this.w < needW || this.h < needH || this.w > capW || this.h > capH || this.k !== 1 / px) {
      const fresh = this.k !== 1 / px;
      this.w = Math.min(capW, Math.max(fresh ? 0 : this.w, fitW));
      this.h = Math.min(capH, Math.max(fresh ? 0 : this.h, fitH));
      this.k = 1 / px;
      this.overSince = -1;
    } else if (this.w * this.h <= 1.5 * fitW * fitH) this.overSince = -1;
    else if (this.overSince < 0) this.overSince = now;
    else if (now - this.overSince > SHRINK_MS) {
      this.w = fitW;
      this.h = fitH;
      this.overSince = -1;
    }
    if (c.width !== this.w || c.height !== this.h) {
      c.width = this.w;
      c.height = this.h;
    }
    const cssW = this.w * this.k;
    const cssH = this.h * this.k;
    // On whole device px (WebKit repaints what's under a canvas placed
    // between them), and where it can, on two of its own px from the
    // screen's left and bottom edges, as the effects' canvas lies: a
    // shader's derivatives, taken over each 2 x 2 block, pair alike in each.
    const unit = Number.isInteger((2 * dpr) / px) ? 2 / px : 1 / dpr;
    this.left = Math.floor(Math.max(0, Math.min(box[0], view[0] - cssW)) / unit) * unit;
    const gap = Math.max(0, view[1] - Math.max(box[1], 0) - cssH);
    this.top = Math.max(0, view[1] - cssH - Math.ceil(gap / unit) * unit);
    const at = `${page ? 'p' : 'f'} ${this.left + (page?.[0] ?? 0)}px ${this.top + (page?.[1] ?? 0)}px ${cssW}px ${cssH}px`;
    if (at === this.placed) return;
    this.placed = at;
    c.style.position = page ? 'absolute' : '';
    c.style.inset = '0 auto auto 0';
    c.style.width = `${cssW}px`;
    c.style.height = `${cssH}px`;
    c.style.translate = `${this.left + (page?.[0] ?? 0)}px ${this.top + (page?.[1] ?? 0)}px`;
  }

  /** Back to the whole screen (the shade's, where there's no box: shade.ts). */
  unfit(c: HTMLCanvasElement, page: readonly [number, number] | null) {
    this.w = this.h = 0;
    this.overSince = -1;
    this.left = this.top = 0;
    this.k = 1;
    const at = `whole ${page ? `${page[0]}px ${page[1]}px` : ''}`;
    if (at === this.placed) return;
    this.placed = at;
    c.style.position = page ? 'absolute' : '';
    c.style.inset = '';
    c.style.width = '';
    c.style.height = '';
    c.style.translate = page ? `${page[0]}px ${page[1]}px` : '';
  }

  /** SHAPE_VS's uCrop for drawing the screen's shapes onto this canvas as placed, on a screen of `view` (CSS px). */
  crop(view: readonly [number, number]): [number, number, number, number] {
    const bw = this.w * this.k;
    const bh = this.h * this.k;
    return [(view[0] - 2 * this.left - bw) / bw, (bh - view[1] + 2 * this.top) / bh, view[0] / bw - 1, view[1] / bh - 1];
  }
}
