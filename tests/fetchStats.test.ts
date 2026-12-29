import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accepts, describe, describeRange, flavourKey, lineageGems, parseDescriptions, rangePairs, valueOnePairs } from '../scripts/game-files.mjs';
import { CORRECTIONS, RANDOM_ROLLS, corrected, dreamersDefence, either, fallenFormation, sharedOut, splendour, spiritPossession } from '../scripts/tooltip-corrections.mjs';
import {
  basePage,
  baseProperties,
  collectStats,
  EMPTY_HOVER,
  gameFlavour,
  acrossZero,
  bothEnds,
  gameTooltip,
  hashId,
  lowToHigh,
  listLinks,
  ownBox,
  ownModProperties,
  damageFirst,
  onlyMinOrMax,
  grantedLevel,
  statsFile,
  statsReport,
  changedTooltips,
  tooltipOf,
  type Tooltip,
  valueOneWording,
  rangeWording,
  wholeDamage,
  reloadTime,
  withoutQuality,
  withoutTags,
  requirements,
  LEAST_LEVEL_SHOWN,
  propertyWords,
  inTwoPlaces,
  attacksPerSecond,
  defenceValue,
  lineageGem,
  costAndReservation,
  noLevels,
  modOrder,
  orderKey,
  flaskProperties,
  flaskSeconds,
  gemBoxes,
  gemSkillLines,
  LEAST_ATTRIBUTE_SHOWN,
  pageBoxes,
} from '../scripts/fetch-stats.mjs';

// Where a tooltip comes from (scripts/fetch-stats.mjs), on made-up pages and
// no network: its box on its own page, then its hover, then the committed one.

const CDN = 'https://cdn.poe2db.tw/cache2/us/Poe_Data_UniqueItems_hover';
const ART = 'https://cdn.poe2db.tw/image/Art/2DItems/';
const UNIQUES = 'https://poe2db.tw/us/Unique_item';

const link = (name: string, hover: string, slug = name.replace(/ /g, '_')) =>
  `<a class="UniqueItem" data-hover="${CDN}/${hover}" href="/us/${slug}"><span class="uniqueName">${name}</span>`;
const content = (...lines: string[]) => `<div class="content">${lines.join('<div class="separator"></div>')}</div>`;
const mod = (text: string) => `<div class="explicitMod">${text}</div>`;
const box = (name: string, art: string, ...lines: string[]) =>
  `<div class="newItemPopup UniquePopup"><div class="itemName"><span class="lc">${name}</span></div>` +
  `<div class="itemName typeLine"><span class="lc">Ruby</span></div>${content(...lines)}` +
  `<div class="itemboximage"><img src="${ART}${art}"></div></div>`;
const unique = (id: string, name: string, variants?: { id: string; base: string }[]) => ({ id, name, kind: 'unique', ...(variants ? { variants } : {}) });

/** A pretend poe2db: each URL's body, '' (as an empty hover is) for any other. */
const site = (pages: Record<string, string>) => {
  const asked: string[] = [];
  return { asked, fetchText: async (url: string) => (asked.push(url), pages[url] ?? '') };
};
const quiet = () => {};

test('the empty hover, the hash of the empty string, is skipped; a later real link to the name wins', () => {
  const html = link('Against the Darkness', EMPTY_HOVER) + link('Against the Darkness', 'real') + link('Andvarius', 'b');
  const { hovers, pages } = listLinks(html);
  assert.equal(hovers.get('Against the Darkness'), `${CDN}/real`);
  assert.equal(hovers.get('Andvarius'), `${CDN}/b`);
  assert.equal(pages.get('Against the Darkness'), 'https://poe2db.tw/us/Against_the_Darkness');
  // Only an empty link: no hover, but its page is known.
  const only = listLinks(link('Atziri&#039;s Rule', EMPTY_HOVER, 'Atziris_Rule'));
  assert.equal(only.hovers.has("Atziri's Rule"), false);
  assert.equal(only.pages.get("Atziri's Rule"), 'https://poe2db.tw/us/Atziris_Rule');
  // The cultivated section repeats items with mutated mods: never read.
  assert.equal(listLinks(`<div id="Main"></div><div id="CultivatedUniques">${link('Andvarius', 'b')}`).hovers.size, 0);
});

test('a tooltip with no content, or content that comes to no line, is none', () => {
  const it = unique('a', 'Andvarius');
  assert.equal(tooltipOf('', it), null);
  assert.equal(tooltipOf(undefined, it), null);
  assert.equal(tooltipOf(content(), it), null);
  assert.equal(tooltipOf(content('<div class="explicitMod"> </div>'), it), null);
  assert.deepEqual(tooltipOf(content(mod('+10 to Life')), it), [[['e', '+10 to Life']]]);
});

test("a unique's own box is the one with its art, else the first", () => {
  const boxes = [
    { name: 'A', base: 'Ruby', art: 'Jewels/Red.webp', html: 'red' },
    { name: 'A', base: 'Emerald', art: 'Jewels/Green.webp', html: 'green' },
  ];
  assert.equal(ownBox(boxes, 'Jewels/Green.webp')?.html, 'green');
  assert.equal(ownBox(boxes, 'Jewels/Blue.webp')?.html, 'red');
});

test('the box on the item page comes first, the hover without one; failing both, the committed tooltip', async () => {
  const items = [unique('a', 'Against the Darkness'), unique('b', 'Andvarius'), unique('c', 'Blackheart'), unique('d', 'Death Rush')];
  const { asked, fetchText } = site({
    [UNIQUES]:
      link('Against the Darkness', EMPTY_HOVER) + link('Andvarius', 'b') + link('Blackheart', EMPTY_HOVER) + link('Death Rush', 'd'),
    [`${CDN}/b`]: content(mod('Andvarius, from its hover')),
    // Its hover answers with no line at all: that fails too.
    [`${CDN}/d`]: content(),
    'https://poe2db.tw/us/Against_the_Darkness': box('Against the Darkness', 'Rings/A.webp', mod('From the page')),
    'https://poe2db.tw/us/Death_Rush': box('Death Rush', 'Rings/D.webp', mod('Death Rush, from the page')),
  });
  const committed: Record<string, Tooltip> = { a: [[['e', 'Committed, not the same']]], c: [[['e', 'Blackheart, committed']]] };
  const found = await collectStats(items, { committed, fetchText, log: quiet });
  assert.deepEqual(found.stats, {
    a: [[['e', 'From the page']]],
    b: [[['e', 'Andvarius, from its hover']]],
    c: [[['e', 'Blackheart, committed']]],
    d: [[['e', 'Death Rush, from the page']]],
  });
  assert.deepEqual(found.fromPage.sort(), ['Against the Darkness', 'Death Rush']);
  assert.deepEqual(found.differ, ['Against the Darkness']);
  assert.deepEqual(found.kept, ['Blackheart']);
  assert.deepEqual(found.missing, []);
  // The empty hovers are never fetched.
  assert.equal(asked.filter((u) => u.endsWith(EMPTY_HOVER)).length, 0);
});

test('with no source at all an item is missing; fetch-data hands over the boxes it has read', async () => {
  const items = [unique('a', 'Against the Darkness', [{ id: 'v1', base: 'Emerald' }]), unique('n', 'New One')];
  const { asked, fetchText } = site({ [UNIQUES]: link('Against the Darkness', EMPTY_HOVER) + link('New One', EMPTY_HOVER) });
  const found = await collectStats(items, {
    ownBoxes: new Map([['a', box('Against the Darkness', 'Rings/A.webp', mod('Own box'))]]),
    variantBoxes: new Map([['v1', box('Against the Darkness', 'Rings/B.webp', mod('Variant box'))]]),
    fetchText,
    log: quiet,
  });
  assert.deepEqual(found.stats, { a: [[['e', 'Own box']]], v1: [[['e', 'Variant box']]] });
  assert.deepEqual(found.missing, ['n']);
  // Handed over, so no item page was fetched.
  assert.deepEqual(asked.filter((u) => u.includes('/us/') && u !== UNIQUES && !u.endsWith('Lineage_Supports')), []);
});

test("without fetch-data's boxes, the item's and a variant's come from the item page, by its art's id", async () => {
  const items = [unique('a', 'Grand Spectrum', [{ id: hashId('Jewels/Green.webp'), base: 'Emerald' }])];
  const { fetchText } = site({
    [UNIQUES]: link('Grand Spectrum', 'a'),
    [`${CDN}/a`]: content(mod('Ruby, from its hover')),
    'https://poe2db.tw/us/Grand_Spectrum': box('Grand Spectrum', 'Jewels/Red.webp', mod('Ruby')) + box('Grand Spectrum', 'Jewels/Green.webp', mod('Emerald')),
  });
  const found = await collectStats(items, { fetchText, log: quiet });
  assert.deepEqual(found.stats[hashId('Jewels/Green.webp')], [[['e', 'Emerald']]]);
  assert.deepEqual(found.stats.a, [[['e', 'Ruby']]]);
});

const GEMS = 'https://poe2db.tw/us/Lineage_Supports';
const gemLink = (name: string, hover: string, slug = name.replace(/ /g, '_')) => `<a class="gem_red" data-hover="${hover}" href="/us/${slug}">${name}</a>`;
const gemBox = (name: string, ...lines: string[]) =>
  `<div class="newItemPopup GemPopup GemUnique item-popup--poe2 "><div class="itemName"><span class="lc">${name}</span></div>${content(...lines)}</div>`;

/** Winter's Bite's own page by late December 2026 (trimmed): its box's tag opens with `realm` before its class. */
const REALM_PAGE =
  `<div class="d-flex flex-wrap">\n\n<div realm="poe2" class="newItemPopup UniquePopup  item-popup--poe2 "\n>\n    <div class="itemHeader doubleLine">\n\n` +
  `        <div class="itemName">\n            <span class="lc">Winter's Bite</span>\n        </div>\n        <div class="itemName typeLine">\n            <span class="lc">Glass Shank</span>\n        </div>\n    </div>\n` +
  `    <div class="content">\n        <div class="Stats">\n            <div class="property">Ezomyte Daggers</div><div class="property"><span class="KeywordPopups" data-hover="?s=x">Physical</span> Damage: <span class='colourPhysicalDamage'>4-7</span></div>` +
  `<div class="separator"></div><div class="requirements">Requires:  <span class="colourDefault">Level 1</span></div><div class="separator"></div>` +
  `<div class="explicitMod">No <span class="KeywordPopups" data-hover="?s=x">Physical</span> Damage</div>\n        </div>\n    </div>\n</div>\n\n` +
  `    <div class="itemboximage">\n\n            <img loading="lazy" class="" src="${ART}Weapons/OneHandWeapons/Daggers/Uniques/Nevermelt.webp"/>\n\n    </div>\n\n</div>\n</div>`;

test("an item page's boxes read in either markup: by late December 2026 a unique's opens with `realm` before its class", () => {
  const read = (html: string) => pageBoxes(html).map(({ name, base, art }) => [name, base, art]);
  assert.deepEqual(read(box('Grand Spectrum', 'Jewels/Red.webp', mod('Ruby')) + box('Grand Spectrum', 'Jewels/Green.webp', mod('Emerald'))), [
    ['Grand Spectrum', 'Ruby', 'Jewels/Red.webp'],
    ['Grand Spectrum', 'Ruby', 'Jewels/Green.webp'],
  ]);
  assert.deepEqual(read(REALM_PAGE), [["Winter's Bite", 'Glass Shank', 'Weapons/OneHandWeapons/Daggers/Uniques/Nevermelt.webp']]);
  assert.deepEqual(tooltipOf(pageBoxes(REALM_PAGE)[0].html, unique('w', "Winter's Bite")), [[['p', 'Physical Damage: {p|4-7}']], [['r', '{w|Level 1}']], [['e', 'No Physical Damage']]]);
  // A gem's box and a base's read so too, should theirs take it; another kind of box is none of them.
  const realm = (html: string) => html.replace('<div class=', '<div realm="poe2" class=');
  assert.deepEqual(gemBoxes(realm(gemBox("Hyrri's Draw", mod('x')))).map((b) => b.name), ["Hyrri's Draw"]);
  const normal = `<div class="newItemPopup NormalPopup  item-popup--poe2 "\n><div class="itemName typeLine"><span class="lc">Glass Shank</span></div>${content('<div class="property">Daggers</div><div class="property">Physical Damage: <span class=\'colourDefault\'>4-7</span></div>')}</div>`;
  assert.deepEqual([...baseProperties(realm(normal))!], [['Physical Damage', '4-7']]);
  assert.deepEqual(pageBoxes('<div class="newItemPopup keywordPopups">Quality</div>'), []);
});

test("a hover off poe2db's cdn (1.0's gems: `?s=`) gives no tooltip, only the page", () => {
  const { hovers, pages } = listLinks(gemLink('Sin Lament', '?s=LZ4u%3D', 'Sins_Lament'));
  assert.equal(hovers.size, 0);
  assert.equal(pages.get('Sin Lament'), 'https://poe2db.tw/us/Sins_Lament');
});

test('a stat id the game has no words for is left out, folded away or not', () => {
  const it = { name: 'Helbrym Hide', kind: 'gem' };
  const stat = (cls: string) => mod(`<span class="${cls}">support hide of helbrym guard duration ms [4000]</span>`);
  assert.deepEqual(tooltipOf(content(mod('Gain Composure'), stat('secondary'), stat('secondary collapse')), it), [[['e', 'Gain Composure']]]);
  // Sharing a line with the mod's own text (Fury of the King), or with another id (Voltaxic Rift).
  const id = (text: string) => `<span class="secondary">${text}</span>`;
  const fury = `<div class="implicitMod">(50-80)% increased Flammability Magnitude<br>${id('local weapon implicit hidden % base damage is fire [30]')}</div>`;
  const rift = `<div class="implicitMod">${id('local weapon implicit hidden added maximum chaos damage [64]')}<br>${id('local weapon implicit hidden added minimum chaos damage [28]')}</div>`;
  assert.deepEqual(tooltipOf(content(fury, rift, mod('Adds 1 to (300-500) Lightning Damage')), it), [[['i', '(50-80)% increased Flammability Magnitude']], [['e', 'Adds 1 to (300-500) Lightning Damage']]]);
});

test('no stored tooltip shows a stat id the game has no words for ("local weapon implicit hidden ... [30]")', () => {
  const stats: Record<string, Tooltip> = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src', 'data', 'itemStats.json'), 'utf8'));
  const ids = Object.values(stats).flatMap((t) => t.flat().flatMap(([, line]) => line.split('\n').filter((l) => /^[a-z][a-z0-9_%+ ]* \[[-\d., ]+\]$/.test(l))));
  assert.deepEqual(ids, []);
});

