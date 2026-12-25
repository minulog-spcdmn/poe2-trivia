// Lines poe2db gets wrong in a unique's mod list, corrected by hand where the
// game's files can't do it: they don't say which mods a unique has (only
// poe2db's own link does), so a mod it left out, or one of another kind it
// put in, needs a word here. fetch-data applies each to its item's tooltip
// (corrected) and says what it did; one poe2db has since put right says so,
// to be taken out. Each entry names its evidence: the trade listings saved in
// December 2026 (identified, uncorrupted, unmutated copies only) and the
// game's own mod.
//
// An entry's parts, each [kind, line, ...] in the tooltip's own form:
// - add: [kind, line, after, afterKind]: the line, after the line `after` (of
//   kind `afterKind`, else the same kind), if missing;
// - drop: [kind, line]: the line (or every line matching a pattern), wherever it is;
// - set: [kind, pattern, line]: every line of that kind matching the pattern
//   becomes the one line, in the first's place;
// - each: [kind, pattern, to]: every line of that kind matching the pattern
//   becomes `to`, as many as there were: a line, or a function of the line,
//   the game's words (game-source/tooltips.json) and the line's place among
//   those found (0 for the first) giving it, or null to take it out;
// - requires: the requirement line's values (a line of its own where there's none), or null for none;
// - order: [kind, lines]: those lines, in the places they have, in this order (each where it is if one is missing);
//   fetch-data puts it in again after the game's order (modOrder), which it overrides.

/**
 * @typedef {string | ((line: string, game: any, n: number) => string | null)} To
 * @typedef {{ evidence: string, add?: ([string, string, string] | [string, string, string, string])[], drop?: [string, string | RegExp][], set?: [string, RegExp, string][], each?: [string, RegExp, To][], requires?: string | null, order?: [string, string[]] }} Correction
 */

