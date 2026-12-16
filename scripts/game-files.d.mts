// The types of what scripts/game-files.mjs exports, for the tests
// (tsconfig.tests.json): TypeScript reads this instead of the script.

export const STEAM_DIR: string;
export function gameDir(env?: Record<string, string | undefined>): string;
export function outName(file: string): string;
export function gameFiles(dir: string, files: readonly string[]): Promise<Map<string, Uint8Array | null>>;
export function uniquePictures(dir: string): Promise<Record<string, string[]>>;
export function flavourKey(id: string): string;
export function uniqueFlavour(dir: string): Promise<Record<string, { art: string; text: string | null }[]>>;
export type Description = { stats: string[]; variants: { conds: string[]; text: string; rest: string[] }[] };
export function parseDescriptions(text: string): Description[];
export function descriptionText(text: string): string;
export function accepts(cond: string, value: number): boolean;
export function lineageGems(supportGems: { SkillGem?: number | null; IsLineage?: boolean }[]): Set<number>;
export function valueOnePairs(descriptions: Description[]): [string, string, number][];
export function rangePairs(descriptions: Description[]): [string, string, number][];
export function describe(description: Description, values: number[]): string | null;
export function describeRange(description: Description, ranges: [number, number][]): string | null;
export function tooltipText(dir: string): Promise<{
  limitedTo: string;
  desecrated: { prefix: string; suffix: string; remainingOne: string; remaining: string };
  rolls: Record<string, string[]>;
  alternatives: string[][];
  crossing: { ends: [string, string]; range: [number, number] }[];
  charmSlots: string;
  offHandParry: string[];
  skillNames: Record<string, string>;
  minOrMax: string;
  granted: { required: number[]; levelled: string[]; dropLevel: Record<string, number> };
  weaponDamage: Record<string, { physical?: string; added?: [string, number, number][] }>;
  rangeWording: [string, string, number][];
  tablets: string[];
  valueOne: [string, string, number][];
  words: {
    recovery: Record<'Life' | 'Mana', { over: [string, string]; every: [string, string] }>;
    consumes: [string, string];
    copyParent: string;
    cooldown: string;
    runicWard: string;
    wardCost: string;
    mirrored: string;
    variableRadius: string;
    costAndReservation: string;
    seconds: [string, string][];
  };
  lineage: Record<string, { description?: string; skills: string[]; tags: string; values?: string[] }>;
  defences: Record<string, number[]>;
  attackTime: Record<string, number>;
  flasks: Record<string, { life: number; mana: number; time: number; charges: [number, number]; utility?: string[] }>;
  basePictures: Record<string, string>;
  modOrder: Record<string, number | [number, number, [number, number][]][]>;
}>;