test("a gem's tooltip comes from its own page first, its hover only without one; where they differ it's named", async () => {
  const items = [
    { id: 'g', name: 'Ratha Assault', kind: 'gem' },
    { id: 'n', name: 'New Gem', kind: 'gem' },
    { id: 'o', name: 'Old Gem', kind: 'gem' },
  ];
  const { fetchText } = site({
    [GEMS]: gemLink('Ratha Assault', `${CDN}/r`) + gemLink('New Gem', '?s=x') + gemLink('Old Gem', `${CDN}/o`),
    // The hover still has the line the patch took away; the page hasn't.
    [`${CDN}/r`]: content(mod('Cannot Reload'), mod('10% increased Attack Speed')),
    'https://poe2db.tw/us/Ratha_Assault': gemBox('Ratha Assault', mod('Cannot Reload')),
    'https://poe2db.tw/us/New_Gem': gemBox('Another Gem', mod('Not this one')) + gemBox('New Gem', mod('From its page')),
    [`${CDN}/o`]: content(mod('Old Gem, from its hover')),
  });
  const found = await collectStats(items, { fetchText, log: quiet });
  assert.deepEqual(found.stats, {
    g: [[['e', 'Cannot Reload']]],
    n: [[['e', 'From its page']]],
    o: [[['e', 'Old Gem, from its hover']]],
  });
  assert.deepEqual(found.fromPage.sort(), ['New Gem', 'Ratha Assault']);
  assert.deepEqual(
    found.apart?.map((a) => a.name),
    ['Ratha Assault'],
  );
  const report = statsReport(items, found).join('\n');
  assert.match(report, /1 hovers unlike their page box, the page's taken/);
  assert.match(report, /Ratha Assault \(gem\)\n {4}page only: -\n {4}hover only: e 10% increased Attack Speed/);
});

test("fetch-data's differ line counts the tooltips as stored, after the game's words and the corrections", () => {
  const items = [
    { id: 'a', name: 'Alpha', kind: 'unique' },
    { id: 'b', name: 'Beta', kind: 'unique', variants: [{ id: 'b2', base: 'Other Base' }] },
    { id: 'c', name: 'Gamma', kind: 'unique' },
  ];
  const committed: Record<string, Tooltip> = { a: [[['e', 'Limited to: 1']]], b: [[['e', 'Same']]], b2: [[['e', 'Old']]] };
  // Alpha's raw tooltip ("Limited To") differs, but once fixed it is the stored one; Beta's variant changed; Gamma is new, so not "changed".
  const stats: Record<string, Tooltip> = { a: [[['e', 'Limited to: 1']]], b: [[['e', 'Same']]], b2: [[['e', 'New']]], c: [[['e', 'New item']]] };
  assert.deepEqual(changedTooltips(items, stats, committed), ['Beta (Other Base)']);
  const found = { stats, fromPage: ['Alpha', 'Beta', 'Gamma'], differ: ['Alpha', 'Beta'], kept: [], missing: [], unknown: new Set<string>() };
  assert.ok(statsReport(items, found).includes('3 tooltips from their item pages; 2 differ from the committed ones: Alpha, Beta'));
  assert.ok(statsReport(items, { ...found, finalDiffer: ['Beta (Other Base)'] }).includes("3 tooltips from their item pages; once in the game's words and corrected, 1 differ from the committed ones: Beta (Other Base)"));
});

test("a unique's page comes first too: a hover can keep its old base's numbers", async () => {
  const items = [unique('k', 'Killjoy')];
  const { fetchText } = site({ [UNIQUES]: link('Killjoy', 'k'), [`${CDN}/k`]: content(mod('Level 16')) });
  const found = await collectStats(items, { ownBoxes: new Map([['k', box('Killjoy', 'Gloves/K.webp', mod('Level 45'))]]), fetchText, log: quiet });
  assert.deepEqual(found.stats, { k: [[['e', 'Level 45']]] });
  assert.deepEqual(found.apart?.map((a) => [a.name, a.kind]), [['Killjoy', 'unique']]);
});

test("a page box with no mod, where the hover has some, has lost them: the hover's taken", async () => {
  const items = [unique('f', 'From Nothing')];
  const { fetchText } = site({ [UNIQUES]: link('From Nothing', 'f'), [`${CDN}/f`]: content(mod('Passives in Radius can be Allocated')) });
  const found = await collectStats(items, { ownBoxes: new Map([['f', box('From Nothing', 'Jewels/F.webp', '<div class="FlavourText">Nothing</div>')]]), fetchText, log: quiet });
  assert.deepEqual(found.stats, { f: [[['e', 'Passives in Radius can be Allocated']]] });
});

test('an item off the list: its page box, unless that has no mod where the committed tooltip has some (then the committed is kept)', async () => {
  const items = [unique('f', 'From Nothing'), unique('w', 'Windripper')];
  const { fetchText } = site({ [UNIQUES]: '' });
  const ownBoxes = new Map([
    ['f', box('From Nothing', 'Jewels/F.webp', '<div class="FlavourText">Nothing</div>')],
    ['w', box('Windripper', 'Bows/W.webp', '<div class="explicitMod">Bow Attacks fire an additional Arrow</div>')],
  ]);
  const committed: Record<string, Tooltip> = { f: [[['e', 'Passives in Radius can be Allocated']]] };
  const found = await collectStats(items, { ownBoxes, committed, fetchText, log: quiet });
  assert.deepEqual(found.stats.f, committed.f);
  assert.deepEqual(found.kept, ['From Nothing']);
  assert.deepEqual(found.stats.w, [[['e', 'Bow Attacks fire an additional Arrow']]]);
});

test('itemStats.json holds only the listed items and variants, in their order', () => {
  const items = [unique('b', 'B', [{ id: 'v', base: 'x' }]), unique('a', 'A')];
  assert.equal(statsFile(items, { a: [[['e', 'A']]], v: [[['e', 'V']]], gone: [[['e', 'G']]] }), '{"v":[[["e","V"]]],"a":[[["e","A"]]]}\n');
});

// poe2db draws every unique at 20% quality since December 2026; the game's drop has none.
const Q20: [string, string] = ['p', 'Quality: {a|+20%}'];
const bases = (entries: Record<string, string>) => new Map(Object.entries(entries));

test('a unique drawn at 20% quality is taken back to none: its line goes, its raised values are worked out again from its base', () => {
  // Greed's Embrace (Vaal Cuirass, Armour 298): 298 x 1.2 x 2.5 is 893.999..., so poe2db shows 893.
  const greed: Tooltip = [[Q20, ['p', 'Armour: {a|(715-893)}'], ['p', 'Base Movement Speed: {w|-0.05}']], [['e', '(100-150)% increased Armour']]];
  assert.deepEqual(withoutQuality(greed, bases({ Armour: '298' })), {
    sections: [[['p', 'Armour: {a|(596-745)}'], ['p', 'Base Movement Speed: {w|-0.05}']], [['e', '(100-150)% increased Armour']]],
    unsure: [],
  });
  // Duality (Warding Quarterstaff, 47-78): damage rounded, each end its own.
  const duality: Tooltip = [[Q20, ['p', 'Physical Damage: {a|(169-226) to (281-374)}'], ['p', 'Attacks per Second: {a|(1.57-1.71)}']], [['e', '(200-300)% increased Physical Damage'], ['e', '(12-22)% increased Attack Speed']]];
  assert.deepEqual(withoutQuality(duality, bases({ 'Physical Damage': '47-78' })).sections[0], [
    ['p', 'Physical Damage: {a|(141-188) to (234-312)}'],
    ['p', 'Attacks per Second: {a|(1.57-1.71)}'],
  ]);
  // Horns of Brynden (Rusted Greathelm, 29): a single value, flat mods only, not rounded.
  const horns: Tooltip = [[Q20, ['p', 'Armour: {a|58.8}']], [['e', '+20 to Armour']]];
  assert.deepEqual(withoutQuality(horns, bases({ Armour: '29' })).sections[0], [['p', 'Armour: {a|49}']]);
  // The Knight-errant (Mail Sabatons, 22 and 17): a mod of several lines ("Alternating every 5 seconds:") doesn't count.
  const knight: Tooltip = [
    [Q20, ['p', 'Armour: {a|(42-52)}'], ['p', 'Evasion Rating: {a|(32-40)}']],
    [['e', '(60-100)% increased Armour and Evasion'], ['e', 'Alternating every 5 seconds:\n100% increased Armour\n100% increased Evasion Rating']],
  ];
  assert.deepEqual(withoutQuality(knight, bases({ Armour: '22', 'Evasion Rating': '17' })).sections[0], [
    ['p', 'Armour: {a|(35-44)}'],
    ['p', 'Evasion Rating: {a|(27-34)}'],
  ]);
  // A ring: only the line goes. One with no quality line stays as it was.
  const ring: Tooltip = [[Q20], [['e', '+(30-40) to maximum Life']]];
  assert.deepEqual(withoutQuality(ring, null), { sections: [[['e', '+(30-40) to maximum Life']]], unsure: [] });
  assert.equal(withoutQuality(greed.slice(1), null).sections.length, 1);
  // Without its base the value can't be worked out: the shown one over the quality, rounded, and said.
  assert.deepEqual(withoutQuality(greed, null), {
    sections: [[['p', 'Armour: {a|(596-744)}'], ['p', 'Base Movement Speed: {w|-0.05}']], [['e', '(100-150)% increased Armour']]],
    unsure: ['Armour'],
  });
});

test("a base type's page gives its properties; a unique at quality fetches its base's, once, and the run says so", async () => {
  const normal = `<div class="newItemPopup NormalPopup"><div class="itemName typeLine"><span class="lc">Vaal Cuirass</span></div>${content('<div class="property">Body Armours</div><div class="property">Armour: <span class=\'colourDefault\'>298</span></div>')}</div>`;
  assert.equal(basePage("Atziri's Splendour"), 'https://poe2db.tw/us/Atziris_Splendour');
  assert.deepEqual([...baseProperties(normal)!], [['Armour', '298']]);
  const items = [{ ...unique('g', "Greed's Embrace"), base: 'Vaal Cuirass' }, { ...unique('k', 'Kaom'), base: 'Vaal Cuirass' }];
  const { fetchText, asked } = site({ [UNIQUES]: '', [basePage('Vaal Cuirass')]: normal });
  const own = (name: string) =>
    box(name, 'BodyArmours/G.webp', "<div class=\"property\">Quality: <span class='colourAugmented'>+20%</span></div><div class=\"property\">Armour: <span class='colourAugmented'>(715-893)</span></div>", mod('(100-150)% increased Armour'));
  const found = await collectStats(items, { ownBoxes: new Map([['g', own("Greed's Embrace")], ['k', own('Kaom')]]), fetchText, log: quiet });
  assert.deepEqual(found.stats.g, [[['p', 'Armour: {a|(596-745)}']], [['e', '(100-150)% increased Armour']]]);
  assert.equal(asked.filter((url) => url === basePage('Vaal Cuirass')).length, 1);
  assert.deepEqual(found.atQuality?.sort(), ["Greed's Embrace", 'Kaom']);
  assert.deepEqual(found.unsure, []);
  assert.ok(statsReport(items, found).includes('2 uniques drawn by poe2db at 20% quality, taken back to none (from their base types\' pages)'));
  // A stale hover on an old base can't be worked out; the page's is taken, so nothing is said of the hover.
  const stale = site({ [UNIQUES]: link("Greed's Embrace", 'g'), [`${CDN}/g`]: content("<div class=\"property\">Quality: <span class='colourAugmented'>+20%</span></div><div class=\"property\">Armour: <span class='colourAugmented'>(100-120)</span></div>", mod('(100-150)% increased Armour')), [basePage('Vaal Cuirass')]: normal });
  const again = await collectStats(items.slice(0, 1), { ownBoxes: new Map([['g', own("Greed's Embrace")]]), fetchText: stale.fetchText, log: quiet });
  assert.deepEqual(again.stats.g, found.stats.g);
  assert.deepEqual(again.unsure, []);
  // Seske's Spoon: poe2db's Crone Knife (5-10) checks its quality's values; without quality, the game's base (6-13, 25% of it Cold: 4-9, weaponDamage) gives
  // (10-13) to (20-25), as its 10 listed copies (10-20 to 13-25); poe2db's would give (11-14) to (21-26).
  const knife = `<div class="newItemPopup NormalPopup"><div class="itemName typeLine"><span class="lc">Crone Knife</span></div>${content('<div class="property">Daggers</div><div class="property">Physical Damage: <span class=\'colourDefault\'>5-10</span></div>')}</div>`;
  const spoon = site({ [UNIQUES]: '', [basePage('Crone Knife')]: knife });
  const seske = box("Seske's Spoon", 'OneHandWeapons/S.webp', "<div class=\"property\">Quality: <span class='colourAugmented'>+20%</span></div><div class=\"property\">Physical Damage: <span class='colourAugmented'>(13-17) to (25-31)</span></div>", mod('Adds (6-9) to (11-16) Physical Damage'));
  const spoonItems = [{ ...unique('s', "Seske's Spoon"), base: 'Crone Knife' }];
  const withGame = await collectStats(spoonItems, { ownBoxes: new Map([['s', seske]]), fetchText: spoon.fetchText, log: quiet, weaponDamage: GAME.weaponDamage });
  assert.deepEqual(withGame.stats.s[0], [['p', 'Physical Damage: {a|(10-13) to (20-25)}']]);
  const withPoe2db = await collectStats(spoonItems, { ownBoxes: new Map([['s', seske]]), fetchText: site({ [UNIQUES]: '', [basePage('Crone Knife')]: knife }).fetchText, log: quiet });
  assert.deepEqual(withPoe2db.stats.s[0], [['p', 'Physical Damage: {a|(11-14) to (21-26)}']]);
});

test("the game's flavour text takes the place of poe2db's, cleaned as its lines are; none where the game has none; poe2db's where the game's is unknown", () => {
  const mods: Tooltip = [[['e', '+(60-100) to maximum Mana']]];
  const soon: Tooltip = [...mods, [['f', 'Coming soon']]];
  const art = 'Art/2DItems/Weapons/TwoHandWeapons/Staves/Uniques/Screamcatcher.dds';
  const dash = String.fromCharCode(0x2014);
  const told = gameFlavour(soon, [{ art, text: `"Capture their fear.\n\n  \nWe are to forge   a weapon ${dash} without equal."  \n- Inquisitor Maligaro` }], art);
  assert.deepEqual(told, { sections: [...mods, [['f', `"Capture their fear.\nWe are to forge a weapon ${dash} without equal."\n- Inquisitor Maligaro`]]], changed: true });
  // A space at a line's start is the game's and stays, as one (Nightfall: all 10 listed copies keep it).
  const tul = `They Who Never Surrender... terrify.\n And They Who Lay Beneath... wait for Nightfall."\n- Tul, She That Silences`;
  const nightfall = gameFlavour(soon, [{ art, text: tul.replace(' And', '   And') }], art);
  assert.deepEqual(nightfall.sections.at(-1), [['f', tul]]);
  assert.equal(gameFlavour(nightfall.sections, [{ art, text: tul }], art).changed, false, 'once is enough');
  assert.deepEqual(gameFlavour(soon, [{ art, text: '' }], art), { sections: mods, changed: true }, 'Tabula Rasa: no flavour at all');
  assert.deepEqual(gameFlavour(mods, [{ art, text: 'Drink deeply.' }], art).sections, [...mods, [['f', 'Drink deeply.']]], 'a text poe2db lacks is added, last');
  assert.deepEqual(gameFlavour(soon, [{ art, text: 'Coming soon' }], art), { sections: soon, changed: false }, "Windripper: the game's own Coming soon");
  assert.deepEqual(gameFlavour(soon, [{ art, text: null }], art), { sections: soon, changed: false }, 'no row in the game: unknown, kept');
  assert.deepEqual(gameFlavour(soon, undefined, art), { sections: soon, changed: false }, 'not a unique the game lists (a lineage gem)');
  const set = [
    { art: 'Art/2DItems/Jewels/Uniques/GrandSpectrum_Ruby.dds', text: 'A wellspring of vitality.' },
    { art: 'Art/2DItems/Jewels/Uniques/GrandSpectrum_Emerald.dds', text: 'An indomitable force of control.' },
  ];
  assert.deepEqual(gameFlavour(soon, set, 'Art/2DItems/Jewels/Uniques/grandspectrum_emerald.dds').sections, [...mods, [['f', 'An indomitable force of control.']]], "several pictures: this picture's");
  assert.equal(gameFlavour(soon, set, 'Art/2DItems/Jewels/Other.dds').changed, false, "several pictures, none this one's: kept");
  assert.throws(() => gameFlavour(soon, [{ art, text: '<smaller>{Never blinking.}' }], art), /markup/);
});

test("each unique's flavour text is the game's (game-source/flavour.json, from the game's files: node scripts/game-files.mjs --flavour, then npm run fetch-data)", () => {
  const root = join(import.meta.dirname, '..');
  const flavour = JSON.parse(readFileSync(join(root, 'game-source', 'flavour.json'), 'utf8'));
  const sources: Record<string, string> = JSON.parse(readFileSync(join(root, 'art-source', 'sources.json'), 'utf8'));
  const items: { id: string; name: string; variants?: { id: string }[] }[] = JSON.parse(readFileSync(join(root, 'src', 'data', 'items.json'), 'utf8'));
  const stats: Record<string, Tooltip> = JSON.parse(readFileSync(join(root, 'src', 'data', 'itemStats.json'), 'utf8'));
  const off = items.flatMap((it) =>
    [it, ...(it.variants ?? [])].filter((pic) => gameFlavour(stats[pic.id], flavour[it.name], `Art/2DItems/${sources[pic.id].replace(/\.webp$/, '.dds')}`).changed).map(() => it.name),
  );
  assert.deepEqual(off, []);
  assert.ok(Object.keys(flavour).length > 400, 'the game lists its uniques');
});

test("a picture's visual identity and its flavour text share a key: trailing underscores dropped, and one of a set's letter kept", () => {
  assert.equal(flavourKey('FourUniqueStaff21__'), flavourKey('FourUniqueStaff21'));
  assert.equal(flavourKey('FourUniqueBelt18__'), flavourKey('FourUniqueBelt18_'));
  assert.equal(flavourKey('FourUniqueRing33__e'), 'FourUniqueRing33e');
  assert.equal(flavourKey('FourUniqueSceptre6a__'), 'FourUniqueSceptre6a');
  assert.notEqual(flavourKey('FourUniqueSceptre6a'), flavourKey('FourUniqueSceptre6'));
});

// The game's own wording for tooltips (game-source/tooltips.json, from the
// game's files: node scripts/game-files.mjs --tooltips), put in by fetch-data.

const GAME = {
  limitedTo: 'Limited to',
  tablets: ['Adds a Mirror of Delirium to a Map\n5 uses remaining', 'Adds Irradiated to a Map\n1 use remaining'],
  ownTablets: { 'Anoint in Blood': 'Adds Irradiated to a Map\n3 uses remaining' },
  valueOne: [
    ['Rain Skills fire {0} additional Projectiles', 'Rain Skills fire an additional Projectile', 0],
    ['Critical Hits Impale {0} times', 'Critical Hits Impale', 0],
    ['Hits which inflict Wind Blades inflict {0:+d} Wind Blades', 'Hits which inflict Wind Blades inflict {0:+d} Wind Blade', 0],
    ['Adds Irradiated to a Map\n{0} uses remaining', 'Adds Irradiated to a Map\n{0} use remaining', 0],
  ] as [string, string, number][],
  desecrated: { prefix: 'Desecrated Prefix', suffix: 'Desecrated Suffix', remainingOne: 'Can be Desecrated 1 Time.', remaining: 'Can be Desecrated {0} Times.' },
  rolls: {
    UniqueCharmRandomPossess1: ['Possessed by a random Spirit for 20 seconds on use'],
    UniqueCharmOwlPossess1: ['Possessed by Spirit Of The Owl for (10-20) seconds on use'],
    UniqueCharmSerpentPossess1: ['Possessed by Spirit Of The Serpent for (10-20) seconds on use'],
    UniqueCharmPrimatePossess1: ['Possessed by Spirit Of The Primate for (10-20) seconds on use'],
    UniqueCharmBearPossess1: ['Possessed by Spirit Of The Bear for (10-20) seconds on use'],
    UniqueCharmBoarPossess1: ['Possessed by Spirit Of The Boar for (10-20) seconds on use'],
    UniqueAdditionalAmmo1: ['Loads (1-3) additional bolts'],
    UniqueByrnabasColdVariation1: ['+(30-40)% to Cold Resistance', 'Cannot be Chilled'],
    UniqueByrnabasLightningVariation1: ['+(30-40)% to Lightning Resistance', 'Cannot be Shocked'],
    UniqueJewelSpecificSkillLevelBonus2: ['+(1-2) to Level of all 0 Skills'],
    UniqueAdditionalElementalGemLevels1: ['+1 to Level of all Fire Skills', '+1 to Level of all Cold Skills', '+2 to Level of all Lightning Skills'],
    UniqueAdditionalElementalGemLevels2: ['+1 to Level of all Fire Skills', '+2 to Level of all Cold Skills', '+1 to Level of all Lightning Skills'],
    UniqueAdditionalElementalGemLevels3: ['+2 to Level of all Fire Skills', '+1 to Level of all Cold Skills', '+1 to Level of all Lightning Skills'],
    UniqueMaximumElementalResistances1: ['+1% to Maximum Fire Resistance', '+2% to Maximum Cold Resistance', '+3% to Maximum Lightning Resistance'],
    UniqueMaximumElementalResistances4: ['+2% to Maximum Fire Resistance', '+3% to Maximum Cold Resistance', '+1% to Maximum Lightning Resistance'],
    UniqueMaximumElementalResistances5: ['+3% to Maximum Fire Resistance', '+1% to Maximum Cold Resistance', '+2% to Maximum Lightning Resistance'],
    UniqueAtziriSplendourArmour1: ['(200-300)% increased Armour'],
    UniqueAtziriSplendourEvasion1: ['(200-300)% increased Evasion Rating'],
    UniqueAtziriSplendourEnergyShield1: ['(200-300)% increased Energy Shield'],
    UniqueAtziriSplendourArmourAndEvasion1: ['(120-180)% increased Armour and Evasion'],
    UniqueAtziriSplendourArmourAndEnergyShield1: ['(120-180)% increased Armour and Energy Shield'],
    UniqueAtziriSplendourEnergyShieldAndEvasion1: ['(120-180)% increased Evasion and Energy Shield'],
    UniqueAtziriSplendourArmourEvasionAndEnergyShield1: ['(80-120)% increased Armour, Evasion and Energy Shield'],
  } as Record<string, string[]>,
  crossing: [
    { ends: ['Breaches in Map have 20% reduced Pack Size', 'Breaches in Map have 10% increased Pack Size'], range: [-20, 10] },
    { ends: ['Breaches have 20% reduced Monster density', 'Breaches have 10% increased Monster density'], range: [-20, 10] },
    { ends: ['20% reduced Rarity of Items found', '20% increased Rarity of Items found'], range: [-20, 20] },
    { ends: ['25% reduced Rarity of Items found', '25% increased Rarity of Items found'], range: [-25, 25] },
    { ends: ['Ice Crystals have 3% reduced maximum Life per 5% Cold Resistance you have', 'Ice Crystals have 3% increased maximum Life per 5% Cold Resistance you have'], range: [-3, 3] },
  ] as { ends: [string, string]; range: [number, number] }[],
  alternatives: [] as string[][],
  charmSlots: 'Has (1-2) Charm Slots',
  offHandParry: ['Commander Sword', 'Shortsword'],
  skillNames: { Requiem: 'Compose Requiem', 'Skeletal Warrior': 'Skeletal Warrior Minion' } as Record<string, string>,
  weaponDamage: { 'Fanatic Bow': { added: [['Chaos', 28, 64]] }, 'Crone Knife': { physical: '4-9' } } as Record<string, { physical?: string; added?: [string, number, number][] }>,
  rangeWording: [
    ['Has {0} Charm Slots', 'Has {0} Charm Slot', 0],
    ['Gain 1 Explosive Rhythm every {0} times you use a Grenade Skill\nRemove all Explosive Rhythm on reaching 10 to gain Explosive Fervour for 10 Seconds', 'Gain 1 Explosive Rhythm every {0} time you use a Grenade Skill\nRemove all Explosive Rhythm on reaching 10 to gain Explosive Fervour for 10 Seconds', 0],
  ] as [string, string, number][],
};
GAME.alternatives = [Object.entries(GAME.rolls).flatMap(([id, lines]) => (/^UniqueAtziriSplendour/.test(id) ? lines : []))];

test("the game's stat descriptions: English only, their markup read as players see it, a value's variant found by its conditions", () => {
  const file = [
    '\uFEFFdescription',
    '\t1 rain_additional_projectiles',
    '\t2',
    '\t\t1 "Rain Skills fire an additional [Projectile|Projectile]"',
    '\t\t2|# "Rain Skills fire {0} additional [Projectile|Projectiles]"',
    '\tlang "German"',
    '\t1',
    '\t\t# "Regen feuert {0} Projektile"',
    '',
    'description',
    '\t1 tower_add_irradiated_to_X_maps',
    '\t2',
    '\t\t1 "Adds [ContainsIrradiated|Irradiated] to a Map \\n{0} use remaining"',
    '\t\t2|# "Adds [ContainsIrradiated|Irradiated] to a Map \\n{0} uses remaining"',
    'description',
    '\t1 skill_effect_duration_ms',
    '\t2',
    '\t\t1 "Lasts {0} second" milliseconds_to_seconds 1',
    '\t\t# "Lasts {0} seconds" milliseconds_to_seconds 1',
  ].join('\r\n');
  const d = parseDescriptions(file);
  assert.equal(d.length, 3);
  assert.deepEqual(d[0].variants.map((v) => v.conds), [['1'], ['2|#']], 'the German block is left out');
  assert.deepEqual(valueOnePairs(d), [
    ['Adds Irradiated to a Map\n{0} uses remaining', 'Adds Irradiated to a Map\n{0} use remaining', 0],
    ['Rain Skills fire {0} additional Projectiles', 'Rain Skills fire an additional Projectile', 0],
  ], 'a value its handler changes (milliseconds to seconds) shows no 1 of its own');
  assert.equal(describe(d[1], [5]), 'Adds Irradiated to a Map\n5 uses remaining');
  assert.equal(describe(d[1], [1]), 'Adds Irradiated to a Map\n1 use remaining');
  assert.ok(accepts('#', 7) && accepts('1|#', 1) && !accepts('2|#', 1) && accepts('#|-1', -3) && !accepts('!0', 0));
  // A mod's line with its range, as the game and poe2db write one (Byrnabas' Cold version).
  const [resist] = parseDescriptions(['description', '\t1 base_cold_damage_resistance_%', '\t1', '\t\t# "{0:+d}% to [Resistances|Cold Resistance]"'].join('\n'));
  assert.equal(describeRange(resist, [[30, 40]]), '+(30-40)% to Cold Resistance');
  assert.equal(describeRange(resist, [[20, 20]]), '+20% to Cold Resistance');
  // A range where the game words 1 apart ("#|1", Redemption's; "1", the charm slots'): the words for the other values.
  const worded = parseDescriptions(
    [
      'description',
      '\t1 gain_stack_of_disorderly_conduct_every_x_grenade_skills_used',
      '\t2',
      '\t\t#|1 "Gain 1 [ExplosiveRhythm|Explosive Rhythm] every {0} time you use a [Grenade] Skill"',
      '\t\t2|# "Gain 1 [ExplosiveRhythm|Explosive Rhythm] every {0} times you use a [Grenade] Skill"',
      'description',
      '\t1 local_charm_slots',
      '\t2',
      '\t\t1 "Has {0} [Charm] Slot"',
      '\t\t# "Has {0} [Charm] Slots"',
    ].join('\n'),
  );
  assert.deepEqual(rangePairs([...worded, ...d]), [
    ['Adds Irradiated to a Map\n{0} uses remaining', 'Adds Irradiated to a Map\n{0} use remaining', 0],
    ['Gain 1 Explosive Rhythm every {0} times you use a Grenade Skill', 'Gain 1 Explosive Rhythm every {0} time you use a Grenade Skill', 0],
    ['Has {0} Charm Slots', 'Has {0} Charm Slot', 0],
  ], 'no pair where the one form shows no value (an additional Projectile), or a handler changes it');
  assert.equal(describeRange(worded[1], [[1, 2]]), 'Has (1-2) Charm Slots');
  assert.equal(describeRange(worded[1], [[1, 1]]), 'Has 1 Charm Slot');
  // A low end whose words have no number (Gatecrasher's bolts).
  const bolts = { stats: ['base_number_of_crossbow_bolts'], variants: [{ conds: ['1'], text: 'Loads an additional bolt', rest: [] }, { conds: ['#'], text: 'Loads {0} additional bolts', rest: [] }] };
  assert.equal(describeRange(bolts, [[1, 3]]), 'Loads (1-3) additional bolts');
  assert.equal(describeRange(bolts, [[1, 1]]), 'Loads an additional bolt');
});

test("a range takes the game's wording for values other than 1; a unique belt's charm slots are the game's", () => {
  const many = rangeWording(GAME.rangeWording);
  const redemption = 'Gain 1 Explosive Rhythm every (1-2) time you use a Grenade Skill\nRemove all Explosive Rhythm on reaching 10 to gain Explosive Fervour for 10 Seconds';
  assert.equal(many(redemption), redemption.replace('(1-2) time ', '(1-2) times '));
  for (const line of ['Gain 1 Explosive Rhythm every 1 time you use a Grenade Skill\nRemove all Explosive Rhythm on reaching 10 to gain Explosive Fervour for 10 Seconds', 'Has (1-2) Charm Slots', 'Has 1 Charm Slot']) assert.equal(many(line), null);
  assert.equal(many('Has (1-3) Charm Slot'), 'Has (1-3) Charm Slots');
  const once = gameTooltip([[['i', 'Has (1-3) Charm Slots'], ['i', '(20-30)% increased Flask Charges gained']], [['e', 'Has +2 Charm Slots'], ['e', redemption]]], GAME);
  assert.deepEqual(once.sections, [[['i', 'Has (1-2) Charm Slots'], ['i', '(20-30)% increased Flask Charges gained']], [['e', 'Has +2 Charm Slots'], ['e', redemption.replace('(1-2) time ', '(1-2) times ')]]]);
  assert.deepEqual(once.changed.sort(), ['belt charm slots', 'range wording']);
  assert.deepEqual(gameTooltip(once.sections, GAME).changed, [], 'once is enough');
});

test("a value of 1 takes the game's own wording for it; other values, ranges and lines stay", () => {
  const oneOf = valueOneWording(GAME.valueOne);
  assert.equal(oneOf('Rain Skills fire 1 additional Projectiles'), 'Rain Skills fire an additional Projectile');
  assert.equal(oneOf('Critical Hits Impale 1 times'), 'Critical Hits Impale');
  assert.equal(oneOf('Hits which inflict Wind Blades inflict +1 Wind Blades'), 'Hits which inflict Wind Blades inflict +1 Wind Blade');
  assert.equal(oneOf('Rain Skills fire 2 additional Projectiles'), null);
  assert.equal(oneOf('Rain Skills fire (1-2) additional Projectiles'), null);
  assert.equal(oneOf('Rain Skills fire an additional Projectile'), null);
  assert.throws(() => valueOneWording([...GAME.valueOne, ['Rain Skills fire {0} additional Projectiles', 'Rain Skills fire one Projectile', 0]])('Rain Skills fire 1 additional Projectiles'), /2 wordings/);
});

test("a tooltip in the game's words: no trap tool lines, no lone Level 1, Limited to, a unique tablet's own uses, 1 in the singular; once is enough", () => {
  const crossbow: Tooltip = [
    [['p', 'Reload Time: {w|0.8}'], ['p', 'Throw Time: {w|0.75 Sec}'], ['p', 'Detonation Type: {w|Proximity}']],
    [['r', '{w|Level 1}']],
    [['i', 'Rain Skills fire 1 additional Projectiles']],
    [['e', '(15-25)% increased Reload speed']],
  ];
  const once = gameTooltip(crossbow, GAME);
  assert.deepEqual(once.sections, [[['p', 'Reload Time: {a|(0.64-0.69)}']], [['i', 'Rain Skills fire an additional Projectile']], [['e', '(15-25)% increased Reload speed']]]);
  assert.deepEqual(once.changed.sort(), ['Reload Time', 'low level', 'trap tool lines', 'value 1']);
  assert.deepEqual(gameTooltip(once.sections, GAME), { sections: once.sections, changed: [], unsure: [] });
  // A requirement of Level 1 with attributes keeps the attributes (Pillar of the Caged God's 30 copies: "9 Dex" alone).
  assert.deepEqual(gameTooltip([[['r', '{w|Level 1}, {w|9 Dex}']]], GAME).sections, [[['r', '{w|9 Dex}']]]);
  assert.deepEqual(gameTooltip([[['p', 'Limited To: {w|1 Historic}']]], GAME).sections, [[['p', 'Limited to: {w|1 Historic}']]]);
  // A range poe2db writes high to low is low to high, as the game's mods all are; one in order, or negative, stays.
  assert.equal(lowToHigh('Deals (10.1-0) Physical damage per second'), 'Deals (0-10.1) Physical damage per second');
  assert.equal(lowToHigh('Breaches in Map have (20--10)% reduced Pack Size'), 'Breaches in Map have (-10-20)% reduced Pack Size');
  assert.equal(lowToHigh('(20-10)% less [random stat], (2-5) more'), '(10-20)% less [random stat], (2-5) more');
  for (const line of ['(-40--20)% to Lightning Resistance', '(-30-30)% to Fire Resistance', '+(1-2) to Level of one random Skill', 'Level: {w|(1-20)}']) assert.equal(lowToHigh(line), line);
  const reversed = gameTooltip([[['e', 'Deals (10.1-0) Physical damage per second']]], GAME);
  assert.deepEqual([reversed.sections, reversed.changed], [[[['e', 'Deals (0-10.1) Physical damage per second']]], ['range order']]);
  // A range across 0 the game words apart at its ends: both ends, from the game's mod, least first, however poe2db writes it.
  assert.equal(bothEnds(['25% reduced Rarity of Items found', '25% increased Rarity of Items found']), '25% reduced to 25% increased Rarity of Items found');
  for (const was of ['(-10-20)% reduced', '(20--10)% reduced', '(-20-10)% increased']) {
    const breach = gameTooltip([[['e', `Breaches in Map have ${was} Pack Size`]]], GAME);
    assert.deepEqual(breach.sections, [[['e', 'Breaches in Map have 20% reduced to 10% increased Pack Size']]]);
    assert.deepEqual(gameTooltip(breach.sections, GAME).changed, [], 'once is enough');
  }
  // Its numbers pick the mod: Ventor's Gamble's 25, not another unique's 20.
  assert.equal(acrossZero('(-25-25)% reduced Rarity of Items found', GAME.crossing), '25% reduced to 25% increased Rarity of Items found');
  assert.equal(acrossZero('(-20-20)% reduced Rarity of Items found', GAME.crossing), '20% reduced to 20% increased Rarity of Items found');
  assert.equal(acrossZero('Ice Crystals have (-3-3)% reduced maximum Life per 5% Cold Resistance you have', GAME.crossing), 'Ice Crystals have 3% reduced to 3% increased maximum Life per 5% Cold Resistance you have');
  // Words alike at both ends stay a range; one with no mod is said.
  assert.equal(acrossZero('(-30-30)% to Fire Resistance', GAME.crossing), null);
  assert.equal(acrossZero('(10-20)% reduced Rarity of Items found', GAME.crossing), null);
  assert.deepEqual(gameTooltip([[['e', '(-15-15)% reduced Cast Speed']]], GAME).unsure, ['range across 0 with no game mod to word its ends ("(-15-15)% reduced Cast Speed")']);
  // Clear Skies: 10 uses (the plain tablet's), the game's 5; Mastered Domain: its 1, in the singular.
  assert.deepEqual(gameTooltip([[['i', 'Adds a Mirror of Delirium to a Map\n10 uses remaining']]], GAME).sections, [[['i', 'Adds a Mirror of Delirium to a Map\n5 uses remaining']]]);
  assert.deepEqual(gameTooltip([[['i', 'Adds Irradiated to a Map\n1 uses remaining']]], GAME).sections, [[['i', 'Adds Irradiated to a Map\n1 use remaining']]]);
  // Anoint in Blood alone has 3 on the same base.
  assert.deepEqual(gameTooltip([[['i', 'Adds Irradiated to a Map\n1 use remaining']]], GAME, undefined, undefined, 'Irradiated Tablet', 'Anoint in Blood').sections, [[['i', 'Adds Irradiated to a Map\n3 uses remaining']]]);
  // A tablet the game has no unique implicit for is left, and said.
  assert.deepEqual(gameTooltip([[['i', 'Adds an Incursion to a Map\n10 uses remaining']]], GAME).unsure, ['tablet uses (the game has no unique implicit "Adds an Incursion to a Map")']);
});

test("a tooltip in the game's words has no (Hidden) line, no off-hand Parry, no skill granted twice, and whole damage; once is enough", () => {
  // Eshtera's Path: its hidden socket is on none of its listed copies; a section left with nothing goes.
  const ring = gameTooltip([[['e', '+(10-20) to all Attributes'], ['e', 'Has 1 Jewel Socket (Hidden)']], [['e', 'Has 6 Augment Sockets (Hidden)']]], GAME);
  assert.deepEqual([ring.sections, ring.changed], [[[['e', '+(10-20) to all Attributes']]], ['hidden lines']]);
  // Bluetongue (a Shortsword): its base's Parry shows only in the off hand; a buckler's stays, and one with no base given.
  const sword: Tooltip = [[['p', 'Attacks per Second: {a|1.71}']], [['i', 'Grants Skill: Parry']], [['e', '10% increased Attack Speed']]];
  const bluetongue = gameTooltip(sword, GAME, undefined, undefined, 'Shortsword');
  assert.deepEqual([bluetongue.sections, bluetongue.changed], [[sword[0], sword[2]], ['off-hand Parry']]);
  assert.deepEqual(gameTooltip(sword, GAME, undefined, undefined, 'Hardwood Targe').changed, []);
  assert.deepEqual(gameTooltip(sword, GAME).changed, []);
  // Tyranny's Grip "Cannot use Projectile Attacks": its spear's Spear Throw is on none of its 10 listed copies; a spear without the line keeps it, and the line's tags count as its words.
  const grip: Tooltip = [[['p', 'Attacks per Second: {a|(1.36-1.44)}']], [['i', 'Grants Skill: Spear Throw']], [['e', 'Knocks Back Enemies on Hit'], ['e', 'Cannot use Projectile Attacks']]];
  const tyranny = gameTooltip(grip, GAME, undefined, undefined, 'Ironhead Spear');
  assert.deepEqual([tyranny.sections, tyranny.changed], [[grip[0], grip[2]], ['cannot be thrown']]);
  assert.deepEqual(gameTooltip(tyranny.sections, GAME, undefined, undefined, 'Ironhead Spear').changed, [], 'once is enough');
  assert.deepEqual(gameTooltip([grip[0], grip[1], [['e', 'Knocks Back Enemies on Hit']]], GAME, undefined, undefined, 'Ironhead Spear').changed, []);
  assert.deepEqual(gameTooltip([grip[1], [['e', 'Cannot use [Projectile|Projectile] [Attack|Attacks]']]], GAME).sections, [[['e', 'Cannot use Projectile Attacks']]]);
  // Earthbound: its base's Lightning Bolt and its own level of it are one grant; a skill granted once at no level stays.
  const earthbound = gameTooltip([[['i', 'Grants Skill: Lightning Bolt'], ['i', 'Grants Skill: Level 13 Lightning Bolt'], ['i', 'Grants Skill: Level 13 Spark']]], GAME);
  assert.deepEqual([earthbound.sections, earthbound.changed], [[[['i', 'Grants Skill: Level 13 Lightning Bolt'], ['i', 'Grants Skill: Level 13 Spark']]], ['skill granted twice']]);
  assert.deepEqual(gameTooltip([[['i', 'Grants Skill: Power Siphon'], ['i', 'Grants Skill: Level 15 Pinnacle of Power']]], GAME).changed, []);
  // Fury of the King: each end rounded down, as its listed copies show them (51-107; 506 to 651 Fire with the base's is 528-696).
  assert.equal(wholeDamage('Physical Damage: {p|51.8-107.1}'), 'Physical Damage: {p|51-107}');
  assert.equal(wholeDamage('Fire Damage: {f|(525.2-611.2) to (692.9-758.9)}'), 'Fire Damage: {f|(525-611) to (692-758)}');
  assert.equal(wholeDamage('Cold Damage: {c|(1.5-1.9) to 3.25}'), 'Cold Damage: {c|1 to 3}');
  assert.equal(wholeDamage('Elemental Damage: {c|6.5-15}, {l|1-25.9}'), 'Elemental Damage: {c|6-15}, {l|1-25}');
  // Other properties keep their places.
  for (const line of ['Critical Hit Chance: {a|(14-22.75)%}', 'Attacks per Second: {a|1.705}', 'Weapon Range: {w|1.3}']) assert.equal(wholeDamage(line), line);
  const fury = gameTooltip([[['p', 'Physical Damage: {p|51.8-107.1}'], ['p', 'Critical Hit Chance: {w|8%}'], ['p', 'Attacks per Second: {a|(0.96-1.02)}']]], GAME);
  assert.deepEqual([fury.sections, fury.changed], [[[['p', 'Physical Damage: {p|51-107}'], ['p', 'Critical Hit Chance: {w|8.00%}'], ['p', 'Attacks per Second: {a|(0.96-1.02)}']]], ['whole damage, two places']]);
  for (const once of [ring, bluetongue, earthbound, fury]) assert.deepEqual(gameTooltip(once.sections, GAME, undefined, undefined, 'Shortsword').changed, [], 'once is enough');
  // A granted skill by the name the game shows (The Last Lament's copies: "Level 18 Compose Requiem"), its level kept.
  const lament = gameTooltip([[['i', 'Grants Skill: Level 17 Requiem'], ['i', 'Grants Skill: Skeletal Warrior'], ['i', 'Grants Skill: Spear Throw']]], GAME);
  assert.deepEqual([lament.sections, lament.changed], [[[['i', 'Grants Skill: Level 17 Compose Requiem'], ['i', 'Grants Skill: Skeletal Warrior Minion'], ['i', 'Grants Skill: Spear Throw']]], ['skill name']]);
  assert.deepEqual(gameTooltip(lament.sections, GAME).changed, []);
  // A base's hidden damage reaches the properties by its name.
  const fanatic = gameTooltip([[['p', 'Physical Damage: {p|45-75}'], ['p', 'Attacks per Second: {w|1.25}']]], GAME, undefined, undefined, 'Fanatic Bow');
  assert.deepEqual(fanatic.sections[0][1], ['p', 'Chaos Damage: {h|28-64}']);
});

test("a granted skill's level is the range a copy can have: the gem table at the base's drop level, at most 14, to 20", () => {
  // The game's table (ItemExperiencePerLevel, PoE2GemProgressionRegular): the item level each gem level needs.
  const granted = {
    required: [0, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90],
    levelled: ['Malice', 'Warmth', 'Compose Requiem', 'Decompose', 'Batwing Brume'],
    dropLevel: { 'Stoic Sceptre': 6, 'Crimson Amulet': 1, 'Desolate Crossbow': 75, 'Iron Greaves': 11, 'Winged Dagger': 61, 'Covered Sabatons': 45 },
  };
  // Every listed copy at item level 63 or less is at the table's level: Igniferis 21 to 56, 6 to 13; no listed copy that dropped is under its base's drop level.
  assert.equal(grantedLevel('Grants Skill: Level 15 Warmth', 'Crimson Amulet', granted), 'Grants Skill: Level (1-20) Warmth');
  assert.equal(grantedLevel('Grants Skill: Malice', 'Stoic Sceptre', granted), 'Grants Skill: Level (3-20) Malice');
  assert.equal(grantedLevel('Grants Skill: Level 14 Batwing Brume', 'Winged Dagger', granted), 'Grants Skill: Level (14-20) Batwing Brume');
  // A base that drops higher: no lower than the table at 63, 14 (The Last Lament: a copy at item level 65 with Level 14, where its base drops at 75).
  assert.equal(grantedLevel('Grants Skill: Level 17 Compose Requiem', 'Desolate Crossbow', granted), 'Grants Skill: Level (14-20) Compose Requiem');
  // Again: unchanged. Not a levelled skill, an unknown base, no game data: null.
  assert.equal(grantedLevel('Grants Skill: Level (14-20) Compose Requiem', 'Desolate Crossbow', granted), 'Grants Skill: Level (14-20) Compose Requiem');
  assert.equal(grantedLevel('Grants Skill: Parry', 'Covered Sabatons', granted), null);
  assert.equal(grantedLevel('Grants Skill: Pinnacle of Power', 'Stoic Sceptre', granted), null);
  assert.equal(grantedLevel('Grants Skill: Malice', 'Unknown Base', granted), null);
  assert.equal(grantedLevel('Grants Skill: Malice', 'Stoic Sceptre'), null);
  assert.equal(grantedLevel('+1 to Level of all Skills', 'Stoic Sceptre', granted), null);
  // Through gameTooltip, by the item's base; once is enough. Corpsewade's correction says the same range for Iron Greaves.
  const font = gameTooltip([[['i', 'Grants Skill: Malice']]], { ...GAME, granted }, undefined, undefined, 'Stoic Sceptre');
  assert.deepEqual([font.sections, font.changed], [[[['i', 'Grants Skill: Level (3-20) Malice']]], ['granted skill level']]);
  assert.deepEqual(gameTooltip(font.sections, { ...GAME, granted }, undefined, undefined, 'Stoic Sceptre').changed, []);
  assert.equal(grantedLevel('Grants Skill: Level 13 Decompose', 'Iron Greaves', granted), 'Grants Skill: Level (4-20) Decompose');
  // The Last Lament's gem is "Requiem": named as the game shows it first, then levelled.
  assert.deepEqual(gameTooltip([[['i', 'Grants Skill: Level 17 Requiem']]], { ...GAME, granted }, undefined, undefined, 'Desolate Crossbow').sections, [[['i', 'Grants Skill: Level (14-20) Compose Requiem']]]);
});

test("a weapon that rolls only its least or most damage shows it as the game's \"1 or 90\"", () => {
  // Skysliver's 10 listed copies: "Lightning Damage: 1 or 81" to "1 or 119"; ClientStrings ItemDisplayWeaponDamageRangeOnlyMinOrMax is "{0} or {1}".
  const skysliver: Tooltip = [
    [['p', 'Lightning Damage: {l|1 to (80-120)}'], ['p', 'Critical Hit Chance: {w|5%}'], ['p', 'Attacks per Second: {a|(1.84-2.08)}']],
    [['e', 'Adds 1 to (80-120) Lightning Damage'], ['e', 'Rolls only the minimum or maximum Damage value for each Damage Type']],
  ];
  const either = onlyMinOrMax(skysliver, '{0} or {1}');
  assert.deepEqual(either[0][0], ['p', 'Lightning Damage: {l|1 or (80-120)}']);
  assert.deepEqual(either.slice(1), skysliver.slice(1));
  assert.deepEqual(onlyMinOrMax([[['p', 'Physical Damage: {a|10-20}']], skysliver[1]], '{0} or {1}')[0][0], ['p', 'Physical Damage: {a|10 or 20}']);
  // Once is enough; with no such mod, or no string, nothing changes.
  assert.deepEqual(onlyMinOrMax(either, '{0} or {1}'), either);
  assert.equal(onlyMinOrMax([skysliver[0], [skysliver[1][0]]], '{0} or {1}')[0][0][1], 'Lightning Damage: {l|1 to (80-120)}');
  assert.equal(onlyMinOrMax(skysliver)[0][0][1], 'Lightning Damage: {l|1 to (80-120)}');
  assert.deepEqual(gameTooltip(skysliver, { ...GAME, minOrMax: '{0} or {1}' }).changed, ['whole damage, two places', 'least or most damage']);
});

test('a weapon shows its damage first: Physical, its element or elements, Chaos, then the rest', () => {
  // poe2db puts a lone element after Weapon Range; listed copies show it right after Physical Damage (Mist Whisper, Fury of the King),
  // or first with no Physical Damage (Winter's Bite), and Chaos after the element (Voltaxic Rift).
  const changed: string[] = [];
  const riptide: [string, string][] = [['p', 'Physical Damage: {a|(28-35) to (52-61)}'], ['p', 'Critical Hit Chance: {a|(10-12)%}'], ['p', 'Attacks per Second: {w|1.6}'], ['p', 'Weapon Range: {w|1.5}'], ['p', 'Cold Damage: {c|(8-12) to (14-18)}']];
  assert.deepEqual(damageFirst(riptide, changed), [riptide[0], riptide[4], riptide[1], riptide[2], riptide[3]]);
  assert.deepEqual(changed, ['damage order']);
  const oro: [string, string][] = [['p', 'Critical Hit Chance: {w|5%}'], ['p', 'Attacks per Second: {a|(1.43-1.53)}'], ['p', 'Weapon Range: {w|1.6}'], ['p', 'Fire Damage: {f|(234-268) to (332-410)}']];
  assert.deepEqual(damageFirst(oro, [])[0], oro[3]);
  const voltaxic: [string, string][] = [['p', 'Physical Damage: {p|45-75}'], ['p', 'Chaos Damage: {h|28-64}'], ['p', 'Critical Hit Chance: {w|6.5%}'], ['p', 'Attacks per Second: {w|1.35}'], ['p', 'Lightning Damage: {l|1 to (300-500)}']];
  assert.deepEqual(damageFirst(voltaxic, []).map(([, t]) => t.split(':')[0]), ['Physical Damage', 'Lightning Damage', 'Chaos Damage', 'Critical Hit Chance', 'Attacks per Second']);
  // In order already: unchanged, nothing said; not a weapon (Facebreaker's unarmed damage after its Armour): left alone.
  const none: string[] = [];
  assert.deepEqual(damageFirst(damageFirst(riptide, []), none), damageFirst(riptide, []));
  assert.deepEqual(none, []);
  const gloves: [string, string][] = [['p', 'Armour: {w|15}'], ['p', 'Physical Damage: {a|8-12}']];
  assert.deepEqual(damageFirst(gloves, none), gloves);
});

test("properties take in the item's own mods poe2db leaves out: flat crit, reload speed, Spirit, all three defences", () => {
  const props = (p: [string, string][], ...mods: string[]): Tooltip => [p, mods.map((m) => ['e', m] as [string, string])];
  const first = (t: Tooltip) => ownModProperties(t).sections[0];
  // Double Vision: 5% and +5% is 10% (listed 10.00%); 0.8 with (15-25)% reload speed is 0.64 to 0.69, rounded down (listed 0.67 at 19%, 0.65 at 23%, 0.64 at 24% and 25%).
  assert.deepEqual(first(props([['p', 'Critical Hit Chance: {w|5%}']], '+5% to Critical Hit Chance')), [['p', 'Critical Hit Chance: {a|10%}']]);
  assert.deepEqual(first(props([['p', 'Critical Hit Chance: {w|5%}']], '+(5-8)% to Critical Hit Chance', '(40-75)% increased Critical Hit Chance')), [['p', 'Critical Hit Chance: {a|(14-22.75)%}']]);
  // Not a local crit mod: left as it is.
  assert.deepEqual(first(props([['p', 'Critical Hit Chance: {w|17%}']], '100% increased Critical Hit chance with Ambushing Skills')), [['p', 'Critical Hit Chance: {w|17%}']]);
  // Already worked out by poe2db (Nebuloch): left as it is.
  assert.deepEqual(first(props([['p', 'Critical Hit Chance: {a|(7-8.75)%}']], '(40-75)% increased Critical Hit Chance')), [['p', 'Critical Hit Chance: {a|(7-8.75)%}']]);
  assert.deepEqual(first(props([['p', 'Reload Time: {w|0.8}']], '24% increased Reload speed')), [['p', 'Reload Time: {a|0.64}']]);
  // A crossbow's attack speed adds to its reload speed: Rampart Raptor's 0.85, (30-40)% increased Attack Speed and 30% reduced Reload speed is 0.77 to 0.85 (listed 0.77 to 0.83);
  // The Last Lament's 1, (10-20)% and (40-60)% reduced, each mod at its own ends, is 1.25 to 2 (listed 1.33 to 1.96).
  assert.deepEqual(first(props([['p', 'Reload Time: {w|0.85}']], '(30-40)% increased Attack Speed', '30% reduced Reload speed')), [['p', 'Reload Time: {a|(0.77-0.85)}']]);
  assert.deepEqual(first(props([['p', 'Reload Time: {w|1}']], '(10-20)% increased Attack Speed', '(40-60)% reduced Reload speed')), [['p', 'Reload Time: {a|(1.25-2)}']]);
  // Whole milliseconds rounded down, then two places as a 32-bit float rounds them: every listed copy of the four (41) fits.
  // Double Vision at 15% is 695 ms, 0.69 on its 10 copies (not 0.70); Penance at 20% reduced Attack Speed is 875 ms, 0.88 (not 0.87); 0.645 is 0.64.
  for (const [base, inc, shown] of [[0.85, 2, 0.83], [0.85, 3, 0.82], [0.85, 6, 0.8], [0.85, 5, 0.81], [0.85, 8, 0.79], [1, -37, 1.59], [1, -49, 1.96], [1, -38, 1.61], [1, -25, 1.33], [0.8, 24, 0.64], [0.8, 23, 0.65], [0.8, 19, 0.67], [0.8, 15, 0.69], [0.7, -20, 0.88], [0.7, -21, 0.89], [0.7, -22, 0.9], [0.7, -24, 0.92], [0.7, -27, 0.96]] as const)
    assert.equal(reloadTime(base, inc), Number(shown.toFixed(2)), `${base} at ${inc}%`);
  // Winter's Bite: "No Physical Damage", no Physical Damage property, as its 10 listed copies.
  const wintersBite = ownModProperties(props([['p', 'Physical Damage: {p|4-7}'], ['p', 'Attacks per Second: {w|1.85}'], ['p', 'Cold Damage: {c|(8-10) to (15-18)}']], 'No Physical Damage', 'Adds (8-10) to (15-18) Cold Damage'));
  assert.deepEqual([wintersBite.sections[0], wintersBite.changed], [[['p', 'Cold Damage: {c|(8-10) to (15-18)}'], ['p', 'Attacks per Second: {w|1.85}']], ['No Physical Damage', 'damage order']]);
  assert.deepEqual(ownModProperties(wintersBite.sections).changed, []);
  // Voltaxic Rift: its base's hidden Chaos damage as a property; a type a mod adds too is said, not guessed.
  const bow = props([['p', 'Physical Damage: {p|45-75}'], ['p', 'Attacks per Second: {a|(1.32-1.38)}'], ['p', 'Lightning Damage: {l|1 to (300-500)}']], 'Adds 1 to (300-500) Lightning Damage', '100% of Lightning Damage Converted to Chaos Damage');
  const voltaxic = ownModProperties(bow, [], [['Chaos', 28, 64]]);
  assert.deepEqual([voltaxic.sections[0], voltaxic.changed], [[['p', 'Physical Damage: {p|45-75}'], ['p', 'Lightning Damage: {l|1 to (300-500)}'], ['p', 'Chaos Damage: {h|28-64}'], ['p', 'Attacks per Second: {a|(1.32-1.38)}']], ['Chaos Damage', 'damage order']]);
  assert.deepEqual(ownModProperties(voltaxic.sections, [], [['Chaos', 28, 64]]).changed, []);
  assert.deepEqual(ownModProperties(props([['p', 'Attacks per Second: {w|1.3}']], 'Adds 5 to 10 Chaos damage'), [], [['Chaos', 28, 64]]).unsure, ['Chaos Damage (its base and a mod both add it)']);
  // Reduced reload speed takes longer, least first.
  assert.deepEqual(first(props([['p', 'Reload Time: {w|1}']], '(40-60)% reduced Reload speed')), [['p', 'Reload Time: {a|(1.67-2.5)}']]);
  // Font of Power: 100 and (30-50)% is 130 to 150 (listed 142 at 42%); Hand of Weeping Black: none.
  assert.deepEqual(first(props([['p', 'Spirit: {w|100}']], '(30-50)% increased Spirit')), [['p', 'Spirit: {a|(130-150)}']]);
  assert.deepEqual(first(props([['p', 'Spirit: {w|100}']], '50% reduced Spirit')), [['p', 'Spirit: {a|50}']]);
  assert.deepEqual(ownModProperties(props([['p', 'Spirit: {w|100}']], 'Has No Spirit')).sections, [[['e', 'Has No Spirit']]]);
  // Alkem Eira: 25% Block chance and (15-20)% increased Block chance, 28 to 30 on its listed copies.
  assert.deepEqual(first(props([['p', 'Block chance: {w|25%}'], ['p', 'Armour: {a|(13-15)}']], '(15-20)% increased Block chance')), [['p', 'Block chance: {a|(28-30)%}'], ['p', 'Armour: {a|(13-15)}']]);
  // Benevolence: its own Chaos damage as a property after Physical Damage, as its listed copies show it; one poe2db has is left.
  const benevolence = props([['p', 'Physical Damage: {p|40-54}'], ['p', 'Critical Hit Chance: {a|(15-20)%}'], ['p', 'Attacks per Second: {w|1.45}']], 'Adds (73-157) to (271-367) Chaos damage');
  const added = ownModProperties(benevolence);
  assert.deepEqual(added.sections[0], [['p', 'Physical Damage: {p|40-54}'], ['p', 'Chaos Damage: {h|(73-157) to (271-367)}'], ['p', 'Critical Hit Chance: {a|(15-20)%}'], ['p', 'Attacks per Second: {w|1.45}']]);
  assert.deepEqual([added.changed, ownModProperties(added.sections).changed], [['Chaos Damage'], []]);
  const fire = props([['p', 'Physical Damage: {p|10-20}'], ['p', 'Attacks per Second: {w|1.5}']], 'Adds (8-12) to (16-20) Cold Damage', 'Adds 1 to (40-50) Lightning Damage');
  assert.deepEqual(first(fire), [['p', 'Physical Damage: {p|10-20}'], ['p', 'Elemental Damage: {c|(8-12) to (16-20)}, {l|1 to (40-50)}'], ['p', 'Attacks per Second: {w|1.5}']]);
  // Two or more elements are one Elemental Damage property after Physical Damage, Fire, Cold, Lightning (Matsya's listed copies: Cold, then Lightning); once is enough.
  const periphery = props(
    [['p', 'Physical Damage: {p|41-76}'], ['p', 'Attacks per Second: {a|(1.35-1.43)}'], ['p', 'Lightning Damage: {l|(1-8) to (123-152)}'], ['p', 'Fire Damage: {f|(48-59) to (75-97)}'], ['p', 'Cold Damage: {c|(35-53) to (65-80)}']],
    'Adds (48-59) to (75-97) Fire Damage',
    'Adds (35-53) to (65-80) Cold Damage',
    'Adds (1-8) to (123-152) Lightning Damage',
  );
  const merged = ownModProperties(periphery);
  assert.deepEqual(merged.sections[0], [
    ['p', 'Physical Damage: {p|41-76}'],
    ['p', 'Elemental Damage: {f|(48-59) to (75-97)}, {c|(35-53) to (65-80)}, {l|(1-8) to (123-152)}'],
    ['p', 'Attacks per Second: {a|(1.35-1.43)}'],
  ]);
  assert.deepEqual([merged.changed, ownModProperties(merged.sections).changed], [['Elemental Damage'], []]);
  // One element stays its own line, right after Physical Damage.
  assert.deepEqual(first(props([['p', 'Physical Damage: {p|6-11}'], ['p', 'Attacks per Second: {w|1.6}'], ['p', 'Cold Damage: {c|(8-10) to (13-15)}']], 'Adds (8-10) to (13-15) Cold Damage'))[1], ['p', 'Cold Damage: {c|(8-10) to (13-15)}']);
  // Facebreaker: gloves' own unarmed damage, after their defences, as all 10 listed copies show it; a weapon's is left to its own property.
  const facebreaker = props([['p', 'Armour: {w|15}']], "Has 8 to 12 Physical damage, +3 to +4 per Boss's Face Broken", '(30-50)% increased Stun Buildup');
  const unarmed = ownModProperties(facebreaker);
  assert.deepEqual([unarmed.sections[0], unarmed.changed], [[['p', 'Armour: {w|15}'], ['p', 'Physical Damage: {a|8-12}']], ['unarmed Physical Damage']]);
  assert.deepEqual(ownModProperties(unarmed.sections).changed, []);
  assert.deepEqual(first(props([['p', 'Physical Damage: {p|10-20}'], ['p', 'Attacks per Second: {w|1.5}']], 'Has 8 to 12 Physical damage')), [['p', 'Physical Damage: {p|10-20}'], ['p', 'Attacks per Second: {w|1.5}']]);
  // Not on a ring (no Attacks per Second): its added damage is to Attacks, no property.
  assert.deepEqual(first(props([['p', 'Spirit: {w|10}']], 'Adds 1 to 4 Lightning damage')), [['p', 'Spirit: {w|10}']]);
  // Palm of the Dreamer: 100% reduced comes to 0, and its 10 listed copies show no Spirit line.
  assert.deepEqual(ownModProperties(props([['p', 'Spirit: {w|100}']], '100% reduced Spirit')), { sections: [[['e', '100% reduced Spirit']]], changed: ['Spirit'], unsure: [] });
  // Ab Aeterno (Grand Cuisses 89, 81, 25), each range rounded down.
  assert.deepEqual(first(props([['p', 'Armour: {w|89}'], ['p', 'Evasion Rating: {w|81}'], ['p', 'Energy Shield: {w|25}']], '(200-250)% increased Armour, Evasion and Energy Shield')), [
    ['p', 'Armour: {a|(267-311)}'],
    ['p', 'Evasion Rating: {a|(243-283)}'],
    ['p', 'Energy Shield: {a|(75-87)}'],
  ]);
  // Atziri's Splendour (Sacrificial Regalia 273, 248, 76; a listed copy with Armour alone raised shows Evasion 248 and Energy Shield 76): its defence
  // is one of seven, so each spans them all, from its base (a roll that doesn't raise it) to the most (300%), whichever of the seven poe2db shows.
  const defences: [string, string][] = [['p', 'Armour: {w|273}'], ['p', 'Evasion Rating: {w|248}'], ['p', 'Energy Shield: {w|76}']];
  for (const roll of GAME.alternatives[0])
    assert.deepEqual(ownModProperties(props(defences, roll), GAME.alternatives).sections[0], [
      ['p', 'Armour: {a|(273-1092)}'],
      ['p', 'Evasion Rating: {a|(248-992)}'],
      ['p', 'Energy Shield: {a|(76-304)}'],
    ]);
  // Without the group, the one roll shown, as before.
  assert.deepEqual(first(props(defences, '(80-120)% increased Armour, Evasion and Energy Shield'))[0], ['p', 'Armour: {a|(491-600)}']);
});

test('a correction adds a missing line after its neighbour, drops one, sets one in place of several and the requirement; done twice, it has nothing left to do', () => {
  const corpsewade: Tooltip = [
    [['p', 'Armour: {a|(74-85)}']],
    [['r', '{w|Level 52}, {w|17 Str}']],
    [['i', 'Grants Skill: Level 13 Decompose'], ['i', 'Grants Skill: Level 13 Decompose']],
    [['e', '10% increased Movement Speed'], ['e', 'Grants Skill: Decompose'], ['e', 'Trigger Decompose every 1.2 metres travelled']],
  ];
  const fixed = corrected(corpsewade, CORRECTIONS.Corpsewade);
  assert.deepEqual(fixed.sections, [
    [['p', 'Armour: {a|(74-85)}']],
    [['r', '{w|Level 11}, {w|17 Str}']],
    [['i', 'Grants Skill: Level (4-20) Decompose']],
    [['e', '10% increased Movement Speed'], ['e', 'Trigger Decompose every 1.2 metres travelled']],
  ]);
  assert.deepEqual(fixed.failed, []);
  const again = corrected(fixed.sections, CORRECTIONS.Corpsewade);
  assert.deepEqual([again.sections, again.done], [fixed.sections, []]);
  // The Burden of Shadows: the requirement its listed copies show.
  assert.deepEqual(corrected([[['r', '{w|Level 78}, {w|46 Int}']]], CORRECTIONS['The Burden of Shadows']).sections, [[['r', '{w|Level 56}, {w|46 Int}']]]);
  // Duskblight: its granted Impurity stays, the mod line beside it goes.
  const duskblight: Tooltip = [[['i', 'Grants Skill: Level 14 Impurity']], [['e', '(20-25)% increased Movement Speed'], ['e', 'Grants Skill: Impurity']]];
  const dusk = corrected(duskblight, CORRECTIONS.Duskblight);
  assert.deepEqual(dusk.sections, [[['i', 'Grants Skill: Level 14 Impurity']], [['e', '(20-25)% increased Movement Speed']]]);
  assert.deepEqual(corrected(dusk.sections, CORRECTIONS.Duskblight).done, []);
  const killjoy: Tooltip = [[['e', '(20-30)% increased Critical Damage Bonus'], ['e', 'Flasks do not recover Life']]];
  assert.deepEqual(corrected(killjoy, CORRECTIONS.Killjoy).sections, [[['e', '(20-30)% increased Critical Damage Bonus'], ['e', 'Gain (25-35) Life per enemy killed'], ['e', 'Flasks do not recover Life']]]);
  // Doryani's Prototype: its Lightning Resistance after the Life line, as listed.
  assert.deepEqual(corrected([[['e', '+(60-80) to maximum Life'], ['e', '+100% of Armour also applies to Lightning Damage']]], CORRECTIONS["Doryani's Prototype"]).sections, [
    [['e', '+(60-80) to maximum Life'], ['e', '(-40--20)% to Lightning Resistance'], ['e', '+100% of Armour also applies to Lightning Damage']],
  ]);
  assert.match(corrected([[['e', 'Flasks do not recover Life']]], CORRECTIONS.Killjoy).failed[0], /no "\(20-30\)% increased Critical Damage Bonus"/);
  assert.deepEqual(corrected([[['r', '{w|Level 65}']], [['e', '25% increased Light Radius']]], CORRECTIONS.Igniferis).sections, [[['e', '25% increased Light Radius']]]);
  // Earthbound: no requirement and no Lightning Bolt trigger, as its listed copies show; its Spark trigger stays.
  const earthbound = corrected(
    [[['r', '{w|Level 55}']], [['i', 'Grants Skill: Level 13 Lightning Bolt']], [['e', 'Trigger Lightning Bolt Skill on Critical Hit'], ['e', 'Trigger Spark Skill on killing a Shocked Enemy']]],
    CORRECTIONS.Earthbound,
  );
  assert.deepEqual(earthbound.sections, [[['i', 'Grants Skill: Level 13 Lightning Bolt']], [['e', 'Trigger Spark Skill on killing a Shocked Enemy']]]);
  // Adonia's Ego: Pinnacle of Power at no level, and its Maximum Power Charges across 0, after the line before it on the copies.
  const adonia = corrected(
    [[['i', 'Grants Skill: Power Siphon'], ['i', 'Grants Skill: Level 15 Pinnacle of Power']], [['e', '(15-30)% increased Cast Speed'], ['e', '-10% to all Elemental Resistances per Power Charge']]],
    CORRECTIONS["Adonia's Ego"],
  );
  assert.deepEqual(adonia.sections, [
    [['i', 'Grants Skill: Power Siphon'], ['i', 'Grants Skill: Pinnacle of Power']],
    [['e', '(15-30)% increased Cast Speed'], ['e', '-10% to all Elemental Resistances per Power Charge'], ['e', '(-1-1) to Maximum Power Charges']],
  ]);
  // Eshtera's Path: a requirement where poe2db has none, after any properties.
  assert.deepEqual(corrected([[['e', '+(10-20) to all Attributes']], [['f', 'During the Winter of the World']]], CORRECTIONS["Eshtera's Path"]).sections, [
    [['r', '{w|Level 40}']],
    [['e', '+(10-20) to all Attributes']],
    [['f', 'During the Winter of the World']],
  ]);
  assert.deepEqual(corrected([[['p', 'Armour: {w|15}']], [['e', 'x']]], { evidence: '', requires: '{w|Level 40}' }).sections, [[['p', 'Armour: {w|15}']], [['r', '{w|Level 40}']], [['e', 'x']]]);
  // Marohi Erqi: its own implicit, not its base's.
  assert.deepEqual(corrected([[['i', 'Warcries Empower an additional Attack']]], CORRECTIONS['Marohi Erqi']).sections, [[['i', 'Crushes Enemies on Hit']]]);
  // Serle's Grit: 100 Str, as its 10 listed copies show.
  const serle = corrected([[['r', '{w|Level 47}']]], CORRECTIONS["Serle's Grit"]);
  assert.deepEqual(serle.sections, [[['r', '{w|Level 47}, {w|100 Str}']]]);
  assert.deepEqual(corrected(serle.sections, CORRECTIONS["Serle's Grit"]).done, [], "Serle's Grit: done twice, nothing left");
  // Riptide: its base's requirement, as its 10 listed copies show.
  assert.deepEqual(corrected([[['r', '{w|Level 65}, {w|29 Str}, {w|71 Dex}, {w|50 Int}']]], CORRECTIONS.Riptide).sections, [[['r', '{w|Level 51}, {w|29 Str}, {w|71 Dex}, {w|50 Int}']]]);
  for (const [name, fixed] of [['Earthbound', earthbound], ["Adonia's Ego", adonia]] as const) assert.deepEqual(corrected(fixed.sections, CORRECTIONS[name]).done, [], `${name}: done twice, nothing left`);
});

test("a line that rolls one of several choices says so, in the game's words where it has them; every roll the game has is found; done twice, nothing left to do", () => {
  const roll = (name: string, lines: [string, string][]) => {
    const once = corrected([lines], RANDOM_ROLLS[name], GAME);
    const twice = corrected(once.sections, RANDOM_ROLLS[name], GAME);
    assert.deepEqual([once.failed, twice.done, twice.failed, twice.sections], [[], [], [], once.sections], `${name}: once is enough`);
    return once.sections[0].map(([, line]) => line);
  };
  // poe2db's lines as they were stored, then the game's other rolls.
  for (const who of ['Sorceress', 'Warrior', 'Ranger', 'Mercenary', 'Templar', 'Shadow'])
    assert.deepEqual(roll('Split Personality', [['e', `Can Allocate Passive Skills from the ${who}'s starting point`]]), ['Can Allocate Passive Skills from the starting point of one random Class']);
  for (const who of ['Vorana', 'Medved', 'Olroth'])
    assert.deepEqual(roll('Heroic Tragedy', [['e', `Remembrancing (100-8000) songworthy deeds by the line of ${who}\nPassives in radius are Conquered by the Kalguur`]]), [
      'Remembrancing (100-8000) songworthy deeds by the line of one random Kalguuran\nPassives in radius are Conquered by the Kalguur',
    ]);
  for (const who of ['Amanamu', 'Kulemak', 'Kurgal', 'Tecrod', 'Ulaman'])
    assert.deepEqual(roll('Undying Hate', [['e', `Glorifying the defilement of (79-30977) souls in tribute to ${who}\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable`]]), [
      'Glorifying the defilement of (79-30977) souls in tribute to one random Abyssal\nPassives in radius are Conquered by the Abyssals\nDesecration makes this item unstable',
    ]);
  for (const biome of ['Water', 'Mountain', 'Grass', 'Forest', 'Swamp', 'Desert'])
    assert.deepEqual(roll('Mastered Domain', [['e', `Map also counts as a ${biome} Map`]]), ['Map also counts as a Map of one random Biome']);
  for (const ring of ['Very Small', 'Small', 'Medium-Small', 'Medium', 'Medium-Large', 'Large', 'Very Large', 'Massive'])
    assert.deepEqual(roll('Controlled Metamorphosis', [['e', `Only affects Passives in ${ring} Ring`]]), ['Only affects Passives in one random Ring']);
  // Prism of Belief: the range of the game's mod listed copies show, 1 to 2.
  for (const range of ['(1-3)', '(1-2)', '1', '2']) assert.deepEqual(roll('Prism of Belief', [['e', `+${range} to Level of all Skills`]]), ['+(1-2) to Level of one random Skill']);
  // Sunsplinter: its two rolls, each element's share of each, in every mix.
  const levels = [[1, 1, 2], [1, 2, 1], [2, 1, 1]];
  const resistances = [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]];
  for (const l of levels)
    for (const r of resistances)
      assert.deepEqual(
        roll('Sunsplinter', [
          ['e', '(100-300)% increased Evasion Rating'],
          ...['Fire', 'Cold', 'Lightning'].map((e, i): [string, string] => ['e', `+${l[i]} to Level of all ${e} Skills`]),
          ...['Fire', 'Cold', 'Lightning'].map((e, i): [string, string] => ['e', `+${r[i]}% to Maximum ${e} Resistance`]),
        ]),
        [
          '(100-300)% increased Evasion Rating',
          '+2 to Level of all Skills of one random Element',
          '+1 to Level of all Skills of the other two Elements',
          '+3% to one random Maximum Elemental Resistance',
          '+2% to another random Maximum Elemental Resistance',
          '+1% to the remaining Maximum Elemental Resistance',
        ],
      );
  // Atziri's Splendour: any of its seven defence mods, beside its Soul Core line.
  for (const defences of Object.values(GAME.rolls).flat().filter((l) => /^\(\d+-\d+\)% increased (Armour|Evasion|Energy)/.test(l)))
    assert.deepEqual(roll("Atziri's Splendour", [['e', defences], ['e', 'This item gains bonuses from Socketed Soul Cores as though it was also a [Random socketable equipment type]']]), [
      '(200-300)% increased one of Armour, Evasion or Energy Shield, (120-180)% increased two of them, or (80-120)% increased all three',
      'This item gains bonuses from Socketed Soul Cores as though it was also one random Equipment type',
    ]);
  // Darkness Enthroned: poe2db's one type, or any of the game's, is one random Equipment type.
  for (const type of ['a Body Armour', 'a Shield', 'Boots', 'Gloves', 'a Helmet'])
    assert.deepEqual(roll('Darkness Enthroned', [['e', `This item gains bonuses from Socketed Items as though it was ${type}`]]), ['This item gains bonuses from Socketed Items as though it was one random Equipment type']);
  // Megalomaniac, as poe2db had it and as the last passes left it (fetch-data keeps the stored tooltip, poe2db's having no mods): two lines, not three.
  for (const was of ['Allocates Passive Skill', 'Allocates one random Passive Skill', 'Allocates one random Notable Passive Skill'])
    assert.deepEqual(roll('Megalomaniac', [['e', was], ['e', was], ['e', was]]), Array(2).fill('Allocates one random Notable Passive Skill'));
  assert.deepEqual(
    roll('Megalomaniac', [['e', 'Allocates one random Notable Passive Skill'], ['e', 'Allocates one random Notable Passive Skill'], ['e', 'Allocates one random Notable Passive Skill'], ['c', 'Corrupted']]),
    ['Allocates one random Notable Passive Skill', 'Allocates one random Notable Passive Skill', 'Corrupted'],
    'the stored tooltip: its Corrupted line stays',
  );
  assert.deepEqual(roll('Byrnabas', [['e', '+(30-40)% to Cold or Lightning Resistance'], ['e', 'Cannot be Chilled or Shocked']]), ['+(30-40)% to Cold or Lightning Resistance', 'Cannot be Chilled, or Cannot be Shocked'], 'as the last pass left it');
  // The game's mods read as these lines say, or the run stops.
  const changed = (rolls: Record<string, string[]>) => ({ ...GAME, rolls: { ...GAME.rolls, ...rolls } });
  assert.deepEqual(sharedOut(GAME, /^UniqueMaximumElementalResistances\d+$/, /^\+(\d+)% to Maximum (\w+) Resistance$/), [3, 2, 1]);
  assert.throws(() => sharedOut(changed({ UniqueAdditionalElementalGemLevels3: ['+2 to Level of all Fire Skills', '+2 to Level of all Cold Skills', '+1 to Level of all Lightning Skills'] }), /^UniqueAdditionalElementalGemLevels\d+$/, /^\+(\d+) to Level of all (\w+) Skills$/), /same values/);
  assert.throws(() => splendour(changed({ UniqueAtziriSplendourEvasion1: ['(150-250)% increased Evasion Rating'] })), /one range/);
  for (const curse of ['[Random Curse]', 'Despair', 'Temporal Chains'])
    assert.deepEqual(roll('Cursecarver', [['e', `+4 to Level of ${curse} Skills`]]), ['+4 to Level of all Skills of one random Curse']);
  assert.deepEqual(roll('Flesh Crucible', [['e', 'Random 1 Keystone Passive Skill [1,38]'], ['e', '(20-10)% less [random stat]']]), ['One random Keystone Passive Skill', '(10-20)% less of one random stat']);
  assert.deepEqual(roll('Mageblood', [['e', "Legacy of Mage's Legacy"], ['e', "Legacy of Mage's Legacy"], ['e', 'All Mage\'s Legacies have (25-50)% increased effect per duplicate Mage\'s Legacy you have']]), [
    "One random Mage's Legacy",
    "One random Mage's Legacy",
    "All Mage's Legacies have (25-50)% increased effect per duplicate Mage's Legacy you have",
  ], 'as many lines as there were');
  // The game's own words: an unrevealed Desecrated modifier, the desecrations left, a random Spirit.
  // The Unborn Lich: of 16 listed copies 9 have two prefixes and two suffixes, 7 three and one; the third is either, both whole (as Byrnabas').
  assert.deepEqual(roll('The Unborn Lich', [['e', '[Custom Desecrated prefix]'], ['e', "[Lich's Desecrated prefix]"], ['e', "[Lich's Desecrated suffix]"], ['e', "[Lich's Desecrated suffix]"]]), [
    'Desecrated Prefix',
    'Desecrated Prefix',
    'Desecrated Prefix, or Desecrated Suffix',
    'Desecrated Suffix',
  ]);
  // Grip of Kulemak: each picture the ring desecrated so many times (all 9 copies on its fifth carry 4 mods more than its own two).
  assert.deepEqual(roll('Grip of Kulemak', [['e', '[Can gain 1 custom Desecrated Modifiers]']]), ['Has 1 random Desecrated Modifier']);
  assert.deepEqual(roll('Grip of Kulemak', [['e', '[Can gain 3 custom Desecrated Modifiers]']]), ['Has 3 random Desecrated Modifiers']);
  assert.deepEqual(roll('Grip of Kulemak', [['e', 'Can be Desecrated 4 Times.']]), ['Has 4 random Desecrated Modifiers'], 'the stored line too');
  assert.deepEqual(roll('Grip of Kulemak', [['e', 'Has 4 random Desecrated Modifiers']]), ['Has 4 random Desecrated Modifiers'], 'once is enough');
  // Rite of Passage: the game's line for a random Spirit, for as long as one Spirit's own mod lasts (10 to 20; its 10 listed copies 10 to 19).
  assert.deepEqual(roll('Rite of Passage', [['e', 'Possessed by Spirit Of The [Azmeri Spirit] for (10\u201320) seconds on use']]), ['Possessed by a random Spirit for (10-20) seconds on use']);
  assert.deepEqual(roll('Rite of Passage', [['e', 'Possessed by a random Spirit for 20 seconds on use']]), ['Possessed by a random Spirit for (10-20) seconds on use']);
  assert.throws(() => spiritPossession({ rolls: { UniqueCharmRandomPossess1: ['Possessed by a random Spirit for 20 seconds on use'] } }), /possession mods/, 'no Spirits read: the run stops');
  // From Nothing: a random Keystone, worded after Megalomaniac's (all 10 listed copies name one).
  const fromNothing = 'Passives in Radius of one random Keystone Passive Skill can be Allocated\nwithout being connected to your tree';
  assert.deepEqual(roll('From Nothing', [['e', 'Passives in Radius of Passive Skill can be Allocated\nwithout being connected to your tree']]), [fromNothing]);
  // Byrnabas: one tooltip, either element, in the place of the Cold lines; the second line both whole, not read as both.
  assert.equal(either('Cannot be Chilled', 'Cannot be Shocked'), 'Cannot be Chilled or Shocked');
  assert.throws(() => either('Cannot be Chilled', 'You cannot be Shocked'), /more than one word/);
  assert.deepEqual(
    roll('Byrnabas', [
      ['e', '+(40-60) to maximum Mana'],
      ['e', '+(30-40)% to Cold Resistance'],
      ['e', '+(30-40)% to Lightning Resistance'],
      ['e', '(7-12) Life Regeneration per second'],
      ['e', 'Cannot be Chilled'],
      ['e', 'Cannot be Shocked'],
      ['e', 'Storm Skills have +1 to Limit'],
    ]),
    ['+(40-60) to maximum Mana', '+(30-40)% to Cold or Lightning Resistance', '(7-12) Life Regeneration per second', 'Cannot be Chilled, or Cannot be Shocked', 'Storm Skills have +1 to Limit'],
  );
  // Since 1.0.1 poe2db shows Byrnabas' Lightning version alone.
  assert.deepEqual(roll('Byrnabas', [['e', '+(30-40)% to Lightning Resistance'], ['e', 'Cannot be Shocked']]), ['+(30-40)% to Cold or Lightning Resistance', 'Cannot be Chilled, or Cannot be Shocked']);
  // 1.0.1's uniques, of which poe2db shows one copy's roll.
  assert.deepEqual(roll('Gatecrasher', [['e', 'Loads an additional bolt']]), ['Loads (1-3) additional bolts']);
  assert.deepEqual(
    roll('Anoint in Blood', [['e', 'Cannot be applied to Hunting Grounds'], ['e', 'Map contains Xilozoma, the Maw-Beast and many packs of beasts infused with the elements']]),
    ['Cannot be applied to Hunting Grounds', 'Has 1 random Map Modifier'],
  );
  // A line it no longer finds is said.
  assert.match(corrected([[['e', 'Something else']]], RANDOM_ROLLS['Mastered Domain'], GAME).failed[0], /no line like/);
});

