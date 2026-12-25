// Reads files out of the installed Path of Exile 2, read only: what the game
// itself ships, where poe2db has its own copies (scripts/game-art.py takes
// the item pictures from here). The game's folder is POE2_DIR, or Steam's
// default; its files are in Bundles2, read with pathofexile-dat.
//   node scripts/game-files.mjs <outDir> <listFile>
// <listFile> names one file a line (as the game does, "Art/2DItems/..."). Each
// found is written to <outDir> under its path with each / as @ (outName); each
// missing is named on stdout as "missing <path>".
//   node scripts/game-files.mjs --unique-pictures <outFile>
// writes each unique's picture as the game links it (uniquePictures), as JSON.
//   node scripts/game-files.mjs --flavour [outFile]
// writes each unique's flavour text (uniqueFlavour) to game-source/flavour.json,
// which fetch-data puts in its tooltip in place of poe2db's, and notes the day
// in game-source/read.json (fetch-data's keepsBaseArt goes by it).
//   node scripts/game-files.mjs --tooltips [outFile]
// writes the game's own wording fetch-data puts tooltips in (tooltipText) to
// game-source/tooltips.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { orderKey } from './fetch-stats.mjs';

/** Where Steam puts the game, when POE2_DIR doesn't say. */
export const STEAM_DIR = 'C:/Program Files (x86)/Steam/steamapps/common/Path of Exile 2';
/** The game's folder. */
export const gameDir = (env = process.env) => env.POE2_DIR || STEAM_DIR;
/** A file's name in the out folder: its path, each / as @. */
export const outName = (file) => file.replace(/[\\/]/g, '@');

/** The game's files in `dir`, to read with tryGetFileContents. */
async function loaderOf(dir) {
  const { FileLoader } = await import('pathofexile-dat/bundles.js');
  const bundles = path.join(dir, 'Bundles2');
  const cache = new Map();
  const loader = {
    async fetchFile(name) {
      if (!cache.has(name)) cache.set(name, new Uint8Array(await readFile(path.join(bundles, name))));
      return cache.get(name);
    },
    clearBundleCache() {
      cache.clear();
    },
  };
  return FileLoader.create(loader);
}

/** Reads `files` out of the game in `dir`: each one's bytes, or null if it isn't there. */
export async function gameFiles(dir, files) {
  const fl = await loaderOf(dir);
  const out = new Map();
  for (const file of files) out.set(file, (await fl.tryGetFileContents(file)) ?? null);
  return out;
}

// The columns read, in the order each table has them from its first, as the
// community schema (poe-tool-dev/dat-schema, release of 14 December 2026)
// lays them out: foreignrow and row are keys, enumrow a number.
const COLUMNS = {
  UniqueStashLayout: ['foreignrow WordsKey', 'foreignrow ItemVisualIdentityKey', 'foreignrow UniqueStashTypesKey', 'i32', 'i32', 'i32 OverrideWidth', 'i32 OverrideHeight', 'bool ShowIfEmptyChallengeLeague', 'bool ShowIfEmptyStandard', 'row RenamedVersion', 'row BaseVersion', 'bool IsAlternateArt'],
  Words: ['enumrow Wordlist', 'string Text', 'foreignrow[] SpawnWeight_Tags', 'i32[] SpawnWeight_Values', 'u32 HASH32', 'string Text2', 'string Inflection'],
  ItemVisualIdentity: ['string Id', 'string DDSFile'],
  FlavourText: ['string Id', 'u16 HASH16', 'string Text'],
  Mods: ['string Id', 'u16 HASH16', 'foreignrow ModTypeKey', 'i32 Level', 'foreignrow StatsKey1', 'foreignrow StatsKey2', 'foreignrow StatsKey3', 'foreignrow StatsKey4', 'enumrow Domain', 'string Name', 'enumrow GenerationType', 'foreignrow[] Families', 'i32 Stat1Min', 'i32 Stat1Max', 'i32 Stat2Min', 'i32 Stat2Max', 'i32 Stat3Min', 'i32 Stat3Max', 'i32 Stat4Min', 'i32 Stat4Max'],
  Stats: ['string Id', 'bool IsPublic', 'bool IsLocal'],
  ClientStrings: ['string Id', 'string Text'],
  BaseItemTypes: ['string Id', 'foreignrow ItemClass', 'i32 Width', 'i32 Height', 'string Name', 'string InheritsFrom', 'i32 DropLevel', 'foreignrow FlavourText', 'foreignrow[] Implicit_Mods', 'i32 SizeOnGround', 'foreignrow SoundEffect', 'foreignrow[] Tags', 'enumrow ModDomain', 'foreignrow ItemVisualIdentity'],
  WeaponTypes: ['foreignrow BaseItemType', 'i32 CritChance', 'foreignrow WeaponClass', 'i32 Speed', 'i32 DamageMin', 'i32 DamageMax', 'i32 RangeMax', 'i32 ReloadTime'],
  ModGrantedSkills: ['foreignrow Mod', 'foreignrow Skill'],
  ItemInherentSkills: ['foreignrow BaseItemType', 'foreignrow[] SkillsGranted', 'bool NoReservation'],
  SkillGems: ['foreignrow BaseItemType', 'i32 StrengthRequirementPercent', 'i32 DexterityRequirementPercent', 'i32 IntelligenceRequirementPercent', 'foreignrow VaalVariant_BaseItemType', 'bool IsVaalVariant', 'foreignrow GlobalSkillLevelStat', 'enumrow GemType', 'bool RegisterPrimaryGrantedEffect', 'bool RegisterSecondaryGrantedEffect', 'row AwakenedVariant', 'row RegularVariant', 'i32 GemColour', 'i32 MinLevelReq', 'foreignrow ItemExperienceType', 'foreignrow[] CraftingTypes', 'foreignrow[] MtxSlotTypes', 'bool', 'foreignrow[] GemEffects'],
  GemEffects: ['string Id', 'string Name', 'foreignrow GrantedEffect', 'string SupportText', 'string SupportName', 'foreignrow[] GemTags', 'foreignrow Consumed_Mod', 'enumrow ItemColor', 'i32[]', 'foreignrow[] AdditionalGrantedEffects'],
  GemTags: ['string Id', 'string Name'],
  // Up to IsLineage: which support gems are lineage gems (lineageGems).
  SupportGems: ['foreignrow SkillGem', 'i32', 'string Icon', 'foreignrow[] Family', 'bool IsLineage'],
  ArmourTypes: ['foreignrow BaseItemType', 'i32 Armour', 'i32 Evasion', 'i32 EnergyShield', 'i32 IncreasedMovementSpeed', 'i32 Ward'],
  // Up to its actor level: a lineage gem's support effect's level is the Level it requires (gemLevels).
  GrantedEffectsPerLevel: ['foreignrow GrantedEffect', 'i32 Level', 'i32 CostMultiplier', 'i32 StoredUses', 'i32 Cooldown', 'enumrow CooldownBypassType', 'i32 VaalSouls', 'i32 VaalStoredUses', 'i32 CooldownGroup', 'i32 PvPDamageMultiplier', 'i32 SoulGainPreventionDuration', 'i32 AttackSpeedMultiplier', 'i32', 'i32', 'i32', 'i32', 'i32', 'i32 AttackTime', 'i32 Reservation', 'i32', 'i32[] CostAmounts', 'f32 ActorLevel'],
  CostTypes: ['string Id', 'foreignrow Stat', 'string FormatText'],
  GrantedEffects: ['string Id', 'bool IsSupport', 'foreignrow[] AllowedActiveSkillTypes', 'string SupportGemLetter', 'bool', 'foreignrow[] AddedActiveSkillTypes', 'foreignrow[] ExcludedActiveSkillTypes', 'bool SupportsGemsOnly', 'u32 HASH32', 'bool CannotBeSupported', 'i32 LifeLeech', 'i32 CastTime', 'foreignrow ActiveSkill', 'bool IgnoreMinionTypes', 'bool CooldownNotRecoverDuringActive', 'foreignrow[] AddedMinionActiveSkillTypes', 'foreignrow Animation', 'foreignrow MultiPartAchievement', 'bool', 'row RegularVariant', 'bool', 'i32 SkillID', 'i32', 'i32', 'bool', 'foreignrow StatSet', 'foreignrow[] AdditionalStatSets'],
  GrantedEffectStatSets: ['string Id', 'foreignrow Label', 'foreignrow[] ImplicitStats', 'foreignrow[] ConstantStats', 'i32[] ConstantStatsValues'],
  // A stat set's label (a skill of several sets is titled by them: lineage).
  GrantedEffectLabels: ['string Id', 'string Text'],
  GrantedEffectStatSetsPerLevel: ['foreignrow StatSet', 'i32 GemLevel', 'i32 SpellCritChance', 'i32 AttackCritChance', 'i32[] BaseResolvedValues', 'i32[] AdditionalStatsValues', 'foreignrow[] GrantedEffects', 'foreignrow[] AdditionalFlags', 'foreignrow[] FloatStats', 'foreignrow[] InterpolationBases', 'foreignrow[] AdditionalStats'],
  ActiveSkills: ['string Id', 'string DisplayedName'],
  ItemExperienceTypes: ['string Id'],
  ItemExperiencePerLevel: ['foreignrow ItemExperienceType', 'i32 ItemCurrentLevel', 'i32 Experience', 'i32 Level'],
  Flasks: ['foreignrow BaseItemType', 'string Name', 'enumrow Type', 'i32 LifePerUse', 'i32 ManaPerUse', 'i32 RecoveryTime', 'i32 RecoveryTime2', 'foreignrow GrantedEffect', 'i32', 'foreignrow[] UtilityBuff'],
  ComponentCharges: ['string BaseItemTypesKey', 'i32 MaxCharges', 'i32 PerCharge', 'i32 MaxCharges2', 'i32 PerCharge2'],
  UtilityFlaskBuffs: ['foreignrow BuffDefinition', 'i32[] StatValues', 'i32[] StatValues2', 'foreignrow'],
  // Up to the flags and stats a buff grants.
  BuffDefinitions: ['string Id', 'string Description', 'bool Invisible', 'bool Removable', 'string Name', 'foreignrow[] Stats', 'bool CancelOnDeath', 'enumrow MergeMode', 'bool ShowCount', 'foreignrow Maximum_Stat', 'foreignrow Current_Stat', 'bool', 'i32', 'foreignrow BuffVisual', 'bool', 'bool', 'i32 BuffCategory', 'bool', 'bool', 'bool', 'bool', 'i32 BuffLimit', 'bool', 'string Implementation', 'bool IsRecovery', 'bool', 'foreignrow MinStat', 'bool', 'i32 UIStackMode', 'bool', 'bool IsSkillBuff', 'i32', 'foreignrow[]', 'bool', 'bool', 'foreignrow[] MultiPartAchievement', 'bool', 'foreignrow[] Stats2', 'foreignrow[] GrantedFlags', 'foreignrow[] GrantedStats'],
};
/** The bases a unique with a granted skill can be on, by their folder (BaseItemTypes' Id). */
const EQUIPMENT = /^Metadata\/Items\/(Weapons|Armours|Rings|Amulets|Belts|Jewels|Quivers)\//;
/** A weapon base's hidden implicits: a share of its base damage of another type, or damage it adds (the type in the stat's id). */
const HIDDEN_SHARE = /^local_weapon_implicit_hidden_%_base_damage_is_(\w+)$/;
const HIDDEN_ADDED = /^local_weapon_implicit_hidden_added_minimum_(\w+)_damage$/;
/**
 * A one-hand sword's Parry: an implicit with no stats that only shows the
 * skill when the sword is in the off hand. Every listed copy of Bluetongue
 * (10) and Benevolence (10) shows no Parry; the bucklers' own implicit
 * (BucklerImplicitDisplayParry1) does show it (Arvil's Wheel's copies).
 */
