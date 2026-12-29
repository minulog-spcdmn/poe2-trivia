#!/usr/bin/env node
// Fetches each item's tooltip from poe2db.tw (its properties, requirements,
// mods and flavour text) for the items in src/data/items.json (and for each
// of an item's variants, by the variant's id), and writes
// them to src/data/itemStats.json. The game fetches that file ahead in an
// idle moment and reads it only when a player first opens an item's details
// (ItemDetails.svelte). npm run fetch-data collects them too (collectStats),
// before it writes anything. A tooltip comes from the item's box on its own
// page; where that has none, from its hover on the list page (by 1.0 the
// hovers lagged behind the pages); failing both, the committed one is kept.
//
// Usage: npm run fetch-stats
// Behind a proxy on Node 22+: NODE_USE_ENV_PROXY=1 npm run fetch-stats

import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = path.join(ROOT, 'src', 'data', 'items.json');
const STATS_FILE = path.join(ROOT, 'src', 'data', 'itemStats.json');
const PAGES = ['https://poe2db.tw/us/Unique_item', 'https://poe2db.tw/us/Lineage_Supports'];

/**
 * A tooltip line's kind, by its class on poe2db: a property, the
 * requirements, an implicit or explicit mod, a gem's description, the
 * corrupted mark, the flavour text, and the title of a skill a gem brings
 * along (its properties are the hybrid ones).
 */
const KINDS = {
  property: 'p',
  hybridProperty: 'p',
  'TextGem TitleBar': 't',
  requirements: 'r',
  implicitMod: 'i',
  explicitMod: 'e',
  secDescrText: 'd',
  corrupted: 'c',
  FlavourText: 'f',
};

/**
 * A tooltip with the game's own flavour text (game-source/flavour.json,
 * written from the game's files by scripts/game-files.mjs) in place of
 * poe2db's, which isn't always the game's (1.0: "Coming soon" where the game
 * has a text, or none; another variant's). `entries` are the game's for the
 * item's name, one for each of its pictures; `art` is this picture's path in
 * the game, which picks among several. The text is the game's as it is, a
 * quote (its dashes kept), only cleaned as poe2db's lines are (no blank lines,
 * single spaces, none at a line's end); a space the game puts at a line's
 * start stays, as one (Nightfall's " And They Who Lay Beneath", Zerphi's
 * Genesis' " Atziri awoke": all their listed copies keep it); "" leaves no
 * flavour.
 * With no entry to take, or the game's text unknown (null), the tooltip stays
 * as it is. Flavour is always one section of its own, the last.
 * @param {Tooltip} sections
 * @param {{ art: string, text: string | null }[] | undefined} entries
 * @param {string} art
 * @returns {{ sections: Tooltip, changed: boolean }}
 */
export function gameFlavour(sections, entries, art) {
  const entry = entries?.length === 1 ? entries[0] : entries?.find((e) => e.art.toLowerCase() === art.toLowerCase());
  if (!entry || entry.text === null) return { sections, changed: false };
  if (/[<>{}]/.test(entry.text)) throw new Error(`${art}: the game's flavour text holds markup: ${entry.text}`);
  const text = entry.text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trimEnd())
    .filter((l) => l.trim())
    .join('\n');
  const kept = sections.filter((s) => !s.every(([kind]) => kind === 'f'));
  const out = text ? [...kept, [['f', text]]] : kept;
  return { sections: out, changed: JSON.stringify(out) !== JSON.stringify(sections) };
}

/**
 * Property lines poe2db draws on some crossbows and sceptres (since 1.0) that
 * the game has no line for: its words for them are a trap tool's
 * (ClientStrings ItemDisplayTrapTool*), in no base or item template, and none
 * of the 30 listed copies of the six items shows them (December 2026).
 * Weapon Range and Base Movement Speed too: the game's files have them (a
 * weapon's RangeMax, an armour's IncreasedMovementSpeed, ClientStrings
 * ItemDisplayWeaponRange), but none of the 1,672 saved listed copies shows
 * either, about 190 of them on bases with a movement penalty.
 */
const POE2DB_ONLY_PROPERTIES = new Set(['Throw Time', 'Detonation Type', 'Weapon Range', 'Base Movement Speed']);

/** A property line's name, the text before its ": ". */
const propertyName = (line) => line.slice(0, line.indexOf(': '));

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A description's place for a value, {0} or {0:+d}. */
const PLACEHOLDER = /\{(\d+)(?::[^}]*)?\}/g;
/** A value as a tooltip shows it: 1, +1, 1.5, (1-2), +(1-2). */
const SHOWN_VALUE = '(\\+?(?:\\([^)]*\\)|-?[\\d.]+))';
/** A line that shows a value of 1 at all (a cheap test before the game's wordings are tried). */
const HAS_ONE = /(^|[^\d.])\+?1([^\d.]|$)/;

/**
 * A line in the game's own wording for a value of 1, where the game has one
 * and the line uses the wording for other values ("fire 1 additional
 * Projectiles" is "fire an additional Projectile"): `pairs` are
 * game-source/tooltips.json's valueOne, [many, one, k], from the game's stat
 * descriptions. Returns a function from a line (one of a mod's lines) to its
 * game wording, or null when it has none to change. Two wordings for one
 * line stop the run: the pairs no longer tell it apart.
 * @param {[string, string, number][]} pairs
 */
export function valueOneWording(pairs) {
  const compiled = pairs.map(([many, one, k]) => {
    const order = [];
    let re = '';
    let last = 0;
    for (const m of many.matchAll(PLACEHOLDER)) {
      re += escapeRe(many.slice(last, m.index)) + SHOWN_VALUE;
      order.push(Number(m[1]));
      last = m.index + m[0].length;
    }
    return { re: new RegExp(`^${re}${escapeRe(many.slice(last))}$`), order, one, k };
  });
  return (line) => {
    if (!HAS_ONE.test(line)) return null;
    const found = new Set();
    for (const { re, order, one, k } of compiled) {
      const m = re.exec(line);
      if (!m) continue;
      const values = {};
      order.forEach((n, j) => (values[n] = m[j + 1]));
      if (/^\+?1$/.test(values[k])) found.add(one.replace(PLACEHOLDER, (all, n) => values[n] ?? all));
    }
    if (found.size > 1) throw new Error(`"${line}" has ${found.size} wordings for 1 in the game's descriptions: ${[...found].join(' | ')}`);
    return found.size ? [...found][0] : null;
  };
}

/**
 * A line with a range where the game words 1 apart, in the singular as poe2db
 * writes it ("every (1-2) time you use"), in the game's wording for the other
 * values ("every (1-2) times you use"); null for any other. `pairs` are the
 * game's [many, one, k] (game-source/tooltips.json, `rangeWording`).
 * @param {[string, string, number][]} pairs
 * @returns {(line: string) => string | null}
 */
export function rangeWording(pairs) {
  const compiled = pairs.map(([many, one, k]) => {
    const order = [];
    let re = '';
    let last = 0;
    for (const m of one.matchAll(PLACEHOLDER)) {
      re += escapeRe(one.slice(last, m.index)) + SHOWN_VALUE;
      order.push(Number(m[1]));
      last = m.index + m[0].length;
    }
    return { re: new RegExp(`^${re}${escapeRe(one.slice(last))}$`), order, many, k };
  });
  return (line) => {
    if (!line.includes('(')) return null;
    const found = new Set();
    for (const { re, order, many, k } of compiled) {
      const m = re.exec(line);
      if (!m) continue;
      const values = {};
      order.forEach((n, j) => (values[n] = m[j + 1]));
      if (/^\+?\(/.test(values[k] ?? '')) found.add(many.replace(PLACEHOLDER, (all, n) => values[n] ?? all));
    }
    if (found.size > 1) throw new Error(`"${line}" has ${found.size} wordings for a range in the game's descriptions: ${[...found].join(' | ')}`);
    return found.size ? [...found][0] : null;
  };
}

/** The sums of `mods`' least and most matching `re`, `group` their value's group; "reduced" counts down. */
function sumOf(mods, re, group = 1) {
  const total = [0, 0];
  for (const m of mods) {
    const hit = re.exec(m);
    const v = hit && span(hit[group]);
    if (!v) continue;
    const sign = hit[2] === 'reduced' ? -1 : 1;
    total[0] += sign * v[0];
    total[1] += sign * v[1];
  }
  return total;
}

/** A value rounded to two decimals (8.75, 0.7); `inTwoPlaces` writes it as the game does. */
const twoPlaces = (v) => Number(v.toFixed(2));

/**
 * The properties the game always writes with two decimals: all 346 listed
 * copies' single Critical Hit Chance values ("5.00%", "10.56%"), all 423
 * Attacks per Second ("1.40") and all 78 Reload Times ("0.80").
 */
const TWO_PLACES = new Set(['Critical Hit Chance', 'Attacks per Second', 'Reload Time']);

/**
 * A property line's numbers with two decimals where the game writes them so
 * (TWO_PLACES), ranges included: "Critical Hit Chance: {w|5%}" is
 * "{w|5.00%}", "Attacks per Second: {a|(1.4-1.6)}" is "{a|(1.40-1.60)}".
 * @param {string} line
 */
export function inTwoPlaces(line) {
  if (!TWO_PLACES.has(propertyName(line))) return line;
  return line.replace(/(\{\w\|)([^}]*)\}/g, (all, open, v) => `${open}${v.replace(/\d+(?:\.\d+)?/g, (n) => Number(n).toFixed(2))}}`);
}

/**
 * A weapon's attacks per second as the game shows it, from its base's time
 * for one attack (WeaponTypes' Speed, in milliseconds) and the sum of its
 * increased attack speed: the time in whole milliseconds rounded down, then
 * attacks per second to two places, as reloadTime does. All 158 listed copies
 * with a local attack speed mod fit (148 have a value off the hundredths);
 * rounding the attacks per second straight from the base's misses 10 (Edge of
 * Confluence: 18% on Arced Blade's 1.3 is 1.534, shown 1.54), and Marohi
 * Erqi's 0.715 is 0.72 on all 10 listed copies.
 * @param {number} ms
 * @param {number} inc
 */
export function attacksPerSecond(ms, inc) {
  const time = Math.floor((ms * 100) / (100 + inc) + 1e-9);
  return Math.round((100000 / time) * (1 + 1e-12)) / 100;
}

/**
 * A defence as the game works it out from its base (`base`, with the item's
 * flat ones added) and its increased ones (`inc`): in 32-bit floats, the
 * share `inc` x 0.01, then rounded to the nearest. All 583 defence values of
 * the listed copies (all saved folders, armour bases with the item's local
 * mods) fit, the 22 with quality too (quality the same way, another factor);
 * rounding down, the rule before, fits 387, and rounding the exact value to
 * the nearest misses 5 of the 25 that come to an exact half (Coat of Red's
 * 25 at 86% is 46.5, shown 46; at 90% 47.5, shown 48).
 * @param {number} base
 * @param {number} inc
 */
export function defenceValue(base, inc) {
  const f = Math.fround;
  return Math.round(f(base * f(1 + f(inc * f(0.01)))));
}
/**
 * A crossbow's reload time as the game shows it, from its base's and the sum
 * of its increased reload and attack speed: whole milliseconds rounded down,
 * then the seconds as a 32-bit float to two places, a half rounded up on the
 * float's exact value. So 0.645 (a float a hair under it) is 0.64, but 0.875
 * (a float exactly) is 0.88. All 41 listed copies fit: Rampart Raptor 10, The
 * Last Lament 10, Double Vision 15 (0.8 at +24% is 0.645, shown 0.64; at +15%
 * 0.6956 is 695 ms, shown 0.69, where rounding the milliseconds to the
 * nearest gives 0.70), Penance 6 (0.7 at -20% is 875 ms, shown 0.88, where a
 * half rounded down gives 0.87). Rounding to two places straight from the
 * time fits 28.
 * @param {number} base
 * @param {number} inc
 */
export function reloadTime(base, inc) {
  const ms = Math.floor((Math.round(base * 1000) * 100) / (100 + inc) + 1e-9);
  return Number(Math.fround(ms / 1000).toFixed(2));
}

/**
 * The least and the most the item's mods matching any of `patterns` add up
 * to ("reduced" counting against), each mod's own range taken at its ends.
 * @param {string[]} mods
 * @param {RegExp[]} patterns
 * @returns {[number, number]}
 */
function extremes(mods, patterns) {
  const out = [0, 0];
  for (const m of mods)
    for (const re of patterns) {
      const hit = re.exec(m);
      const v = hit && span(hit[1]);
      if (!v) continue;
      const signed = v.map((x) => (hit[2] === 'reduced' ? -x : x));
      out[0] += Math.min(...signed);
      out[1] += Math.max(...signed);
    }
  return out;
}
/** "(lo-hi)", least first (a "reduced" mod's sums come the other way round), or the one value when both are alike. */
const rangeText = (ends) => {
  const [lo, hi] = [Math.min(...ends), Math.max(...ends)];
  return lo === hi ? `${lo}` : `(${lo}-${hi})`;
};

/** Each damage type a weapon's own mod adds, its property's colour (COLOURS' letters), in the game's order of properties. */
const DAMAGE_TYPES = [
  ['Physical', 'p'],
  ['Fire', 'f'],
  ['Cold', 'c'],
  ['Lightning', 'l'],
  ['Chaos', 'h'],
];