// The twelfth pass (December 2026): the game's words, rounding and order where poe2db's differ.

const WORDS = {
  runicWard: 'Runic Ward',
  wardCost: '{0} Ward',
  mirrored: 'Mirrored',
  variableRadius: 'Variable',
  seconds: [
    ['Recovers {0} Life over {1} Second', 'Recovers {0} Life over {1} Seconds'],
    ['Recovers {0} Mana over {1} Second', 'Recovers {0} Mana over {1} Seconds'],
    ['Lasts {0} Second', 'Lasts {0} Seconds'],
  ] as [string, string][],
};

test("the game's words on a tooltip: tags read as players see them, requirements number first and whole, a jewel's radius, Runic Ward, seconds", () => {
  // Oisín's Oath: GemEffects' SupportText has "[Elementaldamage|Elemental]"; poe2db's own placeholders stay.
  assert.equal(withoutTags('Leech Mana based on [Elementaldamage|Elemental] damage'), 'Leech Mana based on Elemental damage');
  assert.equal(withoutTags('+4 to Level of [Random Curse] Skills'), '+4 to Level of [Random Curse] Skills');
  // Requirements: Chober Chaber's "Int 100" is "100 Int" (all 1,812 listed values number first); The Rat Cage's 40.5 is whole.
  assert.equal(requirements('{w|Level 33}, {w|60 Str}, {a|Int 100}'), '{w|Level 33}, {w|60 Str}, {a|100 Int}');
  assert.equal(requirements('{w|Level 33}, {a|40.5 Dex}'), '{w|Level 33}, {a|40 Dex}');
  assert.equal(requirements('{w|Level 28}, {a|37 Str}, {a|Dex 50}'), '{w|Level 28}, {a|37 Str}, {a|50 Dex}');
  // A jewel's radius by its name (every listed copy), "Variable" for one that picks its ring (Controlled Metamorphosis' 15).
  assert.equal(propertyWords('Radius: {w|Small (1000)}', WORDS, false), 'Radius: {w|Small}');
  assert.equal(propertyWords('Radius: {w|Very Large (1500)}', WORDS, false), 'Radius: {w|Very Large}');
  assert.equal(propertyWords('Radius: {w|Very Small (800)}', WORDS, true), 'Radius: {a|Variable}');
  // Ward is the game's Runic Ward (ItemDisplayArmourWard); a cost in it the cost type's own words (CostTypes' "{0} Ward"):
  // all 6 of Mórrigan's Insight's copies show "Cost: 0 Ward"; a stored "Runic Ward" cost goes back to it.
  assert.equal(propertyWords('Ward: {a|(50-100)}', WORDS, false), 'Runic Ward: {a|(50-100)}');
  assert.equal(propertyWords('Cost: {w|0 Ward}', WORDS, false), 'Cost: {w|0 Ward}');
  assert.equal(propertyWords('Cost: {w|0 Runic Ward}', WORDS, false), 'Cost: {w|0 Ward}');
  // Seconds: plural but for 1 (ClientStrings ItemDisplayFlask…NSeconds).
  assert.equal(propertyWords('Lasts {w|3} Second', WORDS, false), 'Lasts {w|3} Seconds');
  assert.equal(propertyWords('Lasts {w|1} Second', WORDS, false), 'Lasts {w|1} Second');
  assert.equal(propertyWords('Recovers {a|(37-55.5)} Mana over {w|2} Second', WORDS, false), 'Recovers {a|(37-55.5)} Mana over {w|2} Seconds');
  assert.equal(propertyWords('Recovers {w|710} Life over {w|5} Second', WORDS, false), 'Recovers {w|710} Life over {w|5} Seconds');
  // Through gameTooltip: Weapon Range and Base Movement Speed go (none of the 1,672 listed copies shows either); once is enough.
  const game = { ...GAME, words: WORDS };
  const jewel: Tooltip = [
    [['p', 'Limited To: {w|1}'], ['p', 'Radius: {w|Very Small (800)}']],
    [['e', 'Only affects Passives in Small Ring'], ['e', 'Passives in Radius can be Allocated without being connected to your tree']],
  ];
  const once = gameTooltip(jewel, game);
  assert.deepEqual(once.sections[0], [['p', 'Limited to: {w|1}'], ['p', 'Radius: {a|Variable}']]);
  assert.deepEqual(gameTooltip(once.sections, game).changed, []);
  const shield = gameTooltip([[['p', 'Block chance: {w|26%}'], ['p', 'Base Movement Speed: {w|-0.03}'], ['p', 'Ward: {a|(50-100)}'], ['p', 'Weapon Range: {w|1.3}']], [['r', '{w|Level 60}, {a|Int 100}']]], game);
  assert.deepEqual(shield.sections, [[['p', 'Block chance: {w|26%}'], ['p', 'Runic Ward: {a|(50-100)}']], [['r', '{w|Level 60}, {a|100 Int}']]]);
  assert.deepEqual(gameTooltip(shield.sections, game).changed, []);
});

