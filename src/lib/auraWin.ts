// An aura won (docs/gameplay.md, "Auras"): the moment a right answer to an
// aura's card gives it, on every screen showing the question (QuestionView
// calls it at the reveal). On the card the aura burned round the item, in a
// token's place (ChooseCategory's seat); the question asked of that item. A
// right answer sets its light free: motes in the aura's own colours rise off
// the item's edge and stream to each winner's token (fx/moments' auraStream,
// as a find's sparks stream to its slot), and as they land the aura fades in
// on the token. The aura itself is never moved, nor drawn over the item: it
// only ever burns where it's worn. One worn before fades out as the motes
// come (the owner, 16 Dec 2026: "particles flying to the player avatar and
// the aura fading in"). No light thrown at the token: the pill's see-through
// fill over it would undo the backdrop's dither and band. Together, everyone
// standing who won it gets a stream of their own, each a beat after the last.
//
// Until the motes land, those tokens show what they wore before
// (auraHold.svelte), though the engine set it on them at the verdict: the
// cause comes first.
//
// The motion, in order (ms from the verdict, which marks the answer; the
// point or the phial answers it first):
//      0 to 500   the verdict, then the point streaming in, or the phial;
//    500          the aura's light stirs on the item, the hall lit round it
//                 in its colour, the sound of it rising; the motes start
//                 lifting off the item's edge;
//   1100 to 1650  they land on the token: as the first do, the aura worn
//                 before fades out (FADE_OUT), then the won one fades in
//                 (FADE_IN), the last motes landing in it.
// Together a token's stream starts STAGGER after the one before. Pressed on
// (Next) before it's done, or the question gone, all of it ends and every
// token wears it at once, fully. With the checks' still mode, or effects
// off, nothing moves: the tokens wear it at once.

import { fxActive } from './fx/core';
import { auraLevel } from './fx/playerAura';
import { auraRises, auraStream } from './fx/moments';
import { light } from './lights';
import { AURA_GLOW, type AuraKind } from './auraKinds';
import { letGo } from './auraHold.svelte';
import { sfx } from './sound';
import type { Vec3 } from './fx/core';

export const AURA_WIN = {
  /** The motes start rising off the item. */
  RISE: 500,
  /** From RISE, when the first land on the token, and over how long the rest do. */
  LAND: 600,
  SPAN: 550,
  /** The aura worn before fading out, ending as the first land (ms). */
  FADE_OUT: 200,
  /** The won aura fading in on the token, from the first landing (ms). */
  FADE_IN: 1300,
  /** Together: each next token's stream this much after the one before. */
  STAGGER: 120,
} as const;

/** The most streams at once (together): past that, the rest fade in as the last stream lands. */
const STREAMS = 4;

const k3 = (c: readonly number[], k: number): Vec3 => [c[0] * k, c[1] * k, c[2] * k];

export type AuraWin = {
  kind: AuraKind;
  /** Where its light rises from: the item's picture (the frame in the circle; asked by pictures, the right one). */
  around: Element | null;
  /** The tokens it's won for, by their names (each an avatar in the scoreboard), in the order they get it: this device's first. */
  to: { name: string; token: () => Element | null }[];
  still: boolean;
};

let current: (() => void) | null = null;

/** Plays an aura won; returns what ends it at once (every token then wearing it). */
export function winAura(u: AuraWin): () => void {
  current?.();
  const timers: ReturnType<typeof setTimeout>[] = [];
  const at = (ms: number, f: () => void) => timers.push(setTimeout(f, ms));
  /** The tokens whose aura's level the moment set, given back their full aura as it ends. */
  const levelled = new Set<Element>();
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    for (const t of timers) clearTimeout(t);
    for (const el of levelled) auraLevel(el, 1, 0);
    levelled.clear();
    for (const w of u.to) letGo(w.name);
    if (current === stop) current = null;
  };
  current = stop;
  if (u.still || !fxActive()) {
    stop();
    return stop;
  }
  const { main, pale } = AURA_GLOW[u.kind];
  const { RISE, LAND, SPAN, FADE_OUT, FADE_IN, STAGGER } = AURA_WIN;
  const streams = Math.min(STREAMS, u.to.length);

  at(RISE, () => {
    const item = u.around;
    if (!item?.isConnected) return stop();
    const box = item.getBoundingClientRect();
    auraRises(item, pale);
    light(item, { color: k3(pale, 0.5), radius: Math.max(box.width, box.height) * 1.6, intensity: 0.7, attack: 0.15, hold: 0.5, decay: 1.4 });
    sfx('findReward', { from: { from: item } });
  });
  u.to.forEach((w, i) => {
    const j = Math.min(i, streams - 1);
    const leave = RISE + j * STAGGER;
    const lands = leave + LAND;
    if (i < streams)
      at(leave, () => {
        const token = w.token();
        if (token && u.around?.isConnected) auraStream(u.around, token, main, pale, { land: LAND / 1000, span: SPAN / 1000, share: 1 / Math.sqrt(streams) });
      });
    // What it wore before goes as the first motes come; the won one fades in from nothing as they land.
    at(lands - FADE_OUT, () => {
      const token = w.token();
      if (!token) return;
      levelled.add(token);
      auraLevel(token, 0, FADE_OUT / 1000);
    });
    at(lands, () => {
      const token = w.token();
      if (token) {
        levelled.add(token);
        auraLevel(token, 0, 0);
      }
      letGo(w.name);
      if (token) auraLevel(token, 1, FADE_IN / 1000);
    });
  });
  at(RISE + (streams - 1) * STAGGER + LAND + FADE_IN + 100, stop);
  return stop;
}