/**
 * A weapon's properties with a damage property for each type its own mod
 * adds ("Adds (73-157) to (271-367) Chaos damage" is "Chaos Damage:
 * {h|(73-157) to (271-367)}"), where poe2db leaves it out: it draws Fire, Cold
 * and Lightning, but not Chaos (Benevolence: none shown, all 9 listed copies
 * show one, after Physical Damage). Only a weapon's (one with Attacks per
 * Second); a type with two such mods is named in `unsure`. A type the base
 * adds by a hidden implicit (`hidden`, weaponDamage in
 * game-source/tooltips.json) is its property where no mod adds it: Voltaxic
 * Rift's 10 listed copies all show Fanatic Bow's "Chaos Damage: 28-64".
 * @param {[string, string][]} head
 * @param {string[]} mods
 * @param {string[]} changed
 * @param {string[]} unsure
 * @param {[string, number, number][]} [hidden]
 */
function addedDamage(head, mods, changed, unsure, hidden = []) {
  if (!head.some(([kind, text]) => kind === 'p' && propertyName(text) === 'Attacks per Second')) return head;
  const out = [...head];
  for (const [type, colour] of DAMAGE_TYPES.slice(1)) {
    const name = `${type} Damage`;
    if (out.some(([kind, text]) => kind === 'p' && (propertyName(text) === name || (propertyName(text) === 'Elemental Damage' && text.includes(`{${colour}|`))))) continue;
    const adds = mods.flatMap((m) => {
      const hit = new RegExp(`^Adds (\\S+) to (\\S+) ${type} damage$`, 'i').exec(m);
      return hit ? [[hit[1], hit[2]]] : [];
    });
    const own = hidden.find(([t]) => t === type);
    if (adds.length > 1) unsure.push(`${name} (${adds.length} mods add it)`);
    if (own && adds.length) unsure.push(`${name} (its base and a mod both add it)`);
    if (adds.length > 1 || (own && adds.length) || (!own && !adds.length)) continue;
    const value = own ? `${own[1]}-${own[2]}` : `${adds[0][0]} to ${adds[0][1]}`;
    const order = DAMAGE_TYPES.findIndex(([t]) => t === type);
    const before = out.findLastIndex(([kind, text]) => kind === 'p' && DAMAGE_TYPES.slice(0, order).some(([t]) => propertyName(text) === `${t} Damage`));
    out.splice(before + 1, 0, ['p', `${name}: {${colour}|${value}}`]);
    changed.push(name);
  }
  return out;
}

/**
 * Gloves' own unarmed damage as a property, after the others: Facebreaker's
 * "Has 8 to 12 Physical damage, +3 to +4 per Boss's Face Broken" is
 * "Physical Damage: 8-12" (augmented) after its Armour on all 10 listed copies,
 * where poe2db shows none. Only an item that isn't a weapon (no Attacks per
 * Second) and has no Physical Damage property.
 * @param {[string, string][]} head
 * @param {string[]} mods
 * @param {string[]} changed
 */
function unarmedDamage(head, mods, changed) {
  if (head.some(([kind, text]) => kind === 'p' && ['Attacks per Second', 'Physical Damage'].includes(propertyName(text)))) return head;
  const hit = mods.map((m) => /^Has (\S+) to (\S+) Physical damage\b/.exec(m)).find(Boolean);
  if (!hit) return head;
  const after = head.findLastIndex(([kind]) => kind === 'p');
  changed.push('unarmed Physical Damage');
  const value = /^\d+$/.test(hit[1]) && /^\d+$/.test(hit[2]) ? `${hit[1]}-${hit[2]}` : `${hit[1]} to ${hit[2]}`;
  return [...head.slice(0, after + 1), ['p', `Physical Damage: {a|${value}}`], ...head.slice(after + 1)];
}

/** The elements whose damage properties the game shows as one, in its order. */
const ELEMENTS = ['Fire', 'Cold', 'Lightning'];

/**
 * Two or more elements' damage as the one property the game shows,
 * "Elemental Damage", each value in its element's colour, after Physical
 * Damage: Matsya's 10 listed copies show "Elemental Damage: 6-15, 1-25"
 * (Cold, then Lightning) after Physical Damage, as do Mist Whisper's copies
 * with Lightning added. Fire comes first by the trade site's numbering of
 * the values (Fire 4, Cold 5, Lightning 6); no listed copy with Fire and
 * another element was found.
 * @param {[string, string][]} head
 * @param {string[]} changed
 */
function elementalDamage(head, changed) {
  const lines = head.filter(([kind, text]) => kind === 'p' && ELEMENTS.some((type) => propertyName(text) === `${type} Damage`));
  if (lines.length < 2) return head;
  const values = ELEMENTS.flatMap((type) => lines.filter(([, text]) => propertyName(text) === `${type} Damage`).map(([, text]) => text.slice(`${type} Damage: `.length)));
  const rest = head.filter((l) => !lines.includes(l));
  const physical = rest.findIndex(([kind, text]) => kind === 'p' && propertyName(text) === 'Physical Damage');
  const at = physical >= 0 ? physical + 1 : head.indexOf(lines[0]);
  changed.push('Elemental Damage');
  return [...rest.slice(0, at), ['p', `Elemental Damage: ${values.join(', ')}`], ...rest.slice(at)];
}

/** A weapon's damage properties in the game's order, the trade site's numbering of them (Physical 9, an element 10, Chaos 11; Critical Hit Chance 12). */
const DAMAGE_ORDER = ['Physical', 'Elemental', ...ELEMENTS, 'Chaos'].map((type) => `${type} Damage`);

/**
 * A weapon's damage properties first, Physical, then its element or
 * elements, then Chaos, before Critical Hit Chance and the rest: poe2db puts
 * a lone element's line after Weapon Range, where listed copies show it right
 * after Physical Damage (Mist Whisper, Fury of the King, Voltaxic Rift: Physical,
 * Lightning, Chaos), or first with none (Winter's Bite's 10). Only a weapon's
 * (one with Attacks per Second); the other lines keep their order.
 * @param {[string, string][]} head
 * @param {string[]} changed
 */
export function damageFirst(head, changed) {
  if (!head.some(([kind, text]) => kind === 'p' && propertyName(text) === 'Attacks per Second')) return head;
  const rank = ([kind, text]) => (kind === 'p' ? DAMAGE_ORDER.indexOf(propertyName(text)) : -1);
  const damage = head.filter((l) => rank(l) >= 0).sort((a, b) => rank(a) - rank(b));
  const props = head.filter(([kind]) => kind === 'p');
  const order = [...damage, ...props.filter((l) => rank(l) < 0)];
  let i = 0;
  const out = head.map((l) => (l[0] === 'p' ? order[i++] : l));
  if (out.some((l, n) => l !== head[n])) changed.push('damage order');
  return out;
}

/** The mod that makes a weapon roll only its least or its most damage. */
const ONLY_MIN_OR_MAX = 'Rolls only the minimum or maximum Damage value for each Damage Type';

/**
 * A weapon's damage properties written "least or most" where its own mod
 * rolls only those (ONLY_MIN_OR_MAX), in the game's words (`minOrMax`,
 * ClientStrings ItemDisplayWeaponDamageRangeOnlyMinOrMax, "{0} or {1}"):
 * Skysliver's "Lightning Damage: 1 to (80-120)" is "1 or (80-120)", as its 10
 * listed copies show "1 or 81" to "1 or 119".
 * @param {Tooltip} sections
 * @param {string} [minOrMax]
 */
export function onlyMinOrMax(sections, minOrMax) {
  if (!minOrMax || !sections.flat().some(([kind, text]) => kind === 'e' && text === ONLY_MIN_OR_MAX)) return sections;
  const either = (value) => {
    const [lo, hi] = value.includes(' to ') ? value.split(' to ') : (/^(\d+)-(\d+)$/.exec(value) ?? []).slice(1);
    return lo === undefined ? value : minOrMax.replace('{0}', lo).replace('{1}', hi);
  };
  return sections.map((section) =>
    section.map(([kind, text]) => [kind, kind === 'p' && DAMAGE_PROPERTY.test(propertyName(text)) ? text.replace(/\{([a-z])\|([^}]*)\}/g, (all, c, v) => `{${c}|${either(v)}}`) : text]),
  );
}

/** The damage properties, whose values the game shows whole. */
const DAMAGE_PROPERTY = /^(Physical|Fire|Cold|Lightning|Chaos|Elemental) Damage$/;

/**
 * A damage property's values whole, each rounded down as the game shows
 * them: Fury of the King's "51.8-107.1" is "51-107" on its 9 listed copies
 * with no quality, and its Fire "506 to 651" with the base's 22.2 to 45.9 is
 * "528-696". A range whose ends come out alike is the one value.
 * @param {string} line
 */
export function wholeDamage(line) {
  if (!DAMAGE_PROPERTY.test(propertyName(line))) return line;
  return line.replace(/\d+\.\d+/g, (n) => String(Math.floor(Number(n)))).replace(/\((\d+)-(\d+)\)/g, (range, a, b) => (a === b ? a : range));
}

/** The item's own mods poe2db leaves out of its property lines (December 2026), each by the property it changes. */
const LEFT_OUT = {
  // A flat "+X% to Critical Hit Chance" on a weapon (Double Vision: 5% shown, 10.00% listed).
  'Critical Hit Chance': [/^\+(\S+)% to Critical Hit Chance$/],
  // Reload speed, and the crossbow's own attack speed, which adds to it (Double Vision: 0.8 shown, 0.64 to 0.67
  // listed; Rampart Raptor: 0.85 with 30% reduced reload speed and 32% increased attack speed is 0.83, as listed).
  'Reload Time': [/^(\S+)% (increased|reduced) Reload Speed$/i, /^(\S+)% (increased|reduced) Attack Speed$/i],
  // A sceptre's own Spirit (Font of Power and Sylvan's Effigy: 100 shown, 130 to 164 listed; Hand of Weeping Black: none listed).
  Spirit: [/^(\S+)% (increased|reduced) Spirit$/, /^Has No Spirit$/],
  // The shield's own increased Block chance (Alkem Eira: 25% shown, 28 to 30 listed, each 25 x its roll, rounded down).
  'Block chance': [/^(\S+)% (increased|reduced) Block chance$/i],
  // All three defences at once (not searched; the same local kind of mod as the two-defence ones, which poe2db applies).
  Armour: [/^(\S+)% (increased|reduced) Armour, Evasion and Energy Shield$/],
  'Evasion Rating': [/^(\S+)% (increased|reduced) Armour, Evasion and Energy Shield$/],
  'Energy Shield': [/^(\S+)% (increased|reduced) Armour, Evasion and Energy Shield$/],
};

/** A weapon's own mod that sets its Critical Hit Chance (Quecholli's). */
const CRIT_SET = /^This Weapon's Critical Hit Chance is (\d+(?:\.\d+)?)%$/;

/**
 * A tooltip's properties with the item's own mods that poe2db leaves out of
 * them (LEFT_OUT): a property it shows plain (white, the base type's own
 * value, unchanged by any mod) while the item has such a mod is worked out
 * from that value and all the item's local mods for it, as the game does:
 * - Critical Hit Chance: (base + flat) x (100 + increased)%, two places;
 * - Reload Time: base / (100 + increased reload speed + increased attack
 *   speed)%, in whole milliseconds rounded down, then two places as the
 *   game's 32-bit float rounds them (reloadTime);
 * - Block chance: base x (100 + increased)%, rounded down;
 * - Spirit: base x (100 + increased)%, rounded down; "Has No Spirit", or a
 *   Spirit that comes to 0, leaves no Spirit line (the listed copies of Hand
 *   of Weeping Black, and of Palm of the Dreamer with 100% reduced, show none);
 * - a defence: as withoutQuality works one out, the range rounded down. Where
 *   one of the item's mods is one of a group a copy has one of (`alternatives`,
 *   game-source/tooltips.json: Atziri's Splendour's seven), the range spans
 *   every one: from the least any gives to the most any gives.
 * A value already worked out (blue, augmented) is left alone, so a tooltip
 * passes through twice unchanged. Mods of several lines don't count, as in
 * withoutQuality. `unsure` names a value left as poe2db has it (none so far).
 * An item with "No Physical Damage" has no Physical Damage property (Winter's
 * Bite's 10 listed copies show none), and one that "Cannot Block" no Block
 * chance (Saffell's Frame: poe2db shows Emblem Crest Shield's 25%, none of
 * its 10 listed copies does). A weapon whose own mod sets its Critical Hit
 * Chance ("This Weapon's Critical Hit Chance is 100%", the stat
 * local_weapon_base_crit_chance_permyriad_override) shows that value,
 * augmented: all 20 of Quecholli's listed copies show "100.00%" (poe2db
 * Crumbling Maul's 8.00%). A weapon's damage properties are
 * added, two or more elements made one, and all of them put first
 * (addedDamage, unarmedDamage, elementalDamage, damageFirst; `hidden`, the
 * base's hidden damage).
 * Where the game's own base is known (`defences`, its Armour, Evasion,
 * Energy Shield and Runic Ward; `attackTime`, its milliseconds for one
 * attack: game-source/tooltips.json), every defence and the attacks per
 * second are worked out from it and the item's local mods as the game does
 * (defenceValue, attacksPerSecond), in place of poe2db's (rounded down,
 * Jarngreipr's "16.5"; three decimals, Marohi Erqi's "0.715"). One that comes
 * out more than a rounding away from poe2db's is left as poe2db has it and
 * named in `unsure`.
 * @param {Tooltip} sections
 * @param {string[][]} [alternatives]
 * @param {[string, number, number][]} [hidden]
 * @param {{ defences?: number[], attackTime?: number }} [own] the base's, from the game
 * @returns {{ sections: Tooltip, changed: string[], unsure: string[] }}
 */
