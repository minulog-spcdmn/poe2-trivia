// An aura won (lib/auraDeal.ts): the engine puts it on the winner's token at
// once (game.ts giveAura), and every screen draws it from that state. Its
// moment (lib/auraWin.ts) brings it there: its light streams from the
// question's item to the token, where it fades in. Until the light lands,
// this screen's avatars of those who won it go on showing what they wore
// before, so the aura doesn't burn on the token before it has come (cause
// before effect).
//
// View only: the state, what's saved and what's sent are the engine's, worn
// at once. Held only where the moment plays (effects on, not the checks'
// still mode); let go as it lands, when it's stopped (Next pressed early,
// the question gone), and in any case after HOLD_MAX_MS.

import { shownAura, type AuraKind } from './auraKinds';
import type { GameState } from './game';
import { STILL } from './still';

/** The longest a hold lasts, whatever becomes of its moment (ms): past the moment's landing, with time to spare. */
export const HOLD_MAX_MS = 6000;

/** Who is held, by their name as their avatars show it (Avatar.svelte has no id), with what each wore before (shown as the Avatar's `aura` would be). */
export const auraHold = $state({ kind: null as AuraKind | null, before: {} as Record<string, AuraKind | null> });

let timer: ReturnType<typeof setTimeout> | undefined;

/** Holds `kind` back from the avatars of `before`'s names (each with what it wore before) until let go, or HOLD_MAX_MS. */
export function holdAura(kind: AuraKind, before: Record<string, AuraKind | null>) {
  auraHold.kind = kind;
  auraHold.before = before;
  clearTimeout(timer);
  timer = setTimeout(() => letGo(), HOLD_MAX_MS);
}

/**
 * As a state comes in (the session's noteChange, the host's and a guest's alike; the QA desk's steps), before it's
 * drawn: an aura its reveal has just given is held back from its winners' avatars, each showing what they wore in
 * `prev`. (Not in the checks' still mode, where nothing comes.)
 */
export function holdWon(prev: GameState | null, next: GameState) {
  const won = next.phase === 'reveal' && next.reveal?.correct ? next.reveal.aura : undefined;
  // (Once a reveal: a guest's every state comes afresh, so the same reveal is known by its question.)
  if (!won || STILL || (prev?.phase === 'reveal' && prev.question?.askedAt === next.question?.askedAt)) return;
  const before: Record<string, AuraKind | null> = {};
  for (const p of next.players) {
    if (!won.to.includes(p.id)) continue;
    const was = prev?.players.find((x) => x.id === p.id);
    before[p.name] = shownAura(was?.aura, was?.sigil) ?? null;
  }
  holdAura(won.kind, before);
}

/** Lets `name`'s avatar show the aura (none: everyone's). */
export function letGo(name?: string) {
  if (name === undefined || !auraHold.kind) {
    auraHold.kind = null;
    auraHold.before = {};
    clearTimeout(timer);
    return;
  }
  if (!(name in auraHold.before)) return;
  const { [name]: _, ...rest } = auraHold.before;
  auraHold.before = rest;
  if (!Object.keys(rest).length) letGo();
}

/** The aura `name`'s avatar shows, given the one it would (`aura`): what they wore before while the one they won is held. */
export function heldBack(name: string, aura: AuraKind | null | undefined): AuraKind | null | undefined {
  const k = auraHold.kind;
  if (!k || aura !== k || !(name in auraHold.before)) return aura;
  return auraHold.before[name];
}