const OFF_HAND_PARRY = 'SwordImplicitDisplayOffHandParry1';
/**
 * Skills a unique grants that no table links to it (neither ModGrantedSkills
 * nor ItemInherentSkills, nor SkillGemsForUniqueStat), which level as gems do
 * all the same: Shattered Moon's Arohongui's Bloodmoon (a gem on
 * PoE2GemProgressionRegular, in place of Frigid Wand's own Shard of Winter)
 * shows a Level on all 10 of its listed copies, the same as its Bloodmoon
 * Crystals' (Level 12 to 17; December 2026, C:\tmp\refresh-1-0\pass16).
 */
const UNLINKED_GRANTS = ["Arohongui's Bloodmoon"];
/** Words' list of unique items' names. */
const UNIQUE_NAMES = 6;

/** A table's rows, each its COLUMNS by name (`whole`: they must be all the row has). */
async function table(fl, name, whole) {
  const D = await import('pathofexile-dat/dat.js');
  const bin = await fl.tryGetFileContents(`Data/Balance/${name}.datc64`);
  if (!bin) throw new Error(`the game has no ${name} table`);
  const dat = D.readDatFile('.datc64', bin);
  let offset = 0;
  const columns = COLUMNS[name].map((col) => {
    const [kind, field] = col.split(' ');
    const type = kind.replace('[]', '');
    const header = {
      offset,
      type: {
        array: kind.endsWith('[]'),
        integer: { u16: { unsigned: true, size: 2 }, u32: { unsigned: true, size: 4 }, i32: { unsigned: false, size: 4 }, enumrow: { unsigned: false, size: 4 } }[type],
        string: type === 'string' ? {} : undefined,
        boolean: type === 'bool' ? {} : undefined,
        decimal: type === 'f32' ? { size: 4 } : undefined,
        key: type === 'row' || type === 'foreignrow' ? { foreign: type === 'foreignrow' } : undefined,
      },
    };
    offset += D.getHeaderLength(header, dat);
    return { field, header };
  });
  if (whole ? offset !== dat.rowLength : offset > dat.rowLength)
    throw new Error(`the game's ${name} rows are ${dat.rowLength} bytes, its columns here ${offset}: GGG changed the table (COLUMNS in scripts/game-files.mjs, from poe-tool-dev/dat-schema)`);
  const data = columns.filter((c) => c.field).map((c) => [c.field, D.readColumn(c.header, dat)]);
  return Array.from({ length: dat.rowCount }, (_, i) => Object.fromEntries(data.map(([field, values]) => [field, values[i]])));
}

/**
 * Each unique's picture as the game links it, by its name as players see
 * it (Words' Text2): the game's own path for its art (ItemVisualIdentity's
 * DDSFile), its alternate arts left out. poe2db's path is the same for
 * nearly all, but not every one (Rise of the Phoenix's is a plain shield's).
 * The reading is checked, not trusted: every row must name a unique and a
 * picture under Art/2DItems/, or the run stops rather than read the wrong
 * columns. Tablets and relics have no row (no unique stash tab).
 */
export async function uniquePictures(dir) {
  const out = {};
  for (const { name, art } of await uniqueRows(await loaderOf(dir))) (out[name] ??= []).push(art);
  return out;
}

/**
 * Each unique's stash row (its alternate arts left out): its name as players
 * see it, its picture's path, and its visual identity's id. The reading is
 * checked, not trusted: every row must name a unique and a picture under
 * Art/2DItems/, or the run stops rather than read the wrong columns.
 */