export function ownModProperties(sections, alternatives = [], hidden = [], { defences, attackTime } = {}) {
  const head = sections[0] ?? [];
  const mods = sections.slice(1).flat().filter(([kind]) => kind === 'e' || kind === 'i').map(([, line]) => line);
  // A copy has one of the group's lines: poe2db shows one of them (its defences white, LEFT_OUT), or the tooltip already says so in plain words (RANDOM_ROLLS' Atziri's Splendour).
  const plain = mods.some((m) => / increased one of Armour, Evasion or Energy Shield, /.test(m));
  const group = plain ? alternatives[0] : alternatives.find((g) => g.some((l) => mods.includes(l)));
  const changed = [];
  const unsure = [];
  const critSet = mods.map((m) => CRIT_SET.exec(withoutTags(m))?.[1]).find(Boolean);
  const line = ([kind, text]) => {
    if (kind !== 'p') return [[kind, text]];
    const name = propertyName(text);
    if (name === 'Critical Hit Chance' && critSet !== undefined) {
      const out = inTwoPlaces(`${name}: {a|${critSet}%}`);
      if (out !== text) changed.push('Critical Hit Chance set');
      return [[kind, out]];
    }
    const white = /^\{w\|(.*)\}$/.exec(text.slice(name.length + 2))?.[1];
    const rules = LEFT_OUT[name];
    // (Abyssus' "(200-300)% increased Armour" is one of the group's lines too, but its own: only a value poe2db left white, or the plain words, say a copy has one of them.)
    const chosen = group && (plain || /^\{w\|/.test(text.slice(name.length + 2))) && RAISED[name] && name !== 'Physical Damage' && group.some((l) => RAISED[name][1].test(l));
    const leftOut = white !== undefined && (chosen || rules?.some((re) => mods.some((m) => re.test(m))));
    const value = /^\{(\w)\|(.*)\}$/.exec(text.slice(name.length + 2));
    // The game's working, from its base, of a value poe2db has worked out its own way.
    const game = (colour, ends, close) => {
      const shown = rangeText(ends);
      const was = (value?.[2].match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const now = String(shown).match(/-?\d+(?:\.\d+)?/g).map(Number);
      if (!leftOut && (was.length !== now.length || was.some((v, i) => Math.abs(v - now[i]) > close))) {
        unsure.push(`${name} (the game's base and mods give ${shown}, poe2db ${value?.[2]})`);
        return [[kind, text]];
      }
      const out = inTwoPlaces(`${name}: {${leftOut ? 'a' : colour}|${shown}}`);
      if (out !== text) changed.push(name);
      return [[kind, out]];
    };
    if (value && defences && name in DEFENCE_AT && defences[DEFENCE_AT[name]] !== undefined) {
      const b = defences[DEFENCE_AT[name]];
      const raised = RAISED[name];
      const rest = chosen ? mods.filter((m) => !group.includes(m)) : mods;
      const copies = chosen ? group.map((l) => [...rest, l]) : [mods];
      const ends = copies.map((own) => {
        const [flat, inc] = [sumOf(own, raised[0]), sumOf(own, raised[1])];
        return [0, 1].map((i) => defenceValue(b + flat[i], inc[i]));
      });
      return game(value[1], [Math.min(...ends.map((e) => e[0])), Math.max(...ends.map((e) => e[1]))], 1);
    }
    if (value && attackTime && name === 'Attacks per Second') return game(value[1], extremes(mods, [ATTACK_SPEED]).map((inc) => attacksPerSecond(attackTime, inc)), 0.011);
    if (!leftOut) return [[kind, text]];
    const base = Number.parseFloat(white);
    let shown = null;
    if (name === 'Critical Hit Chance') {
      const [flat, inc] = [sumOf(mods, rules[0]), sumOf(mods, /^(\S+)% (increased|reduced) Critical Hit Chance$/)];
      shown = `${rangeText([0, 1].map((i) => twoPlaces(((base + flat[i]) * (100 + inc[i])) / 100)))}%`;
    } else if (name === 'Reload Time') {
      shown = rangeText(extremes(mods, rules).map((inc) => reloadTime(base, inc)));
    } else if (name === 'Block chance') {
      const inc = sumOf(mods, rules[0]);
      shown = `${rangeText([0, 1].map((i) => Math.floor((base * (100 + inc[i])) / 100)))}%`;
    } else if (name === 'Spirit') {
      if (mods.some((m) => rules[1].test(m))) {
        changed.push(name);
        return [];
      }
      const inc = sumOf(mods, rules[0]);
      const ends = [0, 1].map((i) => Math.floor((base * (100 + inc[i])) / 100));
      if (ends.every((v) => v <= 0)) {
        changed.push(name);
        return [];
      }
      if (ends.includes(0)) {
        unsure.push(`${name} (comes to 0 at one end)`);
        return [[kind, text]];
      }
      shown = rangeText(ends);
    } else {
      const raised = RAISED[name];
      const rest = chosen ? mods.filter((m) => !group.includes(m)) : mods;
      const copies = chosen ? group.map((l) => [...rest, l]) : [mods];
      const ends = copies.map((own) => {
        const [flat, inc] = [sumOf(own, raised[0]), sumOf(own, raised[1])];
        return [0, 1].map((i) => Math.floor(((base + flat[i]) * (100 + inc[i])) / 100));
      });
      shown = rangeText([Math.min(...ends.map((e) => e[0])), Math.max(...ends.map((e) => e[1]))]);
    }
    changed.push(name);
    return [[kind, `${name}: {a|${shown}}`]];
  };
  if (!head.some(([kind]) => kind === 'p')) return { sections, changed, unsure };
  const worked = head.flatMap(line);
  // A defence the base has none of, which the item's own flat mod gives, is a
  // property too, in the base's order (Erian's Cobble: Guarded Helm has no
  // Energy Shield; its 10 listed copies, "+(0-20) to maximum Energy Shield",
  // show Armour, Evasion Rating, Energy Shield 1 to 19).
  if (defences)
    for (const [name, at] of Object.entries(DEFENCE_AT)) {
      if (defences[at] !== 0 || !mods.some((m) => RAISED[name][0].test(m)) || worked.some(([k, t]) => k === 'p' && [name, name.replace('Runic ', '')].includes(propertyName(t)))) continue;
      const [flat, inc] = [sumOf(mods, RAISED[name][0]), sumOf(mods, RAISED[name][1])];
      const after = worked.findLastIndex(([k, t]) => k === 'p' && DEFENCE_AT[propertyName(t)] !== undefined && DEFENCE_AT[propertyName(t)] < at);
      worked.splice(after + 1, 0, ['p', `${name}: {a|${rangeText([0, 1].map((i) => defenceValue(flat[i], inc[i])))}}`]);
      changed.push(name);
    }
  // A weapon (the game gives its base an attack time and no defences) has no
  // defence property: a flat defence mod on it is the global stat (Ironbound's
  // "+(100-150) to Armour", base_physical_damage_reduction_rating; poe2db shows
  // "Armour: (100-150)" on Warden Bow, none of its 10 listed copies does).
  const weapon = attackTime !== undefined && defences === undefined;
  const defence = ([kind, text]) => kind === 'p' && [propertyName(text), `Runic ${propertyName(text)}`].some((n) => n in DEFENCE_AT);
  const kept = weapon ? worked.filter((l) => !defence(l)) : worked;
  if (kept.length < worked.length) changed.push('weapon defence');
  const none = mods.includes('No Physical Damage');
  const unblocking = mods.includes('Cannot Block');
  const blocking = kept.filter(([kind, text]) => !(unblocking && kind === 'p' && propertyName(text) === 'Block chance'));
  if (blocking.length < kept.length) changed.push('Cannot Block');
  const own = blocking.filter(([kind, text]) => !(none && kind === 'p' && propertyName(text) === 'Physical Damage'));
  if (own.length < blocking.length) changed.push('No Physical Damage');
  const first = damageFirst(elementalDamage(unarmedDamage(addedDamage(own, mods, changed, unsure, hidden), mods, changed), changed), changed);
  return { sections: first.length ? [first, ...sections.slice(1)] : sections.slice(1), changed, unsure };
}

/**
 * Each range in a line low to high: "(10.1-0)" is "(0-10.1)", "(20--10)" is
 * "(-10-20)". No mod in the game has its minimum above its maximum.
 * @param {string} line
 */
export const lowToHigh = (line) => line.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (range, a, b) => (Number(a) > Number(b) ? `(${b}-${a})` : range));

/**
 * A mod's two ends as one line, least first, the words they share said once
 * (each end keeps its number, even one alike):
 * "20% reduced Rarity of Items found" and "20% increased Rarity of Items found"
 * are "20% reduced to 20% increased Rarity of Items found".
 * @param {[string, string]} ends
 */
export function bothEnds([lo, hi]) {
  const [a, b] = [lo.split(' '), hi.split(' ')];
  let head = 0;
  // The words before the number, each end keeping its own number.
  while (head < a.length && head < b.length && a[head] === b[head] && !/\d/.test(a[head])) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return [...a.slice(0, a.length - tail), 'to', ...b.slice(head)].join(' ');
}

const RANGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/;
/**
 * A line whose range crosses 0 where the game words its two ends apart
 * (poe2db's "(-25-25)% reduced Rarity of Items found", read either way): the
 * two ends of its game mod in plain words, true for every copy (bothEnds).
 * The mod is the one in `crossing` (game-source/tooltips.json) with the
 * line's words at one end and its numbers. Null for a line with no range
 * across 0, or one the game words alike at both ends ("(-30-30)% to Fire
 * Resistance"); false for one with "increased", "reduced" and the like but
 * no mod, or several that read apart.
 * @param {string} line
 * @param {{ ends: [string, string], range: [number, number] }[]} crossing
 */
export function acrossZero(line, crossing) {
  const m = RANGE.exec(line);
  if (!m || !(Number(m[1]) < 0 && Number(m[2]) > 0)) return null;
  const words = line.replace(RANGE, '#');
  const sizes = (pair) => pair.map((n) => Math.abs(Number(n))).sort((x, y) => x - y).join();
  const found = new Set(
    crossing.filter((c) => c.ends.some((e) => e.replace(/[+-]?\d+(?:\.\d+)?/, '#') === words) && sizes(c.range) === sizes([m[1], m[2]])).map((c) => bothEnds(c.ends)),
  );
  if (found.size === 1) return [...found][0];
  return found.size || /\b(increased|reduced|more|less|faster|slower)\b/.test(line) ? false : null;
}

/** A tag in the game's text, "[Elementaldamage|Elemental]", as players read it ("Elemental"). poe2db's own placeholders ("[Random Curse]") stay. */
export const withoutTags = (line) => line.replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2');

/** A jewel mod that picks the ring of passives it affects (JewelRingRadiusValuesUnique__1): its radius is "Variable". */
const RING_RADIUS = /^Only affects Passives in .+ Ring$/;
/** The line of the stat that keeps a spear from being thrown (local_cannot_be_thrown): its Spear Throw goes (gameTooltip). */
const UNTHROWN = 'Cannot use Projectile Attacks';

/**
 * The least attribute requirement the game shows: a smaller one it leaves out.
 * Every listed copy of Jarngreipr (10) and 10 of plain Ringmail Gauntlets
 * (base 6 Str, 6 Dex, AttributeRequirements) show only the Level; the least
 * shown on any of 1,812 listed requirement values is 8 (Seske's Spoon's Int).
 * (December 2026, C:\tmp\refresh-1-0\pass13.)
 */
export const LEAST_ATTRIBUTE_SHOWN = 8;

/**
 * The least Level requirement the game shows: a lower one it leaves out, the
 * attributes staying. All 30 listed copies of Pillar of the Caged God (Long
 * Quarterstaff, drop level 4; item levels 4 to 80) show "9 Dex" alone, and
 * Earthbound's 10 (Voltaic Staff, drop level 2) no requirement; every
 * identified copy at 5 or more shows it (Crown of the Victor, Seske's Spoon,
 * Rampart Raptor and three charms at 5, Ringmail Gauntlets at 6). No saved
 * copy has a Level of 2 to 4. (December 2026, C:\tmp\refresh-1-0\pass14.)
 */
export const LEAST_LEVEL_SHOWN = 5;

/**
 * A requirements line as the game writes it: each value its number, then
 * the attribute ("{a|100 Int}", where poe2db writes a raised one "{a|Int
 * 100}"), and whole: all 1,812 requirement values on listed copies are. A
 * fraction is rounded down: The Rat Cage's 25% reduced on Scout's Vest's 54
 * Dex, 40.5, is 40 on all 10 listed copies. An attribute under
 * LEAST_ATTRIBUTE_SHOWN goes, and a Level under LEAST_LEVEL_SHOWN; a line
 * left with nothing is "" (gameTooltip drops it). The attributes come in the
 * game's order, Str, Dex, Int, after the Level: every saved listed copy has
 * them so (3,202 requirement lines read, 1,025 of them with two or more
 * attributes; December 2026, C:\tmp\refresh-1-0\pass16), where poe2db puts a
 * raised one last (Ervig's Cane's "23 Int, 20 Str" is "20 Str, 23 Int" on all
 * 10 of its copies).
 * @param {string} line
 */
export function requirements(line) {
  const place = (part) => ATTRIBUTE_ORDER.indexOf(/^\{\w\|[\d.]+ (Str|Dex|Int)\}$/.exec(part)?.[1] ?? '');
  const parts = line
    .split(', ')
    .map((part) => part.replace(/^\{(\w)\|(Str|Dex|Int) ([\d.]+)\}$/, '{$1|$3 $2}').replace(/^\{(\w)\|(\d+\.\d+)( \w+)\}$/, (all, c, n, attr) => `{${c}|${Math.floor(Number(n))}${attr}}`))
    .filter((part) => !(/^\{\w\|(\d+) (Str|Dex|Int)\}$/.test(part) && Number(/\d+/.exec(part)[0]) < LEAST_ATTRIBUTE_SHOWN))
    .filter((part) => !(/^\{\w\|Level \d+\}$/.test(part) && Number(/\d+/.exec(part)[0]) < LEAST_LEVEL_SHOWN));
  // The attributes, each where an attribute was, in the game's order; anything else stays where it is.
  const attributes = parts.filter((part) => place(part) >= 0).sort((a, b) => place(a) - place(b));
  return parts.map((part) => (place(part) >= 0 ? attributes.shift() : part)).join(', ');
}

/** The order the game lists required attributes in. */
const ATTRIBUTE_ORDER = ['Str', 'Dex', 'Int'];

/**
 * A property line in the game's words (`words`, game-source/tooltips.json):
 * - a jewel's radius by its name alone, "Small", where poe2db adds its size
 *   in units ("Small (1000)"): every listed copy (Against the Darkness 15,
 *   From Nothing 10, Heroic Tragedy 15, Undying Hate 14); a jewel that picks
 *   its ring (`variable`, RING_RADIUS) "Variable" (ClientStrings
 *   JewelRadiusVariable), augmented, as all 15 of Controlled Metamorphosis'
 *   copies show it;
 * - Ward is the game's Runic Ward (ItemDisplayArmourWard); a skill's cost in
 *   it is the game's cost type's own words (CostTypes' FormatText, "{0}
 *   Ward"), as all 6 of Mórrigan's Insight's listed copies show it;
 * - a flask's or a charm's seconds in the plural but for 1 (ClientStrings
 *   ItemDisplayFlask…1Second and …NSeconds: "Lasts 3 Seconds").
 * @param {string} line
 * @param {{ runicWard: string, wardCost: string, variableRadius: string, seconds: [string, string][] } | undefined} words
 * @param {boolean} variable
 */
export function propertyWords(line, words, variable) {
  if (!words) return line;
  const name = propertyName(line);
  if (name === 'Radius') return variable ? `Radius: {a|${words.variableRadius}}` : line.replace(/ \(\d+\)\}$/, '}');
  if (name === 'Ward') return `${words.runicWard}${line.slice(name.length)}`;
  const cost = /^(Cost: \{\w\|)(\S+) (?:Runic )?Ward\}$/.exec(line);
  if (cost) return `${cost[1]}${words.wardCost.replace('{0}', cost[2])}}`;
  for (const [one, many] of words.seconds) {
    const parts = one.split(/\{\d\}/);
    const re = new RegExp(`^${parts.map(escapeRe).join('(\\{\\w\\|[^}]*\\})')}$`);
    const hit = re.exec(line);
    if (!hit) continue;
    // The seconds are the value before " Second".
    const at = parts.findIndex((p) => p.startsWith(' Second')) - 1;
    const v = hit[at + 1];
    if (v === undefined || /^\{\w\|1\}$/.test(v)) return line;
    let n = 0;
    return many.replace(/\{\d\}/g, () => hit[++n]);
  }
  return line;
}