test('the game writes crit, attacks per second and reload time with two places, attacks per second from whole milliseconds, a defence in 32-bit floats rounded', () => {
  // All 346 single crits, 423 attacks per second and 78 reload times listed have two places.
  assert.equal(inTwoPlaces('Critical Hit Chance: {w|5%}'), 'Critical Hit Chance: {w|5.00%}');
  assert.equal(inTwoPlaces('Critical Hit Chance: {a|(20-22.5)%}'), 'Critical Hit Chance: {a|(20.00-22.50)%}');
  assert.equal(inTwoPlaces('Attacks per Second: {w|1.4}'), 'Attacks per Second: {w|1.40}');
  assert.equal(inTwoPlaces('Reload Time: {a|(0.88-1)}'), 'Reload Time: {a|(0.88-1.00)}');
  assert.equal(inTwoPlaces('Block chance: {w|26%}'), 'Block chance: {w|26%}');
  // Attacks per second: whole milliseconds, rounded down (all 158 listed copies with a local attack speed mod).
  assert.equal(attacksPerSecond(909, -35), 0.72, "Marohi Erqi's 0.715 is 0.72 on its 10 copies");
  assert.equal(attacksPerSecond(645, 10), 1.71, "Bluetongue's 1.705 is 1.71 on its 10 copies");
  assert.equal(attacksPerSecond(769, 18), 1.54, 'Edge of Confluence at 18%: 1.534 straight, 1.54 listed');
  assert.equal(attacksPerSecond(714, 0), 1.4);
  // A defence: 32-bit floats, rounded (all 583 listed defence values); exact halves both ways, as the floats fall.
  assert.equal(defenceValue(25, 86), 46, "Coat of Red: 46.5, listed 46");
  assert.equal(defenceValue(25, 90), 48, "Coat of Red: 47.5, listed 48");
  assert.equal(defenceValue(75, 118), 163, "Atsak's Sight: 163.5, listed 163");
  assert.equal(defenceValue(75, 122), 167, "Atsak's Sight: 166.5, listed 167");
  assert.equal(defenceValue(11, 50), 17, "Jarngreipr's Evasion: poe2db's 16.5");
  assert.equal(defenceValue(260, 93), 502);
  // Through ownModProperties, from the game's base: Jarngreipr's (Ringmail Gauntlets 14, 11) and a range.
  const jarn: Tooltip = [[['p', 'Armour: {a|21}'], ['p', 'Evasion Rating: {a|16.5}']], [['e', '50% increased Armour and Evasion']]];
  const own = ownModProperties(jarn, [], [], { defences: [14, 11, 0, 0] });
  assert.deepEqual(own.sections[0], [['p', 'Armour: {a|21}'], ['p', 'Evasion Rating: {a|17}']]);
  assert.deepEqual(ownModProperties([[['p', 'Evasion Rating: {a|(98-116)}']], [['e', '(70-100)% increased Evasion Rating']]], [], [], { defences: [0, 58, 0, 0] }).sections[0], [['p', 'Evasion Rating: {a|(99-116)}']], 'Killjoy: 98.6 is 99');
  // Abyssus' "(200-300)% increased Armour" is also one of Atziri's Splendour's lines, but its own: its range from its own mod.
  assert.deepEqual(ownModProperties([[['p', 'Armour: {a|(879-1172)}']], [['e', '(200-300)% increased Armour']]], GAME.alternatives, [], { defences: [293, 0, 0, 0] }).sections[0], [['p', 'Armour: {a|(879-1172)}']]);
  // One more than a rounding from poe2db's is left and named.
  const far = ownModProperties([[['p', 'Armour: {a|500}']], [['e', '+10 to Armour']]], [], [], { defences: [100, 0, 0, 0] });
  assert.deepEqual([far.sections[0], far.unsure.length], [[['p', 'Armour: {a|500}']], 1]);
  // A weapon has no defence property: Ironbound's flat Armour is the global stat (none of its 10 listed copies shows Armour).
  const ironbound: Tooltip = [[['p', 'Physical Damage: {p|12-20}'], ['p', 'Attacks per Second: {a|(1.21-1.27)}'], ['p', 'Armour: {a|(100-150)}']], [['e', '+(100-150) to Armour'], ['e', '(5-10)% increased Attack Speed']]];
  const bow = ownModProperties(ironbound, [], [], { attackTime: 870 });
  assert.deepEqual(bow.sections, [[['p', 'Physical Damage: {p|12-20}'], ['p', 'Attacks per Second: {a|(1.21-1.27)}']], ironbound[1]]);
  assert.ok(bow.changed.includes('weapon defence'));
  assert.deepEqual(ownModProperties(bow.sections, [], [], { attackTime: 870 }).changed, [], 'once is enough');
  assert.equal(ownModProperties(ironbound).sections[0].length, 3, "a base the game isn't asked about keeps it");
  // "Cannot Block" leaves no Block chance: Saffell's Frame's 10 listed copies show Armour and Energy Shield alone.
  const saffell: Tooltip = [[['p', 'Block chance: {w|25%}'], ['p', 'Armour: {w|34}'], ['p', 'Energy Shield: {w|12}']], [['e', 'Cannot Block'], ['e', 'Modifiers to Maximum Block Chance instead apply to Maximum Resistances']]];
  const frame = ownModProperties(saffell);
  assert.deepEqual([frame.sections, frame.changed], [[[['p', 'Armour: {w|34}'], ['p', 'Energy Shield: {w|12}']], saffell[1]], ['Cannot Block']]);
  assert.deepEqual(ownModProperties(frame.sections).changed, [], 'once is enough');
  assert.equal(ownModProperties([saffell[0], [['e', 'Cannot Block while Shocked']]]).sections[0].length, 3, 'a line that only says it in part keeps it');
  // Attacks per second from the base's time and the item's mods.
  assert.deepEqual(ownModProperties([[['p', 'Attacks per Second: {a|0.715}']], [['e', '35% reduced Attack Speed']]], [], [], { attackTime: 909 }).sections[0], [['p', 'Attacks per Second: {a|0.72}']]);
  assert.deepEqual(ownModProperties([[['p', 'Attacks per Second: {a|(1.15-1.32)}']], [['e', '(20-30)% reduced Attack Speed']]], [], [], { attackTime: 606 }).sections[0], [['p', 'Attacks per Second: {a|(1.16-1.32)}']], "Penance: a copy at 27% shows 1.20");
});

