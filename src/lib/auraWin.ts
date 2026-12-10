// An aura won (docs/gameplay.md, "Auras"): the moment a right answer to an
// aura's card gives it, on every screen showing the question (QuestionView
// calls it at the reveal). On the card the aura burned round the item, in a
// token's place (ChooseCategory's seat); the question asked of that item. A
// right answer sets it free there: it kindles round the item in the
// question's circle, as large as it burned on the card, and plays out in its
// own way (its `arrive`, then its `score`: each aura's moment is its own,
// lib/fx/auras), shown large once so its craft can be seen, the hall lit in
// its colour. Then it gathers and goes to the token it's won for, along an
// arc, smaller as it goes, the item left as it was; at the token it lands
// in a little of its light and takes hold there, its `arrive` and its
// `score` played on the token. Nothing but the aura's own drawing and its
// light: no ring or burst from the effects' stock. Together, everyone standing who won it gets
// one of its own, each a beat after the last.
//
// Until it lands, those tokens show what they wore before (auraHold.svelte),
// though the engine set it on them at the verdict: the cause comes first.
// The whole of it is the aura's own drawing (fx/playerAura's bare seat,
// moved as its element moves), never a picture of it.
//
// The motion, in order (ms from the verdict, which marks the answer; the
// point or the phial answers it first):
//      0 to 500   the verdict, then the point streaming in, or the phial;
//    500          it kindles round the item: its arrive, the hall lit in its
//                 colour;
//   1050          its score, the aura’s own surge;
//   2350          the sound of its going begins (findReward's air: it gathers);
//   2700 to 3400  it goes to the token along an arc, shrinking to it;
//   3400          it lands: a little light, the token's own aura kindled
//                 (its arrive, then its score at 3550).
// Together a token's flight starts FLIGHT_STAGGER after the one before.
// Pressed on (Next) before it's done, or the question gone, all of it ends
// and every token wears it at once. The beats from SCORE on count from the
// first frame drawn with it kindled. With the checks' still mode, or effects
// off, nothing moves: the tokens wear it at once.

import { fxActive } from './fx/core';
import { auraFeels, playerAura } from './fx/playerAura';
import { light } from './lights';
import { AURA_GLOW, type AuraKind } from './auraKinds';
import { letGo } from './auraHold.svelte';
import { sfx } from './sound';
import type { Vec3 } from './fx/core';

export const AURA_WIN = {
  KINDLE: 500,
  SCORE: 1050,
  SOUND: 2350,
  DEPART: 2700,
  LANDS: 3400,
  /** After a landing, its score on the token. */
  SETTLE: 150,
  /** Together: each next token's flight this much after the one before. */
  FLIGHT_STAGGER: 110,
} as const;

/** How large it burns round the item (px across, as a token is), at most and at least: the card's circle at most. */
const SEAT_MAX = 150;
const SEAT_MIN = 72;
/** The most flights at once (together): past that, the rest only kindle as theirs land. */
const FLIGHTS = 4;

const k3 = (c: readonly number[], k: number): Vec3 => [c[0] * k, c[1] * k, c[2] * k];

export type AuraWin = {
  kind: AuraKind;
  /** What the aura burns round: the item's picture (the frame in the circle; asked by pictures, the right one). */
  around: Element | null;
  /** The tokens it's won for, by their names (each an avatar in the scoreboard), in the order they fly: this device's first. */
  to: { name: string; token: () => Element | null }[];
  still: boolean;
};

let current: (() => void) | null = null;

