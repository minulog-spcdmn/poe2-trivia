// The types of what scripts/tooltip-corrections.mjs exports, for the tests
// (tsconfig.tests.json): TypeScript reads this instead of the script.

import type { Tooltip } from './fetch-stats.mjs';

export type To = string | ((line: string, game: any, n: number) => string | null);
export type Correction = {
  evidence: string;
  add?: ([string, string, string] | [string, string, string, string])[];
  drop?: [string, string | RegExp][];
  set?: [string, RegExp, string][];
  each?: [string, RegExp, To][];
  requires?: string | null;
  order?: [string, string[]];
};
export const CORRECTIONS: Record<string, Correction>;
export const RANDOM_ROLLS: Record<string, Correction & { game?: boolean }>;
export function either(a: string, b: string): string;
export function sharedOut(game: any, family: RegExp, read: RegExp): number[];
export function splendour(game: any): string;
export function spiritPossession(game: any): string;
export function corrected(sections: Tooltip, fix: Correction, game?: any): { sections: Tooltip; done: string[]; already: string[]; failed: string[] };
export function dreamersDefence(game: any): { line: string; property: string };
export function fallenFormation(game: any): string;