test("a lineage gem has the game's description and its skill's name; a gem skill's range with 0 at one end is its one value", () => {
  const changed = new Set<string>();
  const unsure = new Set<string>();
  const gem = { description: 'Supports Skills which Hit enemies.', skills: ['Bone Spire'] };
  // Darktongue's Reproach: poe2db has no description; it comes after the properties and requirements.
  const dark: Tooltip = [[['p', 'Lineage'], ['r', '{w|Level 65}']], [['e', 'Supported Skills cannot cause Pin buildup']], [['t', 'Bone Spire'], ['p', 'Level: {w|(1-20)}']]];
  const once = lineageGem(dark, gem, changed, unsure);
  assert.deepEqual(once, [dark[0], [['d', 'Supports Skills which Hit enemies.']], dark[1], dark[2]]);
  assert.deepEqual(lineageGem(once, gem, new Set(), new Set()), once, 'once is enough');
  // Greatwolf's Bane: "Base" is its stat set's label, the game's skill Bloodmoon Beam; a later title stays.
  const wolf = lineageGem([[['d', 'Old']], [['t', 'Base'], ['p', 'Level: {w|(1-20)}']], [['t', 'Blood Ground']]], { description: 'New', skills: ['Bloodmoon Beam'] }, changed, unsure);
  assert.deepEqual(wolf, [[['d', 'New']], [['t', 'Bloodmoon Beam'], ['p', 'Level: {w|(1-20)}']], [['t', 'Blood Ground']]]);
  assert.deepEqual([...changed], ['gem description', 'gem skill name']);
  // Sevira's Devotion's Blood Ground: one level in the game's table, 605 a minute; poe2db's "(10.1-0)".
  assert.equal(noLevels('Deals (10.1-0) Physical damage per second'), 'Deals 10.1 Physical damage per second');
  assert.equal(noLevels('Deals (0-10.1) Physical damage per second'), 'Deals 10.1 Physical damage per second');
  assert.equal(noLevels('Grants (16-531) Guard'), 'Grants (16-531) Guard');
  // Through gameTooltip, by the gem's name; only in a skill's section.
  const game = { ...GAME, lineage: { "Sevira's Devotion": { description: 'Supports Attacks.', skills: ['Blood Nova'] } } };
  const sevira: Tooltip = [[['p', 'Lineage']], [['d', 'Supports Attacks.']], [['e', 'Deals (10.1-0) Physical damage per second']], [['t', 'Nova'], ['p', 'Level: {w|(1-20)}']], [['t', 'Blood Ground'], ['e', 'Deals (10.1-0) Physical damage per second']]];
  const s1 = gameTooltip(sevira, game, undefined, undefined, undefined, "Sevira's Devotion");
  assert.deepEqual(s1.sections, [sevira[0], sevira[1], [['e', 'Deals (0-10.1) Physical damage per second']], [['t', 'Blood Nova'], ['p', 'Level: {w|(1-20)}']], [['t', 'Blood Ground'], ['e', 'Deals 10.1 Physical damage per second']]]);
  assert.deepEqual(gameTooltip(s1.sections, game, undefined, undefined, undefined, "Sevira's Devotion").changed, []);
});