/** @type {Record<string, Correction>} */
export const CORRECTIONS = {
  "Arvil's Wheel": {
    evidence:
      'all 10 listed copies (trade-check/raw/Arvil-s-Wheel.json) show "Lose 1% of maximum Life on Kill" before "Lose 1% of maximum Mana on Kill", as poe2db has them; the Life line\'s words are in two stat_descriptions descriptions the unique mods don\'t tell apart, and modOrder takes the later, which the copies of Horns of Brynden, Spinehail and Pillar of the Caged God show for theirs',
    order: ['e', ['Lose 1% of maximum Life on Kill', 'Lose 1% of maximum Mana on Kill']],
  },
  Killjoy: {
    evidence: 'all 5 listed copies carry it, after the Critical Damage Bonus line (listings/out/16.json); the game mod UniqueLifeGainedFromEnemyDeath12',
    add: [['e', 'Gain (25-35) Life per enemy killed', '(20-30)% increased Critical Damage Bonus']],
  },
  "Doryani's Prototype": {
    evidence:
      'GGG\'s 1.0 notes: "Now also provides -20 to -40% Lightning Resistance" (the line is the item\'s own, not a mutation\'s); all 19 identified copies read carry it, after the maximum Life line (listings2/doryani-raw.json; every listed copy is mutated, as the notes explain); the game mod UniqueLightningResist30',
    add: [['e', '(-40--20)% to Lightning Resistance', '+(60-80) to maximum Life']],
  },
  "Erian's Cobble": {
    evidence:
      "all 10 of its listed copies carry it (+1% to +10%), after the Fire Resistance line where they have one (pass12/Erian-s-Cobble.json); the game mod UniqueColdResist13, (0-10), the only unique cold resistance mod of that range, as UniqueFireResist11 and UniqueLightningResist9 are for its other two; poe2db's own list of the item's lines leaves it out (its page's description too)",
    add: [['e', '+(0-10)% to Cold Resistance', '+(0-10)% to Fire Resistance']],
  },
  'Ezomyte Peak': {
    evidence: 'all 5 listed copies carry it, after the Life Regeneration line (listings/out/19.json); the game mod UniqueStunThreshold21',
    add: [['e', '+(100-160) to Stun Threshold', '(3-6) Life Regeneration per second']],
  },
  Corpsewade: {
    evidence:
      'all 5 listed copies: Level 11, one granted Decompose and no "Grants Skill" mod line (listings/out/28.json); poe2db folded in a Conqueror boots mod, ConquerorsBootsDecompose1 (level 65, so its Level 52 and skill level 13), and draws the granted skill twice; its level is the range grantedLevel gives Iron Greaves (drop level 11), as for every granted skill',
    drop: [['e', 'Grants Skill: Decompose']],
    set: [['i', /^Grants Skill: (Level (\d+|\(\d+-\d+\)) )?Decompose$/, 'Grants Skill: Level (4-20) Decompose']],
    requires: '{w|Level 11}, {w|17 Str}',
  },
  Duskblight: {
    evidence:
      'all 10 identified listed copies grant Impurity once and have no "Grants Skill: Impurity" mod line (trade-check/raw/Duskblight.json); the game grants it through one unique mod, UniqueImpuritySkill1, shown as the granted skill',
    drop: [['e', 'Grants Skill: Impurity']],
  },
  'The Burden of Shadows': {
    evidence:
      'all 10 identified listed copies (item level 80 to 81, no runes) require Level 56, 46 Int (trade-check/raw/The-Burden-of-Shadows.json); poe2db\'s 78 fits none of the game mods matching its lines, whose highest, level 71, gives 56 by the rule poe2db\'s requirements fit (80% of the highest mod level; game-vs-poe2db.md 1.7)',
    requires: '{w|Level 56}, {w|46 Int}',
  },
  Igniferis: {
    evidence: 'none of the 5 identified listed copies has a requirement (listings/out/21.json); poe2db\'s Level 65 is 80% of a level-82 light radius mod (UniqueLightRadius9)',
    requires: null,
  },
  Earthbound: {
    evidence:
      'none of the 10 listed copies (item level 3 to 8) has a requirement or a "Trigger Lightning Bolt Skill on Critical Hit" line; all show "Trigger Spark Skill on killing a Shocked Enemy" (trade-check/raw2/Earthbound.json); poe2db folded in a level-69 mod, UniqueTriggerLightningBoltOnCriticalStrike1, whose 80% is its Level 55',
    drop: [['e', 'Trigger Lightning Bolt Skill on Critical Hit']],
    requires: null,
  },
  "Adonia's Ego": {
    evidence:
      'all 10 listed copies grant "Pinnacle of Power" with no level (trade-check/raw2/Adonia-s-Ego.json; the game\'s skill gem is FixedLevel20); 6 of them carry "-1 to Maximum Power Charges", trade\'s own range for it -1 to 1, the game mod UniqueMaximumPowerChargesWand_1 (max_power_charges -1 to 1, level 82); the other 4 rolled 0, which the game doesn\'t show; written across 0 as the other lines worded alike at both ends are',
    set: [['i', /^Grants Skill: (Level \d+ )?Pinnacle of Power$/, 'Grants Skill: Pinnacle of Power']],
    add: [['e', '(-1-1) to Maximum Power Charges', '-10% to all Elemental Resistances per Power Charge']],
  },
  "Eshtera's Path": {
    evidence: 'all 8 listed copies require Level 40 (trade-check/raw2/Eshtera-s-Path.json), as poe2db has its two sibling rings, Safrin\'s Resolve and Zaida\'s Longevity; poe2db gives it Level 1, which gameTooltip drops as a lone Level 1',
    requires: '{w|Level 40}',
  },
  Riptide: {
    evidence:
      'all 10 listed copies require Level 51, 29 Str, 71 Dex, 50 Int (trade-check/raw3/Riptide.json): its base\'s own, Seaglass Spear drops at level 51 (BaseItemTypes) with those attributes (AttributeRequirements), and each of its lines has a level-1 game mod (UniqueLocalAddedColdDamage10, UniqueLocalCriticalStrikeChance14, UniqueDexterity3 and the like); poe2db\'s Level 65 is 80% of 82, the level of other uniques\' mods with the same stats and ranges (UniqueDexterity44, UniqueDomhanAberration3: +(20-30) to Dexterity, +(5-7)% to Critical Hit Chance), as Igniferis\' was. No other unique\'s requirement differs on all its listed copies (166 items with copies, every raw folder and listings2)',
    requires: '{w|Level 51}, {w|29 Str}, {w|71 Dex}, {w|50 Int}',
  },
  'Blood Price': {
    evidence:
      'all 5 listed copies end with "Extra blood" (listings/out/18.json), the game mod ExtraBlood (blood_price_extra_blood, worded "Extra blood"); poe2db links the item to no such mod (its page ends with the bare stat id "blood price surge" of the mod before, UniqueAttacksGainAddedPhysicalFromPercentLifeCosts1), as Abyssus has its "Extra gore"',
    add: [['e', 'Extra blood', 'Blood Magic']],
  },
  "Kalandra's Touch": {
    evidence:
      'all 9 identified listed copies are mirrored (trade-check/raw2/Kalandra-s-Touch.json, "duplicated"), which the game marks "Mirrored" (ClientStrings ItemPopupMirrored), as a corrupted item says "Corrupted"; poe2db shows no mark',
    add: [['c', 'Mirrored', 'Reflects opposite Ring', 'e']],
  },
  'Carrion Call': {
    evidence:
      'all 10 listed copies (item level 16 to 82) require Level 16, 25 Int (pass12/Carrion-Call.json): its base\'s own, Engraved Focus drops at 16 (BaseItemTypes) with 25 Int (AttributeRequirements); poe2db\'s Level 50 is 80% of a level-63 mod of the same stats on other uniques, as Riptide\'s was; no rule reaches it, since the game\'s files don\'t say which of those mods the unique has',
    requires: '{w|Level 16}, {w|25 Int}',
  },
  'Horns of Brynden': {
    evidence:
      'none of the 10 listed copies (item level 7 to 79) has a requirement (pass12/Horns-of-Brynden.json): Rusted Greathelm drops at 1 with no attribute (AttributeRequirements); poe2db\'s Level 50 is borrowed as Carrion Call\'s is.',
    requires: null,
  },
  "Serle's Grit": {
    evidence:
      'all 10 listed copies (item level 47 to 80) require Level 47, 100 Str (pass14/raw/Serle\'s Grit.json); poe2db shows Level 47 alone and lists no requirement mod (pass18/poe2db/serles-grit.html). Kalguuran Forgehammer has no AttributeRequirements row, the one weapon or armour base of a unique of ours without one, and of the extracted tables, only WeaponTypes and a rune list (Expedition2OlrothsLegacyRuneClient) hold its index in a BaseItemType column, and only its art (ItemVisualIdentity) its Id; where the 100 comes from was not found in the extracted tables (the game has unique mods of +100 to the Strength requirement, which no table links to the item)',
    requires: '{w|Level 47}, {w|100 Str}',
  },
  Rearguard: {
    evidence:
      "all 20 listed copies (item level 33 to 81, every one a Cultivated Vaal Unique none of whose lines is a Vaal mod's) require Level 32 (pass14/raw/Rearguard.json): 80% of its implicit's level, rounded down (QuiverImplicitStunThresholdReduction1, level 40), where poe2db shows Level 33, Blunt Quiver's drop level. Copies of other uniques on a base with no AttributeRequirements row show that 80% under the drop level too (Stellar Amulet, drop 25, implicit 30: Astramentis, Fixation of Yix, Hinekora's Sight Level 24; Plate Belt: Goregirdle, Molten Tenet 24), as poe2db has them; of our tooltips only Rearguard's has the drop level there (pass20/lvlscan.mjs)",
    requires: '{w|Level 32}',
  },
  'Rathpith Globe': {
    evidence:
      "GGG's 1.0 notes: \"Now grants Non-Channelling Skills have 1% increased Spell Critical Hit Chance per 100 Maximum Life (previously 3%) and Non-Channelling Skills deal 7% increased Spell Damage per 100 Maximum Life (previously 6%)\", one mod with the Life cost line; the game mod UniqueNonChannellingSpellLifeCostCritAndDamagePerLife1 (6, 1 and 7; the old UniqueNonChannellingSpellCriticalChance1 and …SpellDamage1, 3 and 6, are still in the files, poe2db's); all 20 listed copies (pass14/raw/Rathpith Globe.json) show 1% and 7%",
    set: [
      ['e', /^Non-Channelling Skills have \d+% increased Spell Critical Hit Chance per 100 maximum Life$/, 'Non-Channelling Skills have 1% increased Spell Critical Hit Chance per 100 maximum Life'],
      ['e', /^Non-Channelling Skills deal \d+% increased Spell Damage per 100 maximum Life$/, 'Non-Channelling Skills deal 7% increased Spell Damage per 100 maximum Life'],
    ],
  },
  'Unforeseen Consequences': {
    evidence:
      'all 4 listed copies show "Map is overrun by the Abyssal" before "Map contains N additional Abysses" (pass11, twelfth pass): two lines of one mod, UniqueMapAbyssOverrun, which neither tablet_stat_descriptions\' order (14, then 15) nor the mod\'s gives, so modOrder leaves them be',
    order: ['e', ['Map is overrun by the Abyssal', 'Map contains (14-18) additional Abysses']],
  },
  'Marohi Erqi': {
    evidence:
      'all 10 listed copies (Conquerors of Wraeclast league, listed 15 December 2026) have the implicit "Crushes Enemies on Hit" and not their base\'s "Warcries Empower an additional Attack" (trade-check/raw2/Marohi-Erqi.json); the game\'s Totemic Greatclub has MaceImplicitWarcryExert1, so the unique sets its own implicit (the Forge Maul line\'s MaceImplicitLocalCrushOnHit1)',
    set: [['i', /^Warcries Empower an additional Attack$/, 'Crushes Enemies on Hit']],
  },
  Greentusk: {
    evidence:
      'all 10 listed copies have the implicit "Parried lasts for an additional +1 second" (6) or "+2 seconds" (4), not their base\'s "Parried Debuff lasts for an additional +1 second" (pass14/raw/Greentusk.json): Sanctuary Sword\'s own implicit is SwordImplicitBaseParryDuration1 (parry_duration_ms_+, 1000), the copies\' words are additional_parry_duration_seconds\', whose one mod is UniqueAdditionalParryDebuffDurationSeconds1 (1 to 2): the unique sets its own implicit, as Marohi Erqi does; no other unique of ours is on Sanctuary Sword',
    each: [['i', /^Parried (Debuff )?lasts for an additional \S+ seconds?$/, (line, game) => game.rolls.UniqueAdditionalParryDebuffDurationSeconds1[0]]],
  },
  "Dreamer's Benediction": {
    evidence:
      'all 10 listed copies have Energy Shield 46 to 63 and "+31" to "+48 to maximum Energy Shield" (pass14/raw/Dreamer\'s Benediction.json), each copy\'s Energy Shield its base\'s 15 (Spiral Wraps, ArmourTypes) and its roll: the game mod UniqueLocalBaseEvasionRatingAndEnergyShield3, +(40-70) to Evasion Rating and +(30-50) to maximum Energy Shield (Level 69, the item\'s Level 55); poe2db\'s page lists that mod and a lone +(30-50) to maximum Energy Shield besides, and its box adds the two, (60-100), and the property from them, which no copy fits; no other tooltip has that shape (a mod of several stats one of whose lines we show as the game has it and another with other numbers; pass16/scanA.mjs)',
    each: [
      ['e', /^\+\(\d+-\d+\) to maximum Energy Shield$/, (line, game) => dreamersDefence(game).line],
      ['p', /^Energy Shield: /, (line, game) => `Energy Shield: {a|${dreamersDefence(game).property}}`],
    ],
  },
  "Geofri's Sanctuary": {
    evidence:
      'none of the 10 listed copies shows Energy Shield (pass14/raw/Geofri\'s Sanctuary.json), though Revered Vestments has 72 (ArmourTypes): the unique\'s "Your maximum Energy Shield is equal to (200-300)% of your Strength" is the game\'s UniqueMaximumEnergyShieldIsPercentOfStrength1, and the game has a hidden unique mod, UniqueLocalNoEnergyShield1 (local_hidden_no_energy_shield), which takes the item\'s own away; the game\'s files don\'t say which unique has it',
    drop: [['p', /^Energy Shield: /]],
  },
  'Rondel of Fragility': {
    evidence:
      'none of the 10 listed copies has it, each with exactly the other four explicits (pass14/raw/Rondel of Fragility.json); no mod or stat of the game has the words: they are ClientStrings SerpentsEggIncubatorItemInformation ("Incubating a new Modifier"), the state of a Serpent\'s Egg not yet hatched (its listed copies carry it as `incubatedItem`, not a mod line; GGG\'s 1.0 notes give the incubation to Serpent\'s Egg alone); poe2db\'s own mod list for Rondel of Fragility leaves it out, its 1.0 box alone shows it',
    drop: [['e', 'Incubating a New Modifier']],
  },
  "Sevira's Devotion": {
    evidence:
      'both listed copies show Blood Ground\'s "Deals (10.1-581.5) Physical damage per second" (pass14/raw/Sevira\'s Devotion.json): the game\'s own range over the skill\'s levels, as its "Attack Damage: (100-264)%"; the game\'s table has one row for the stat set (605 a minute at level 1, 10.1 a second), which the game scales with the level by a rule not found in its tables, and poe2db reads the missing levels as 0 ("(10.1-0)")',
    each: [['e', /^Deals (\(10\.1-0\)|\(0-10\.1\)|10\.1|\(10\.1-581\.5\)) Physical damage per second$/, 'Deals (10.1-581.5) Physical damage per second']],
  },
  "Eonyr's Thunder": {
    evidence:
      "all 10 listed copies show Voltaic Fulmination's \"Explosion radius is 2 metres\", \"Deals Lightning damage equal to 15% of Corpse's maximum Life\", then \"Cannot Contribute to Electrocution Buildup\" (pass14/raw/Eonyr's Thunder.json); its own description file (specific_skill_stat_descriptions/triggered_lightning_detonate_dead.csd) has them radius, cannot_electrocute, skill_specific_stat_description_mode, poe2db's order. the 10 other skill tabs with copies (pass 21) show their own file's order, includes first; this is the only one whose own file describes again a stat its include (skill_stat_descriptions) does, and that line comes last: one case, so no rule",
    order: ['e', ['Explosion radius is 2 metres', "Deals Lightning damage equal to 15% of Corpse's maximum Life", 'Cannot Contribute to Electrocution Buildup']],
  },
};