/**
 * A gem's Cost Multiplier and Reservation Multiplier of one value as the one
 * line the game shows for both (`name`, ClientStrings
 * ItemDisplaySkillGemCostAndReservationMultiplier, "Cost & Reservation
 * Multiplier"), in the Cost line's place: all 10 of Dialla's Desire's listed
 * copies (pass14/raw, December 2026) show "Cost & Reservation Multiplier:
 * 90%", where poe2db shows both at 90%. Two values that differ stay, named in
 * `unsure`.
 * @param {Tooltip} sections
 * @param {string | undefined} name
 * @param {Set<string>} changed
 * @param {Set<string>} unsure
 * @returns {Tooltip}
 */
export function costAndReservation(sections, name, changed, unsure) {
  if (!name) return sections;
  const value = (line, what) => (line.startsWith(`${what}: `) ? line.slice(what.length + 2) : null);
  return sections.map((section) => {
    const cost = section.find(([kind, line]) => kind === 'p' && value(line, 'Cost Multiplier') !== null);
    const reservation = section.find(([kind, line]) => kind === 'p' && value(line, 'Reservation Multiplier') !== null);
    if (!cost || !reservation) return section;
    const [c, r] = [value(cost[1], 'Cost Multiplier'), value(reservation[1], 'Reservation Multiplier')];
    if (c !== r) {
      unsure.add(`cost and reservation (${c} and ${r})`);
      return section;
    }
    changed.add('cost and reservation');
    return section.flatMap((line) => (line === cost ? [['p', `${name}: ${c}`]] : line === reservation ? [] : [line]));
  });
}

/** A "%" with no number before it: a value poe2db left out of a line. */
const EMPTY_VALUE = /(^|[^\d)}\]])%/;

/**
 * A lineage gem's tooltip with the game's own description and the name of
 * the skill it brings (`gem`, game-source/tooltips.json's lineage, from
 * GemEffects' SupportText and its added skill's DisplayedName): poe2db leaves
 * Darktongue's Reproach's description out, and titles a skill of one stat
 * set by the set's label (Greatwolf's Bane's "Base" is "Bloodmoon Beam"). The
 * game's description is the first line after the properties and
 * requirements; the first skill title is the skill's (its name, or for a skill
 * of several stat sets its first set's label: Sevira's Devotion's "Nova", as
 * its listed copies show). A later title (Sevira's "Blood Ground", a second
 * stat set's) stays.
 * @param {Tooltip} sections
 * The tags line is the game's (`gem.tags`): "Support, Lineage, Attack, …" on
 * every listed copy (Greatwolf's Bane, Mórrigan's Insight and Lundara's
 * Gale; no other has a saved copy), where poe2db leaves "Support" out.
 * A support line with a value left out ("up to %", "between % and 20%") is
 * the game's line of the same words (`gem.values`, its support effect's
 * fixed stats through their gem descriptions): Arakaali's Lust's "up to 40%",
 * as all 10 of its listed copies (pass14/raw, December 2026), and Ixchel's
 * Torment's "between 0% and 20%" (no copy). A line it can't match stays.
 * @param {{ description?: string, skills: string[], tags?: string, values?: string[] } | undefined} gem
 * @param {Set<string>} changed
 * @param {Set<string>} unsure
 * @returns {Tooltip}
 */
export function lineageGem(sections, gem, changed, unsure) {
  if (!gem) return sections;
  let out = sections.map((s) => s.map((l) => [...l]));
  const firstTitle = out.findIndex((s) => s.some(([k]) => k === 't'));
  const own = firstTitle < 0 ? out.length : firstTitle;
  if (gem.description) {
    const at = out.slice(0, own).findIndex((s) => s.some(([k]) => k === 'd'));
    if (at >= 0) {
      const line = out[at].find(([k]) => k === 'd');
      if (line[1] !== gem.description) {
        line[1] = gem.description;
        changed.add('gem description');
      }
    } else {
      const head = out.slice(0, own).findLastIndex((s) => s.every(([k]) => k === 'p' || k === 'r'));
      out = [...out.slice(0, head + 1), [['d', gem.description]], ...out.slice(head + 1)];
      changed.add('gem description');
    }
  }
  // The tags line, the first property with no name: the game's (GemEffects' GemTags), "Support" first.
  if (gem.tags) {
    const tags = out[0]?.findIndex(([k, l]) => k === 'p' && !l.includes(': ') && !l.startsWith('{'));
    if (tags >= 0 && out[0][tags][1] !== gem.tags) {
      out[0][tags][1] = gem.tags;
      changed.add('gem tags');
    }
  }
  // A support line with a value left out: the game's line of the same words.
  const bare = (line) => line.replace(/\d+(?:\.\d+)?/g, '');
  for (const section of out.slice(0, own))
    for (const line of section) {
      if (line[0] !== 'e' || !EMPTY_VALUE.test(line[1])) continue;
      const game = (gem.values ?? []).filter((v) => bare(v) === bare(line[1]));
      if (game.length === 1) {
        line[1] = game[0];
        changed.add('gem value');
      } else unsure.add(`gem value ("${line[1]}" has a value left out, and the game's lines give ${game.length})`);
    }
  if (firstTitle >= 0 && gem.skills.length) {
    if (gem.skills.length > 1) unsure.add(`gem skills (the game's gem brings ${gem.skills.join(', ')})`);
    const t = out.flat().find(([k]) => k === 't');
    if (t[1] !== gem.skills[0]) {
      t[1] = gem.skills[0];
      changed.add('gem skill name');
    }
  }
  return out;
}

/**
 * A gem skill's range with 0 at one end, the one value it has: poe2db reads
 * the levels the game has no row for as 0 ("(10.1-0)", Sevira's Devotion's
 * Blood Ground, whose stat set has one row, 605 a minute: 10.1 a second).
 * Its only instance since December 2026: a correction (tooltip-corrections,
 * Sevira's Devotion) then puts in the range its listed copies show,
 * "(10.1-581.5)", which the game scales by a rule not found in its tables.
 * @param {string} line
 */
export const noLevels = (line) => line.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (range, a, b) => (Number(b) === 0 && Number(a) !== 0 ? a : Number(a) === 0 && Number(b) !== 0 ? b : range));

/** A flask's or charm's own mods that change its property lines, each its value and "increased" or "reduced" (`less`: "90% less Life Recovered"). */
const FLASK_MODS = {
  duration: /^(\S+)% (increased|reduced) Duration$/,
  amount: /^(\S+)% (increased|reduced) Amount Recovered$/,
  rate: /^(\S+)% (increased|reduced) Recovery rate$/,
  perUse: /^(\S+)% (increased|reduced) Charges per use$/,
  max: /^(\S+)% (increased|reduced) maximum Charges$/,
  Life: /^(\S+)% (less) Life Recovered$/,
  Mana: /^(\S+)% (less) Mana Recovered$/,
};
/** A flask's or charm's lines poe2db draws from its base alone: flaskProperties writes them again. */
const FLASK_LINE = /^(Recovers |Lasts |Consumes |Currently has )/;

/** Tenths of a second as the game shows them: whole seconds bare ("7"), else two places ("7.30"). */
export const flaskSeconds = (tenths) => (tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(2));

/**
 * A flask's or charm's property lines worked out as the game does from its
 * base (`flask`, game-source/tooltips.json's flasks: the Life and Mana it
 * recovers, its time in tenths of a second, its charges) and the item's own
 * mods, in the game's words (`words`: ClientStrings ItemDisplayFlask…Recovery…,
 * ItemDisplayChargesConsumptionOnUse…), where poe2db draws the base's alone
 * (Blood of the Warrior's "Recovers 710 Life over 5 Seconds"; its listed
 * copies, 90% less Life Recovered and 25 to 50% increased Duration, show 71
 * over 6.40 to 7.40). Every listed copy without quality fits (December 2026,
 * pass12 and pass13, 18 uniques):
 * - the time: tenths x (100 + increased Duration) / (100 + increased
 *   Recovery rate), to the nearest, a half up (72.5 is 7.30; 91.5 is 9.20);
 * - the amount: base x (100 + increased Amount Recovered)% x (100 - less)%,
 *   to the nearest, a half up (Uhtred's Chalice's 997.5 is 998);
 * - charges used and the most it holds: base x (100 + increased)%, rounded
 *   down (Olroth's Resolve's 23.6 is 23); "Requires no charge to use" uses 0;
 * - "No Mana Recovery" leaves no Recovers line (Cradle of Blood's 9 copies);
 * - a flask that applies its effect constantly recovers "every", not "over"
 *   (Lavianga's Spirits' 10 copies; ItemDisplayFlaskManaRecoveryPer…);
 * - "Currently has N Charges" goes: it is a copy's state, as its quality is
 *   (every listed copy shows 0, none dropped so), not the item's;
 * - a charm's buff lines (`flask.utility`: "Grants Immunity to Poison",
 *   "+25% to Fire Resistance") are a section of their own after the
 *   requirements, where the trade site puts them (utilityMods), before the
 *   "Used when" implicit. Every listed copy of our 12 charms carries them.
 * A value a mod changes is augmented. The same tooltip passes through
 * unchanged.
 * @param {Tooltip} sections
 * @param {{ life: number, mana: number, time: number, charges: [number, number], utility?: string[] } | undefined} flask
 * @param {any} words
 * @returns {{ sections: Tooltip, changed: string[] }}
 */