test("a unique's mod lines in the game's order: its descriptions' order in stat_descriptions, a local or a global one told apart", () => {
  const order = {
    '#% more spell damage': 1011,
    '#% increased cast speed': 1152,
    '#% increased mana regeneration rate': 1200,
    '#% increased chance to shock': 1300,
    '#% reduced spirit': [
      [858, 1, [[-20, -10]]],
      [1640, 0, [[-50, -30]]],
    ],
    '# to accuracy rating': [
      [835, 1, [[50, 100]]],
      [1040, 0, [[50, 100]]],
    ],
    'adds # to # physical damage to attacks': 860,
    'gain #% of damage as extra chaos damage': 922,
  } as Record<string, number | [number, number, [number, number][]][]>;
  // Earthbound: its 10 listed copies show Cast Speed and Mana Regeneration before the chance to Shock; a line with no description keeps its place.
  const earth: Tooltip = [[['e', '(51-62)% more Spell Damage'], ['e', '(20-40)% increased chance to Shock'], ['e', '(10-20)% increased Cast Speed'], ['e', '(20-30)% increased Mana Regeneration Rate'], ['e', 'Trigger Spark Skill on killing a Shocked Enemy']]];
  const sorted = modOrder(earth, order);
  assert.deepEqual(sorted[0].map(([, l]) => l), ['(51-62)% more Spell Damage', '(10-20)% increased Cast Speed', '(20-30)% increased Mana Regeneration Rate', '(20-40)% increased chance to Shock', 'Trigger Spark Skill on killing a Shocked Enemy']);
  assert.deepEqual(modOrder(sorted, order), sorted, 'once is enough');
  // Palm of the Dreamer: its "(10-20)% reduced Spirit" is the local stat's (a unique mod with those numbers), first on all its copies.
  assert.deepEqual(modOrder([[['e', '(10-20)% reduced Spirit'], ['e', 'Gain (5-10)% of Damage as Extra Chaos Damage']]], order)[0][0][1], '(10-20)% reduced Spirit');
  assert.deepEqual(modOrder([[['e', 'Gain (5-10)% of Damage as Extra Chaos Damage'], ['e', '(30-50)% reduced Spirit']]], order)[0][0][1], 'Gain (5-10)% of Damage as Extra Chaos Damage');
  // Accuracy on a weapon is local (835, first); on body armour (Loreweave's copies) global, after the added damage.
  const lines: [string, string][] = [['e', '+(50-100) to Accuracy Rating'], ['e', 'Adds 2 to 12 Physical Damage to Attacks']];
  assert.equal(modOrder([[['p', 'Attacks per Second: {w|1.40}']], lines], order)[1][0][1], '+(50-100) to Accuracy Rating');
  assert.equal(modOrder([[['p', 'Energy Shield: {w|100}']], lines], order)[1][0][1], 'Adds 2 to 12 Physical Damage to Attacks');
  // A gem's skill section, and no order at all: left alone.
  assert.deepEqual(modOrder([[['t', 'Nova'], ...earth[0]]], order), [[['t', 'Nova'], ...earth[0]]]);
  assert.deepEqual(modOrder(earth), earth);
  // Two descriptions it can't tell apart: the later (Pillar of the Caged God's 30 listed copies show Area of Effect before Attack Speed).
  const twice = { '#% increased area of effect for attacks per # intelligence': 500, '#% increased attack speed per # dexterity': [[400, 0, [[1, 1]]], [600, 0, [[1, 1]]]] } as Record<string, number | [number, number, [number, number][]][]>;
  assert.deepEqual(modOrder([[['e', '1% increased Attack Speed per 10 Dexterity'], ['e', '1% increased Area of Effect for Attacks per 10 Intelligence']]], twice)[0].map(([, l]) => l), ['1% increased Area of Effect for Attacks per 10 Intelligence', '1% increased Attack Speed per 10 Dexterity']);
  assert.equal(orderKey('+(10-20)% to {a|Cold} Resistance\nper Socket'), '#% to cold resistance per socket');
});

test("Runic Ward is a value quality raises: Svalinn's poe2db (60-120) at 20% is its mod's (50-100)", () => {
  const svalinn: Tooltip = [[['p', 'Quality: {a|+20%}'], ['p', 'Ward: {a|(60-120)}']], [['e', '+(50-100) to maximum Runic Ward']]];
  const back = withoutQuality(svalinn, new Map(), undefined);
  assert.deepEqual([back.sections[0], back.unsure], [[['p', 'Ward: {a|(50-100)}']], []]);
});

test('corrections: Blood Price has its "Extra blood", Kalandra\'s Touch is Mirrored', () => {
  const blood = corrected([[['e', 'Blood Magic']]], CORRECTIONS['Blood Price'], GAME);
  assert.deepEqual(blood.sections, [[['e', 'Blood Magic'], ['e', 'Extra blood']]]);
  assert.deepEqual(corrected(blood.sections, CORRECTIONS['Blood Price'], GAME).done, []);
  // A line of another kind after a mod: the mark after "Reflects opposite Ring".
  const touch = corrected([[['e', 'Reflects opposite Ring']], [['f', 'Power is a matter of perspective.']]], CORRECTIONS["Kalandra's Touch"], GAME);
  assert.deepEqual(touch.sections, [[['e', 'Reflects opposite Ring'], ['c', 'Mirrored']], [['f', 'Power is a matter of perspective.']]]);
  assert.deepEqual(corrected(touch.sections, CORRECTIONS["Kalandra's Touch"], GAME).done, []);
});