/**
 * Dreamer's Benediction's Energy Shield: its mod's line (UniqueLocalBaseEvasionRatingAndEnergyShield3,
 * Evasion Rating and Energy Shield), and the property its base's 15 makes of it.
 * @param {any} game
 */
export function dreamersDefence(game) {
  const lines = game.rolls.UniqueLocalBaseEvasionRatingAndEnergyShield3 ?? [];
  const line = lines.find((l) => / to maximum Energy Shield$/.test(l));
  const roll = line?.match(/^\+\((\d+)-(\d+)\) to maximum Energy Shield$/);
  const base = game.defences?.['Spiral Wraps']?.[2];
  if (!roll || !lines.some((l) => /^\+\(40-70\) to Evasion Rating$/.test(l)) || !(base > 0)) throw new Error(`Dreamer's Benediction's defences read ${JSON.stringify([lines, base])}`);
  return { line, property: `(${base + Number(roll[1])}-${base + Number(roll[2])})` };
}

/**
 * Two lines alike but for one word, as one line saying either ("Cannot be
 * Chilled" and "Cannot be Shocked": "Cannot be Chilled or Shocked").
 * @param {string} a
 * @param {string} b
 */
export function either(a, b) {
  const [x, y] = [a.split(' '), b.split(' ')];
  const differ = x.flatMap((w, i) => (w === y[i] ? [] : [i]));
  if (x.length !== y.length || differ.length !== 1) throw new Error(`"${a}" and "${b}" differ in more than one word`);
  return x.map((w, i) => (i === differ[0] ? `${w} or ${y[i]}` : w)).join(' ');
}