export function flaskProperties(sections, flask, words) {
  if (!flask || !words?.recovery || !words?.consumes) return { sections, changed: [] };
  const changed = [];
  const head = sections[0] ?? [];
  const mods = sections.slice(1).flat().filter(([k]) => k === 'e' || k === 'i').map(([, l]) => l);
  const ends = (re) => extremes(mods, [re]);
  /** The least and most of `f` over every end of each sum. */
  const span2 = (f, a, b) => {
    const all = a.flatMap((x) => b.map((y) => f(x, y)));
    return [Math.min(...all), Math.max(...all)];
  };
  const text = (pair, base, show = String) => [`${pair[0] === pair[1] ? show(pair[0]) : `(${show(pair[0])}-${show(pair[1])})`}`, pair[0] === base && pair[1] === base ? 'w' : 'a'];
  const time = span2((d, r) => Math.round((flask.time * (100 + d)) / (100 + r) + 1e-9), ends(FLASK_MODS.duration), ends(FLASK_MODS.rate));
  const [secs, secsColour] = text(time, flask.time, flaskSeconds);
  const oneSecond = time[0] === 10 && time[1] === 10 ? 0 : 1;
  const lines = [];
  const constant = mods.includes('This Flask cannot be Used but applies its Effect constantly');
  for (const what of ['Life', 'Mana']) {
    const base = what === 'Life' ? flask.life : flask.mana;
    if (!base || mods.includes(`No ${what} Recovery`)) continue;
    const amount = span2((inc, less) => Math.round((base * (100 + inc) * (100 - less)) / 10000 + 1e-9), ends(FLASK_MODS.amount), ends(FLASK_MODS[what]));
    const [n, c] = text(amount, base);
    lines.push(['p', words.recovery[what][constant ? 'every' : 'over'][oneSecond].replace('{0}', `{${c}|${n}}`).replace('{1}', `{${secsColour}|${secs}}`)]);
  }
  if (!flask.life && !flask.mana) {
    const lasts = words.seconds?.find(([one]) => one.startsWith('Lasts '));
    if (lasts) lines.push(['p', lasts[oneSecond].replace('{0}', `{${secsColour}|${secs}}`)]);
  }
  const [most, per] = flask.charges;
  const max = span2((inc) => Math.floor((most * (100 + inc)) / 100 + 1e-9), ends(FLASK_MODS.max), [0]);
  const used = mods.some((l) => /^Requires no charge to use(\n|$)/.test(l)) ? [0, 0] : span2((inc) => Math.floor((per * (100 + inc)) / 100 + 1e-9), ends(FLASK_MODS.perUse), [0]);
  const [m, mc] = text(max, most);
  const [u, uc] = text(used, per);
  lines.push(['p', words.consumes[max[0] === 1 && max[1] === 1 ? 0 : 1].replace('{0}', `{${uc}|${u}}`).replace('{1}', `{${mc}|${m}}`)]);
  const at = head.findIndex(([k, l]) => k === 'p' && FLASK_LINE.test(l));
  const rest = head.filter(([k, l]) => !(k === 'p' && FLASK_LINE.test(l)));
  const own = at < 0 ? [...lines, ...rest] : [...rest.slice(0, at), ...lines, ...rest.slice(at)];
  if (JSON.stringify(own) !== JSON.stringify(head)) changed.push('flask properties');
  let out = [own, ...sections.slice(1)];
  const utility = flask.utility ?? [];
  if (utility.length && !out.some((s) => s.length === utility.length && s.every(([k, l], i) => k === 'i' && l === utility[i]))) {
    const where = out.findIndex((s, i) => i > 0 && s.some(([k]) => k === 'i' || k === 'e'));
    out = [...out.slice(0, where < 0 ? out.length : where), utility.map((l) => ['i', l]), ...out.slice(where < 0 ? out.length : where)];
    changed.push('charm buff');
  }
  return { sections: out, changed };
}

/**
 * A lineage gem's skill lines as the game shows them (the listed copies of
 * Greatwolf's Bane, Mórrigan's Insight and Lundara's Gale):
 * - poe2db's two lines on its level, "Level: (1-20)" and "This Skill will copy
 *   the Level of the Gem it is Socketed in", are one, "Level: Copies parent gem
 *   level" (ClientStrings ItemDisplaySkillGemWillCopyParent; `words.copyParent`);
 * - a cooldown is "2.00s" (ItemDisplaySkillGemCooldownValue "{0}s";
 *   `words.cooldown`), not poe2db's "2.00 s", and one of several uses
 *   "1.00s (3 uses)" (…CooldownValueCount "{0}s ({1} uses)"), not poe2db's
 *   "1.00 s (3 Times)"; a cast time "1.00s" (…CastTimeValue), not "1.00 sec";
 * - a skill's property the game has no name for goes (`words.gemProperties`,
 *   ClientStrings' Level and ItemDisplaySkillGem… names): poe2db's
 *   "Projectile Speed: 7.5 metres per Second" is on none of Lundara's Gale's
 *   listed copies (one saved) and in none of the game's strings;
 * - Attack Damage is "(60-217)%", without poe2db's "of base" (Greatwolf's
 *   Bane's one listed copy; no game string found for poe2db's words).
 * @param {Tooltip} sections
 * @param {any} words
 * @returns {{ sections: Tooltip, changed: string[] }}
 */
export function gemSkillLines(sections, words) {
  if (!words?.copyParent || !words?.cooldown) return { sections, changed: [] };
  const changed = new Set();
  let inSkill = false;
  const out = sections.map((section) =>
    section.flatMap(([kind, line], i) => {
      if (kind === 't') inSkill = true;
      if (kind !== 'p') return [[kind, line]];
      if (inSkill && words.gemProperties && line.includes(': {') && !words.gemProperties.includes(propertyName(line))) {
        changed.add('gem property');
        return [];
      }
      if (/^Level: \{\w\|\(\d+-\d+\)\}$/.test(line) && section[i + 1]?.[1] === '{w|This Skill will copy the Level of the Gem it is Socketed in}') {
        changed.add('gem level');
        return [[kind, `Level: {w|${words.copyParent}}`]];
      }
      if (line === '{w|This Skill will copy the Level of the Gem it is Socketed in}' && section[i - 1]?.[1].startsWith('Level: ')) return [];
      const cool = /^(Cooldown Time: \{\w\|)(\d+(?:\.\d+)?) s\}$/.exec(line);
      if (cool) {
        changed.add('cooldown');
        return [[kind, `${cool[1]}${words.cooldown.replace('{0}', cool[2])}}`]];
      }
      const uses = /^(Cooldown Time: \{\w\|)(\d+(?:\.\d+)?) s \((\d+) Times\)\}$/.exec(line);
      if (uses && words.cooldownUses) {
        changed.add('cooldown');
        return [[kind, `${uses[1]}${words.cooldownUses.replace('{0}', uses[2]).replace('{1}', uses[3])}}`]];
      }
      const cast = /^(Cast Time: \{\w\|)(\d+(?:\.\d+)?) sec\}$/.exec(line);
      if (cast && words.castTime) {
        changed.add('cast time');
        return [[kind, `${cast[1]}${words.castTime.replace('{0}', cast[2])}}`]];
      }
      const attack = /^(Attack Damage: \{\w\|[^}]*%) of base\}$/.exec(line);
      if (attack) {
        changed.add('attack damage');
        return [[kind, `${attack[1]}}`]];
      }
      return [[kind, line]];
    }),
  );
  return { sections: out, changed: [...changed] };
}

/**
 * A tooltip in the game's own words where poe2db's drawing differs, from
 * what the game's files give (`game`, game-source/tooltips.json, written by
 * node scripts/game-files.mjs --tooltips):
 * - poe2db's trap-tool lines go (POE2DB_ONLY_PROPERTIES);
 * - "Requires: Level 1" alone goes: the game shows no requirement for an item
 *   of level 1 with no attributes (The Dark Defiler's listed copies show none);
 * - "Limited To" is the game's "Limited to";
 * - a unique tablet's implicit is its own (5 uses, or 1), not the plain
 *   tablet's (10), poe2db's;
 * - a value of 1 takes the game's wording for it (valueOneWording);
 * - the properties take in the mods poe2db leaves out (ownModProperties);
 * - a range poe2db writes high to low ("(10.1-0)") is low to high, as every
 *   one of the game's mods has it (lowToHigh);
 * - a range across 0 the game words apart at its two ends is both ends in
 *   plain words (acrossZero: "20% reduced to 10% increased");
 * - a range takes the game's wording for values other than 1 (rangeWording:
 *   "every (1-2) times");
 * - a unique belt's charm slots are the game's (charmSlots: "Has (1-2) Charm
 *   Slots", not poe2db's 1 to 3);
 * - a "(Hidden)" line goes: poe2db's note of a socket the game shows only as
 *   a socket (Eshtera's Path's "Has 1 Jewel Socket (Hidden)" is on none of
 *   its 8 listed copies, nor Atziri's Splendour's "Has 6 Augment Sockets
 *   (Hidden)" on its 6);
 * - a one-hand sword's "Grants Skill: Parry" goes (`base` in offHandParry):
 *   the game shows it only in the off hand;
 * - a spear's "Grants Skill: Spear Throw" goes where the item "Cannot use
 *   Projectile Attacks" (the stat local_cannot_be_thrown, UniqueCannotBeThrown1):
 *   none of Tyranny's Grip's 10 listed copies shows the skill, while every
 *   listed copy of the other spears does;
 * - a skill granted at no level goes where the item grants it at a level too:
 *   Earthbound's base gives Lightning Bolt, its own mod a level of it, and its
 *   10 listed copies show only "Level N Lightning Bolt";
 * - a granted skill is named as the game shows it (skillNames: "Compose
 *   Requiem", not its gem's "Requiem");
 * - a granted skill's level is the range a copy can have (grantedLevel:
 *   "Level (5-20) Malice");
 * - a damage property's values are whole (wholeDamage);
 * - a weapon that rolls only its least or most damage shows "1 or (80-120)"
 *   (onlyMinOrMax).
 * The same tooltip passes through unchanged. `changed` names what changed.
 * @param {Tooltip} sections
 * @param {{ limitedTo: string, tablets: string[], ownTablets?: Record<string, string>, valueOne: [string, string, number][], rangeWording?: [string, string, number][], charmSlots?: string, offHandParry?: string[], skillNames?: Record<string, string>, minOrMax?: string, granted?: { required: number[], levelled: string[], dropLevel: Record<string, number> }, weaponDamage?: Record<string, { physical?: string, added?: [string, number, number][] }> }} game
 * @param {(line: string) => string | null} [oneOf] valueOneWording(game.valueOne), made once for many tooltips
 * @param {(line: string) => string | null} [many] rangeWording(game.rangeWording), the same
 * @param {string} [base] the item's base type
 * @returns {{ sections: Tooltip, changed: string[], unsure: string[] }}
 */
