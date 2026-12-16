// The auras a game gave and lost, as its end screen tells them
// (components/GameOver.svelte; docs/gameplay.md, "Auras"): what the run's
// `auras` and `aurasMissed` hold in Delve (delve.ts runAuras, missedAuras),
// and the game's `turnAuras` in online Take turns (turnsAuras.ts). Read as
// far as they read sane, so an older or damaged save tells none.

import { isGroupRun, missedAuras, runAuras, shownDepth } from './delve.ts';
import { turnsGiven, turnsMissed } from './turnsAuras.ts';
import type { AuraKind } from './auraKinds.ts';
import type { GameState } from './game.ts';
import type { Line, Part } from './recap.ts';

/**
 * A line of a Delve run's facts about its auras.
 * - `won`: an aura it gave, at its depth (as players see it). Alone `worn`
 *   says the delver wears it now (the last one won, unless they took it off
 *   since); together `to` names who kept it.
 * - `many`: more than MAX_WON given: one line names them all.
 * - `lost`: the aura cards it picked and missed, each aura once; `depth`
 *   only where there was one.
 */
export type AuraFact =
  | { kind: 'won'; aura: AuraKind; depth: number; to: string[]; worn: boolean }
  | { kind: 'many'; auras: AuraKind[] }
  | { kind: 'lost'; auras: AuraKind[]; depth: number | null };

/** The most auras a run's facts give a line each: more, and one line names them. */
export const MAX_WON = 2;

const once = <T>(xs: T[]) => [...new Set(xs)];

/**
 * A Delve run's aura facts for its end screen, won first, oldest first:
 * alone those of `self` (null: whoever delved, as on one device, or a run
 * watched), together the party's.
 */
export function runAuraFacts(s: GameState, self: string | null): AuraFact[] {
  if (!s.delve) return [];
  const together = isGroupRun(s);
  const mine = (to: string[]) => together || self === null || to.includes(self);
  const won = runAuras(s).filter((a) => mine(a.to));
  const lost = missedAuras(s).filter((a) => mine(a.to));
  const out: AuraFact[] = [];
  if (won.length > MAX_WON) out.push({ kind: 'many', auras: once(won.map((a) => a.kind)) });
  else {
    const delver = together ? null : s.players.find((p) => (self === null ? won[0]?.to.includes(p.id) : p.id === self));
    for (const a of won) out.push({ kind: 'won', aura: a.kind, depth: shownDepth(a.depth), to: together ? a.to : [], worn: !!delver && delver.aura === a.kind });
  }
  if (lost.length) {
    const kinds = once(lost.map((a) => a.kind));
    out.push({ kind: 'lost', auras: kinds, depth: lost.length === 1 ? shownDepth(lost[0].depth) : null });
  }
  return out;
}

/**
 * Online Take turns: the auras the game gave, and the aura cards missed,
 * as its highlights (recap.ts Line), won first, each in the order it came:
 * a line each, the player named, the aura's sign before it.
 */
export function turnsAuraLines(s: GameState): Line[] {
  const out: Line[] = [];
  for (const a of turnsGiven(s)) for (const id of a.to) out.push({ icon: { aura: a.kind }, parts: [{ who: id }, ' won the ', { aura: a.kind }, ' aura.'] });
  for (const a of turnsMissed(s)) for (const id of a.to) out.push({ icon: { aura: a.kind, lost: true }, parts: [{ who: id }, ' missed the ', { aura: a.kind }, ' aura.'] });
  return out;
}

/** Names in a list, as a line says them: "A", "A and B", "A, B and C". */
export function listed<T>(xs: T[], part: (x: T) => Part): Part[] {
  return xs.flatMap((x, i): Part[] => [...(i === 0 ? [] : [i === xs.length - 1 ? ' and ' : ', ']), part(x)]);
}
