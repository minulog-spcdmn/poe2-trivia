// The types of what scripts/fetch-stats.mjs exports, for the tests
// (tests/fetchStats.test.ts, tsconfig.tests.json): TypeScript reads this
// instead of the script.

/** A tooltip: its sections, each its lines as [kind, text] (ItemDetails.svelte). */
export type Tooltip = [string, string][][];
export type StatsItem = { id: string; name: string; kind: string; base?: string; variants?: { id: string; base: string }[] };
export type Box = { name: string; base: string; art: string | null; html: string };
export type Found = {
  stats: Record<string, Tooltip>;
  fromPage: string[];
  differ: string[];
  /** Set by fetch-data once the game's words and the corrections are in (changedTooltips). */
  finalDiffer?: string[];
  kept: string[];
  missing: string[];
  unknown: Set<string>;
  apart?: { name: string; kind: string; hover: Tooltip; page: Tooltip }[];
  atQuality?: string[];
  unsure?: string[];
};

export const decode: (s: string) => string;
export function pageBoxes(html: string): Box[];
export function gemBoxes(html: string): { name: string; html: string }[];
export const basePage: (base: string) => string;
export function baseProperties(html: string | null | undefined): Map<string, string> | null;
export function withoutQuality(sections: Tooltip, base: ReadonlyMap<string, string> | null, physical?: string): { sections: Tooltip; unsure: string[] };
export const hashId: (s: string) => string;
export function fetchRetry(url: string, tries?: number): Promise<Response>;
export const EMPTY_HOVER: string;
export const isEmptyHover: (url: string) => boolean;
export function listLinks(html: string, hovers?: Map<string, string>, pages?: Map<string, string>): { hovers: Map<string, string>; pages: Map<string, string> };
export function tooltipOf(html: string | null | undefined, it: { name: string; kind: string }, unknown?: Set<string>): Tooltip | null;
export const ownBox: <B extends { art: string | null }>(boxes: B[], ownArt: string) => B | undefined;
export function collectStats(
  items: StatsItem[],
  opts?: {
    ownBoxes?: Map<string, string> | null;
    variantBoxes?: Map<string, string> | null;
    committed?: Record<string, Tooltip>;
    fetchText?: ((url: string) => Promise<string>) | null;
    log?: (line: string) => void;
    weaponDamage?: Record<string, { physical?: string; added?: [string, number, number][] }>;
  },
): Promise<Found>;
export function statsFile(items: StatsItem[], stats: Record<string, Tooltip>): string;
export function statsReport(items: StatsItem[], found: Found): string[];
export function changedTooltips(items: { id: string; name: string; variants?: { id: string; base: string }[] }[], stats: Record<string, Tooltip>, committed: Record<string, Tooltip>): string[];
export const readCommitted: () => Promise<Record<string, Tooltip>>;
export const writeStats: (items: StatsItem[], stats: Record<string, Tooltip>) => Promise<void>;
export function gameFlavour(sections: Tooltip, entries: { art: string; text: string | null }[] | undefined, art: string): { sections: Tooltip; changed: boolean };
export type GameText = { limitedTo: string; tablets: string[]; valueOne: [string, string, number][]; alternatives?: string[][]; crossing?: { ends: [string, string]; range: [number, number] }[]; rangeWording?: [string, string, number][]; charmSlots?: string; offHandParry?: string[]; skillNames?: Record<string, string>; minOrMax?: string; granted?: { required: number[]; levelled: string[]; dropLevel: Record<string, number> }; weaponDamage?: Record<string, { physical?: string; added?: [string, number, number][] }>; words?: Words; lineage?: Record<string, { description?: string; skills: string[]; tags?: string }>; gemLevels?: Record<string, number>; gemOrder?: Record<string, ModOrder>; flasks?: Record<string, { life: number; mana: number; time: number; charges: [number, number]; utility?: string[] }>; defences?: Record<string, number[]>; attackTime?: Record<string, number>; modOrder?: ModOrder };
export type Words = { runicWard: string; wardCost: string; mirrored: string; variableRadius: string; seconds: [string, string][]; cooldownUses?: string; castTime?: string; gemProperties?: string[]; costAndReservation?: string };
export type ModOrder = Record<string, number | [number, number, [number, number][]][]>;
export function valueOneWording(pairs: [string, string, number][]): (line: string) => string | null;
export function reloadTime(base: number, inc: number): number;
export function ownModProperties(sections: Tooltip, alternatives?: string[][], hidden?: [string, number, number][], own?: { defences?: number[]; attackTime?: number }): { sections: Tooltip; changed: string[]; unsure: string[] };
export function lowToHigh(line: string): string;
export function bothEnds(ends: [string, string]): string;
export function acrossZero(line: string, crossing: { ends: [string, string]; range: [number, number] }[]): string | false | null;
export function rangeWording(pairs: [string, string, number][]): (line: string) => string | null;
export function gameTooltip(sections: Tooltip, game: GameText, oneOf?: (line: string) => string | null, many?: (line: string) => string | null, base?: string, name?: string): { sections: Tooltip; changed: string[]; unsure: string[] };
export const withoutTags: (line: string) => string;
export const LEAST_ATTRIBUTE_SHOWN: number;
export const LEAST_LEVEL_SHOWN: number;
export function requirements(line: string): string;
export function flaskSeconds(tenths: number): string;
export function flaskProperties(sections: Tooltip, flask: { life: number; mana: number; time: number; charges: [number, number]; utility?: string[] } | undefined, words: unknown): { sections: Tooltip; changed: string[] };
export function gemSkillLines(sections: Tooltip, words: unknown): { sections: Tooltip; changed: string[] };
export function propertyWords(line: string, words: Words | undefined, variable: boolean): string;
export function inTwoPlaces(line: string): string;
export function attacksPerSecond(ms: number, inc: number): number;
export function defenceValue(base: number, inc: number): number;
export function costAndReservation(sections: Tooltip, name: string | undefined, changed: Set<string>, unsure: Set<string>): Tooltip;
export function lineageGem(sections: Tooltip, gem: { description?: string; skills: string[]; tags?: string; values?: string[] } | undefined, changed: Set<string>, unsure: Set<string>): Tooltip;
export const noLevels: (line: string) => string;
export const orderKey: (line: string) => string;
export function modOrder(sections: Tooltip, order?: ModOrder, beforeSkill?: boolean): Tooltip;
export function grantedLevel(line: string, base?: string, granted?: { required: number[]; levelled: string[]; dropLevel: Record<string, number> }): string | null;
export function onlyMinOrMax(sections: Tooltip, minOrMax?: string): Tooltip;
export function damageFirst(head: [string, string][], changed: string[]): [string, string][];
export function wholeDamage(line: string): string;