export function gameTooltip(sections, game, oneOf = valueOneWording(game.valueOne), many = rangeWording(game.rangeWording ?? []), base, name) {
  const changed = new Set();
  const unsure = new Set();
  const words = game.words;
  const variable = sections.flat().some(([kind, line]) => kind === 'e' && RING_RADIUS.test(line));
  sections = lineageGem(sections, name && game.lineage?.[name], changed, unsure);
  sections = costAndReservation(sections, words?.costAndReservation, changed, unsure);
  // A lineage gem's Level where the game's is not poe2db's (gemLevels: its
  // support effect's own; Ahn's Citadel's 1, so none shown; Zarokh's Revolt's
  // 65, where poe2db shows none: put in before its support requirements, where
  // every other lineage gem has it).
  const gemLevel = name ? game.gemLevels?.[name] : undefined;
  if (gemLevel !== undefined && gemLevel >= LEAST_LEVEL_SHOWN && sections.length && !sections.flat().some(([kind]) => kind === 'r')) {
    const head = sections[0];
    const at = head.findIndex(([kind, line]) => kind === 'p' && line.startsWith('Support Requirements: '));
    const level = /** @type {[string, string]} */ (['r', `{w|Level ${gemLevel}}`]);
    sections = [at < 0 ? [...head, level] : [...head.slice(0, at), level, ...head.slice(at)], ...sections.slice(1)];
    changed.add('gem level');
  }
  let inSkill = false;
  const tablets = new Map(game.tablets.map((t) => [t.split('\n')[0], t]));
  const LIMITED = 'Limited To: ';
  const reworded = (text) => {
    const whole = oneOf(text);
    if (whole) return whole;
    if (!text.includes('\n')) return null;
    const parts = text.split('\n').map((part) => oneOf(part) ?? part);
    return parts.join('\n') === text ? null : parts.join('\n');
  };
  const granted = sections.flat().flatMap(([kind, line]) => (kind === 'i' ? [line] : []));
  const unthrown = sections.flat().some(([kind, line]) => kind === 'e' && withoutTags(line) === UNTHROWN);
  const lines = sections
    .map((section) =>
      section.flatMap(([kind, raw]) => {
        if (kind === 't') inSkill = true;
        let line = withoutTags(raw);
        if (line !== raw) changed.add('tags');
        const level = kind === 'r' && gemLevel !== undefined ? /^\{(\w)\|Level (\d+)\}/.exec(line) : null;
        if (level && Number(level[2]) !== gemLevel) {
          line = line.replace(level[0], `{${level[1]}|Level ${gemLevel}}`);
          changed.add('gem level');
        }
        if (kind === 'p' && POE2DB_ONLY_PROPERTIES.has(propertyName(line))) {
          changed.add('trap tool lines');
          return [];
        }
        if (kind === 'r' && requirements(line) === '') {
          changed.add('low level');
          return [];
        }
        if (kind === 'r' && requirements(line) !== line) {
          changed.add('requirements');
          return [[kind, requirements(line)]];
        }
        if (kind === 'p' && line.startsWith(LIMITED)) {
          changed.add(game.limitedTo);
          return [[kind, `${game.limitedTo}: ${line.slice(LIMITED.length)}`]];
        }
        if (kind === 'p') {
          const own = propertyWords(line, words, variable);
          if (own !== line) changed.add('property words');
          return [[kind, own]];
        }
        if (kind !== 'e' && kind !== 'i') return [[kind, line]];
        if (/ \(Hidden\)$/.test(line)) {
          changed.add('hidden lines');
          return [];
        }
        if (kind === 'i' && line === 'Grants Skill: Parry' && base && game.offHandParry?.includes(base)) {
          changed.add('off-hand Parry');
          return [];
        }
        if (kind === 'i' && line === 'Grants Skill: Spear Throw' && unthrown) {
          changed.add('cannot be thrown');
          return [];
        }
        if (kind === 'i' && /^Grants Skill: (?!Level (\d+|\(\d+-\d+\)) )/.test(line) && granted.some((l) => l !== line && l.replace(/^Grants Skill: Level (\d+|\(\d+-\d+\)) /, 'Grants Skill: ') === line)) {
          changed.add('skill granted twice');
          return [];
        }
        let text = line;
        const skill = /^Grants Skill: (Level \d+ )?(.+)$/.exec(text);
        if (skill && game.skillNames?.[skill[2]]) {
          text = `Grants Skill: ${skill[1] ?? ''}${game.skillNames[skill[2]]}`;
          changed.add('skill name');
        }
        const skillLevel = kind === 'i' ? grantedLevel(text, base, game.granted) : null;
        if (skillLevel && skillLevel !== text) {
          text = skillLevel;
          changed.add('granted skill level');
        }
        const tablet = kind === 'i' && /\n\d+ uses? remaining$/.test(text) ? (game.ownTablets?.[name] ?? tablets.get(text.split('\n')[0])) : undefined;
        if (tablet && tablet !== text) {
          text = tablet;
          changed.add('tablet uses');
        }
        if (kind === 'i' && /\n\d+ uses? remaining$/.test(text) && !tablet) unsure.add(`tablet uses (the game has no unique implicit "${text.split('\n')[0]}")`);
        const one = reworded(text);
        if (one) {
          text = one;
          changed.add('value 1');
        }
        const plural = many(text);
        if (plural) {
          text = plural;
          changed.add('range wording');
        }
        if (kind === 'i' && game.charmSlots && /^Has (\(\d+-\d+\)|\d+) Charm Slots?$/.test(text) && text !== game.charmSlots) {
          text = game.charmSlots;
          changed.add('belt charm slots');
        }
        if (inSkill && kind === 'e' && noLevels(text) !== text) {
          text = noLevels(text);
          changed.add('one level');
        }
        if (lowToHigh(text) !== text) {
          text = lowToHigh(text);
          changed.add('range order');
        }
        const ends = acrossZero(text, game.crossing ?? []);
        if (ends) {
          text = ends;
          changed.add('range across 0');
        } else if (ends === false) unsure.add(`range across 0 with no game mod to word its ends ("${text}")`);
        return [[kind, text]];
      }),
    )
    .filter((section) => section.length);
  const own = ownModProperties(lines, game.alternatives ?? [], (base && game.weaponDamage?.[base]?.added) || [], { defences: base ? game.defences?.[base] : undefined, attackTime: base ? game.attackTime?.[base] : undefined });
  const whole = own.sections.map((section) => section.map(([kind, text]) => [kind, kind === 'p' ? inTwoPlaces(wholeDamage(text)) : text]));
  if (JSON.stringify(whole) !== JSON.stringify(own.sections)) changed.add('whole damage, two places');
  const either = onlyMinOrMax(whole, game.minOrMax);
  if (either !== whole && JSON.stringify(either) !== JSON.stringify(whole)) changed.add('least or most damage');
  const flask = flaskProperties(either, base ? game.flasks?.[base] : undefined, words);
  const gem = gemSkillLines(flask.sections, words);
  return { sections: gem.sections, changed: [...changed, ...own.changed, ...flask.changed, ...gem.changed], unsure: [...unsure, ...own.unsure] };
}

/**
 * Item levels up to which every listed copy's granted skill is at the gem
 * table's level for its item level (ItemExperiencePerLevel): all copies at 63
 * or less. From 64 up copies run up to two levels under it and one or two over
 * (item level 66 and 67: Level 14 where the table gives 16; 83: Level 20 where
 * it gives 18), and Foil copies of uniques whose bases drop higher are listed at
 * item level 65 (Cospri's Will, Fury of the King, The Last Lament: drop levels
 * 73, 72, 75; each Level 14). So the least is never over the table's level at
 * 63, which is 14.
 */
const EXACT_UP_TO = 63;

/**
 * A granted skill's level as the range a copy can have, "Level (5-20) Malice":
 * each copy has its own item level, and its skill's level comes with it.
 * - Which skills: those a unique's own mod or its base grants, levelling as
 *   gems do (`granted.levelled`, game-source/tooltips.json), and one no table
 *   links (game-files' UNLINKED_GRANTS: Shattered Moon's Arohongui's
 *   Bloodmoon, whose 10 copies show its Bloodmoon Crystals' Level). Parry, Raise
 *   Shield, Spear Throw and Pinnacle of Power show no level on listed copies,
 *   and aren't among them.
 * - The least: the gem table's level at the base's drop level
 *   (`granted.dropLevel`), at most the table's level at EXACT_UP_TO. Of 1728
 *   saved unique copies, none is under its base's drop level but Loreweave's
 *   (made from rings, not dropped) and a mutated Viper's Pledge at item level 1.
 * - The most: the table's last level, 20 (1854 listings at 20 for 30 of our
 *   skills).
 * Checked on the trade site (December 2026, C:\tmp\refresh-1-0\pass11): no
 * listing of any of our uniques has a granted skill under its least, but three
 * Foil copies (within it once capped at 14) and that mutated Viper's Pledge
 * (Level 1); none has one over 20.
 * Null for a line that isn't such a skill, or an item whose base has no drop
 * level read.
 * @param {string} line
 * @param {string} [base]
 * @param {{ required: number[], levelled: string[], dropLevel: Record<string, number> }} [granted]
 */
export function grantedLevel(line, base, granted) {
  const hit = /^Grants Skill: (?:Level (?:\d+|\(\d+-\d+\)) )?(.+)$/.exec(line);
  const drop = base === undefined ? undefined : granted?.dropLevel[base];
  if (!hit || !granted?.levelled.includes(hit[1]) || drop === undefined) return null;
  const at = (level) => granted.required.filter((r) => r <= level).length;
  const [lo, hi] = [at(Math.min(drop, EXACT_UP_TO)), granted.required.length];
  return `Grants Skill: Level ${lo === hi ? lo : `(${lo}-${hi})`} ${hit[1]}`;
}

/** A mod line's words, as game-files and modOrder find its description by them: each value and range "#", lower case. */
export const orderKey = (line) =>
  line
    .replace(/\n/g, ' ')
    .replace(/\{[a-z]\|([^}]*)\}/g, '$1')
    .replace(/[+-]?\((-?[\d.]+)-(-?[\d.]+)\)/g, '#')
    .replace(/\{\d*(:[^}]*)?\}/g, '#')
    .replace(/[+-]?(\d+(\.\d+)?|#)/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * A unique's mod lines in the order the game shows them: by their
 * descriptions' order in stat_descriptions (`order`, game-source/tooltips.json's
 * modOrder), where poe2db has its own (16 uniques' listed copies all show
 * another, Earthbound's "increased Cast Speed" before "increased chance to
 * Shock"). Where several descriptions have a line's words, the one with a
 * unique mod of its numbers (a local and a global "% reduced Spirit": Palm of
 * the Dreamer's is the local one), then a local one on a weapon or for a
 * property the item shows ("% increased Armour" on armour), else a global one;
 * where that still leaves two, the later: the copies of three of the four
 * uniques with such a line show that (Horns of Brynden's "Every Rage also
 * grants 1% increased Armour", Spinehail's "increased Reservation Efficiency
 * of Minion Skills", Pillar of the Caged God's "increased Attack Speed per 10
 * Dexterity"; 10, 10 and 30 copies), Arvil's Wheel's 10 the earlier (a
 * correction). A line with no description there (a plain-words roll, a tablet's or a map's
 * line, "20% reduced to 10% increased") keeps its place; the others are sorted
 * among the places they had. Checked on every saved listed copy (all folders,
 * 208 uniques): every one agrees, with Arvil's Wheel's correction and
 * Unforeseen Consequences', whose two tablet lines (tablet_stat_descriptions,
 * not sorted here) take their copies' order from it. fetch-data applies it (MOD_ORDER, on since the
 * thirteenth pass, December 2026).
 * The implicit lines are sorted the same way, apart from the explicit ones
 * (Goregirdle's, Molten Tenet's and Solerai's Radiance's 10 copies each show
 * Plate Belt's "+N to Armour" before "Has N Charm Slots", every other belt's
 * the charm slots first; Redemption's 10 its grenade cooldown before "Cannot
 * load or fire Ammunition"); a line poe2db joins of two of the game's
 * descriptions, the whole of which is none, is two lines (Windripper's
 * "+20% to Maximum Quality" and "50% reduced Projectile Range", one base
 * implicit of two stats, apart on all 5 of its copies).
 * A lineage gem's support lines take its own order (`beforeSkill`: only the
 * sections before its first skill; game-source/tooltips.json's gemOrder).
 * @param {Tooltip} sections
 * @param {Record<string, number | [number, number, [number, number][]][]>} [order]
 * @param {boolean} [beforeSkill]
 * @returns {Tooltip}
 */
export function modOrder(sections, order, beforeSkill = false) {
  if (!order) return sections;
  const firstSkill = beforeSkill ? sections.findIndex((section) => section.some(([kind]) => kind === 't')) : -1;
  const sortable = (s) => !beforeSkill || firstSkill < 0 || s < firstSkill;
  const known = (line) => order[orderKey(line)] !== undefined;
  sections = sections.map((section, s) =>
    !sortable(s) || section[0]?.[0] === 't'
      ? section
      : section.flatMap(([kind, line]) => ((kind === 'e' || kind === 'i') && line.includes('\n') && !known(line) && line.split('\n').every(known) ? line.split('\n').map((part) => [kind, part]) : [[kind, line]])),
  );
  const props = (sections[0] ?? []).filter(([kind, line]) => kind === 'p' && line.includes(': ')).map(([, line]) => propertyName(line).toLowerCase());
  const weapon = props.includes('attacks per second');
  const place = (line) => {
    const key = orderKey(line);
    const found = order[key];
    if (found === undefined) return null;
    if (typeof found === 'number') return found;
    let c = found;
    const values = [...line.matchAll(/\((-?[\d.]+)-(-?[\d.]+)\)|(-?\d+(?:\.\d+)?)/g)].map((m) => (m[3] !== undefined ? [Math.abs(+m[3]), Math.abs(+m[3])] : [Math.abs(+m[1]), Math.abs(+m[2])].sort((a, b) => a - b)));
    const fits = c.filter(([, , ranges]) => values.length && values.every(([lo, hi]) => ranges.some(([a, b]) => Math.min(Math.abs(a), Math.abs(b)) === lo && Math.max(Math.abs(a), Math.abs(b)) === hi)));
    if (fits.length) c = fits;
    const local = weapon || props.some((p) => key.includes(p)) ? 1 : 0;
    if (c.length > 1 && c.some(([, l]) => l === local)) c = c.filter(([, l]) => l === local);
    return Math.max(...c.map(([at]) => at));
  };
  return sections.map((section, s) => {
    const out = [...section];
    if (!sortable(s)) return out;
    for (const kind of ['e', 'i']) {
      const lines = section.map((l, i) => ({ l, i, at: section[0][0] === 't' || l[0] !== kind ? null : place(l[1]) })).filter((x) => x.at !== null);
      const sorted = [...lines].sort((a, b) => a.at - b.at || a.i - b.i);
      lines.forEach(({ i }, j) => (out[i] = sorted[j].l));
    }
    return out;
  });
}

/** HTML's entities in poe2db's text, as text (fetch-data decodes names with it too). */
export const decode = (s) =>
  s
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');

/**
 * The colours a value is shown in, by its class on poe2db, as one letter:
 * the game's white, its augmented blue (a value the item's mods raise), and
 * each damage type's own.
 */
const COLOURS = {
  colourDefault: 'w',
  colourAugmented: 'a',
  colourPhysicalDamage: 'p',
  colourFireDamage: 'f',
  colourColdDamage: 'c',
  colourLightningDamage: 'l',
  colourChaosDamage: 'h',
};
const unknownColours = new Set();

/**
 * A line's text. A coloured value is wrapped as {x|value}, x its colour's
 * letter (COLOURS); the ranges' dash becomes a hyphen, as the game writes
 * them.
 */
function lineText(html, where) {
  const plain = decode(html.replace(/<[^>]+>/g, ''));
  if (/[{}]/.test(plain)) throw new Error(`${where}: a line already holds a brace: ${plain}`);
  const marked = html
    .replace(/<span class="ndash">[^<]*<\/span>/g, '-')
    .replace(/<span class=['"](colour\w+)['"]>([^<]*)<\/span>/g, (all, cls, v) => {
      const c = COLOURS[cls];
      if (!c) unknownColours.add(cls);
      return c ? `\u0001${c}|${v}\u0002` : v;
    })
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<[^>]+>/g, '');
  // The game's text quoted as it is, its long dashes kept (CLAUDE.md).
  return decode(marked)
    .replace(/\u0001/g, '{')
    .replace(/\u0002/g, '}')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** The tooltip's lines, in sections as its separators part them. */
function parse(html, where) {
  const start = html.indexOf('<div class="content">');
  const end = html.indexOf('<div class="itemboximage">');
  if (start < 0) throw new Error(`${where}: no tooltip content`);
  const content = html.slice(start, end > start ? end : undefined);
  const sections = [[]];
  const unknown = [];
  // Each line is a div with no div inside (those are the boxes around them).
  for (const [, cls, inner] of content.matchAll(/<div class="([\w -]+)">((?:(?!<div)[\s\S])*?)<\/div>/g)) {
    if (cls === 'separator') {
      if (sections.at(-1).length) sections.push([]);
      continue;
    }
    const kind = KINDS[cls];
    if (!kind) {
      // The help line every gem has ("Place into a Skill's Support Gem socket…").
      if (!cls.includes('fst-italic')) unknown.push(cls);
      continue;
    }
    // The game's own stat ids, for stats it has no words for: the game doesn't show them
    // (a gem's own page folds them away, "secondary collapse"). One can share a line
    // with the mod's text (Fury of the King's), or with another id (Voltaxic Rift's).
    const text = lineText(inner.replace(/<span class="secondary(?: collapse)?">[^<]*<\/span>/g, ''), where);
    if (!text) continue;
    // A gem's tabs: its own (titled "Support", as it says above) and each skill it brings.
    if (kind === 't') {
      if (sections.at(-1).length) sections.push([]);
      if (text !== 'Support') sections.at(-1).push(['t', text]);
      continue;
    }
    // A requirements line says "Requires:" once; the rest is its values.
    if (kind === 'r') {
      const m = /^(.*?):\s*(.*)$/.exec(text);
      if (!m) throw new Error(`${where}: requirements without a colon: ${text}`);
      sections.at(-1).push(m[1] === 'Requires' ? ['r', m[2]] : ['p', `${m[1]}: ${m[2]}`]);
      continue;
    }
    sections.at(-1).push([kind, text]);
  }
  if (!sections.at(-1).length) sections.pop();
  return { sections, unknown };
}

/**
 * The boxes of one kind on a poe2db page (`kind`: UniquePopup, GemPopup,
 * NormalPopup), each the markup after its opening tag's class, which may
 * have any attributes around it. Until late December 2026 every box opened
 * with its class; then a unique's on its own page took `realm` first,
 * `<div realm="poe2" class="newItemPopup UniquePopup  item-popup--poe2 ">`
 * (its hover, a gem's page and a base's still open with the class).
 */
const popups = (html, kind) => html.split(new RegExp(`<div\\b[^>]*?\\sclass="(?:[^"]*\\s)?newItemPopup\\s+${kind}\\b`)).slice(1);

/**
 * The item boxes on an item's own page: one for each version of it poe2db
 * knows (another base it drops as, a version a league changed), each its
 * base, its art (the path below Art/2DItems/) and its html, to parse() on
 * its own. Grand Spectrum comes as a Ruby, an Emerald and a Sapphire, each
 * drawn in its own colour; the list pages show only the first.
 */
export function pageBoxes(html) {
  return popups(html, 'UniquePopup')
    .map((box) => ({
      name: decode(/<div class="itemName">\s*<span class="lc">([^<]*)/.exec(box)?.[1] ?? '').trim(),
      base: decode(/<div class="itemName typeLine">\s*<span class="lc">([^<]*)/.exec(box)?.[1] ?? '').trim(),
      art: /<div class="itemboximage">\s*<img[^>]*src="https:\/\/cdn\.poe2db\.tw\/image\/Art\/2DItems\/([^"]+)"/.exec(box)?.[1] ?? null,
      html: box,
    }));
}