/** The game's mods whose ids match `family`, each its lines (game-source/tooltips.json). */
const modsOf = (game, family) => Object.entries(game.rolls).flatMap(([id, lines]) => (family.test(id) ? [/** @type {string[]} */ (lines)] : []));

const ELEMENTS = ['Fire', 'Cold', 'Lightning'];
/**
 * Values the game's mods share out among the three elements, one each (as
 * Sunsplinter's): the values, highest first, the same in every mod, each
 * element getting the highest in one; or the run stops.
 * @param {any} game
 * @param {RegExp} family the mods' ids
 * @param {RegExp} read a line's value and element
 */
export function sharedOut(game, family, read) {
  const mods = modsOf(game, family);
  const values = mods.map((lines) => {
    const got = lines.map((l) => l.match(read));
    if (got.some((m) => !m) || got.map((m) => m?.[2]).join() !== ELEMENTS.join()) throw new Error(`${family} no longer gives one value to each element: ${JSON.stringify(lines)}`);
    return got.map((m) => Number(m?.[1]));
  });
  const sorted = values.map((v) => [...v].sort((a, b) => b - a).join());
  if (mods.length < 3 || new Set(sorted).size !== 1) throw new Error(`${family}: its mods don't share out the same values (${JSON.stringify(sorted)})`);
  const top = Math.max(...values[0]);
  if (!ELEMENTS.every((_, i) => values.some((v) => v[i] === top))) throw new Error(`${family}: not every element gets the highest value`);
  return sorted[0].split(',').map(Number);
}

/**
 * Rite of Passage's line: the game's for a random Spirit, for as long as one
 * Spirit's own mod can last (each "Possessed by Spirit Of The Owl for (10-20)
 * seconds on use"; their range, the least to the most).
 * @param {any} game
 */
export function spiritPossession(game) {
  const ranges = Object.entries(game.rolls).flatMap(([id, lines]) => (/^UniqueCharm(?!Random)\w+Possess1$/.test(id) ? [lines[0].match(/ for (?:\((\d+)-(\d+)\)|(\d+)) seconds/)] : []));
  if (ranges.length < 5 || ranges.some((m) => !m)) throw new Error(`the Spirits' possession mods read ${JSON.stringify(ranges)}`);
  const [lo, hi] = [Math.min(...ranges.map((m) => Number(m[1] ?? m[3]))), Math.max(...ranges.map((m) => Number(m[2] ?? m[3])))];
  return game.rolls.UniqueCharmRandomPossess1[0].replace(/ for \d+ seconds/, ` for ${lo === hi ? lo : `(${lo}-${hi})`} seconds`);
}

/** Sunsplinter's skill levels: one element's higher than the other two's. */
function elementLevels(game) {
  const [one, other, third] = sharedOut(game, /^UniqueAdditionalElementalGemLevels\d+$/, /^\+(\d+) to Level of all (\w+) Skills$/);
  if (!(one > other && other === third)) throw new Error(`Sunsplinter's skill levels are no longer one higher than two alike: ${[one, other, third]}`);
  return [`+${one} to Level of all Skills of one random Element`, `+${other} to Level of all Skills of the other two Elements`, null];
}

/** Sunsplinter's maximum resistances: three values, one to each element. */
function elementResistances(game) {
  const [a, b, c] = sharedOut(game, /^UniqueMaximumElementalResistances\d+$/, /^\+(\d+)% to Maximum (\w+) Resistance$/);
  if (!(a > b && b > c)) throw new Error(`Sunsplinter's maximum resistances are no longer three values: ${[a, b, c]}`);
  return [`+${a}% to one random Maximum Elemental Resistance`, `+${b}% to another random Maximum Elemental Resistance`, `+${c}% to the remaining Maximum Elemental Resistance`];
}

/**
 * Atziri's Splendour's defences: one of its seven mods, raising one, two or
 * all three of Armour, Evasion and Energy Shield, each count its one range.
 * @param {any} game
 */