test("every stored tooltip is in the game's words (game-source/tooltips.json) and corrected (scripts/tooltip-corrections.mjs): npm run fetch-data puts them in", () => {
  const root = join(import.meta.dirname, '..');
  const game = JSON.parse(readFileSync(join(root, 'game-source', 'tooltips.json'), 'utf8'));
  const items: { id: string; name: string; kind: string; base: string; variants?: { id: string; base: string }[] }[] = JSON.parse(readFileSync(join(root, 'src', 'data', 'items.json'), 'utf8'));
  const stats: Record<string, Tooltip> = JSON.parse(readFileSync(join(root, 'src', 'data', 'itemStats.json'), 'utf8'));
  const oneOf = valueOneWording(game.valueOne);
  const many = rangeWording(game.rangeWording);
  const off = items.flatMap((it) => [it, ...(it.variants ?? [])].filter((pic) => stats[pic.id] && gameTooltip(stats[pic.id], game, oneOf, many, pic.base, it.name).changed.length).map(() => it.name));
  assert.deepEqual(off, []);
  // The game's value-1 wording from the gem descriptions too (gem_stat_descriptions): Sione's Temper, Tul's Avalanche.
  assert.equal(oneOf('Gain 1 Wildshards on casting Supported Spells'), 'Gain 1 Wildshard on casting Supported Spells');
  assert.equal(oneOf('Supported Spells Echo 1 times per Seal broken'), 'Supported Spells Echo 1 time per Seal broken');
  const unsure = items.flatMap((it) => [it, ...(it.variants ?? [])].flatMap((pic) => (stats[pic.id] ? gameTooltip(stats[pic.id], game, oneOf, many, pic.base, it.name).unsure.map((u) => `${it.name}: ${u}`) : [])));
  assert.deepEqual(unsure, [], 'nothing left open');
  for (const [name, fix] of Object.entries(CORRECTIONS)) {
    const it = items.find((x) => x.name === name);
    assert.ok(it && stats[it.id], `${name} has a tooltip`);
    assert.deepEqual(corrected(stats[it.id], fix, game).done, [], `${name} is corrected`);
  }
  for (const [name, fix] of Object.entries(RANDOM_ROLLS)) {
    const it = items.find((x) => x.name === name);
    const results = [it!, ...(it!.variants ?? [])].filter((pic) => stats[pic.id]).map((pic) => corrected(stats[pic.id], fix, game));
    assert.ok(results.length, `${name} has a tooltip`);
    assert.deepEqual(results.flatMap((r) => r.done), [], `${name} says its random roll in plain words`);
    assert.deepEqual(results[0].failed.filter((f) => results.every((r) => r.failed.includes(f))), [], `${name}: its lines are found`);
  }
  // No placeholder of poe2db's own ("[Random Curse]", "[2 Random Jewel Modifiers]") is left in a mod line.
  const placeholders = items.flatMap((it) => [it, ...(it.variants ?? [])].flatMap((pic) => (stats[pic.id] ?? []).flat().filter(([kind, line]) => 'ie'.includes(kind) && /\[[^\]]*\]/.test(line)).map(([, line]) => `${it.name}: ${line}`)));
  assert.deepEqual(placeholders, []);
  assert.ok(game.valueOne.length > 300 && game.tablets.length >= 5, 'the game gives its wordings');
  // Every unique's mod lines are in the game's order (modOrder; fetch-data's MOD_ORDER).
  // A correction's own order overrides it (Arvil's Wheel, Unforeseen Consequences).
  const ordered = (name: string, t: Tooltip) => {
    const fix = CORRECTIONS[name]?.order;
    return fix ? corrected(modOrder(t, game.modOrder), { evidence: '', order: fix }, game).sections : modOrder(t, game.modOrder);
  };
  const unordered = items.filter((it) => it.kind === 'unique').flatMap((it) => [it, ...(it.variants ?? [])].filter((pic) => stats[pic.id] && JSON.stringify(ordered(it.name, stats[pic.id])) !== JSON.stringify(stats[pic.id])).map(() => it.name));
  assert.deepEqual(unordered, []);
  // Windripper (Greatbow): live copies show the base's properties with its mods, and Level 58, 66 Str, 66 Dex.
  const windripper = stats[items.find((x) => x.name === 'Windripper')!.id];
  assert.ok(windripper[0].some(([kind, line]) => kind === 'p' && line.startsWith('Physical Damage: {a|')));
  assert.ok(windripper.flat().some(([kind, line]) => kind === 'r' && line === '{w|Level 58}, {w|66 Str}, {w|66 Dex}'));
});

// The thirteenth pass (December 2026): flasks and charms from their bases, borrowed requirements, lineage gems' lines, mod order on.

const FLASK_WORDS = {
  ...WORDS,
  recovery: {
    Life: { over: ['Recovers {0} Life over {1} Second', 'Recovers {0} Life over {1} Seconds'], every: ['Recovers {0} Life every {1} Second', 'Recovers {0} Life every {1} Seconds'] },
    Mana: { over: ['Recovers {0} Mana over {1} Second', 'Recovers {0} Mana over {1} Seconds'], every: ['Recovers {0} Mana every {1} Second', 'Recovers {0} Mana every {1} Seconds'] },
  },
  consumes: ['Consumes {0} of {1} Charge on use', 'Consumes {0} of {1} Charges on use'],
  copyParent: 'Copies parent gem level',
  cooldown: '{0}s',
};

test("a flask's lines from its base and its own mods, as the game works them out; a charm's buff lines", () => {
  assert.deepEqual([flaskSeconds(73), flaskSeconds(70), flaskSeconds(117), flaskSeconds(10)], ['7.30', '7', '11.70', '1']);
  // Blood of the Warrior (Gargantuan Life Flask, 710 over 5 s): 90% less Life Recovered, (25-50)% increased Duration; "Currently has" goes.
  const blood: Tooltip = [
    [['p', 'Recovers {w|710} Life over {w|5} Seconds'], ['p', 'Consumes {w|10} of {w|75} Charges on use'], ['p', 'Currently has {w|75} Charges']],
    [['r', '{w|Level 40}']],
    [['e', '90% less Life Recovered'], ['e', '(25-50)% increased Duration']],
  ];
  const gargantuan = { life: 710, mana: 0, time: 50, charges: [75, 10] as [number, number] };
  const done = flaskProperties(blood, gargantuan, FLASK_WORDS);
  assert.deepEqual(done.sections[0], [['p', 'Recovers {a|71} Life over {a|(6.30-7.50)} Seconds'], ['p', 'Consumes {w|10} of {w|75} Charges on use']]);
  assert.deepEqual(flaskProperties(done.sections, gargantuan, FLASK_WORDS).sections, done.sections, 'once is enough');
  // A copy's own roll: 45% is 72.5 tenths, a half up (7.30, as listed); 27% is 63.5 (6.40).
  assert.equal(flaskProperties([blood[0], [['e', '90% less Life Recovered'], ['e', '45% increased Duration']]], gargantuan, FLASK_WORDS).sections[0][0][1], 'Recovers {a|71} Life over {a|7.30} Seconds');
  assert.equal(flaskProperties([blood[0], [['e', '27% increased Duration']]], gargantuan, FLASK_WORDS).sections[0][0][1], 'Recovers {w|710} Life over {a|6.40} Seconds');
  // Charges rounded down (Olroth's Resolve: 136% of 10 is 23), the amount to the nearest, a half up (Uhtred's Chalice: 997.5 is 998), Recovery rate divides the time.
  const ultimate = { life: 920, mana: 0, time: 30, charges: [75, 10] as [number, number] };
  assert.equal(flaskProperties([blood[0], [['e', '136% increased Charges per use']]], ultimate, FLASK_WORDS).sections[0][1][1], 'Consumes {a|23} of {w|75} Charges on use');
  const transcendent = { life: 0, mana: 285, time: 35, charges: [75, 10] as [number, number] };
  const uhtred = flaskProperties([[['p', 'Recovers {a|(855-1140)} Mana over {w|3.5} Seconds']], [['e', '250% increased Amount Recovered'], ['e', '70% reduced Recovery rate'], ['e', '(50-60)% reduced maximum Charges']]], transcendent, FLASK_WORDS);
  assert.deepEqual(uhtred.sections[0], [['p', 'Recovers {a|998} Mana over {a|11.70} Seconds'], ['p', 'Consumes {w|10} of {a|(30-37)} Charges on use']]);
  // Opportunity's (50-75)% reduced Charges per use: 2 to 5.
  assert.equal(flaskProperties([blood[0], [['e', '(50-75)% reduced Charges per use']]], ultimate, FLASK_WORDS).sections[0][1][1], 'Consumes {a|(2-5)} of {w|75} Charges on use');
  // Cradle of Blood: no Recovers line, no charge used; Lavianga's Spirits recovers "every".
  const anemic = { life: 0, mana: 333, time: 30, charges: [50, 10] as [number, number] };
  const cradle = flaskProperties([blood[0], [['e', 'No Mana Recovery'], ['e', '(200-400)% increased maximum Charges'], ['e', 'Requires no charge to use\nCannot be used more than once per second']]], anemic, FLASK_WORDS);
  assert.deepEqual(cradle.sections[0], [['p', 'Consumes {a|0} of {a|(150-250)} Charges on use']]);
  const lavianga = flaskProperties([blood[0], [['e', 'This Flask cannot be Used but applies its Effect constantly'], ['e', '(70-80)% reduced Amount Recovered']]], { life: 0, mana: 185, time: 20, charges: [75, 10] }, FLASK_WORDS);
  assert.equal(lavianga.sections[0][0][1], 'Recovers {a|(37-56)} Mana every {w|2} Seconds');
  // A charm: Lasts, in the plural but for 1, and its buff's line in a section of its own before the "Used when" implicit.
  const antidote = { life: 0, mana: 0, time: 30, charges: [40, 20] as [number, number], utility: ['Grants Immunity to Poison'] };
  const gift: Tooltip = [[['p', 'Lasts {w|3} Seconds'], ['p', 'Consumes {w|20} of {w|40} Charges on use'], ['p', 'Currently has {w|40} Charges']], [['r', '{w|Level 24}']], [['i', 'Used when you become Poisoned']], [['e', 'Recover Life equal to (40-60)% of Mana Flask\'s Recovery Amount when used']]];
  const charm = flaskProperties(gift, antidote, FLASK_WORDS);
  assert.deepEqual(charm.sections.slice(0, 4), [[['p', 'Lasts {w|3} Seconds'], ['p', 'Consumes {w|20} of {w|40} Charges on use']], [['r', '{w|Level 24}']], [['i', 'Grants Immunity to Poison']], [['i', 'Used when you become Poisoned']]]);
  assert.deepEqual(flaskProperties(charm.sections, antidote, FLASK_WORDS).changed, [], 'once is enough');
  assert.equal(flaskProperties([gift[0], [['e', '(15-25)% increased Duration']]], { ...antidote, time: 40 }, FLASK_WORDS).sections[0][0][1], 'Lasts {a|(4.60-5)} Seconds');
  assert.equal(flaskProperties([[['p', 'Lasts {w|1} Second']]], { life: 0, mana: 0, time: 10, charges: [80, 80] }, FLASK_WORDS).sections[0][0][1], 'Lasts {w|1} Second');
  // Not a flask: left alone.
  assert.deepEqual(flaskProperties(blood, undefined, FLASK_WORDS).sections, blood);
});

test("requirements: a fraction rounded down, an attribute under the least shown left out; a lone Level 1 then goes", () => {
  assert.equal(LEAST_ATTRIBUTE_SHOWN, 8);
  assert.equal(requirements('{w|Level 6}, {w|6 Str}, {w|6 Dex}'), '{w|Level 6}');
  assert.equal(requirements('{w|Level 5}, {w|9 Dex}, {w|8 Int}'), '{w|Level 5}, {w|9 Dex}, {w|8 Int}');
  const horns = gameTooltip([[['r', '{w|Level 1}, {w|6 Str}']], [['e', '+20 to Armour']]], GAME);
  assert.deepEqual([horns.sections, horns.changed], [[[['e', '+20 to Armour']]], ['low level']]);
});

test("a defence the base has none of is a property where the item's own flat mod gives it (Erian's Cobble's Energy Shield)", () => {
  const erian: Tooltip = [[['p', 'Armour: {a|(42-82)}'], ['p', 'Evasion Rating: {a|(34-64)}']], [['e', '+(0-40) to Armour'], ['e', '+(0-30) to Evasion Rating'], ['e', '+(0-20) to maximum Energy Shield']]];
  const done = ownModProperties(erian, [], [], { defences: [42, 34, 0, 0] });
  assert.deepEqual(done.sections[0], [['p', 'Armour: {a|(42-82)}'], ['p', 'Evasion Rating: {a|(34-64)}'], ['p', 'Energy Shield: {a|(0-20)}']]);
  assert.deepEqual(ownModProperties(done.sections, [], [], { defences: [42, 34, 0, 0] }).sections, done.sections, 'once is enough');
});

// The fifteenth pass (December 2026): a lineage gem is one SupportGems calls so.
test("a lineage gem is one whose SupportGems row has IsLineage, with or without the lineage tag (Bhatair's Vengeance, Lundara's Gale, Zarokh's Revolt)", () => {
  const rows = [
    { SkillGem: 3, IsLineage: false },
    { SkillGem: 7, IsLineage: true },
    { SkillGem: 9, IsLineage: true },
    { SkillGem: null, IsLineage: true },
  ];
  assert.deepEqual([...lineageGems(rows)].sort((a, b) => a - b), [7, 9]);
  assert.equal(lineageGems([]).size, 0);
  // The stored game data: the three without the tag are lineage gems; no support gem's tags are kept apart.
  const game = JSON.parse(readFileSync(join(import.meta.dirname, '../game-source/tooltips.json'), 'utf8'));
  for (const name of ["Bhatair's Vengeance", "Lundara's Gale", "Zarokh's Revolt", "Hyrri's Draw"]) {
    assert.ok(game.lineage[name], `${name} is in lineage`);
    assert.ok(game.gemOrder[name], `${name} is in gemOrder`);
  }
  assert.match(game.lineage["Lundara's Gale"].tags, /^Support, Spell, Trigger, /);
  assert.equal(game.supportTags, undefined);
});

test("a lineage gem's tags are the game's, its skill's level one line, a cooldown \"2.00s\", Attack Damage without \"of base\"", () => {
  const changed = new Set<string>();
  const tagged = lineageGem([[['p', 'Lineage, Attack, Trigger, AoE, Physical'], ['p', 'Category: {w|Lunar Bombardment}']]], { skills: [], tags: 'Support, Lineage, Attack, Trigger, AoE, Physical' }, changed, new Set());
  assert.equal(tagged[0][0][1], 'Support, Lineage, Attack, Trigger, AoE, Physical');
  // A lineage gem with no lineage tag (Lundara's Gale): the game's tags; its listed copy shows "Support, Spell, …".
  const gale = gameTooltip([[['p', 'Spell, Trigger'], ['p', 'Category: {w|Lundara\'s Gale}']]], { ...GAME, lineage: { "Lundara's Gale": { skills: [], tags: 'Support, Spell, Trigger' } } }, undefined, undefined, undefined, "Lundara's Gale");
  assert.deepEqual([gale.sections[0][0][1], gale.changed], ['Support, Spell, Trigger', ['gem tags']]);
  const skill: Tooltip = [[['t', 'Bloodmoon Beam'], ['p', 'Level: {w|(1-20)}'], ['p', '{w|This Skill will copy the Level of the Gem it is Socketed in}'], ['p', 'Cooldown Time: {w|2.00 s}'], ['p', 'Attack Damage: {w|(60-217)% of base}']]];
  const done = gemSkillLines(skill, FLASK_WORDS);
  assert.deepEqual(done.sections, [[['t', 'Bloodmoon Beam'], ['p', 'Level: {w|Copies parent gem level}'], ['p', 'Cooldown Time: {w|2.00s}'], ['p', 'Attack Damage: {w|(60-217)%}']]]);
  assert.deepEqual(gemSkillLines(done.sections, FLASK_WORDS).changed, [], 'once is enough');
});

test('corrections: Carrion Call and Horns of Brynden take their bases\' requirements, Unforeseen Consequences its copies\' order', () => {
  const carrion = corrected([[['r', '{w|Level 50}, {w|25 Int}']]], CORRECTIONS['Carrion Call'], GAME);
  assert.deepEqual(carrion.sections, [[['r', '{w|Level 16}, {w|25 Int}']]]);
  assert.deepEqual(corrected([[['r', '{w|Level 50}']], [['e', '+20 to Armour']]], CORRECTIONS['Horns of Brynden'], GAME).sections, [[['e', '+20 to Armour']]]);
  const tablet: Tooltip = [[['e', 'Map contains (14-18) additional Abysses'], ['e', 'Map is overrun by the Abyssal']]];
  const ordered = corrected(tablet, CORRECTIONS['Unforeseen Consequences'], GAME);
  assert.deepEqual(ordered.sections, [[['e', 'Map is overrun by the Abyssal'], ['e', 'Map contains (14-18) additional Abysses']]]);
  assert.deepEqual(corrected(ordered.sections, CORRECTIONS['Unforeseen Consequences'], GAME).done, []);
  // Arvil's Wheel: its copies' order where two descriptions share a line's words and modOrder takes the later.
  const arvil = corrected([[['e', 'Lose 1% of maximum Mana on Kill'], ['e', 'Lose 1% of maximum Life on Kill'], ['e', '(30-50)% increased Skill Effect Duration']]], CORRECTIONS["Arvil's Wheel"], GAME);
  assert.deepEqual(arvil.sections[0].map(([, l]) => l), ['Lose 1% of maximum Life on Kill', 'Lose 1% of maximum Mana on Kill', '(30-50)% increased Skill Effect Duration']);
  // Left alone by the game's order: the two tablet lines have no stat_descriptions place.
  assert.deepEqual(modOrder(ordered.sections, { '#% increased cast speed': 1 }), ordered.sections);
});

// The fourteenth pass (December 2026): every saved copy against every tooltip (C:\tmp\refresh-1-0\pass14).

test('requirements: a Level under the least shown goes, its attributes stay (Pillar of the Caged God, Earthbound)', () => {
  assert.equal(LEAST_LEVEL_SHOWN, 5);
  assert.equal(requirements('{w|Level 4}, {w|9 Dex}'), '{w|9 Dex}');
  assert.equal(requirements('{w|Level 2}'), '');
  assert.equal(requirements('{w|Level 5}'), '{w|Level 5}');
  assert.equal(requirements('{w|Level 4}, {w|6 Dex}, {w|6 Int}'), '');
  const pillar = gameTooltip([[['p', 'Critical Hit Chance: {w|10.00%}']], [['r', '{w|Level 4}, {w|9 Dex}']], [['r', '{w|Level 2}']]], GAME);
  assert.deepEqual(pillar.sections, [[['p', 'Critical Hit Chance: {w|10.00%}']], [['r', '{w|9 Dex}']]], 'a line left with nothing goes');
  assert.deepEqual(gameTooltip(pillar.sections, GAME).changed, [], 'once is enough');
});

test("a lineage gem's Level is its support effect's where that isn't poe2db's (Ahn's Citadel: none on its 10 copies)", () => {
  const gem: Tooltip = [[['p', 'Support, Lineage'], ['r', '{w|Level 65}'], ['p', 'Support Requirements: {w|+5 Int}']]];
  const game = { ...GAME, gemLevels: { "Ahn's Citadel": 1, 'Some Gem': 40 } };
  const ahn = gameTooltip(gem, game, undefined, undefined, undefined, "Ahn's Citadel");
  assert.deepEqual(ahn.sections, [[['p', 'Support, Lineage'], ['p', 'Support Requirements: {w|+5 Int}']]]);
  assert.ok(ahn.changed.includes('gem level'));
  assert.deepEqual(gameTooltip(gem, game, undefined, undefined, undefined, 'Some Gem').sections[0][1], ['r', '{w|Level 40}']);
  assert.deepEqual(gameTooltip(gem, game, undefined, undefined, undefined, "Hyrri's Draw").sections, gem, 'a gem the game gives no other Level keeps poe2db\'s');
  assert.deepEqual(gameTooltip(ahn.sections, game, undefined, undefined, undefined, "Ahn's Citadel").changed, [], 'once is enough');
});

test("a gem skill's cooldown of several uses, its cast time, and no property the game has no name for", () => {
  const words = { ...FLASK_WORDS, cooldownUses: '{0}s ({1} uses)', castTime: '{0}s', gemProperties: ['Cast Time', 'Cooldown Time', 'Cost', 'Critical Hit Chance', 'Level'] };
  const skill: Tooltip = [
    [['p', 'Cooldown Time: {w|6.00 s (3 Times)}']],
    [['t', 'Gale'], ['p', 'Level: {w|Copies parent gem level}'], ['p', 'Cast Time: {w|1.00 sec}'], ['p', 'Critical Hit Chance: {w|7.00%}'], ['p', 'Projectile Speed: {w|7.5 metres per Second}']],
  ];
  const done = gemSkillLines(skill, words);
  assert.deepEqual(done.sections, [[['p', 'Cooldown Time: {w|6.00s (3 uses)}']], [['t', 'Gale'], ['p', 'Level: {w|Copies parent gem level}'], ['p', 'Cast Time: {w|1.00s}'], ['p', 'Critical Hit Chance: {w|7.00%}']]]);
  assert.deepEqual(done.changed.sort(), ['cast time', 'cooldown', 'gem property']);
  assert.deepEqual(gemSkillLines(done.sections, words).changed, [], 'once is enough');
  // Outside a skill (a unique's own properties) nothing is taken away.
  assert.deepEqual(gemSkillLines([[['p', 'Projectile Speed: {w|7.5}']]], words).sections, [[['p', 'Projectile Speed: {w|7.5}']]]);
});