/**
 * An id that names a picture's file: a hash, so its URL doesn't give the
 * item away. An item's is its name's (fetch-data), a variant's its art's path.
 */
export const hashId = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

export async function fetchRetry(url, tries = 6) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'poe2-trivia data fetcher', referer: 'https://poe2db.tw/' } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return res;
    } catch (err) {
      if (i >= tries - 1) throw new Error(`${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
}

/**
 * The hover poe2db links for a tooltip it has nothing in: the hovers are
 * named by their content's SHA-256, and this is the empty string's. 26
 * uniques' list links pointed at it in October 2026, all of them still on
 * the list and their own pages.
 */
export const EMPTY_HOVER = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
export const isEmptyHover = (url) => url.endsWith(`/${EMPTY_HOVER}`);

/**
 * The links on a list page, by item name: its tooltip (the first link with
 * one that isn't empty) and its own page (the first link's). A hover not on
 * poe2db's cdn (by December 2026 most lineage gems' were `?s=…`, a query
 * the page's script answers) gives no tooltip here, only the page.
 */
export function listLinks(html, hovers = new Map(), pages = new Map()) {
  // As in fetch-data: "Cultivated Uniques" repeats items with mutated mods.
  const cut = html.indexOf('<div id="CultivatedUniques"');
  if (cut > 0) html = html.slice(0, cut);
  const link = /<a class="(?:UniqueItem|gem_\w+|gemitem)" data-hover="([^"]+)"[^>]*>(?:<span class="uniqueName">([^<]+)<\/span>|([^<]+)<\/a>)/g;
  for (const m of html.matchAll(link)) {
    const [, url, unique, gem] = m;
    const name = decode(unique ?? gem).trim();
    const slug = /href="\/us\/([^"]+)"/.exec(m[0])?.[1];
    if (slug && !pages.has(name)) pages.set(name, `https://poe2db.tw/us/${slug}`);
    if (!hovers.has(name) && url.startsWith('https://cdn.poe2db.tw/') && !isEmptyHover(url)) hovers.set(name, url);
  }
  return { hovers, pages };
}

/** The gem boxes on a lineage gem's own page, each its name and markup (its hover's, as pageBoxes' for a unique). */
export function gemBoxes(html) {
  return popups(html, 'GemPopup')
    .map((box) => ({ name: decode(/<div class="itemName">\s*<span class="lc">([^<]*)/.exec(box)?.[1] ?? '').trim(), html: box }));
}

/**
 * A tooltip's sections, as the game shows them, or null when the html has
 * none: no content, or content that comes to no line at all. `unknown`
 * collects the lines of a kind it leaves out.
 */
export function tooltipOf(html, it, unknown = new Set()) {
  if (!html?.includes('<div class="content">')) return null;
  const { sections, unknown: odd } = parse(html, it.name);
  for (const c of odd) unknown.add(`${c} (${it.name})`);
  // A unique's first line is poe2db's own grouping of its base ("Ezomyte Helmets"), not the game's.
  const first = sections[0]?.[0];
  if (it.kind === 'unique' && first?.[0] === 'p' && !first[1].includes(':')) sections[0].shift();
  if (!sections[0]?.length) sections.shift();
  return sections.some((s) => s.length) ? sections : null;
}

/**
 * The box on a unique's own page that is the item itself, not one of its
 * variants: the one with its art (`ownArt`, the path below Art/2DItems/),
 * else the first. `boxes` are pageBoxes' for its name, with art.
 */
export const ownBox = (boxes, ownArt) => boxes.find((b) => b.art === ownArt) ?? boxes[0];

/** A base type's page on poe2db: its name, apostrophes left out, spaces as underscores. */
export const basePage = (base) => `https://poe2db.tw/us/${base.replace(/'/g, '').replace(/ /g, '_')}`;

/**
 * A base type's properties as its page's first box shows them, with no
 * quality (Armour, Physical Damage...), each value as text by its name, or
 * null when the page has no such box.
 */
export function baseProperties(html) {
  const box = html && popups(html, 'NormalPopup')[0];
  const t = box && tooltipOf(box, { kind: 'unique', name: 'base' });
  if (!t) return null;
  const props = t[0].filter(([kind, line]) => kind === 'p' && line.includes(': '));
  return new Map(props.map(([, line]) => [line.slice(0, line.indexOf(': ')), line.slice(line.indexOf(': ') + 2).replace(/\{\w\||\}/g, '')]));
}

/** A unique's quality line, as poe2db draws every unique since December 2026 (the game's drop has none). */
const QUALITY = /^Quality: \{a\|\+(\d+)%\}$/;

/** A weapon's own attack speed mod. */
const ATTACK_SPEED = /^(\S+)% (increased|reduced) Attack Speed$/i;

/** Each defence property's place in a base's defences (game-source/tooltips.json's `defences`). */
const DEFENCE_AT = { Armour: 0, 'Evasion Rating': 1, 'Energy Shield': 2, 'Runic Ward': 3 };

/** The local mods each value quality raises is made of: a flat one, then an increased one (the hybrids count for each of theirs). */
const RAISED = {
  Armour: [/^\+(\S+) to Armour$/, /^(\S+)% (increased|reduced) (?:Armour|Armour and Evasion|Armour and Energy Shield|Armour, Evasion and Energy Shield)$/],
  'Evasion Rating': [/^\+(\S+) to Evasion Rating$/, /^(\S+)% (increased|reduced) (?:Evasion Rating|Armour and Evasion|Evasion and Energy Shield|Armour, Evasion and Energy Shield)$/],
  'Energy Shield': [/^\+(\S+) to maximum Energy Shield$/, /^(\S+)% (increased|reduced) (?:Energy Shield|Armour and Energy Shield|Evasion and Energy Shield|Armour, Evasion and Energy Shield)$/],
  'Physical Damage': [/^Adds (\S+) to (\S+) Physical Damage$/, /^(\S+)% (increased|reduced) Physical Damage$/],
  // poe2db's name for it, and the game's since 1.0 (ClientStrings ItemDisplayArmourWard).
  Ward: [/^\+(\S+) to maximum Runic Ward$/, /^(\S+)% (increased|reduced) Runic Ward$/],
  'Runic Ward': [/^\+(\S+) to maximum Runic Ward$/, /^(\S+)% (increased|reduced) Runic Ward$/],
};

/** A mod's value, "(10-20)" or "15", as its least and most. */
function span(text) {
  const m = /^\((-?[\d.]+)-(-?[\d.]+)\)$|^(-?[\d.]+)$/.exec(text);
  if (!m) return null;
  return m[3] !== undefined ? [Number(m[3]), Number(m[3])] : [Number(m[1]), Number(m[2])];
}

/**
 * A unique's tooltip as the game shows the item it drops as, with no
 * quality, from poe2db's, which since December 2026 draws every unique at
 * 20% quality: its "Quality: +20%" line, and the values its mods raise
 * (blue, augmented: Armour, Evasion Rating, Energy Shield, Physical Damage)
 * raised by the quality too. Each such value is worked out again from the
 * base type's own (`base`, baseProperties; null if unknown) and the item's
 * local mods (one line each: a mod of several lines, "Alternating every 5
 * seconds:" and its own, doesn't count), as poe2db works it out (measured on
 * 1.0's 349, all alike): the base and the flat mods, times the quality's
 * share more, times the increased mods, a defence's range rounded down, a
 * damage rounded, a single defence not rounded. Only a value whose working
 * gives back the one poe2db shows is taken back to no quality, the same way
 * without the quality's share; any other is named in `unsure` (by its
 * property) and set to the shown one over the quality, rounded. Returns the
 * tooltip (the same one when it has no quality line) and `unsure`.
 */