export function splendour(game) {
  const mods = modsOf(game, /^UniqueAtziriSplendour\w+$/).map((lines) => {
    const m = lines.length === 1 && lines[0].match(/^(\(\d+-\d+\))% increased ((Armour|Evasion|Evasion Rating|Energy Shield)((, | and )(Armour|Evasion|Energy Shield))*)$/);
    if (!m) throw new Error(`an Atziri's Splendour mod reads ${JSON.stringify(lines)}`);
    return { count: m[2].split(/, | and /).length, range: m[1] };
  });
  const range = (count, many) => {
    const these = mods.filter((m) => m.count === count);
    if (these.length !== many || new Set(these.map((m) => m.range)).size !== 1) throw new Error(`Atziri's Splendour no longer has ${many} mods of ${count} defences with one range (${JSON.stringify(mods)})`);
    return these[0].range;
  };
  return `${range(1, 3)}% increased one of Armour, Evasion or Energy Shield, ${range(2, 3)}% increased two of them, or ${range(3, 1)}% increased all three`;
}

/**
 * The Fallen Formation's one roll of three mods, in their own words, the
 * words they share said once: "Allies in your Presence Regenerate Life equal
 * to (2-4)% of your maximum Life and Mana equal to (2-4)% of your maximum Mana
 * per second, gain (15-25)% of the total Armour and Evasion on your equipped
 * Armour Items, or gain added Attack Damage equal to (10-15)% of your main
 * hand Weapon's damage".
 * @param {any} game
 */
export function fallenFormation(game) {
  const [regen, share, attack] = ['LifeAndManaRegenAura1', 'ArmourAndEvasionAura1', 'MainHandWeaponDamageAura1'].map((m) => (game.rolls[`UniqueFallenFormation${m}`] ?? []).join('\n'));
  const HEAD = 'Allies in your Presence ';
  const life = regen.match(/(?:^|\n)Allies in your Presence Regenerate Life equal to (\S+) of your maximum Life per second(?:\n|$)/);
  const mana = regen.match(/(?:^|\n)Allies in your Presence Regenerate Mana equal to (\S+) of your maximum Mana per second(?:\n|$)/);
  const armour = share.match(/^Allies in your Presence gain (\S+) of the total Armour on your equipped Armour Items\nAllies in your Presence gain (\S+) of the total Evasion on your equipped Armour Items$/);
  if (!life || !mana || !armour || armour[1] !== armour[2] || !attack.startsWith(`${HEAD}gain added Attack Damage equal\nto `))
    throw new Error(`The Fallen Formation's mods read ${JSON.stringify([regen, share, attack])}`);
  return [
    `${HEAD}Regenerate Life equal to ${life[1]} of your maximum Life and Mana equal to ${mana[1]} of your maximum Mana per second`,
    `gain ${armour[1]} of the total Armour and Evasion on your equipped Armour Items`,
    `or ${attack.slice(HEAD.length).replace(/\n/g, ' ')}`,
  ].join(', ');
}

// Lines that roll one of several choices, which poe2db shows as a placeholder
// of its own or as one roll as if it were the only one. The owner's call
// (December 2026): the line says so in plain words, in the game's style and
// true for every copy. The game's own words where it has them for the random
// form (`game: true`, from game-source/tooltips.json); else the shortest plain
// phrase, ours. A pattern takes every roll the game has, and the line it
// becomes, so a refresh showing another roll, or a second pass, still finds it.