async function uniqueRows(fl) {
  const [layout, words, visuals] = [await table(fl, 'UniqueStashLayout', true), await table(fl, 'Words', true), await table(fl, 'ItemVisualIdentity', false)];
  const rows = [];
  for (const row of layout) {
    const word = words[row.WordsKey];
    const visual = visuals[row.ItemVisualIdentityKey];
    if (word?.Wordlist !== UNIQUE_NAMES || !(word.Text2 || word.Text) || !/^Art\/2DItems\/.+\.dds$/i.test(visual?.DDSFile ?? ''))
      throw new Error(`UniqueStashLayout row ${layout.indexOf(row)} doesn't read as a unique and its picture (${JSON.stringify([word?.Wordlist, word?.Text2, visual?.DDSFile])}): GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
    if (!row.IsAlternateArt) rows.push({ name: word.Text2 || word.Text, art: visual.DDSFile, id: visual.Id });
  }
  return rows;
}

/**
 * The key a visual identity's id and its flavour text's id share. GGG adds
 * and drops trailing underscores between them (Screamcatcher's picture is
 * FourUniqueStaff21__, its text FourUniqueStaff21; Headhunter's FourUniqueBelt18__
 * and FourUniqueBelt18_), and a letter after one marks one of a set
 * (Grip of Kulemak's FourUniqueRing33_a to _e).
 */
export const flavourKey = (id) => id.replace(/_+$/, '').replace(/_+([a-z])$/, '$1');

/**
 * Each unique's flavour text, by its name, one entry for each of its
 * pictures: { art, text }, the text as the game has it (a quote, so its long
 * dashes stay: CLAUDE.md), "" for none, as Tabula Rasa's, and null when the game has no
 * row for it, which fetch-data takes as unknown. Its picture's visual identity and its flavour text share a key
 * (flavourKey); one of a set with no text of its own takes the set's (Grip of
 * Kulemak). On 1.0's 517 rows, every one finds exactly one text, and 512 of
 * our 517 matched the game's before it was put in (the 5 that didn't:
 * poe2db's "Coming soon" for 4, another variant's text for Guiding Palm of
 * the Heart).
 */
export async function uniqueFlavour(dir) {
  const fl = await loaderOf(dir);
  const texts = new Map();
  for (const { Id, Text } of await table(fl, 'FlavourText', true)) {
    const key = flavourKey(Id);
    if (texts.has(key) && texts.get(key) !== Text) throw new Error(`two flavour texts for ${key}: flavourKey in scripts/game-files.mjs no longer tells them apart`);
    texts.set(key, Text);
  }
  const out = {};
  for (const { name, art, id } of await uniqueRows(fl)) {
    const key = flavourKey(id);
    const text = texts.get(key) ?? texts.get(key.replace(/[a-z]$/, '')) ?? null;
    (out[name] ??= []).push({ art, text: text === null ? null : text.replace(/\r/g, '') });
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * The game's stat descriptions in English (a .csd file's text): for each,
 * its stats' ids and its variants, each the conditions on its stats' values
 * ("#" any, "1" one, "2|#" two or more), its text as the game writes it, and
 * what follows the text (the handlers that change a value before it shows,
 * each by its stat's number). The other languages' blocks ("lang ...") are
 * left out.
 * @param {string} text
 * @returns {{ stats: string[], variants: { conds: string[], text: string, rest: string[] }[] }[]}
 */
export function parseDescriptions(text) {
  const lines = text.replace(/^﻿/, '').split(/\r*\n/);
  const out = [];
  const TOKEN = /"((?:[^"\\]|\\.)*)"|(\S+)/g;
  for (let i = 0; i < lines.length; i++) {
    if (!/^description(\s|$)/.test(lines[i].trim())) continue;
    const head = lines[++i].trim().split(/\s+/);
    const stats = head.slice(1, 1 + Number(head[0]));
    const count = Number(lines[++i].trim());
    if (!stats.length || !Number.isInteger(count)) throw new Error(`stat descriptions, line ${i}: a description that doesn't read as one (${lines[i - 1]})`);
    const variants = [];
    for (let v = 0; v < count; v++) {
      const tokens = [...lines[++i].trim().matchAll(TOKEN)];
      const at = tokens.findIndex((t) => t[1] !== undefined);
      if (at < 0) throw new Error(`stat descriptions, line ${i}: a variant with no text`);
      variants.push({ conds: tokens.slice(0, at).map((t) => t[2]), text: tokens[at][1], rest: tokens.slice(at + 1).map((t) => t[1] ?? t[2]) });
    }
    out.push({ stats, variants });
  }
  return out;
}

/** A description's text as players read it: "[Tag|Shown]" as Shown, "[Tag]" as Tag, "\n" a line break, each line trimmed. */
export const descriptionText = (text) =>
  text
    .replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2')
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/\\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');

/** The SkillGems rows that are lineage gems: SupportGems' rows with IsLineage, by their SkillGem. */
export function lineageGems(supportGems) {
  return new Set(supportGems.filter((s) => s.IsLineage === true && typeof s.SkillGem === 'number').map((s) => s.SkillGem));
}

/** Whether a variant's condition on one stat ("#", "1", "2|#", "#|-1") lets `value` through. */
export function accepts(cond, value) {
  if (cond === '#') return true;
  if (cond.startsWith('!')) return Number(cond.slice(1)) !== value;
  const [lo, hi] = cond.split('|');
  if (hi === undefined) return Number(lo) === value;
  return (lo === '#' || Number(lo) <= value) && (hi === '#' || Number(hi) >= value);
}

/** A handler that changes the value it shows (negate, milliseconds_to_seconds...), on stat number `k` (from 0); the reminder ones don't. */
const changesValue = (variant, k) => variant.rest.some((r, i) => variant.rest[i + 1] === String(k + 1) && !/^(reminderstring|canonical_line)$/.test(r));

/**
 * The game's own wording for a value of 1, where its descriptions have one:
 * [many, one], `many` the text for other values with its {n}, `one` the text
 * the game shows when the stat {k} is 1 ("fire {0} additional Projectiles" and
 * "fire an additional Projectile"). Only where 1 shows as itself: no handler
 * changes it, and the other stats' conditions are alike.
 */
export function valueOnePairs(descriptions) {
  const pairs = new Map();
  for (const { stats, variants } of descriptions)
    for (let k = 0; k < stats.length; k++)
      for (const many of variants) {
        if (!new RegExp(`\\{${k}(:[^}]*)?\\}`).test(many.text)) continue;
        const one = variants.find((v) => accepts(v.conds[k], 1) && v.conds.every((c, j) => j === k || c === many.conds[j]));
        if (!one || one === many || !['1', '1|1'].includes(one.conds[k]) || changesValue(one, k) || changesValue(many, k)) continue;
        const pair = [descriptionText(many.text), descriptionText(one.text), k];
        if (pair[0] !== pair[1]) pairs.set(JSON.stringify(pair), pair);
      }
  return [...pairs.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/**
 * The game's wording for a range at a value, where its descriptions word 1
 * apart from the values above it: [many, one, k], `one` the text a value of 1
 * passes (its condition "1", "1|1" or "#|1": "every {0} time you use") and
 * `many` the one 2 passes ("every {0} times you use"), both showing the stat
 * {k} as itself. A range takes `many` (fetch-stats' rangeWording): "every (1-2)
 * times", as the game words every value but 1.
 */
export function rangePairs(descriptions) {
  const pairs = new Map();
  const shows = (v, k) => new RegExp(`\\{${k}(:[^}]*)?\\}`).test(v.text);
  for (const { stats, variants } of descriptions)
    for (let k = 0; k < stats.length; k++)
      for (const one of variants) {
        // The variant the game takes for 1 and the one it takes for 2, the other stats' conditions alike: the first each passes.
        const alike = variants.filter((v) => v.conds.every((c, j) => j === k || c === one.conds[j]));
        if (alike.find((v) => accepts(v.conds[k], 1)) !== one || !shows(one, k) || changesValue(one, k)) continue;
        const many = alike.find((v) => accepts(v.conds[k], 2));
        if (!many || many === one || !shows(many, k) || changesValue(many, k)) continue;
        const pair = [descriptionText(many.text), descriptionText(one.text), k];
        if (pair[0] !== pair[1]) pairs.set(JSON.stringify(pair), pair);
      }
  return [...pairs.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/**
 * A description's text for these values: the first variant they all pass, its
 * {n} filled in ({n:+d} signed), a value its variant negates shown negated
 * ("#|-1" "{0}% reduced", negate 1: -20 is "20% reduced"). Other handlers
 * aren't applied.
 */
export function describe({ variants }, values) {
  const v = variants.find((x) => x.conds.every((c, j) => accepts(c, values[j])));
  if (!v) return null;
  const negated = new Set(v.rest.flatMap((r, i) => (r === 'negate' ? [Number(v.rest[i + 1]) - 1] : [])));
  return descriptionText(v.text).replace(/\{(\d+)(?::([^}]*))?\}/g, (all, n, fmt) => {
    const value = negated.has(Number(n)) ? -values[Number(n)] : values[Number(n)];
    return fmt === '+d' && value >= 0 ? `+${value}` : String(value);
  });
}

/**
 * A description's text for values that roll: each stat's [min, max], a
 * number that differs between the two ends written "(min-max)", as the game
 * and poe2db write a range, in the words of the top end: "Has (1-2) Charm
 * Slots", as the game words every value but 1 (rangePairs). Where the low end's
 * words have no number ("Loads an additional bolt"), its value goes in the top
 * end's: "Loads (1-3) additional bolts". Null if either end has no variant.
 * @param {{ variants: { conds: string[], text: string, rest: string[] }[] }} desc
 * @param {[number, number][]} ranges
 */
export function describeRange(desc, ranges) {
  const [lo, hi] = [describe(desc, ranges.map((r) => r[0])), describe(desc, ranges.map((r) => r[1]))];
  if (lo === null || hi === null) return null;
  const NUMBER = /(\d+(?:\.\d+)?)/;
  const b = hi.split(NUMBER);
  let a = lo.split(NUMBER);
  if (a.length !== b.length) {
    const top = desc.variants.find((v) => v.conds.every((c, j) => accepts(c, ranges[j][1])));
    a = describe({ variants: [{ ...top, conds: top.conds.map(() => '#') }] }, ranges.map((r) => r[0])).split(NUMBER);
  }
  if (a.length !== b.length) throw new Error(`"${lo}" and "${hi}" don't read as two ends of one range`);
  return b.map((part, i) => (i % 2 && part !== a[i] ? `(${a[i]}-${part})` : part)).join('');
}

const SIX = [1, 2, 3, 4, 5, 6];
/**
 * Unique mods fetch-data words a tooltip from (scripts/tooltip-corrections.mjs'
 * RANDOM_ROLLS), each a copy's one roll of several: Rite of Passage's random
 * Spirit (the one mod on its stat); Byrnabas' two versions, Cold and
 * Lightning; Prism of Belief's skill levels (…Bonus2, the 1 to 2 listed copies
 * show; …Bonus1's 1 to 3 none do); Sunsplinter's skill levels and maximum
 * resistances, each shared out among the three elements; Atziri's Splendour's
 * seven defence mods; The Fallen Formation's three Presence mods; The Vertex's
 * two (GGG's 0.4.0 notes: it "now either generates with" one or the other;
 * of its 20 listed copies 8 have Skill Gems', 12 Equipment's). And mods a
 * correction takes its words from, where poe2db shows another: Greentusk's
 * Parried duration, Dreamer's Benediction's defences and Gatecrasher's
 * additional bolts.
 */
const ROLL_MODS = [
  'UniqueCharmRandomPossess1',
  'UniqueByrnabasColdVariation1',
  'UniqueByrnabasLightningVariation1',
  'UniqueJewelSpecificSkillLevelBonus2',
  ...SIX.map((n) => `UniqueAdditionalElementalGemLevels${n}`),
  ...SIX.map((n) => `UniqueMaximumElementalResistances${n}`),
  ...['Armour', 'Evasion', 'EnergyShield', 'ArmourAndEvasion', 'ArmourAndEnergyShield', 'EnergyShieldAndEvasion', 'ArmourEvasionAndEnergyShield'].map((d) => `UniqueAtziriSplendour${d}1`),
  ...['LifeAndManaRegenAura1', 'ArmourAndEvasionAura1', 'MainHandWeaponDamageAura1'].map((m) => `UniqueFallenFormation${m}`),
  'UniqueAdditionalParryDebuffDurationSeconds1',
  'UniqueLocalBaseEvasionRatingAndEnergyShield3',
  'UniqueGlobalGemAttributeRequirements1',
  'UniqueGlobalEquipmentAttributeRequirements1',
  'UniqueAdditionalAmmo1',
];

/**
 * Unique tablets with an implicit of their own, not the one the game's other
 * uniques of their base share (TowerAdd…ToMapsImplicitUnique): Anoint in
 * Blood's has 3 uses, where The Grand Project's Irradiated has 1 (their
 * listed copies agree, 25 December 2026). No table links the mod to the item.
 */
const OWN_TABLETS = { 'Anoint in Blood': 'UniqueTabletConquerorsCannotBeUsedOnHuntingGroundsImplicit' };

/**
 * A unique belt's charm slots. The game has three such implicits,
 * BeltImplicitCharmSlots1 (1), …2 (1 to 2) and …3 (1 to 3); no belt base
 * names one among its own implicits (four new bases name …1; no unique is on
 * them), and nothing in the files says which a unique belt has. The trade
 * site gives the mod's own range with every listed copy: 1 to 2 on all 226
 * identified copies of 24 unique belts (December 2026, trade-check/report.md),
 * which only …2 has; none shows 3 slots.
 */
const BELT_CHARM_SLOTS = 'BeltImplicitCharmSlots2';

/** An object's keys in order, so the file reads the same from run to run. */
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** Mods' GenerationType for a unique's own mods. */
const UNIQUE_GENERATION = 3;

/**
 * The description files a unique's lines come from, as poe2db and the game
 * render them, and a lineage gem's (gem_stat_descriptions: Sione's Temper's
 * "Gain 1 Wildshard", Tul's Avalanche's "Echo 1 time per Seal broken").
 */
const DESCRIPTION_FILES = ['stat_descriptions', 'map_stat_descriptions', 'tablet_stat_descriptions', 'sanctum_relic_stat_descriptions', 'gem_stat_descriptions'];

/**
 * A charm's possession by one Spirit, each animal its own mod (Rite of
 * Passage's copies: "Possessed by Spirit Of The Primate for 10 seconds on
 * use", 10 to 19 on its 10 listed copies); UniqueCharmRandomPossess1 is the
 * game's line for a random one.
 */
const SPIRIT_POSSESS = /^UniqueCharm(?!Random)\w+Possess1$/;

/**
 * What fetch-data takes from the game's text to put a tooltip in its words
 * (fetch-stats' gameTooltip), written to game-source/tooltips.json:
 * - `valueOne`: valueOnePairs, from the files uniques' lines come from;
 * - `tablets`: each unique tablet's own implicit as the game words it (its
 *   uses: 5, or 1, not the plain tablet's 10): the mods TowerAdd…ToMapsImplicitUnique,
 *   each rendered through its stat's description;
 * - `ownTablets`: the same for each of OWN_TABLETS, by its name;
 * - `limitedTo`: the words before a jewel's limit (ClientStrings JewelItemLimit);
 * - `desecrated`: an unrevealed Desecrated modifier as the game shows it
 *   (ItemDisplayVeiledPrefix, …Suffix) and the desecrations an item has left
 *   (ItemDisplayNumDesecrationsRemaining1, …N);
 * - `rolls`: the ROLL_MODS, each its lines with their ranges;
 * - `alternatives`: groups of those lines of which a copy has one (Atziri's
 *   Splendour's defences), for the properties they change (ownModProperties);
 * - `crossing`: each unique mod's range across 0 whose two ends the game words
 *   apart ("20% reduced", "10% increased"): its line at its least and at its
 *   most (`ends`), through each file's description, and the stat's range;
 * - `rangeWording`: rangePairs, from the same files as `valueOne`;
 * - `charmSlots`: a unique belt's charm slots, BELT_CHARM_SLOTS' line.
 * The reading is checked: a known pair, each tablet mod's stat and one value,
 * the strings and the mods' lines must be there, or the run stops.
 */
export async function tooltipText(dir) {
  const fl = await loaderOf(dir);
  const descriptions = [];
  const files = [];
  /** stat_descriptions' own, in its order: the order the game shows an item's mod lines in (modOrder). */
  let main = [];
  /** gem_stat_descriptions' own, in its order: with stat_descriptions, which it includes, the order a lineage gem's support lines show in (gemOrder). */
  let gemMain = [];
  for (const file of DESCRIPTION_FILES) {
    const bin = await fl.tryGetFileContents(`data/statdescriptions/${file}.csd`);
    if (!bin) throw new Error(`the game has no ${file}.csd`);
    const text = new TextDecoder('utf-16le').decode(bin);
    const own = parseDescriptions(text);
    if (file === 'stat_descriptions') main = own;
    if (file === 'gem_stat_descriptions') {
      gemMain = own;
      if (!/^﻿?include "Data\/StatDescriptions\/stat_descriptions\.csd"/i.test(text)) throw new Error('gem_stat_descriptions no longer starts by including stat_descriptions (gemOrder in scripts/game-files.mjs)');
    }
    descriptions.push(...own);
    const byAnyStat = new Map();
    for (const d of own) for (const s of d.stats) if (!byAnyStat.has(s)) byAnyStat.set(s, d);
    files.push(byAnyStat);
  }
  const valueOne = valueOnePairs(descriptions);
  const rangeWording = rangePairs(descriptions);
  const plural = ['Has {0} Charm Slots', 'Has {0} Charm Slot', 0];
  if (!rangeWording.some((p) => JSON.stringify(p) === JSON.stringify(plural))) throw new Error(`the stat descriptions read no longer give ${JSON.stringify(plural)} (rangePairs in scripts/game-files.mjs)`);
  const known = ['Rain Skills fire {0} additional Projectiles', 'Rain Skills fire an additional Projectile', 0];
  if (!valueOne.some((p) => JSON.stringify(p) === JSON.stringify(known))) throw new Error(`the stat descriptions read no longer give ${JSON.stringify(known)}: GGG changed their form (parseDescriptions in scripts/game-files.mjs)`);
  const byStat = new Map(descriptions.flatMap((d) => (d.stats.length === 1 ? [[d.stats[0], d]] : [])));
  const [mods, stats, strings] = [await table(fl, 'Mods', false), await table(fl, 'Stats', false), await table(fl, 'ClientStrings', false)];
  const tablets = [];
  for (const mod of mods) {
    if (!/^TowerAdd\w+ToMapsImplicitUnique$/.test(mod.Id)) continue;
    const stat = stats[mod.StatsKey1]?.Id;
    const text = mod.Stat1Min === mod.Stat1Max && /^tower_add_\w+_to_X_maps$/.test(stat ?? '') && byStat.has(stat) ? describe(byStat.get(stat), [mod.Stat1Min]) : null;
    if (!text || !/\n\d+ uses? remaining$/.test(text)) throw new Error(`${mod.Id} doesn't read as a tablet's uses (${JSON.stringify([stat, mod.Stat1Min, mod.Stat1Max, text])}): GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
    tablets.push(text);
  }
  const ownTablets = {};
  for (const [name, id] of Object.entries(OWN_TABLETS)) {
    const mod = mods.find((m) => m.Id === id);
    const text = mod && mod.Stat1Min === mod.Stat1Max && byStat.has(stats[mod.StatsKey1]?.Id) ? describe(byStat.get(stats[mod.StatsKey1].Id), [mod.Stat1Min]) : null;
    if (!text || !/\n\d+ uses? remaining$/.test(text)) throw new Error(`${name}'s ${id} doesn't read as a tablet's uses (${JSON.stringify(text)}): OWN_TABLETS in scripts/game-files.mjs`);
    ownTablets[name] = text;
  }
  if (tablets.length < 5) throw new Error(`only ${tablets.length} unique tablet implicits found (TowerAdd…ToMapsImplicitUnique)`);
  // A weapon's damage that rolls only its least or its most (Skysliver's
  // "Rolls only the minimum or maximum Damage value"): its 10 listed copies
  // show "Lightning Damage: 1 or 90", not "1-90".
  const minOrMax = strings.find((s) => s.Id === 'ItemDisplayWeaponDamageRangeOnlyMinOrMax')?.Text;
  if (minOrMax !== '{0} or {1}') throw new Error(`ClientStrings ItemDisplayWeaponDamageRangeOnlyMinOrMax reads ${JSON.stringify(minOrMax)}`);
  const limitedTo = strings.find((s) => s.Id === 'JewelItemLimit')?.Text;
  if (!limitedTo || !/^Limited to$/i.test(limitedTo)) throw new Error(`ClientStrings JewelItemLimit reads ${JSON.stringify(limitedTo)}`);
  const said = (id, like) => {
    const text = descriptionText(strings.find((s) => s.Id === id)?.Text ?? '');
    if (!like.test(text)) throw new Error(`ClientStrings ${id} reads ${JSON.stringify(text)}`);
    return text;
  };
  // An item's unrevealed Desecrated modifier, and the desecrations it has left.
  const desecrated = {
    prefix: said('ItemDisplayVeiledPrefix', /^Desecrated Prefix$/),
    suffix: said('ItemDisplayVeiledSuffix', /^Desecrated Suffix$/),
    remainingOne: said('ItemDisplayNumDesecrationsRemaining1', /^Can be Desecrated 1 Time\.?$/),
    remaining: said('ItemDisplayNumDesecrationsRemainingN', /^Can be Desecrated \{0\} Times\.?$/),
  };
  const byAnyStat = new Map();
  for (const d of descriptions) for (const s of d.stats) if (!byAnyStat.has(s)) byAnyStat.set(s, d);
  /** A mod's stats, each [id, [least, most]]. */
  const statsOf = (mod) => [1, 2, 3, 4].flatMap((n) => (mod[`StatsKey${n}`] == null ? [] : [[stats[mod[`StatsKey${n}`]]?.Id, [mod[`Stat${n}Min`], mod[`Stat${n}Max`]]]]));
  const rolls = {};
  for (const id of ROLL_MODS) {
    const mod = mods.find((m) => m.Id === id);
    if (!mod) throw new Error(`the game has no mod ${id} (ROLL_MODS in scripts/game-files.mjs)`);
    const own = statsOf(mod);
    const lines = [];
    for (const desc of new Set(own.map(([stat]) => byAnyStat.get(stat)))) {
      const text = desc && describeRange(desc, desc.stats.map((s) => own.find(([stat]) => stat === s)?.[1] ?? [0, 0]));
      if (!text) throw new Error(`${id} doesn't read through its stats' descriptions (${JSON.stringify(own)})`);
      lines.push(text);
    }
    rolls[id] = lines;
  }
  for (const mod of mods) if (mod.GenerationType === UNIQUE_GENERATION && SPIRIT_POSSESS.test(mod.Id)) rolls[mod.Id] = [describeRange(byAnyStat.get(stats[mod.StatsKey1]?.Id), [[mod.Stat1Min, mod.Stat1Max]])];
  if (Object.keys(rolls).filter((id) => SPIRIT_POSSESS.test(id)).length < 5 || Object.entries(rolls).some(([id, l]) => SPIRIT_POSSESS.test(id) && !/^Possessed by .+ for (\(\d+-\d+\)|\d+) seconds on use$/.test(l.join('\n'))))
    throw new Error(`the Spirit possession mods (${SPIRIT_POSSESS}) read ${JSON.stringify(Object.entries(rolls).filter(([id]) => SPIRIT_POSSESS.test(id)))}`);
  if (!/^Possessed by a random Spirit for .+ seconds on use$/.test(rolls.UniqueCharmRandomPossess1.join('\n')))
    throw new Error(`UniqueCharmRandomPossess1 reads ${JSON.stringify(rolls.UniqueCharmRandomPossess1)}`);
  if (rolls.UniqueGlobalGemAttributeRequirements1.join('\n') !== 'Skill Gems have no Attribute Requirements' || rolls.UniqueGlobalEquipmentAttributeRequirements1.join('\n') !== 'Equipment has no Attribute Requirements')
    throw new Error(`The Vertex's two mods read ${JSON.stringify([rolls.UniqueGlobalGemAttributeRequirements1, rolls.UniqueGlobalEquipmentAttributeRequirements1])}`);
  const [cold, lightning] = [rolls.UniqueByrnabasColdVariation1, rolls.UniqueByrnabasLightningVariation1];
  if (cold.length !== 2 || lightning.length !== 2 || cold[0].replace('Cold', 'Lightning') !== lightning[0])
    throw new Error(`Byrnabas' two versions no longer differ only in their element: ${JSON.stringify([cold, lightning])}`);
  if (!/^\+\(\d+-\d+\) to Level of all \S+ Skills$/.test(rolls.UniqueJewelSpecificSkillLevelBonus2.join('\n')))
    throw new Error(`UniqueJewelSpecificSkillLevelBonus2 reads ${JSON.stringify(rolls.UniqueJewelSpecificSkillLevelBonus2)}`);
  const belt = mods.find((m) => m.Id === BELT_CHARM_SLOTS);
  const charmSlots = belt && describeRange(byAnyStat.get(stats[belt.StatsKey1]?.Id), [[belt.Stat1Min, belt.Stat1Max]]);
  if (!/^Has \(1-2\) Charm Slots$/.test(charmSlots ?? '')) throw new Error(`${BELT_CHARM_SLOTS} reads ${JSON.stringify(charmSlots)}: GGG changed a table or the mod`);
  const parry = mods.findIndex((m) => m.Id === OFF_HAND_PARRY);
  const bases = await table(fl, 'BaseItemTypes', false);
  const offHandParry = [...new Set(bases.filter((b) => b.Implicit_Mods?.includes(parry) && b.Name).map((b) => b.Name))].sort();
  if (parry < 0 || !offHandParry.includes('Shortsword') || !offHandParry.includes('Commander Sword') || offHandParry.some((n) => /Buckler|Targe/.test(n)))
    throw new Error(`${OFF_HAND_PARRY} is on ${JSON.stringify(offHandParry)}: GGG changed a table (COLUMNS in scripts/game-files.mjs) or the mod`);
  // Each weapon base with a hidden damage implicit: its physical damage once
  // the share of another type is taken out, each end rounded down, and the
  // damage of another type it adds. Seske's Spoon's 10 listed copies show
  // Crone Knife's 6-13, 25% of it Cold, as 4-9 before the item's own; every
  // one of 321 listed weapon copies with no quality fits that. Voltaxic Rift's
  // 10 show Fanatic Bow's Chaos 28-64.
  const weaponDamage = {};
  const cap = (w) => w[0].toUpperCase() + w.slice(1);
  for (const w of await table(fl, 'WeaponTypes', true)) {
    const b = bases[w.BaseItemType];
    if (!b?.Name || weaponDamage[b.Name]) continue;
    let share = 0;
    const added = [];
    for (const m of b.Implicit_Mods ?? []) {
      const mod = mods[m];
      const stat = stats[mod?.StatsKey1]?.Id ?? '';
      if (HIDDEN_SHARE.test(stat)) share += mod.Stat1Min;
      const hit = HIDDEN_ADDED.exec(stat);
      if (hit && /_maximum_/.test(stats[mod.StatsKey2]?.Id ?? '')) added.push([cap(hit[1]), mod.Stat1Min, mod.Stat2Min]);
    }
    if (!share && !added.length) continue;
    weaponDamage[b.Name] = { ...(share ? { physical: [w.DamageMin, w.DamageMax].map((v) => Math.floor((v * (100 - share)) / 100 + 1e-9)).join('-') } : {}), ...(added.length ? { added } : {}) };
  }
  if (weaponDamage['Crone Knife']?.physical !== '4-9' || JSON.stringify(weaponDamage['Fanatic Bow']?.added) !== '[["Chaos",28,64]]')
    throw new Error(`weapon bases' hidden damage reads ${JSON.stringify([weaponDamage['Crone Knife'], weaponDamage['Fanatic Bow']])}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  // A granted skill by the name the game shows (its active skill's), where
  // that isn't its gem's: The Last Lament's 10 listed copies grant "Compose
  // Requiem" (gem Requiem), Hand of Weeping Black's and The Dark Defiler's 25
  // "Skeletal Warrior Minion". Only skills a unique's mod or a base grants.
  const [gems, effects, granted, active] = [await table(fl, 'SkillGems', false), await table(fl, 'GemEffects', false), await table(fl, 'GrantedEffects', false), await table(fl, 'ActiveSkills', false)];
  const skillNames = {};
  const [modGrants, inherent] = [await table(fl, 'ModGrantedSkills', true), await table(fl, 'ItemInherentSkills', true)];
  const grantedGems = [...modGrants.map((r) => r.Skill), ...inherent.flatMap((r) => r.SkillsGranted)];
  for (const k of new Set(grantedGems)) {
    const gem = bases[gems[k]?.BaseItemType]?.Name;
    const shown = [...new Set((gems[k]?.GemEffects ?? []).map((e) => active[granted[effects[e]?.GrantedEffect]?.ActiveSkill]?.DisplayedName).filter(Boolean))];
    if (gem && shown.length === 1 && shown[0] !== gem && !/^\[DNT\]/.test(gem)) skillNames[gem] = shown[0];
  }
  if (skillNames.Requiem !== 'Compose Requiem' || skillNames['Skeletal Warrior'] !== 'Skeletal Warrior Minion')
    throw new Error(`granted skills' names read ${JSON.stringify(skillNames)}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  // A granted skill's level (fetch-stats' grantedLevel): the skills a
  // unique's own mod or its base grants that level as gems do
  // (PoE2GemProgressionRegular: Pinnacle of Power, on FixedLevel20, shows no
  // level on Adonia's Ego's listed copies), each by the name it shows; the
  // item level each gem level needs; and each equipment base's drop level.
  const regular = (await table(fl, 'ItemExperienceTypes', true)).findIndex((t) => t.Id === 'PoE2GemProgressionRegular');
  const required = (await table(fl, 'ItemExperiencePerLevel', true))
    .filter((r) => r.ItemExperienceType === regular)
    .sort((a, b) => a.ItemCurrentLevel - b.ItemCurrentLevel)
    .map((r) => r.Level);
  const levelled = new Set();
  for (const k of new Set([...modGrants.filter((r) => mods[r.Mod]?.GenerationType === UNIQUE_GENERATION).map((r) => r.Skill), ...inherent.flatMap((r) => r.SkillsGranted)])) {
    const gem = bases[gems[k]?.BaseItemType]?.Name;
    if (gem && gems[k].ItemExperienceType === regular && !/^\[DNT\]/.test(gem)) levelled.add(skillNames[gem] ?? gem);
  }
  for (const name of UNLINKED_GRANTS) {
    const k = gems.findIndex((g) => bases[g.BaseItemType]?.Name === name);
    if (k < 0 || gems[k].ItemExperienceType !== regular) throw new Error(`${name} is no longer a gem that levels as gems do (UNLINKED_GRANTS in scripts/game-files.mjs)`);
    levelled.add(skillNames[name] ?? name);
  }
  const dropLevel = {};
  for (const b of bases) if (b.Name && EQUIPMENT.test(b.Id ?? '') && !(dropLevel[b.Name] <= b.DropLevel)) dropLevel[b.Name] = b.DropLevel;
  const grantedLevels = { required, levelled: [...levelled].sort(), dropLevel: Object.fromEntries(Object.entries(dropLevel).sort(([a], [b]) => a.localeCompare(b))) };
  // Each equipment base's picture (its ItemVisualIdentity's DDSFile): the one a
  // unique with no picture of its own shows (fetch-data's keepsBaseArt: Caged
  // Mammoth, on Titan Mitts, whose 5 listed copies carry GlovesStr07).
  const visuals = await table(fl, 'ItemVisualIdentity', false);
  const basePictures = {};
  for (const b of bases) if (b.Name && EQUIPMENT.test(b.Id ?? '') && !basePictures[b.Name] && /^Art\/2DItems\/.+\.dds$/i.test(visuals[b.ItemVisualIdentity]?.DDSFile ?? '')) basePictures[b.Name] = visuals[b.ItemVisualIdentity].DDSFile;
  if (basePictures['Titan Mitts'] !== 'Art/2DItems/Armours/Gloves/Basetypes/GlovesStr07.dds') throw new Error(`base pictures read ${JSON.stringify(basePictures['Titan Mitts'])}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  if (required.length !== 20 || required[0] !== 0 || required[14] !== 64 || required[19] !== 90 || !levelled.has('Warmth') || !levelled.has('Malice') || levelled.has('Pinnacle of Power') || levelled.has('Parry') || dropLevel['Seaglass Spear'] !== 51)
    throw new Error(`granted skills' levels read ${JSON.stringify({ required, warmth: levelled.has('Warmth'), malice: levelled.has('Malice'), pinnacle: levelled.has('Pinnacle of Power'), seaglass: dropLevel['Seaglass Spear'] })}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  // Words the game shows on an item that poe2db doesn't: a Runic Ward (1.0's
  // name for Ward, ItemDisplayArmourWard "[Ward|Runic Ward]"), a skill's Ward
  // cost (CostTypes' FormatText, "{0} Ward": all 6 of Mórrigan's Insight's
  // listed copies show "Cost: 0 Ward", not ClientStrings SkillPopupCostValueWard's
  // "{0} Runic Ward"), a mirrored item's mark, a jewel's ring radius, and a flask's or
  // charm's seconds, one and many (ItemDisplayFlask…1Second, …NSeconds).
  const seconds = strings.flatMap((s) => {
    const many = /^ItemDisplayFlask\w+1Second$/.test(s.Id) && strings.find((t) => t.Id === s.Id.replace(/1Second$/, 'NSeconds'));
    return many ? [[descriptionText(s.Text), descriptionText(many.Text)]] : [];
  });
  if (!seconds.some(([one, many]) => one === 'Lasts {0} Second' && many === 'Lasts {0} Seconds')) throw new Error(`ClientStrings' flask seconds read ${JSON.stringify(seconds)}`);
  // A flask's recovery, each resource over or every so many seconds, one and
  // many; a flask's or charm's charges used; a lineage gem's skill's level,
  // cooldown and cast time (ItemDisplaySkillGemWillCopyParent, …CooldownValue
  // "{0}s", …CooldownValueCount "{0}s ({1} uses)", …CastTimeValue "{0}s"), and
  // the names of the properties a gem's skill shows (ClientStrings' Level and
  // ItemDisplaySkillGem…: Cast Time, Cooldown Time, Cost…), which poe2db's
  // "Projectile Speed" is not (Lundara's Gale's listed copy has no such line).
  const recovery = {};
  for (const what of ['Life', 'Mana'])
    recovery[what] = {
      over: [said(`ItemDisplayFlask${what}Recovery1Second`, new RegExp(`^Recovers \\{0\\} ${what} over \\{1\\} Second$`)), said(`ItemDisplayFlask${what}RecoveryNSeconds`, new RegExp(`^Recovers \\{0\\} ${what} over \\{1\\} Seconds$`))],
      every: [said(`ItemDisplayFlask${what}RecoveryPer1Second`, new RegExp(`^Recovers \\{0\\} ${what} every \\{1\\} Second$`)), said(`ItemDisplayFlask${what}RecoveryPerNSeconds`, new RegExp(`^Recovers \\{0\\} ${what} every \\{1\\} Seconds$`))],
    };
  const costTypes = await table(fl, 'CostTypes', false);
  const costWord = (id, like) => {
    const text = costTypes.find((c) => c.Id === id)?.FormatText ?? '';
    if (!like.test(text)) throw new Error(`CostTypes ${id} reads ${JSON.stringify(text)}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
    return text;
  };
  const words = {
    recovery,
    consumes: [said('ItemDisplayChargesConsumptionOnUse1Charge', /^Consumes \{0\} of \{1\} Charge on use$/), said('ItemDisplayChargesConsumptionOnUseNCharges', /^Consumes \{0\} of \{1\} Charges on use$/)],
    copyParent: said('ItemDisplaySkillGemWillCopyParent', /^Copies parent gem level$/),
    cooldown: said('ItemDisplaySkillGemCooldownValue', /^\{0\}s$/),
    cooldownUses: said('ItemDisplaySkillGemCooldownValueCount', /^\{0\}s \(\{1\} uses\)$/),
    castTime: said('ItemDisplaySkillGemCastTimeValue', /^\{0\}s$/),
    gemProperties: [said('Level', /^Level$/), ...new Set(strings.filter((st) => /^ItemDisplaySkillGem/.test(st.Id) && st.Text && !st.Text.includes('{')).map((st) => descriptionText(st.Text)))].sort(),
    runicWard: said('ItemDisplayArmourWard', /^Runic Ward$/),
    wardCost: costWord('Ward', /^\{0\} Ward$/),
    mirrored: said('ItemPopupMirrored', /^Mirrored$/),
    variableRadius: said('JewelRadiusVariable', /^Variable$/),
    // A gem's equal Cost and Reservation Multipliers as one line (Dialla's Desire's 10 listed copies).
    costAndReservation: said('ItemDisplaySkillGemCostAndReservationMultiplier', /^Cost & Reservation Multiplier$/),
    seconds,
  };
  // Each lineage gem's own description and the skills it brings (their
  // active skills' names): Darktongue's Reproach's description, which poe2db
  // leaves out, and Greatwolf's Bane's "Bloodmoon Beam", which poe2db titles
  // by its stat set's label ("Base"). A lineage gem is one SupportGems calls
  // so (IsLineage), not one whose effect has the lineage tag: Bhatair's
  // Vengeance, Lundara's Gale and Zarokh's Revolt have no such tag, and
  // Lundara's Gale's listed copy shows "Support, Spell, Trigger, …".
  const gemTags = await table(fl, 'GemTags', false);
  const lineageTag = gemTags.findIndex((t) => t.Id === 'lineage');
  const isLineage = lineageGems(await table(fl, 'SupportGems', false));
  // A skill's title: its name, or where it has several stat sets, its first
  // set's label. Sevira's Devotion's Blood Nova (sets "Nova" and "Blood
  // Ground") is "Nova" on both its listed copies (pages "Nova" and "Blood
  // Ground"), where Greatwolf's Bane's Bloodmoon Beam, one set ("Base"), is
  // "Bloodmoon Beam" on its one; of the lineage gems' added skills only
  // Sevira's has several sets (December 2026, C:\tmp\refresh-1-0\pass16).
  const [labelSets, labels] = [await table(fl, 'GrantedEffectStatSets', false), await table(fl, 'GrantedEffectLabels', false)];
  const skillTitle = (effect) =>
    effect?.AdditionalStatSets?.length ? labels[labelSets[effect.StatSet]?.Label]?.Text : active[effect?.ActiveSkill]?.DisplayedName;
  const lineage = {};
  for (const [at, g] of gems.entries()) {
    const name = bases[g.BaseItemType]?.Name;
    const own = isLineage.has(at) ? (g.GemEffects ?? []).map((e) => effects[e]).filter(Boolean) : [];
    if (!name || !own.length) continue;
    const description = own.map((e) => e.SupportText).find(Boolean);
    const skills = own.flatMap((e) => (e.AdditionalGrantedEffects ?? []).map((x) => skillTitle(granted[x]))).filter(Boolean);
    const tags = descriptionText((own[0].GemTags ?? []).map((k) => gemTags[k]?.Name ?? '').filter(Boolean).join(', '));
    lineage[name] = { ...(description ? { description: descriptionText(description) } : {}), skills, tags };
  }
  // A lineage gem's Level: its support effect's at level 1 (GrantedEffectsPerLevel's
  // ActorLevel), where that isn't SkillGems' MinLevelReq, poe2db's Level. It
  // fits every lineage gem with listed copies, 14 (December 2026,
  // C:\tmp\refresh-1-0\pass16): Ahn's Citadel's and Trickster's Shard's is 1
  // (MinLevelReq 65) and none of their 12 copies shows a Level; Zarokh's
  // Revolt's is 65 (MinLevelReq 1) and all 10 of its copies show Level 65;
  // Kulemak's Dominion's 25 and the other ten's 65 are both, as their copies
  // show. Innocence's Ambition has Zarokh's mix (65 and 1) and no copy.
  const perLevel = await table(fl, 'GrantedEffectsPerLevel', false);
  const actorAt1 = new Map(perLevel.filter((r) => r.Level === 1).map((r) => [r.GrantedEffect, r.ActorLevel]));
  const gemLevels = {};
  for (const g of gems) {
    const name = bases[g.BaseItemType]?.Name;
    if (!name || !lineage[name] || gemLevels[name] !== undefined) continue;
    const actor = actorAt1.get(effects[g.GemEffects?.[0]]?.GrantedEffect);
    if (actor !== undefined && Math.round(actor) !== g.MinLevelReq) gemLevels[name] = Math.round(actor);
  }
  if (gemLevels["Ahn's Citadel"] !== 1 || gemLevels["Zarokh's Revolt"] !== 65 || "Lundara's Gale" in gemLevels || "Hyrri's Draw" in gemLevels || "Mórrigan's Insight" in gemLevels)
    throw new Error(`lineage gems' levels read ${JSON.stringify(gemLevels)}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  if (lineage["Sevira's Devotion"]?.skills[0] !== 'Nova' || lineage["Greatwolf's Bane"]?.skills[0] !== 'Bloodmoon Beam')
    throw new Error(`lineage skills' titles read ${JSON.stringify([lineage["Sevira's Devotion"]?.skills, lineage["Greatwolf's Bane"]?.skills])}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  if (!/^Support, Spell, Trigger, /.test(lineage["Lundara's Gale"]?.tags ?? '') || !lineage["Zarokh's Revolt"] || !lineage["Bhatair's Vengeance"] || isLineage.size < 90)
    throw new Error(`lineage gems read ${JSON.stringify([isLineage.size, lineage["Lundara's Gale"]])}: GGG changed SupportGems (COLUMNS in scripts/game-files.mjs)`);
  if (lineageTag < 0 || lineage["Greatwolf's Bane"]?.skills?.[0] !== 'Bloodmoon Beam' || lineage["Greatwolf's Bane"]?.tags !== 'Support, Lineage, Attack, Trigger, AoE, Physical' || !/^Supports Skills which Hit enemies\./.test(lineage["Darktongue's Reproach"]?.description ?? ''))
    throw new Error(`lineage gems read ${JSON.stringify([lineageTag, lineage["Greatwolf's Bane"], lineage["Darktongue's Reproach"]])}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  // Each armour base's defences (Armour, Evasion, Energy Shield, Runic Ward)
  // and each weapon base's time for one attack in milliseconds: fetch-stats
  // works an item's out from them as the game does.
  const defences = {};
  for (const a of await table(fl, 'ArmourTypes', false)) {
    const name = bases[a.BaseItemType]?.Name;
    if (name && !defences[name]) defences[name] = [a.Armour, a.Evasion, a.EnergyShield, a.Ward];
  }
  const attackTime = {};
  for (const w of await table(fl, 'WeaponTypes', true)) {
    const name = bases[w.BaseItemType]?.Name;
    if (name && !attackTime[name]) attackTime[name] = w.Speed;
  }
  if (JSON.stringify(defences['Ringmail Gauntlets']) !== '[14,11,0,0]' || attackTime['Totemic Greatclub'] === undefined)
    throw new Error(`base defences or attack times read ${JSON.stringify([defences['Ringmail Gauntlets'], attackTime['Totemic Greatclub']])}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  // Each flask's and charm's base (Flasks, ComponentCharges): the Life and
  // Mana it recovers, its time in tenths of a second (a flask's recovery, a
  // charm's effect), its charges (most, used), and the lines its buff shows
  // (UtilityFlaskBuffs' BuffDefinition: each flag it grants, and each stat at
  // its value, worded as utility_flask_buff_stat_descriptions has it, else as
  // stat_descriptions: "Grants Immunity to Poison", "+25% to Fire Resistance").
  // fetch-stats' flaskProperties works an item's lines out from them.
  const utilityText = new TextDecoder('utf-16le').decode((await fl.tryGetFileContents('data/statdescriptions/utility_flask_buff_stat_descriptions.csd')) ?? new Uint8Array());
  const utilityBy = new Map();
  for (const d of [...parseDescriptions(utilityText), ...main]) for (const st of d.stats) if (!utilityBy.has(st)) utilityBy.set(st, d);
  const statLine = (stat, value) => {
    const d = utilityBy.get(stat);
    return d ? describe(d, d.stats.map((st) => (st === stat ? value : 0))) : null;
  };
  const [flaskRows, chargeRows, utilityRows, buffRows] = [await table(fl, 'Flasks', true), await table(fl, 'ComponentCharges', true), await table(fl, 'UtilityFlaskBuffs', true), await table(fl, 'BuffDefinitions', false)];
  const flasks = {};
  for (const f of flaskRows) {
    const b = bases[f.BaseItemType];
    const c = chargeRows.find((r) => r.BaseItemTypesKey === b?.Id);
    if (!b?.Name || !c || flasks[b.Name]) continue;
    const utility = [];
    for (const u of f.UtilityBuff ?? []) {
      const buff = buffRows[utilityRows[u]?.BuffDefinition];
      for (const flag of buff?.GrantedFlags ?? []) utility.push(statLine(stats[flag]?.Id, 1));
      (buff?.Stats ?? []).forEach((st, i) => utility.push(statLine(stats[st]?.Id, utilityRows[u].StatValues?.[i])));
    }
    if (utility.includes(null)) throw new Error(`${b.Name}'s buff has a line with no description: ${JSON.stringify(utility)}`);
    flasks[b.Name] = { life: f.LifePerUse, mana: f.ManaPerUse, time: f.RecoveryTime, charges: [c.MaxCharges, c.PerCharge], ...(utility.length ? { utility } : {}) };
  }
  if (
    JSON.stringify(flasks['Gargantuan Life Flask']) !== '{"life":710,"mana":0,"time":50,"charges":[75,10]}' ||
    JSON.stringify(flasks['Antidote Charm']?.utility) !== '["Grants Immunity to Poison"]' ||
    JSON.stringify(flasks['Ruby Charm']) !== '{"life":0,"mana":0,"time":40,"charges":[40,20],"utility":["+25% to Fire Resistance"]}'
  )
    throw new Error(`flask and charm bases read ${JSON.stringify([flasks['Gargantuan Life Flask'], flasks['Antidote Charm'], flasks['Ruby Charm']])}: GGG changed a table (COLUMNS in scripts/game-files.mjs)`);
  // The order the game shows an item's mod lines in: its stats' descriptions'
  // in stat_descriptions (fetch-stats' modOrder), each line's description
  // found by its words. Only descriptions of a stat a unique's own mod has.
  // Where several have a line's words, each its place, whether its stat is
  // local, and the unique mods' ranges for its stats, to tell them apart.
  const uniqueRanges = new Map();
  for (const mod of mods) if (mod.GenerationType === UNIQUE_GENERATION) for (const [stat, range] of statsOf(mod)) if (stat) uniqueRanges.set(stat, [...(uniqueRanges.get(stat) ?? []), range]);
  const localStat = new Map(stats.map((st) => [st.Id, st.IsLocal]));
  const places = new Map();
  main.forEach((d, at) => {
    if (!d.stats.some((st) => uniqueRanges.has(st))) return;
    const local = d.stats.some((st) => localStat.get(st)) ? 1 : 0;
    const ranges = [...new Map(d.stats.flatMap((st) => uniqueRanges.get(st) ?? []).map((r) => [JSON.stringify(r), r])).values()];
    for (const v of d.variants) {
      const key = orderKey(descriptionText(v.text));
      const list = places.get(key) ?? places.set(key, []).get(key);
      if (!list.some((c) => c[0] === at)) list.push([at, local, ranges]);
    }
  });
  const modOrder = Object.fromEntries([...places].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([key, list]) => [key, list.length === 1 ? list[0][0] : list]));
  if (typeof modOrder['#% increased cast speed'] !== 'number' || !Array.isArray(modOrder['# to accuracy rating']))
    throw new Error(`the mod order reads ${JSON.stringify([modOrder['#% increased cast speed'], modOrder['# to accuracy rating']])}: GGG changed stat_descriptions or a table`);
  // A unique's implicit lines take the same order (fetch-stats' modOrder):
  // Goregirdle's, Molten Tenet's and Solerai's Radiance's 10 listed copies
  // each show "+N to Armour" (Plate Belt's) before "Has N Charm Slots", every
  // other belt's copies the charm slots first (stun threshold, flask
  // recovery…, later in stat_descriptions); Redemption's 10 the grenade
  // cooldown before "Cannot load or fire Ammunition". Windripper's base
  // implicit, one mod of two stats each its own description ("+20% to Maximum
  // Quality", "{:+d}%" in the game's text, and "50% reduced Projectile
  // Range"), is two lines on its 5 copies, one on poe2db.
  if (typeof modOrder['#% to maximum quality'] !== 'number' || typeof modOrder['#% reduced projectile range'] !== 'number' || modOrder['has # charm slots'] === undefined)
    throw new Error(`the mod order reads ${JSON.stringify([modOrder['#% to maximum quality'], modOrder['#% reduced projectile range'], modOrder['has # charm slots']])}: GGG changed stat_descriptions or a table`);
  // A lineage gem's support lines in gem_stat_descriptions' order (fetch-stats'
  // modOrder on a gem), each line's description the one of a stat its support
  // effect has (GrantedEffects' StatSet: its implicit, constant and per-level
  // stats): Hyrri's Draw's 2 listed copies show "20% less Projectile speed"
  // before "20% less Skill Speed" (poe2db the other way); Mórrigan's Insight's
  // 6 show its three lines in the order this gives too. gem_stat_descriptions
  // includes stat_descriptions, whose descriptions come first, in their order;
  // one gem_stat_descriptions gives again for the same stats takes the gem
  // file's place: Morgana's Tempest's 10 copies show "25% less area of
  // effect" and "60% more Storm travel speed" (stat_descriptions only) before
  // "+1 to Limit" and "originate from the player" (gem_stat_descriptions);
  // Esh's Radiance's, Olroth's Conviction's, Sevira's Malice's, Silas'
  // Hunger's, Tul's Avalanche's and Zarokh's Revolt's copies each show a line
  // both files describe in the gem file's place, not the other's.
  const gemOwn = new Set(gemMain.map((d) => d.stats.join(' ')));
  const gemChain = [...main.filter((d) => !gemOwn.has(d.stats.join(' '))), ...gemMain];
  const [statSets, statSetLevels] = [await table(fl, 'GrantedEffectStatSets', false), await table(fl, 'GrantedEffectStatSetsPerLevel', false)];
  const setStats = new Map();
  for (const r of statSetLevels) setStats.set(r.StatSet, [...(setStats.get(r.StatSet) ?? []), ...(r.AdditionalStats ?? []), ...(r.FloatStats ?? [])]);
  const gemOrder = {};
  for (const g of gems) {
    const name = bases[g.BaseItemType]?.Name;
    if (!name || !lineage[name] || gemOrder[name]) continue;
    const effect = granted[effects[g.GemEffects?.[0]]?.GrantedEffect];
    const set = statSets[effect?.StatSet];
    if (!set) continue;
    const own = new Set([...(set.ImplicitStats ?? []), ...(set.ConstantStats ?? []), ...(setStats.get(effect.StatSet) ?? [])].map((k) => stats[k]?.Id));
    // Its support lines of fixed values (the set's ConstantStats), each through its gem
    // description, every stat of it among them: a line poe2db leaves a value out of
    // (Arakaali's Lust's "up to %": its 10 listed copies "up to 40%") takes its numbers.
    const fixed = new Map((set.ConstantStats ?? []).map((k, i) => [stats[k]?.Id, set.ConstantStatsValues?.[i]]));
    const values = gemMain.flatMap((d) => (d.stats.every((st) => fixed.has(st) && fixed.get(st) !== undefined) ? [describe(d, d.stats.map((st) => fixed.get(st)))] : [])).filter(Boolean);
    if (values.length) lineage[name].values = values;
    const places = {};
    gemChain.forEach((d, at) => {
      if (!d.stats.some((st) => own.has(st))) return;
      for (const v of d.variants) {
        const key = orderKey(descriptionText(v.text));
        if (!(key in places)) places[key] = at;
      }
    });
    gemOrder[name] = sorted(places);
  }
  const hyrri = gemOrder["Hyrri's Draw"] ?? {};
  if (!(hyrri['supported skills have #% less projectile speed'] < hyrri['supported skills have #% less skill speed']))
    throw new Error(`Hyrri's Draw's order reads ${JSON.stringify(hyrri)}: GGG changed gem_stat_descriptions or a table (COLUMNS in scripts/game-files.mjs)`);
  const morgana = gemOrder["Morgana's Tempest"] ?? {};
  const storm = ['supported skills have #% less area of effect', 'supported skills have #% more storm travel speed', 'supported storm skills have # to limit', 'supported skills originate from the player and move towards the target location'].map((k) => morgana[k]);
  if (!storm.every((at, i) => typeof at === 'number' && (!i || storm[i - 1] < at)))
    throw new Error(`Morgana's Tempest's order reads ${JSON.stringify(morgana)}: GGG changed gem_stat_descriptions, stat_descriptions or a table (COLUMNS in scripts/game-files.mjs)`);
  if (!lineage["Arakaali's Lust"]?.values?.includes('Supported Skills deal 8% more Damage with Hits for each Poison on the Enemy, up to 40%'))
    throw new Error(`Arakaali's Lust's fixed support lines read ${JSON.stringify(lineage["Arakaali's Lust"]?.values)}: GGG changed gem_stat_descriptions or a table (COLUMNS in scripts/game-files.mjs)`);
  const alternatives = [Object.entries(rolls).flatMap(([id, lines]) => (/^UniqueAtziriSplendour\w+1$/.test(id) ? lines : []))];
  const crossing = [];
  const seen = new Set();
  const numberless = (text) => text.replace(/[+-]?\d+(?:\.\d+)?/, '#');
  for (const mod of mods) {
    if (mod.GenerationType !== UNIQUE_GENERATION) continue;
    const own = statsOf(mod);
    for (const [stat, [min, max]] of own) {
      if (!(min < 0 && max > 0)) continue;
      for (const byAnyStat of files) {
        const desc = byAnyStat.get(stat);
        const ends = desc ? [0, 1].map((i) => describe(desc, desc.stats.map((s) => (own.find(([x]) => x === s)?.[1] ?? [0, 0])[i]))) : [];
        if (ends.length !== 2 || ends.includes(null) || numberless(ends[0]) === numberless(ends[1])) continue;
        const key = JSON.stringify([ends, min, max]);
        if (!seen.has(key)) crossing.push({ ends, range: [min, max] });
        seen.add(key);
      }
    }
  }
  const breach = ['Breaches in Map have 20% reduced Pack Size', 'Breaches in Map have 10% increased Pack Size'];
  if (!crossing.some((c) => JSON.stringify(c.ends) === JSON.stringify(breach)))
    throw new Error(`no unique mod's range across 0 reads ${JSON.stringify(breach)} (UniqueTowerBreachDensityIncrease): GGG changed a table, or UNIQUE_GENERATION is wrong`);
  return { limitedTo, desecrated, rolls, alternatives, crossing, charmSlots, offHandParry, rangeWording, skillNames, tablets: tablets.sort(), ownTablets, valueOne, weaponDamage, minOrMax, granted: grantedLevels, words, lineage, defences: sorted(defences), attackTime: sorted(attackTime), flasks: sorted(flasks), basePictures: sorted(basePictures), gemLevels: sorted(gemLevels), modOrder, gemOrder: sorted(gemOrder) };
}


if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === '--tooltips') {
  const file = process.argv[3] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game-source', 'tooltips.json');
  await mkdir(path.dirname(file), { recursive: true });
  const text = await tooltipText(gameDir());
  await writeFile(file, JSON.stringify(text, null, 1) + '\n');
  console.log(`${text.valueOne.length} value-1 wordings and ${text.tablets.length} unique tablet implicits written to ${file}`);
} else if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === '--flavour') {
  const file = process.argv[3] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game-source', 'flavour.json');
  await mkdir(path.dirname(file), { recursive: true });
  const flavour = await uniqueFlavour(gameDir());
  await writeFile(file, JSON.stringify(flavour, null, 1) + '\n');
  console.log(`${Object.keys(flavour).length} uniques' flavour text written to ${file}`);
  // The day the game's files were read for it: a unique that came out later may have a stash row they don't show (refresh-plan.mjs keepsBaseArt).
  const readFile_ = path.join(path.dirname(file), 'read.json');
  const read = await readFile(readFile_, 'utf8').then(JSON.parse, () => ({}));
  await writeFile(readFile_, JSON.stringify({ ...read, flavour: new Date().toISOString().slice(0, 10) }, null, 1) + '\n');
} else if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2] === '--unique-pictures') {
  await writeFile(process.argv[3], JSON.stringify(await uniquePictures(gameDir()), null, 1) + '\n');
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [outDir, listFile] = process.argv.slice(2);
  if (!outDir || !listFile) throw new Error('usage: node scripts/game-files.mjs <outDir> <listFile>');
  const files = (await readFile(listFile, 'utf8')).split('\n').map((s) => s.trim()).filter(Boolean);
  await mkdir(outDir, { recursive: true });
  const found = await gameFiles(gameDir(), files);
  for (const [file, bytes] of found) {
    if (bytes) await writeFile(path.join(outDir, outName(file)), bytes);
    else console.log(`missing ${file}`);
  }
}