export function withoutQuality(sections, base, physical) {
  const head = sections[0] ?? [];
  const q = head.map(([kind, line]) => kind === 'p' && QUALITY.exec(line)).find(Boolean);
  if (!q) return { sections, unsure: [] };
  const more = (100 + Number(q[1])) / 100;
  const mods = sections.slice(1).flat().filter(([kind]) => kind === 'e' || kind === 'i').map(([, line]) => line);
  const unsure = [];
  /** The sums of the local mods' least and most matching `re`, `group` their value's group (1, or 2 for the high end of "Adds x to y"). */
  const sum = (re, group = 1) => {
    const total = [0, 0];
    for (const m of mods) {
      const hit = re.exec(m);
      const v = hit && span(hit[group]);
      if (!v) continue;
      const sign = hit[2] === 'reduced' ? -1 : 1;
      total[0] += sign * v[0];
      total[1] += sign * v[1];
    }
    return total;
  };
  // A value from its base's `b`, the flat mods' `flat` and the increased ones' `inc`, with the quality (`by` = more) or without (1), rounded by `round`.
  const value = (b, flat, inc, by, round) => round((b + flat) * by * ((100 + inc) / 100));
  const asIs = (v) => Number(v.toFixed(2));
  const line = ([kind, text]) => {
    if (kind !== 'p') return [kind, text];
    const name = text.slice(0, text.indexOf(': '));
    const m = /^\{a\|(.*)\}$/.exec(text.slice(name.length + 2));
    const rule = RAISED[name];
    if (!m || !rule) return [kind, text];
    const shown = m[1];
    const own = base?.get(name);
    // Both ends of each range, as a function of the quality's share: [[least, most], ...] for each range shown.
    let ends = null;
    let round = Math.floor;
    if (name === 'Physical Damage') {
      // "(lo-lo) to (hi-hi)": each end of the base's "lo-hi" with its own end of the added damage.
      const b = own ? own.split('-').map(Number) : null;
      // Without quality, the game's own base where poe2db's differs (`physical`: a base with a hidden share of another type, its ends rounded down).
      const g = physical ? physical.split('-').map(Number) : b;
      if (/^\S+ to \S+$/.test(shown) && b?.length === 2) {
        const inc = sum(rule[1]);
        round = Math.round;
        ends = (by) =>
          [0, 1].map((side) => {
            const add = sum(rule[0], side + 1);
            const from = by === 1 ? g : b;
            return [value(from[side], add[0], inc[0], by, round), value(from[side], add[1], inc[1], by, round)];
          });
      }
    } else {
      // A defence the base hasn't comes from its mods alone.
      const b = own === undefined ? (base ? 0 : null) : Number(own);
      if (b !== null) {
        const [flat, inc] = [sum(rule[0]), sum(rule[1])];
        if (!shown.startsWith('(')) round = asIs;
        ends = (by) => [[value(b, flat[0], inc[0], by, round), value(b, flat[1], inc[1], by, round)]];
      }
    }
    const say = (ranges) => (name === 'Physical Damage' ? ranges.map(([lo, hi]) => `(${lo}-${hi})`).join(' to ') : shown.startsWith('(') ? `(${ranges[0][0]}-${ranges[0][1]})` : `${ranges[0][0]}`);
    let back = ends && say(ends(more)) === shown ? say(ends(1)) : null;
    if (back === null) {
      unsure.push(name);
      back = shown.replace(/[\d.]+/g, (n) => String(Math.round(Number(n) / more)));
    }
    return [kind, `${name}: {a|${back}}`];
  };
  const first = head.filter(([kind, text]) => !(kind === 'p' && QUALITY.test(text))).map(line);
  return { sections: first.length ? [first, ...sections.slice(1)] : sections.slice(1), unsure };
}

/**
 * Every item's tooltip, and each variant's, by id. Each comes from the
 * first source that has one: its box on its own page, then its hover on the
 * list page, then the tooltip committed before. Nothing is written.
 * - `ownBoxes`: each unique's own box html by id, as fetch-data has read
 *   them; without them its page is fetched.
 * - `variantBoxes`: each variant's box html by the variant's id, likewise.
 * - `committed`: the tooltips in itemStats.json, by id.
 * - `fetchText`: a URL's body (the network, unless a test stands in).
 * Returns the tooltips and where they didn't come from a hover: `fromPage`
 * (with `differ`, those unlike the committed one), `kept` (the committed
 * one) and `missing` (none at all, by id: a variant's id when it's the
 * variant's); `apart`, the items whose hover and page box both came to
 * a tooltip, unlike each other; and `atQuality`, the uniques poe2db drew
 * at 20% quality, taken back to none (withoutQuality, from their base
 * type's page), with `unsure`, those whose values couldn't be worked out.
 */
export async function collectStats(items, { ownBoxes = null, variantBoxes = null, committed = {}, fetchText = null, log = console.log, weaponDamage = {} } = {}) {
  const get = fetchText ?? (async (url) => (await fetchRetry(url)).text());
  const hovers = new Map();
  const pages = new Map();
  for (const page of PAGES) {
    log(`Fetching ${page}`);
    listLinks(await get(page), hovers, pages);
  }

  const out = {};
  const unknown = new Set();
  const fromPage = [];
  const differ = [];
  const kept = [];
  const missing = [];
  const apart = [];
  const atQuality = new Set();
  const unsure = new Set();
  // Each base type's properties, from its page, once (null when it has none).
  const bases = new Map();
  const baseOf = (name) => {
    if (!bases.has(name)) bases.set(name, get(basePage(name)).then(baseProperties, () => null));
    return bases.get(name);
  };
  // A unique's tooltip as it drops, with no quality: poe2db draws it at 20% (withoutQuality).
  // What was taken back is said only of the tooltip kept (`taken`): a stale hover's old base can't be.
  const backFrom = new WeakMap();
  const noQuality = async (t, it, baseName) => {
    if (it.kind !== 'unique' || !t?.[0]?.some(([kind, line]) => kind === 'p' && QUALITY.test(line))) return t;
    const raised = t[0].some(([kind, line]) => kind === 'p' && RAISED[line.slice(0, line.indexOf(': '))] && line.includes('{a|'));
    const r = withoutQuality(t, raised && baseName ? await baseOf(baseName) : null, weaponDamage[baseName]?.physical);
    backFrom.set(r.sections, r.unsure);
    return r.sections;
  };
  const taken = (t, label) => {
    const left = t && backFrom.get(t);
    if (!left) return;
    atQuality.add(label);
    if (left.length) unsure.add(`${label} (${left.join(', ')})`);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const queue = [...items];
  let done = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let it; (it = queue.shift()); ) {
        // Its own page's boxes, once, when they are needed and weren't handed over.
        let boxes;
        const pageBoxesOf = async () => {
          const page = pages.get(it.name);
          // (Not a box drawn with its base's picture, as fetch-data leaves those out.)
          boxes ??= page ? pageBoxes(await get(page)).filter((b) => b.name === it.name && b.art && !b.art.includes('/Basetypes/')) : [];
          return boxes;
        };
        const variantIds = new Set((it.variants ?? []).map((v) => v.id));
        const hover = hovers.get(it.name);
        const fromHover = hover ? await noQuality(tooltipOf(await get(hover), it, unknown), it, it.base) : null;
        // Its box on its own page: a unique's as fetch-data read it (else from
        // its page), a gem's the one with its name on its page.
        const gemPage = it.kind === 'gem' && pages.get(it.name);
        const pageHtml = async () =>
          it.kind === 'unique'
            ? ownBoxes
              ? ownBoxes.get(it.id)
              : (await pageBoxesOf()).find((b) => !variantIds.has(hashId(b.art)))?.html
            : gemPage
              ? gemBoxes(await get(gemPage)).find((b) => b.name === it.name)?.html
              : null;
        // The page comes first: with 1.0 (December 2026) the list's hovers
        // still held what the patch had changed, which the pages had (GGG's
        // notes agree): gems' old text, Liminal Coil's old mod, the old base
        // of a unique that changed base. The hover is read too, to name where
        // the two differ, and stands in where the page has no box.
        const fromPageBox = await noQuality(tooltipOf(await pageHtml(), it, unknown), it, it.base);
        // Except a box with no mod where the hover, or else the committed
        // tooltip, has some: it lost them (in 1.0, From Nothing's and
        // Megalomaniac's, OFF_THE_LIST in poe2db-lists.mjs, whose committed
        // tooltip is then kept, below).
        const mods = (tip) => tip?.some((section) => section.some(([kind]) => kind === 'e' || kind === 'i'));
        const pageWhole = fromPageBox && !(mods(fromHover ?? committed[it.id]) && !mods(fromPageBox));
        let t = pageWhole ? fromPageBox : fromHover;
        if (fromHover && fromPageBox && !same(fromHover, fromPageBox)) apart.push({ name: it.name, kind: it.kind, hover: fromHover, page: fromPageBox });
        if (t && t === fromPageBox) {
          fromPage.push(it.name);
          if (committed[it.id] && !same(t, committed[it.id])) differ.push(it.name);
        }
        if (!t && committed[it.id]) {
          t = committed[it.id];
          kept.push(it.name);
        }
        taken(t, it.name);
        if (t) out[it.id] = t;
        else missing.push(it.id);
        // Its other art (fetch-data: Item.variants), each with its own box on the item's page.
        for (const v of it.variants ?? []) {
          const html = variantBoxes ? variantBoxes.get(v.id) : (await pageBoxesOf()).find((b) => hashId(b.art) === v.id)?.html;
          let vt = await noQuality(tooltipOf(html, it, unknown), it, v.base);
          taken(vt, `${it.name} (${v.base})`);
          if (!vt && committed[v.id]) {
            vt = committed[v.id];
            kept.push(`${it.name} (${v.base})`);
          }
          if (vt) out[v.id] = vt;
          else missing.push(v.id);
        }
        if (++done % 50 === 0) log(`${done} tooltips`);
      }
    }),
  );
  return { stats: out, fromPage, differ, kept, missing, unknown, apart, atQuality: [...atQuality], unsure: [...unsure] };
}

/** itemStats.json's text: the tooltips of `items` and their variants, in their order. */
export function statsFile(items, stats) {
  const ids = items.flatMap((it) => [it.id, ...(it.variants ?? []).map((v) => v.id)]);
  return JSON.stringify(Object.fromEntries(ids.flatMap((id) => (stats[id] ? [[id, stats[id]]] : [])))) + '\n';
}

/**
 * The items and variants whose tooltip in `stats` differs from the committed
 * one (`committed`, itemStats.json as it was), by name ("Name (Base)" for a
 * variant). fetch-data asks once the game's words and the corrections are in,
 * so a refresh names only what changed: poe2db's raw tooltip differs from the
 * stored one on about 125 items every run, by what those fixes put back.
 * @param {{ id: string, name: string, variants?: { id: string, base: string }[] }[]} items
 * @param {Record<string, Tooltip>} stats
 * @param {Record<string, Tooltip>} committed
 */
export function changedTooltips(items, stats, committed) {
  const out = [];
  for (const it of items)
    for (const pic of [it, ...(it.variants ?? [])])
      if (committed[pic.id] && stats[pic.id] && JSON.stringify(stats[pic.id]) !== JSON.stringify(committed[pic.id])) out.push(pic === it ? it.name : `${it.name} (${pic.base})`);
  return out;
}

/**
 * What collectStats found, said. `finalDiffer` (changedTooltips, after the
 * game's words and the corrections), where given, is said in place of
 * `differ` (poe2db's tooltips as read).
 */
export function statsReport(items, { stats, fromPage, differ, finalDiffer, kept, missing, unknown, apart = [], atQuality = [], unsure = [] }) {
  const names = new Map(items.flatMap((it) => [[it.id, it.name], ...(it.variants ?? []).map((v) => [v.id, `${it.name} (${v.base})`])]));
  const ids = [...names.keys()];
  const lines = [`${ids.filter((id) => stats[id]).length} of ${ids.length} items and variants have their tooltip`];
  if (finalDiffer)
    lines.push(`${fromPage.length} tooltips from their item pages; once in the game's words and corrected, ${finalDiffer.length} differ from the committed ones${finalDiffer.length ? `: ${finalDiffer.join(', ')}` : ''}`);
  else if (fromPage.length)
    lines.push(`${fromPage.length} tooltips from their item pages; ${differ.length} differ from the committed ones${differ.length ? `: ${differ.join(', ')}` : ''}`);
  if (apart.length) {
    // Each line one side has and the other lacks, so a reader can tell which is the patch's.
    const flat = (t) => t.flat().map((l) => l.join(' '));
    const gap = ({ name, kind, hover, page }) => {
      const [h, p] = [flat(hover), flat(page)];
      const only = (a, b) => a.filter((l) => !b.includes(l)).map((l) => l.replace(/\n/g, ' ').slice(0, 140));
      return `  ${name} (${kind})\n    page only: ${only(p, h).join(' | ') || '-'}\n    hover only: ${only(h, p).join(' | ') || '-'}`;
    };
    lines.push(`${apart.length} hovers unlike their page box, the page's taken:\n${apart.map(gap).join('\n')}`);
  }
  if (atQuality.length) lines.push(`${atQuality.length} uniques drawn by poe2db at 20% quality, taken back to none (from their base types' pages)`);
  if (unsure.length) lines.push(`Of them, values not worked out again (each the shown one over the quality, rounded; look at them): ${unsure.join(', ')}`);
  if (kept.length) lines.push(`Kept the committed tooltip (poe2db had none, or one without its mods): ${kept.join(', ')}`);
  if (missing.length) lines.push(`No tooltip found for:\n  ${missing.map((id) => names.get(id) ?? id).join('\n  ')}`);
  if (unknown.size) lines.push(`Lines of an unknown kind, left out: ${[...unknown].join(', ')}`);
  if (unknownColours.size) lines.push(`Values in a colour of an unknown kind, shown plain: ${[...unknownColours].join(', ')}`);
  return lines;
}

export const readCommitted = () => readFile(STATS_FILE, 'utf8').then((t) => JSON.parse(t), () => ({}));
export const writeStats = (items, stats) => writeFile(STATS_FILE, statsFile(items, stats));

/** npm run fetch-stats: the tooltips of the items in items.json, fetched and written. */
async function main() {
  const items = JSON.parse(await readFile(DATA_FILE, 'utf8'));
  const found = await collectStats(items, { committed: await readCommitted() });
  await writeStats(items, found.stats);
  for (const line of statsReport(items, found)) console.log(line);
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