/** @type {Record<string, Correction & { game?: boolean }>} */
export const RANDOM_ROLLS = {
  'Split Personality': {
    evidence:
      "six game mods, UniqueJewelSplitPersonalityClassStart1 to 6, one class's starting point each (Warrior, Ranger, Sorceress, Mercenary, Templar, Shadow); listed copies say Ranger, Templar, Mercenary (listings/out/48.json)",
    each: [['e', /^Can Allocate Passive Skills from the \S+ starting point$/, 'Can Allocate Passive Skills from the starting point of one random Class']],
  },
  'Heroic Tragedy': {
    evidence: 'the game names the line by a rolled stat (local_unique_jewel_alternate_tree_keystone 1 to 3): Vorana, Medved, Olroth; listed copies say Medved, Olroth (listings/out/43.json)',
    each: [['e', /^Remembrancing .+ songworthy deeds by the line of /, (line) => line.replace(/(by the line of )[^\n]+/, '$1one random Kalguuran')]],
  },
  'Undying Hate': {
    evidence: 'the game names the one honoured by a rolled stat (local_unique_jewel_alternate_tree_keystone 1 to 5): Amanamu, Kulemak, Kurgal, Tecrod, Ulaman; listed copies show all five (listings/out/55.json)',
    each: [['e', /^Glorifying the defilement of .+ souls in tribute to /, (line) => line.replace(/(souls in tribute to )[^\n]+/, '$1one random Abyssal')]],
  },
  Gatecrasher: {
    evidence: 'the game mod UniqueAdditionalAmmo1 rolls 1 to 3; of 9 listed copies (25 December 2026) 2 load 1, 5 load 2, 2 load 3; poe2db shows its least alone',
    each: [['e', /^Loads (an additional bolt|\S+ additional bolts)$/, (line, game) => game.rolls.UniqueAdditionalAmmo1[0]]],
  },
  'Anoint in Blood': {
    evidence:
      '17 game mods, a copy has one: eight UniqueTabletConquerorsAdditionalPacks… (a boss and its beasts) and nine UniqueTabletConquerorsSpecialVampire… (Rogue Exiles, Shrines, Essences, the Crimson Wildwood…); all 50 listed copies read (25 December 2026) have one, of 12 kinds; poe2db shows one boss as if the only one',
    each: [['e', /^(Map contains .+|Has 1 random Map Modifier)$/, 'Has 1 random Map Modifier']],
  },
  'Mastered Domain': {
    evidence: 'six game mods, AreaCountsAs{Water,Mountain,Grass,Forest,Swamp,Desert}Biome; listed copies say Swamp, Desert, Forest, Grass (listings/out/44.json)',
    each: [['e', /^Map also counts as an? \S+ Map$/, 'Map also counts as a Map of one random Biome']],
  },
  'Controlled Metamorphosis': {
    evidence: 'the game mod JewelRingRadiusValuesUnique__1 rolls the ring, 1 to 8: Very Small Ring to Massive Ring; listed copies say Small, Medium, Massive (listings/out/37.json)',
    each: [['e', /^Only affects Passives in .+ Ring$/, 'Only affects Passives in one random Ring']],
  },
  'Prism of Belief': {
    evidence:
      'the game\'s line is "+{0} to Level of all {1} Skills", {1} one skill (UniqueJewelSpecificSkillLevelBonus1, 1 to 3; …Bonus2, 1 to 2); listed copies: Contagion, Primal Strikes, Whirlwind Lance, Sacrifice, Cast on Dodge (listings/out/46.json); 25 more, the 5 cheapest and 20 dearest of 10,000, show +1 or +2, never +3: the range is …Bonus2\'s (listings2/Prism-dear-raw.json)',
    each: [
      [
        'e',
        /^\+\S+ to Level of (all Skills|one random Skill)$/,
        (line, game) => `+${game.rolls.UniqueJewelSpecificSkillLevelBonus2[0].match(/^\+(\(\d+-\d+\)) to Level of all \S+ Skills$/)[1]} to Level of one random Skill`,
      ],
    ],
  },
  Cursecarver: {
    evidence: 'eight game mods, UniqueFlammabilityGemLevel1 to UniqueTemporalChainsGemLevel1, each "+4 to Level of <one Curse> Skills"; the wording is the owner\'s example',
    each: [['e', /^\+4 to Level of (\[Random Curse\]|[A-Z][a-z]+( [A-Z][a-z]+)?) Skills$/, '+4 to Level of all Skills of one random Curse']],
  },
  'Flesh Crucible': {
    evidence:
      'the game mods UniqueRandomKeystoneFromTable1 (one of 38 keystones) and six UniqueVivisectionPrice mods, (10-20)% less maximum Life, maximum Mana, Armour, Evasion and Energy Shield, Spirit, Movement Speed or Damage; listed copies (listings/out/39.json)',
    each: [
      ['e', /^Random 1 Keystone Passive Skill \[[\d,]+\]$/, 'One random Keystone Passive Skill'],
      ['e', /^\((\d+)-(\d+)\)% less (\[random stat\]|of one random stat)$/, (line) => line.replace(/^\((\d+)-(\d+)\)/, (all, a, b) => `(${Math.min(a, b)}-${Math.max(a, b)})`).replace('[random stat]', 'of one random stat')],
    ],
  },
  'Against the Darkness': {
    evidence: 'listed copies each have two, one for Small and one for Notable Passive Skills in Radius (listings/out/35.json)',
    each: [['e', /^\[2 Random Jewel Modifiers\]$/, 'Has 2 random Jewel Modifiers']],
  },
  "Atziri's Splendour": {
    evidence:
      'five game stats, local_soul_core_gain_benefits_from_{boots,gloves,helmet,sceptre,shield}_as_well, "…as though it was also Boots" and so on; seven defence mods, UniqueAtziriSplendour…1, one, two or all three of Armour, Evasion and Energy Shield, 20 listed copies showing six of them (listings2/Atziri-s-Splendour-raw.json)',
    each: [
      ['e', /^\(\d+-\d+\)% increased (Armour|Evasion Rating|Energy Shield|Armour and Evasion|Armour and Energy Shield|Evasion and Energy Shield|Armour, Evasion and Energy Shield|one of Armour, Evasion or Energy Shield, .+)$/, (line, game) => splendour(game)],['e', /^This item gains bonuses from Socketed Soul Cores as though it was also (a \[Random socketable equipment type\]|one random Equipment type)$/, 'This item gains bonuses from Socketed Soul Cores as though it was also one random Equipment type']],
  },
  'Darkness Enthroned': {
    evidence:
      'six game mods, LocalItemBenefitSocketableAsIf{Helmet,BodyArmour,Gloves,Boots,Shield}Unique__…, "…as though it was a Helmet" and so on; 10 listed copies show a Shield (6) and Boots (4), none Body Armour, poe2db\'s (trade-check/raw/Darkness-Enthroned.json)',
    each: [['e', /^This item gains bonuses from Socketed Items as though it was (an? \S.*|Boots|Gloves|one random Equipment type)$/, 'This item gains bonuses from Socketed Items as though it was one random Equipment type']],
  },
  Loreweave: {
    evidence: 'the game mods UniqueLoreweave<ring>, each a unique ring\'s modifier',
    each: [['e', /^Random 3 Unique Ring Modifiers$/, 'Has 3 random Unique Ring Modifiers']],
  },
  'Morior Invictus': {
    evidence: "poe2db's placeholder; the game's mods for it not found",
    each: [['e', /^\[3 Random Socket Modifiers\]$/, 'Has 3 random Socket Modifiers']],
  },
  Mageblood: {
    evidence: 'four game stats, local_unique_mages_legacy_1 to 4, "Legacy of {0}", {0} one of the 14 in the game\'s UniqueMagesLegacy (Amethyst, Basalt, Bismuth…)',
    each: [['e', /^Legacy of Mage's Legacy$/, "One random Mage's Legacy"]],
  },
  'From Nothing': {
    evidence:
      'the game\'s line is "Passives in Radius of {0} can be Allocated without being connected to your tree" ({0} a Keystone, local_unique_jewel_disconnected_passives_can_be_allocated_around_keystone_hash); all 10 listed copies name one (Emergency Aid, Eternal Youth, Scarred Faith…; trade-check/raw2/From-Nothing.json); worded after Megalomaniac\'s',
    each: [['e', /^Passives in Radius of (Passive Skill|one random Keystone Passive Skill) can be Allocated\nwithout being connected to your tree$/, 'Passives in Radius of one random Keystone Passive Skill can be Allocated\nwithout being connected to your tree']],
  },
  Megalomaniac: {
    evidence: 'the game\'s line is "Allocates {0}" (unique_jewel_grants_notable_hash_1 to 3, mods UniqueJewelGrantedPassive1 to 3), {0} one Notable; every listed copy allocates named Notables (the trade site\'s notableProperties), 18 of 19 two of them and one three (listings2/Megalomaniac-raw.json), and the owner remembers two: two lines, not three',
    each: [['e', /^Allocates (one random (Notable )?)?Passive Skill$/, (line, game, n) => (n < 2 ? 'Allocates one random Notable Passive Skill' : null)]],
  },
  'Heart of the Well': {
    game: true,
    evidence: 'the game shows an unrevealed Desecrated modifier so (ClientStrings ItemDisplayVeiledPrefix, …Suffix); the listed copy not yet revealed has 2 prefixes and 2 suffixes (listings/out/42.json)',
    each: [
      ['e', /^(\[Custom Desecrated prefix\]|Desecrated Prefix)$/, (line, game) => game.desecrated.prefix],
      ['e', /^(\[Custom Desecrated suffix\]|Desecrated Suffix)$/, (line, game) => game.desecrated.suffix],
    ],
  },
  'The Unborn Lich': {
    game: true,
    evidence:
      'the game shows an unrevealed Desecrated modifier so (ClientStrings ItemDisplayVeiledPrefix, …Suffix); of 16 listed copies 9 have two prefixes and two suffixes, 7 three prefixes and one suffix (pass11): the third is either, written as Byrnabas\' are, both whole',
    each: [
      ['e', /^(\[(Custom|Lich's) Desecrated prefix\]|Desecrated Prefix)$/, (line, game) => game.desecrated.prefix],
      ['e', /^(\[(Custom|Lich's) Desecrated suffix\]|Desecrated Suffix|Desecrated Prefix, or Desecrated Suffix)$/, (line, game, n) => (n === 0 ? `${game.desecrated.prefix}, or ${game.desecrated.suffix}` : game.desecrated.suffix)],
    ],
  },
  'Grip of Kulemak': {
    evidence:
      "each picture is the ring desecrated so many times: all 9 listed copies on its fifth picture (TokenOfPassage05, poe2db's \"Can gain 4\") carry exactly 4 mods besides its own two (the trade site's mod indexes 2 to 5; 4 to 6 lines, a mod of two stats two lines), from Kulemak's pool and the abyss's, and none says how many it can still take; the one on its first picture has its own two alone (pass14: listings/out, pass13/raw); worded as Loreweave's \"Has 3 random Unique Ring Modifiers\" (the game's \"Desecrated Modifier\", ClientStrings ItemErrorHasVeiledMod)",
    each: [
      [
        'e',
        /^(\[Can gain \d+ custom Desecrated Modifiers\]|Can be Desecrated \d+ Times?\.?|Has \d+ random Desecrated Modifiers?)$/,
        (line) => {
          const n = Number(line.match(/\d+/)[0]);
          return n === 1 ? 'Has 1 random Desecrated Modifier' : `Has ${n} random Desecrated Modifiers`;
        },
      ],
    ],
  },
  'Rite of Passage': {
    game: true,
    evidence:
      'the game\'s own line for a random Spirit (UniqueCharmRandomPossess1, "for 20 seconds"), its seconds the range of the nine Spirits\' own mods, UniqueCharm<Spirit>Possess1 (10 to 20 each): all 10 listed copies name one Spirit, for 10 to 19 seconds (trade-check/raw3/Rite-of-Passage.json)',
    each: [['e', /^Possessed by .+ seconds on use$/, (line, game) => spiritPossession(game)]],
  },
  Sunsplinter: {
    evidence:
      'two rolls of its own, independent: six game mods UniqueAdditionalElementalGemLevels1 to 6, one element +2 to Level of its Skills and the other two +1; six UniqueMaximumElementalResistances1 to 6, +1%, +2% and +3% Maximum Resistance shared out among Fire, Cold and Lightning; all 20 listed copies read have one of each, in every mix (listings2/Sunsplinter-raw.json)',
    each: [
      ['e', /^\+\d+ to Level of all (Fire|Cold|Lightning) Skills$|^\+\d+ to Level of all Skills of (one random Element|the other two Elements)$/, (line, game, n) => elementLevels(game)[n] ?? null],
      ['e', /^\+\d+% to Maximum (Fire|Cold|Lightning) Resistance$|^\+\d+% to (one random|another random|the remaining) Maximum Elemental Resistance$/, (line, game, n) => elementResistances(game)[n] ?? null],
    ],
  },
  'The Fallen Formation': {
    evidence:
      "three game mods, UniqueFallenFormationLifeAndManaRegenAura1, …ArmourAndEvasionAura1 and …MainHandWeaponDamageAura1, a copy has one: of 10 listed copies 4 regenerate Life and Mana, 5 share Armour and Evasion, 1 adds Attack Damage (pass14/raw/The Fallen Formation.json); poe2db shows the first as if it were the only one. One line naming the three, the game's words for each, as Atziri's Splendour's",
    each: [
      [
        'e',
        /^Allies in your Presence (Regenerate (Life|Mana) equal to \S+ of your maximum (Life|Mana) per second|gain (\S+ of the total (Armour|Evasion) on your equipped Armour Items|added Attack Damage equal\s+to \S+ of your main hand Weapon's damage)|Regenerate Life equal to \S+ of your maximum Life and Mana .+, or gain added Attack Damage .+)$/,
        (line, game, n) => (n === 0 ? fallenFormation(game) : null),
      ],
    ],
  },
  'The Vertex': {
    evidence:
      'GGG\'s 0.4.0 notes: it "now either generates with \"Equipment has no Attribute Requirements\" or \"Skill Gems have no Attribute Requirements\""; two game mods, UniqueGlobalGemAttributeRequirements1 and UniqueGlobalEquipmentAttributeRequirements1, neither a Vaal mod; of its 20 listed copies (pass14/raw/The Vertex.json) 8 have the first, 12 the second, at the same mod index; poe2db shows the first as if the only one. Both whole lines, as Byrnabas\' second',
    each: [
      [
        'e',
        /^(Skill Gems have|Equipment has) no Attribute Requirements(, or (Skill Gems have|Equipment has) no Attribute Requirements)?$/,
        (line, game, n) => (n === 0 ? `${game.rolls.UniqueGlobalGemAttributeRequirements1[0]}, or ${game.rolls.UniqueGlobalEquipmentAttributeRequirements1[0]}` : null),
      ],
    ],
  },
  Byrnabas: {
    evidence:
      'two game mods, UniqueByrnabasColdVariation1 and …LightningVariation1, a copy has one: Cold Resistance and Cannot be Chilled, or Lightning Resistance and Cannot be Shocked; listed copies carry one element each. The owner\'s call: one tooltip, "or", the second line both whole lines so nobody reads it as both',
    each: [
      ['e', /^\+\(\d+-\d+\)% to (Cold|Lightning|Cold or Lightning) Resistance$/, (line, game, n) => (n > 0 ? null : either(game.rolls.UniqueByrnabasColdVariation1[0], game.rolls.UniqueByrnabasLightningVariation1[0]))],
      ['e', /^Cannot be (Shocked|Chilled(,? or (Cannot be )?Shocked)?)$/, (line, game, n) => (n > 0 ? null : `${game.rolls.UniqueByrnabasColdVariation1[1]}, or ${game.rolls.UniqueByrnabasLightningVariation1[1]}`)],
    ],
  },
};

/**
 * A tooltip with its entry's corrections made. Returns the tooltip, what was
 * done (`done`), what was already so (`already`) and what couldn't be done,
 * its anchor line gone (`failed`), each as a short text. `game` is the game's
 * words (game-source/tooltips.json), for a line an entry takes from them.
 * @param {[string, string][][]} sections
 * @param {Correction} fix
 * @param {any} [game]
 */
export function corrected(sections, fix, game) {
  let out = sections.map((s) => s.map((l) => [...l]));
  const [done, already, failed] = [[], [], []];
  const is = (line, l) => (line instanceof RegExp ? line.test(l) : l === line);
  const has = (kind, line) => out.some((s) => s.some(([k, l]) => k === kind && is(line, l)));
  for (const [kind, line, after, afterKind = kind] of fix.add ?? []) {
    if (has(kind, line)) already.push(`has "${line}"`);
    else {
      const section = out.find((s) => s.some(([k, l]) => k === afterKind && l === after));
      if (!section) failed.push(`"${line}": no "${after}" to put it after`);
      else {
        section.splice(section.findIndex(([k, l]) => k === afterKind && l === after) + 1, 0, [kind, line]);
        done.push(`added "${line}"`);
      }
    }
  }
  for (const [kind, line] of fix.drop ?? []) {
    if (!has(kind, line)) already.push(`no "${line}"`);
    else {
      const gone = out.flat().filter(([k, l]) => k === kind && is(line, l));
      out = out.map((s) => s.filter(([k, l]) => !(k === kind && is(line, l))));
      done.push(`dropped ${gone.map(([, l]) => `"${l}"`).join(', ')}`);
    }
  }
  for (const [kind, pattern, to] of fix.each ?? []) {
    const next = (l, n) => (typeof to === 'function' ? to(l, game, n) : to);
    const hit = (k, l) => k === kind && (pattern.test(l) || l === to);
    const hits = out.flat().filter(([k, l]) => hit(k, l));
    if (!hits.length) failed.push(`no line like ${pattern}`);
    else if (hits.every(([, l], n) => next(l, n) === l)) already.push(`has "${hits[0][1]}"`);
    else {
      const changes = new Set(hits.flatMap(([, l], n) => (next(l, n) === l ? [] : [next(l, n) === null ? `took out "${l}"` : `"${l}" is now "${next(l, n)}"`])));
      let n = 0;
      out = out.map((s) => s.flatMap(([k, l]) => (hit(k, l) ? [[k, next(l, n++)]] : [[k, l]])).filter(([, l]) => l !== null));
      done.push(...changes);
    }
  }
  for (const [kind, pattern, line] of fix.set ?? []) {
    const hits = out.flat().filter(([k, l]) => k === kind && pattern.test(l));
    if (hits.length === 1 && hits[0][1] === line) already.push(`has "${line}" once`);
    else if (!hits.length) failed.push(`"${line}": no line like ${pattern}`);
    else {
      let first = true;
      out = out.map((s) => s.flatMap(([k, l]) => (k === kind && pattern.test(l) ? (first ? ((first = false), [[k, line]]) : []) : [[k, l]])));
      done.push(`set "${line}"`);
    }
  }
  if (fix.order) {
    const [kind, lines] = fix.order;
    const section = out.find((s) => lines.every((l) => s.some(([k, x]) => k === kind && x === l)));
    if (!section) failed.push(`order: not all of ${lines.map((l) => `"${l}"`).join(', ')} in one section`);
    else {
      const places = section.flatMap(([k, x], i) => (k === kind && lines.includes(x) ? [i] : []));
      if (places.every((at, j) => section[at][1] === lines[j])) already.push(`order ${lines.join(' / ')}`);
      else {
        places.forEach((at, j) => (section[at] = [kind, lines[j]]));
        done.push(`ordered ${lines.map((l) => `"${l}"`).join(', ')}`);
      }
    }
  }
  if ('requires' in fix) {
    const now = out.flat().find(([k]) => k === 'r')?.[1] ?? null;
    if (now === fix.requires) already.push(`requires ${fix.requires ?? 'nothing'}`);
    else if (fix.requires === null) {
      out = out.map((s) => s.filter(([k]) => k !== 'r'));
      done.push(`no requirement (was ${now})`);
    } else if (now === null) {
      // A requirement of its own, after the properties.
      const at = out.findIndex((s) => s.some(([k]) => k !== 'p'));
      out.splice(at < 0 ? out.length : at, 0, [['r', fix.requires]]);
      done.push(`requires ${fix.requires} (was none)`);
    } else {
      out = out.map((s) => s.map(([k, l]) => (k === 'r' ? [k, fix.requires] : [k, l])));
      done.push(`requires ${fix.requires} (was ${now})`);
    }
  }
  return { sections: out.filter((s) => s.length), done, already, failed };
}