/** Plays an aura won; returns what ends it at once (every token then wearing it). */
export function winAura(u: AuraWin): () => void {
  current?.();
  const timers: ReturnType<typeof setTimeout>[] = [];
  const seats: { el: HTMLElement; seat: HTMLElement; burn: { destroy(): void } }[] = [];
  /** When the verdict was, by this clock: from the first frame drawn with it kindled, KINDLE before it (see below). */
  let t0 = performance.now();
  const at = (ms: number, f: () => void) => timers.push(setTimeout(f, Math.max(0, ms - (performance.now() - t0))));
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    for (const t of timers) clearTimeout(t);
    for (const s of seats) {
      s.burn.destroy();
      s.el.remove();
    }
    seats.length = 0;
    for (const w of u.to) letGo(w.name);
    if (current === stop) current = null;
  };
  current = stop;
  if (u.still || !fxActive()) {
    stop();
    return stop;
  }
  const { pale } = AURA_GLOW[u.kind];
  const { KINDLE, SCORE, SOUND, DEPART, LANDS, SETTLE, FLIGHT_STAGGER } = AURA_WIN;

  /**
   * A seat the aura burns on, `size` across, centred at (x, y) on the page: `el`, placed and moved, holding the
   * round `seat` the aura burns on (playerAura sets its own position on what it burns on).
   */
  const seatAt = (x: number, y: number, size: number) => {
    const el = document.createElement('span');
    el.className = 'aura-win';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` });
    const seat = document.createElement('span');
    seat.className = 'aura-win-seat';
    seat.dataset.aura = '';
    el.append(seat);
    document.body.append(el);
    const burn = playerAura(seat, { kind: u.kind, bare: true });
    const s = { el, seat, burn };
    seats.push(s);
    return s;
  };
  const drop = (s: { el: HTMLElement; burn: { destroy(): void } } | null) => {
    if (!s) return;
    s.burn.destroy();
    s.el.remove();
    const i = seats.indexOf(s as (typeof seats)[number]);
    if (i >= 0) seats.splice(i, 1);
  };

  let home: { x: number; y: number; size: number } | null = null;
  let first: ReturnType<typeof seatAt> | null = null;

  at(KINDLE, () => {
    const box = u.around?.getBoundingClientRect();
    if (!box?.width) return stop();
    const size = Math.round(Math.max(SEAT_MIN, Math.min(SEAT_MAX, Math.min(box.width, box.height) * 0.85)));
    home = { x: box.left + box.width / 2, y: box.top + box.height / 2, size };
    first = seatAt(home.x, home.y, size);
    auraFeels(first.seat, { kind: 'arrive' });
    light(first.el, { color: k3(pale, 0.55), radius: size * 2.4, intensity: 0.85, attack: 0.18, hold: 0.6, decay: 1.6 });
    // The rest kept to its first frame drawn: an aura not drawn yet this visit has its program built as it kindles,
    // which can hold the page a moment, and the showpiece is never cut short for it.
    requestAnimationFrame(() => {
      if (done) return;
      t0 = performance.now() - KINDLE;
      rest();
    });
  });

  const rest = () => {
    at(SCORE, () => first && auraFeels(first.seat, { kind: 'score', streak: 1 }));
    at(SOUND, () => first && sfx('findReward', { from: { from: first.el } }));
    // Each token's: from where it burned round the item, to the token, along an arc, the size of the token by the end.
    u.to.forEach(fly);
    at(LANDS + (u.to.length - 1) * FLIGHT_STAGGER + SETTLE + 400, stop);
  };
  const fly = (w: AuraWin['to'][number], i: number) => {
    const leave = DEPART + i * FLIGHT_STAGGER;
    const land = LANDS + i * FLIGHT_STAGGER;
    let flying: ReturnType<typeof seatAt> | null = null;
    at(leave, () => {
      const token = w.token();
      const end = token?.getBoundingClientRect();
      if (!home || !end?.width || i >= FLIGHTS) return;
      // The first is the one that burned round the item; the others its likeness, kindled where it burns as they go.
      const s = (flying = i === 0 && first ? first : seatAt(home.x, home.y, home.size));
      const dx = end.left + end.width / 2 - home.x;
      const dy = end.top + end.height / 2 - home.y;
      const k = Math.max(0.12, end.width / home.size);
      // Bowed to one side, as anything sent off is: never straight along a rail.
      const len = Math.hypot(dx, dy) || 1;
      const bow = Math.min(90, len * 0.22) * (i % 2 ? -1 : 1);
      const [cx, cy] = [dx / 2 + (-dy / len) * bow, dy / 2 + (dx / len) * bow];
      const frames: Keyframe[] = [];
      const steps = 20;
      for (let j = 0; j <= steps; j++) {
        const t = j / steps;
        // Gathering, then away, slowing into the token.
        const e = t < 0.35 ? 1.4 * t * t : 1 - (1 - t) ** 2.2 * 1.12;
        const v = 1 - e;
        const x = 2 * v * e * cx + e * e * dx;
        const y = 2 * v * e * cy + e * e * dy;
        frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1 + (k - 1) * e).toFixed(3)})`, offset: t });
      }
      s.el.animate(frames, { duration: land - leave, easing: 'linear', fill: 'forwards' });
    });
    at(land, () => {
      const token = w.token();
      drop(flying);
      // (The first gone to its token without a flight of its own: no token to go to.)
      if (i === 0 && !flying) drop(first);
      letGo(w.name);
      if (!token) return;
      light(token, { color: k3(pale, 0.5), radius: 90, intensity: 0.7, attack: 0.05, hold: 0.15, decay: 0.9 });
      // (Its own burn starts as the hold lets go, a frame on: then it's told.)
      requestAnimationFrame(() => {
        if (done) return;
        auraFeels(token, { kind: 'arrive' });
        timers.push(setTimeout(() => !done && auraFeels(token, { kind: 'score', streak: 1 }), SETTLE));
      });
    });
  };
  return stop;
}
