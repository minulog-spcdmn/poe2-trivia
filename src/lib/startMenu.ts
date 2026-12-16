// The start page's menu: its four entries, the keyboard cursor over them,
// and the lines that change with what this browser has played.

import { readStored, writeStored } from './storage.ts';

export type Entry = 'create' | 'join' | 'codex' | 'settings';
export const ENTRIES: readonly Entry[] = ['create', 'join', 'codex', 'settings'];

/** The cursor's spring (lib/spring, MenuCursor.svelte): settles in about a quarter second, a hair past its mark. */
export const CURSOR_SPRING = { freq: 24, damping: 0.8 } as const;

/** The cursor moved `step` entries along the menu, wrapping at either end. */
export const moveCursor = (at: number, step: number) => (((at + step) % ENTRIES.length) + ENTRIES.length) % ENTRIES.length;

/** The entry an arrow key moves to, or null for any other key. */
export function cursorKey(key: string, at: number): number | null {
  if (key === 'ArrowDown') return moveCursor(at, 1);
  if (key === 'ArrowUp') return moveCursor(at, -1);
  if (key === 'Home') return 0;
  if (key === 'End') return ENTRIES.length - 1;
  return null;
}

const LAST = 'startEntry';
/** The cursor starts on the entry chosen last time (New game the first time). */
export function lastEntry(): number {
  const i = ENTRIES.indexOf(readStored(LAST) as Entry);
  return i < 0 ? 0 : i;
}
export const rememberEntry = (e: Entry) => void writeStored(LAST, e);

/** What the Codex line says of the newest release (lib/releases.ts releaseNote): how many items came with it, while any is still to meet. */
export type NewItems = { name: string; count: number } | null;

/**
 * The Codex entry's line: what has been met so far, or what it is for before
 * anything has. While items new with a release are still to meet, it says how
 * many came with it ("New in 1.0: 39.", set as the line's other counts are),
 * so a returning player knows why the share fell, and that there's something
 * new to find.
 */
export function codexLine(met: number | null, total: number, deepest: number, fresh: NewItems = null): string {
  if (!met) return 'Every unique you meet in a game is kept here.';
  return `Uniques discovered: ${met} of ${total}.${fresh ? ` New in ${fresh.name}: ${fresh.count}.` : ''}${deepest > 0 ? ` Deepest delve: ${deepest}.` : ''}`;
}

/** The same in one column, where the Codex has half a phone's width: shorter, a line each. */
export function codexLines(met: number | null, total: number, deepest: number, fresh: NewItems = null): string[] {
  if (!met) return ['Kept as you play.'];
  return [`Uniques: ${met} of ${total}.`, ...(fresh ? [`New in ${fresh.name}: ${fresh.count}.`] : []), ...(deepest > 0 ? [`Deepest delve: ${deepest}.`] : [])];
}