test("the implicit lines in the game's order, a joined line of two descriptions apart, a lineage gem's support lines in its own order", () => {
  const order = { 'has # charm slots': 1229, '# to armour': 1041, '#% increased stun threshold': 1264, '#% to maximum quality': 612, '#% reduced projectile range': 10067, '#% increased cooldown recovery rate for grenade skills': 7445, 'cannot load or fire ammunition': 8190 };
  // Goregirdle (Plate Belt): Armour before the charm slots; Headhunter (Heavy Belt) the other way, as their copies show.
  const plate: Tooltip = [[['i', 'Has (1-2) Charm Slots'], ['i', '+(140-180) to Armour']], [['e', '+(20-30) to Strength']]];
  assert.deepEqual(modOrder(plate, order)[0].map(([, l]) => l), ['+(140-180) to Armour', 'Has (1-2) Charm Slots']);
  const heavy: Tooltip = [[['i', 'Has (1-2) Charm Slots'], ['i', '(20-30)% increased Stun Threshold']]];
  assert.deepEqual(modOrder(heavy, order), heavy);
  // Redemption: the grenade cooldown first.
  assert.deepEqual(modOrder([[['i', 'Cannot load or fire Ammunition'], ['i', '(25-35)% increased Cooldown Recovery Rate for Grenade Skills']]], order)[0].map(([, l]) => l), ['(25-35)% increased Cooldown Recovery Rate for Grenade Skills', 'Cannot load or fire Ammunition']);
  // Windripper: one base implicit of two descriptions is two lines; a granted skill keeps its place.
  const bow: Tooltip = [[['i', 'Grants Skill: Level (14-20) Perfect Squall'], ['i', '+20% to Maximum Quality\n50% reduced Projectile Range']]];
  const split = modOrder(bow, order);
  assert.deepEqual(split, [[['i', 'Grants Skill: Level (14-20) Perfect Squall'], ['i', '+20% to Maximum Quality'], ['i', '50% reduced Projectile Range']]]);
  assert.deepEqual(modOrder(split, order), split, 'once is enough');
  // A joined line one description has whole, or one with a part the game has no description for, stays one.
  const whole = { ...order, '#% to maximum quality #% reduced projectile range': 5 };
  assert.deepEqual(modOrder(bow, whole), bow);
  // The game's "{:+d}" placeholder (no index) reads as any other value.
  assert.equal(orderKey('+20% to Maximum Quality'), '#% to maximum quality');
  assert.equal(orderKey('{:+d}% to Maximum Quality'), '#% to maximum quality');
  assert.deepEqual(modOrder([[['e', 'Some words\n50% reduced Projectile Range']]], order), [[['e', 'Some words\n50% reduced Projectile Range']]]);
  // Hyrri's Draw: its support lines in gem_stat_descriptions' order; a skill's lines after its title are left be.
  const gems = { 'supported skills fire # additional projectiles': 754, 'supported skills have #% less projectile speed': 1176, 'supported skills have #% less skill speed': 1246 };
  const hyrri: Tooltip = [
    [['e', 'Supported Skills fire 2 additional Projectiles'], ['e', 'Supported Skills have 20% less Skill Speed'], ['e', 'Supported Skills have 20% less Projectile speed']],
    [['t', 'Some Skill']],
    [['e', 'Supported Skills have 20% less Skill Speed'], ['e', 'Supported Skills have 20% less Projectile speed']],
  ];
  const sorted = modOrder(hyrri, gems, true);
  assert.deepEqual(sorted[0].map(([, l]) => l), ['Supported Skills fire 2 additional Projectiles', 'Supported Skills have 20% less Projectile speed', 'Supported Skills have 20% less Skill Speed']);
  assert.deepEqual(sorted[2], hyrri[2]);
});

test("Erian's Cobble gains the Cold Resistance line poe2db leaves out (all 10 of its copies carry it)", () => {
  const erian: Tooltip = [[['e', '+(0-10)% to Fire Resistance'], ['e', '+(0-10)% to Lightning Resistance']]];
  const done = corrected(erian, CORRECTIONS["Erian's Cobble"], GAME);
  assert.deepEqual(done.sections[0].map(([, l]) => l), ['+(0-10)% to Fire Resistance', '+(0-10)% to Cold Resistance', '+(0-10)% to Lightning Resistance']);
  assert.deepEqual(corrected(done.sections, CORRECTIONS["Erian's Cobble"], GAME).done, [], 'once is enough');
});

// The sixteenth pass (December 2026): attributes in the game's order, a lineage gem's Level where poe2db has none,
// a skill no table links, a skill of several stat sets, and five items corrected from their listed copies.

test("requirements: the attributes in the game's order, Str, Dex, Int (Ervig's Cane's raised Str is not last)", () => {
  assert.equal(requirements('{w|Level 11}, {w|23 Int}, {a|20 Str}'), '{w|Level 11}, {a|20 Str}, {w|23 Int}');
  assert.equal(requirements('{w|Level 50}, {a|Int 90}, {w|60 Dex}, {w|40 Str}'), '{w|Level 50}, {w|40 Str}, {w|60 Dex}, {a|90 Int}');
  assert.equal(requirements('{w|Level 28}, {a|37 Str}, {a|Dex 50}'), '{w|Level 28}, {a|37 Str}, {a|50 Dex}');
});

test("a lineage gem's Level where poe2db shows none goes in before its support requirements (Zarokh's Revolt: Level 65 on its 10 copies)", () => {
  const game = { ...GAME, gemLevels: { "Zarokh's Revolt": 65, "Ahn's Citadel": 1 } };
  const zarokh: Tooltip = [[['p', 'Support, Spell'], ['p', 'Cooldown Time: {w|10.00s}'], ['p', 'Support Requirements: {w|+5 Int}']], [['d', 'Supports Spells.']]];
  const once = gameTooltip(zarokh, game, undefined, undefined, undefined, "Zarokh's Revolt");
  assert.deepEqual(once.sections[0], [['p', 'Support, Spell'], ['p', 'Cooldown Time: {w|10.00s}'], ['r', '{w|Level 65}'], ['p', 'Support Requirements: {w|+5 Int}']]);
  assert.deepEqual(gameTooltip(once.sections, game, undefined, undefined, undefined, "Zarokh's Revolt").changed, [], 'once is enough');
  const plain: Tooltip = [[['p', 'Support, Spell']]];
  assert.deepEqual(gameTooltip(plain, game, undefined, undefined, undefined, "Zarokh's Revolt").sections, [[['p', 'Support, Spell'], ['r', '{w|Level 65}']]], 'with no support requirements, last');
  assert.deepEqual(gameTooltip(plain, game, undefined, undefined, undefined, "Ahn's Citadel").sections, plain, 'a Level under the least shown is not put in');
  assert.deepEqual(gameTooltip([[['p', 'Support'], ['r', '{w|Level 1}']]], game, undefined, undefined, undefined, "Zarokh's Revolt").sections, [[['p', 'Support'], ['r', '{w|Level 65}']]], "a higher Level replaces poe2db's");
  // The stored game data (node scripts/game-files.mjs --tooltips).
  const stored = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'game-source', 'tooltips.json'), 'utf8'));
  assert.equal(stored.gemLevels["Zarokh's Revolt"], 65);
  assert.equal(stored.gemLevels["Ahn's Citadel"], 1);
  assert.ok(!("Lundara's Gale" in stored.gemLevels));
  assert.deepEqual(stored.lineage["Sevira's Devotion"].skills, ['Nova'], 'a skill of several stat sets titled by its first set\'s label');
  assert.deepEqual(stored.lineage["Greatwolf's Bane"].skills, ['Bloodmoon Beam'], 'a skill of one set by its name');
  assert.ok(stored.granted.levelled.includes("Arohongui's Bloodmoon"), 'a skill no table links levels too');
});

test("a granted skill no table links levels as the others do (Shattered Moon's Arohongui's Bloodmoon: Level 12 to 17 on its 10 copies)", () => {
  const granted = { required: [0, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90], levelled: ["Arohongui's Bloodmoon", 'Bloodmoon Crystals'], dropLevel: { 'Frigid Wand': 45 } };
  assert.equal(grantedLevel("Grants Skill: Arohongui's Bloodmoon", 'Frigid Wand', granted), "Grants Skill: Level (11-20) Arohongui's Bloodmoon");
});

const PASS16_GAME = {
  ...GAME,
  rolls: {
    ...GAME.rolls,
    UniqueAdditionalParryDebuffDurationSeconds1: ['Parried lasts for an additional +(1-2) seconds'],
    UniqueLocalBaseEvasionRatingAndEnergyShield3: ['+(40-70) to Evasion Rating', '+(30-50) to maximum Energy Shield'],
    UniqueFallenFormationLifeAndManaRegenAura1: ['Allies in your Presence Regenerate Mana equal to (2-4)% of your maximum Mana per second', 'Allies in your Presence Regenerate Life equal to (2-4)% of your maximum Life per second'],
    UniqueFallenFormationArmourAndEvasionAura1: ['Allies in your Presence gain (15-25)% of the total Armour on your equipped Armour Items\nAllies in your Presence gain (15-25)% of the total Evasion on your equipped Armour Items'],
    UniqueFallenFormationMainHandWeaponDamageAura1: ["Allies in your Presence gain added Attack Damage equal\nto (10-15)% of your main hand Weapon's damage"],
  },
  defences: { 'Spiral Wraps': [0, 43, 15, 0] },
};

test("corrections: Greentusk's own implicit, Dreamer's Benediction's one Energy Shield mod, Geofri's Sanctuary without Energy Shield, Sevira's Blood Ground's range, Rondel of Fragility without Serpent's Egg's incubation", () => {
  const fix = (name: string, t: Tooltip) => {
    const once = corrected(t, CORRECTIONS[name], PASS16_GAME);
    assert.deepEqual([once.failed, corrected(once.sections, CORRECTIONS[name], PASS16_GAME).done], [[], []], `${name}: once is enough`);
    return once.sections;
  };
  assert.deepEqual(fix('Greentusk', [[['i', 'Parried Debuff lasts for an additional +1 second']]]), [[['i', 'Parried lasts for an additional +(1-2) seconds']]]);
  assert.deepEqual(dreamersDefence(PASS16_GAME), { line: '+(30-50) to maximum Energy Shield', property: '(45-65)' });
  assert.deepEqual(fix("Dreamer's Benediction", [[['p', 'Evasion Rating: {a|(83-113)}'], ['p', 'Energy Shield: {a|(75-115)}']], [['e', '+(40-70) to Evasion Rating'], ['e', '+(60-100) to maximum Energy Shield']]]), [
    [['p', 'Evasion Rating: {a|(83-113)}'], ['p', 'Energy Shield: {a|(45-65)}']],
    [['e', '+(40-70) to Evasion Rating'], ['e', '+(30-50) to maximum Energy Shield']],
  ]);
  assert.deepEqual(fix("Geofri's Sanctuary", [[['p', 'Armour: {a|(643-771)}'], ['p', 'Energy Shield: {w|72}']]]), [[['p', 'Armour: {a|(643-771)}']]]);
  for (const line of ['Deals (10.1-0) Physical damage per second', 'Deals 10.1 Physical damage per second'])
    assert.deepEqual(fix("Sevira's Devotion", [[['t', 'Blood Ground'], ['e', line]]]), [[['t', 'Blood Ground'], ['e', 'Deals (10.1-581.5) Physical damage per second']]]);
  assert.deepEqual(fix('Rondel of Fragility', [[['e', '(20-30)% increased Damage'], ['e', 'Incubating a New Modifier']]]), [[['e', '(20-30)% increased Damage']]]);
});

test("The Fallen Formation's one roll of three mods is one line naming the three in the game's words", () => {
  const line = fallenFormation(PASS16_GAME);
  assert.equal(
    line,
    "Allies in your Presence Regenerate Life equal to (2-4)% of your maximum Life and Mana equal to (2-4)% of your maximum Mana per second, gain (15-25)% of the total Armour and Evasion on your equipped Armour Items, or gain added Attack Damage equal to (10-15)% of your main hand Weapon's damage",
  );
  const poe2db: Tooltip = [[['e', '+60 to Spirit'], ['e', 'Allies in your Presence Regenerate Life equal to (2-4)% of your maximum Life per second'], ['e', 'Allies in your Presence Regenerate Mana equal to (2-4)% of your maximum Mana per second']]];
  const once = corrected(poe2db, RANDOM_ROLLS['The Fallen Formation'], PASS16_GAME);
  assert.deepEqual(once.sections, [[['e', '+60 to Spirit'], ['e', line]]]);
  assert.deepEqual(corrected(once.sections, RANDOM_ROLLS['The Fallen Formation'], PASS16_GAME).done, [], 'once is enough');
});

test("pass 20: Quecholli's own Critical Hit Chance, a gem line's left-out value, one Cost & Reservation line, Rearguard's Level, Rathpith Globe's 1.0 values, The Vertex's one of two", () => {
  // "This Weapon's Critical Hit Chance is 100%" sets the property: all 20 of Quecholli's listed copies show 100.00%.
  const quecholli: Tooltip = [[['p', 'Physical Damage: {a|(112-140) to (138-173)}'], ['p', 'Critical Hit Chance: {w|8.00%}'], ['p', 'Attacks per Second: {w|1.10}']], [['e', 'Hits with this Weapon have no Critical Damage Bonus'], ['e', "This Weapon's Critical Hit Chance is 100%"]]];
  const crit = ownModProperties(quecholli);
  assert.deepEqual([crit.sections[0][1], crit.changed], [['p', 'Critical Hit Chance: {a|100.00%}'], ['Critical Hit Chance set']]);
  assert.deepEqual(ownModProperties(crit.sections).changed, [], 'once is enough');
  assert.deepEqual(ownModProperties([quecholli[0], [['e', "This Weapon's Critical Hit Chance is 100% while Shocked"]]]).sections[0][1], quecholli[0][1], 'a line that only says it in part leaves it');
  // A support line poe2db left a value out of takes the game's line of the same words; one it can't match stays, named.
  const changed = new Set<string>();
  const unsure = new Set<string>();
  const lust: Tooltip = [[['p', 'Support, Lineage']], [['e', 'Supported Skills deal 8% more Damage with Hits for each Poison on the Enemy, up to %']]];
  const values = ['Supported Skills deal 8% more Damage with Hits for each Poison on the Enemy, up to 40%'];
  const filled = lineageGem(lust, { skills: [], values }, changed, unsure);
  assert.deepEqual(filled[1], [['e', values[0]]]);
  assert.deepEqual(lineageGem(filled, { skills: [], values }, new Set(), new Set()), filled, 'once is enough');
  assert.deepEqual(lineageGem([[['e', 'Recover between % and 20% of cost']]], { skills: [], values }, new Set(), unsure), [[['e', 'Recover between % and 20% of cost']]]);
  assert.deepEqual([[...changed], unsure.size], [['gem value'], 1]);
  // Equal Cost and Reservation Multipliers are one line in the Cost line's place (Dialla's Desire's 10 copies); two that differ stay.
  const dialla: Tooltip = [[['p', 'Support, Lineage'], ['p', 'Cost Multiplier: {w|90%}'], ['p', 'Reservation Multiplier: {w|90%}'], ['r', '{w|Level 65}']]];
  const one = costAndReservation(dialla, 'Cost & Reservation Multiplier', new Set(), new Set());
  assert.deepEqual(one, [[['p', 'Support, Lineage'], ['p', 'Cost & Reservation Multiplier: {w|90%}'], ['r', '{w|Level 65}']]]);
  assert.deepEqual(costAndReservation(one, 'Cost & Reservation Multiplier', new Set(), new Set()), one, 'once is enough');
  const apart = new Set<string>();
  const two: Tooltip = [[['p', 'Cost Multiplier: {w|90%}'], ['p', 'Reservation Multiplier: {w|120%}']]];
  assert.deepEqual([costAndReservation(two, 'Cost & Reservation Multiplier', new Set(), apart), apart.size], [two, 1]);
  // The corrections, each done twice with nothing left to do.
  const game = { rolls: { UniqueGlobalGemAttributeRequirements1: ['Skill Gems have no Attribute Requirements'], UniqueGlobalEquipmentAttributeRequirements1: ['Equipment has no Attribute Requirements'] } };
  const fix = (fixes: typeof CORRECTIONS, name: string, t: Tooltip) => {
    const once = corrected(t, fixes[name], game);
    assert.deepEqual([once.failed, corrected(once.sections, fixes[name], game).done], [[], []], `${name}: once is enough`);
    return once.sections;
  };
  assert.deepEqual(fix(CORRECTIONS, 'Rearguard', [[['r', '{w|Level 33}']], [['e', '+(150-200) to Armour']]]), [[['r', '{w|Level 32}']], [['e', '+(150-200) to Armour']]]);
  assert.deepEqual(
    fix(CORRECTIONS, 'Rathpith Globe', [[['e', 'Non-Channelling Skills have 3% increased Spell Critical Hit Chance per 100 maximum Life'], ['e', 'Non-Channelling Skills deal 6% increased Spell Damage per 100 maximum Life']]]),
    [[['e', 'Non-Channelling Skills have 1% increased Spell Critical Hit Chance per 100 maximum Life'], ['e', 'Non-Channelling Skills deal 7% increased Spell Damage per 100 maximum Life']]],
  );
  const vertex = 'Skill Gems have no Attribute Requirements, or Equipment has no Attribute Requirements';
  for (const line of ['Skill Gems have no Attribute Requirements', 'Equipment has no Attribute Requirements'])
    assert.deepEqual(fix(RANDOM_ROLLS, 'The Vertex', [[['e', 'Has no Attribute Requirements'], ['e', line]]]), [[['e', 'Has no Attribute Requirements'], ['e', vertex]]]);
});

test("pass 21: a gem's support lines in stat_descriptions' order before gem_stat_descriptions' (Morgana's Tempest), Eonyr's Thunder's Voltaic Fulmination lines as its copies show them", () => {
  // The stored game data: gem_stat_descriptions includes stat_descriptions, whose lines come first (Morgana's Tempest's 10 copies).
  const game = JSON.parse(readFileSync(join(import.meta.dirname, '../game-source/tooltips.json'), 'utf8'));
  const limit = 'Supported Storm Skills have +1 to Limit';
  const area = 'Supported Skills have 25% less area of effect';
  const speed = 'Supported Skills have 60% more Storm travel speed';
  const origin = 'Supported Skills originate from the player and move towards the target location';
  const morgana: Tooltip = [[['p', 'Support, Lineage, Storm']], [['e', limit], ['e', area], ['e', speed], ['e', origin]]];
  const sorted = modOrder(morgana, game.gemOrder["Morgana's Tempest"], true);
  assert.deepEqual(sorted[1].map(([, l]) => l), [area, speed, limit, origin]);
  assert.deepEqual(modOrder(sorted, game.gemOrder["Morgana's Tempest"], true), sorted, 'once is enough');
  // Eonyr's Thunder: a correction on its skill's lines, its support lines left be.
  const support: Tooltip[number] = [['e', 'Supported Skills Cannot inflict Shock'], ['e', 'Lightning Damage from Supported Skills Contributes to Electrocution Buildup']];
  const radius = 'Explosion radius is 2 metres';
  const deals = "Deals Lightning damage equal to 15% of Corpse's maximum Life";
  const cannot = 'Cannot Contribute to Electrocution Buildup';
  const eonyr: Tooltip = [support, [['t', 'Voltaic Fulmination']], [['e', radius], ['e', cannot], ['e', deals]]];
  const once = corrected(eonyr, CORRECTIONS["Eonyr's Thunder"], game);
  assert.deepEqual(once.sections, [support, [['t', 'Voltaic Fulmination']], [['e', radius], ['e', deals], ['e', cannot]]]);
  assert.deepEqual([once.failed, corrected(once.sections, CORRECTIONS["Eonyr's Thunder"], game).done], [[], []], 'once is enough');
});
