#!/usr/bin/env node
// Scrapes unique items and lineage support gems from poe2db.tw and downloads
// their art into art-source/items/. Writes the item index to
// src/data/items.json, and their tooltips to src/data/itemStats.json
// (scripts/fetch-stats.mjs); their ids to signal/itemIds.json too, for the
// matchmaking server's item tally. An item drawn more than one way (Grand
// Spectrum's three jewels, each its own colour) keeps its other art as its
// variants: the list page shows only the first, so each unique's own page is
// read for the rest. The site shows upscaled copies of the art: run
// scripts/upscale-art.py afterwards for any new items (it says how),
// npm run looks and npm run bake-icons.
//
// Nothing is written until everything is fetched and checked: a run that
// stops leaves items.json, itemIds.json, itemStats.json and the art as
// they were. An item that is no longer on poe2db stops it, unless the run
// says what became of it (scripts/refresh-plan.mjs): renamed, keeping its
// id, or dropped. It ends by saying what was added, renamed, dropped,
// changed and left out.
// An item new in the run is stamped with its UTC day (`added`), kept by
// later runs: the start page counts a release's new items by it
// (src/lib/releases.ts).
//
// Usage: npm run fetch-data
//   -- --rename "Old=>New"  Old is now called New: it keeps Old's id (codexes
//                           and achievements hold ids) and takes the new name
//   -- --drop "Name"        Name is gone for good
//   -- --shrink             accept noticeably fewer items (see below)
//   -- --early              add items in the month before a listed release
//                           (they came with the release before it; see below)
// Behind a proxy on Node 22+: NODE_USE_ENV_PROXY=1 npm run fetch-data

import { mkdir, writeFile, readdir, unlink, access, readFile } from 'node:fs/promises';
import { webpSize } from './webp-size.mjs';
import {
  collectStats,
  fetchRetry,
  gameFlavour,
  gameTooltip,
  modOrder,
  hashId,
  ownBox,
  pageBoxes,
  readCommitted,
  statsReport,
  changedTooltips,
  valueOneWording,
  rangeWording,
  writeStats,
} from './fetch-stats.mjs';
import { CORRECTIONS, RANDOM_ROLLS, corrected } from './tooltip-corrections.mjs';
import { artPlan, artSourcesText, baseArt, basePictureOf, changedItems, firstSeen, itemIdsText, keepsBaseArt, reconcile, refreshArgs, releaseAhead, stashedOwn, summaryLines, withoutTooltip } from './refresh-plan.mjs';
import { GEM_SOURCE, SOURCE, gemEntries, offTheList, uniqueEntries } from './poe2db-lists.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMG_DIR = path.join(ROOT, 'art-source', 'items');
const SITE_DIR = path.join(ROOT, 'public', 'items');
/** The smaller copies' folders under SITE_DIR (THUMBS in scripts/upscale-art.py, ITEM_THUMBS in src/lib/ui-paths.ts). */
const THUMBS = [256, 128];
const DATA_FILE = path.join(ROOT, 'src', 'data', 'items.json');
/** The item ids the matchmaking server tallies answers for (refresh-plan.mjs itemIdsText). */
const IDS_FILE = path.join(ROOT, 'signal', 'itemIds.json');
/** Where each picture is on poe2db, and so in the game's files (refresh-plan.mjs artSourcesText, scripts/game-art.py). */
const SOURCES_FILE = path.join(ROOT, 'art-source', 'sources.json');
/** Each unique's flavour text from the game's files (node scripts/game-files.mjs --flavour), put in place of poe2db's. */
const FLAVOUR_FILE = path.join(ROOT, 'game-source', 'flavour.json');
/** The day flavour.json was read out of the game (keepsBaseArt in refresh-plan.mjs). */
const READ_FILE = path.join(ROOT, 'game-source', 'read.json');
/** Whether a unique's mod lines are put in the game's order (modOrder; see where it's used). */
const MOD_ORDER = true;

/** The game's own wording for tooltips (node scripts/game-files.mjs --tooltips): fetch-stats' gameTooltip. */
const TOOLTIPS_FILE = path.join(ROOT, 'game-source', 'tooltips.json');

// Map the art folder (below Art/2DItems/) to a fine-grained group and a broad
// quiz category. Categories are deliberately broad and similar in size so no
// pick is an obvious "easy" one. Order matters: first matching prefix wins.
const CATEGORY_RULES = [
  ['Weapons/OneHandWeapons/OneHandMaces', 'One-Handed Maces', 'One-Handed Weapons'],
  ['Weapons/OneHandWeapons/OneHandSpears', 'Spears', 'One-Handed Weapons'],
  ['Weapons/OneHandWeapons/Scepters', 'Sceptres', 'One-Handed Weapons'],
  ['Weapons/OneHandWeapons/Wands', 'Wands', 'One-Handed Weapons'],
  // 1.0's: the Duelist's swords, the Shadow's daggers and traps (its other
  // weapon; their art sits with the one-handed weapons).
  ['Weapons/OneHandWeapons/OneHandSwords', 'One-Handed Swords', 'One-Handed Weapons'],
  ['Weapons/OneHandWeapons/Daggers', 'Daggers', 'One-Handed Weapons'],
  ['Weapons/OneHandWeapons/Traps', 'Traps', 'One-Handed Weapons'],
  ['Weapons/TwoHandWeapons/TwoHandSwords', 'Two-Handed Swords', 'Two-Handed Weapons'],
  ['Weapons/TwoHandWeapons/TwoHandMaces', 'Two-Handed Maces', 'Two-Handed Weapons'],
  ['Weapons/TwoHandWeapons/WarStaves', 'Quarterstaves', 'Two-Handed Weapons'],
  ['Weapons/TwoHandWeapons/Staves', 'Staves', 'Two-Handed Weapons'],
  ['Weapons/TwoHandWeapons/Bows', 'Bows', 'Two-Handed Weapons'],
  ['Weapons/TwoHandWeapons/Crossbows', 'Crossbows', 'Two-Handed Weapons'],
  // Druid talismans are two-handed weapons, though their art sits with the off-hands.
  ['Offhand/Talismans', 'Talismans', 'Two-Handed Weapons'],
  ['Offhand/Shields', 'Shields', 'Off-Hands'],
  ['Offhand/Foci', 'Foci', 'Off-Hands'],
  ['Quivers', 'Quivers', 'Off-Hands'],
  ['Armours/BodyArmours', 'Body Armours', 'Body Armours'],
  ['Armours/Helmets', 'Helmets', 'Helmets'],
  ['Armours/Gloves', 'Gloves', 'Gloves & Boots'],
  ['Armours/Boots', 'Boots', 'Gloves & Boots'],
  ['Rings', 'Rings', 'Rings'],
  ['Amulets', 'Amulets', 'Amulets & Belts'],
  ['Belts', 'Belts', 'Amulets & Belts'],
  ['Flasks', 'Flasks', 'Flasks, Charms, Jewels, Relics & Tablets'],
  ['Charms', 'Charms', 'Flasks, Charms, Jewels, Relics & Tablets'],
  ['Jewels', 'Jewels', 'Flasks, Charms, Jewels, Relics & Tablets'],
  ['Relics', 'Relics', 'Flasks, Charms, Jewels, Relics & Tablets'],
  ['Currency/PrecursorTablets', 'Tablets', 'Flasks, Charms, Jewels, Relics & Tablets'],
];

const GEM_CATEGORY = 'Lineage Gems';
// A gem with no attribute (poe2db's gemitem) is in a group of its own, Lineage.
const GEM_COLOURS = { gem_red: 'Strength', gem_green: 'Dexterity', gem_blue: 'Intelligence' };

const ART = 'https://cdn.poe2db.tw/image/Art/2DItems/';

const categorize = (img) => {
  const rel = img.split('/Art/2DItems/')[1];
  const rule = CATEGORY_RULES.find(([prefix]) => rel.startsWith(prefix));
  return rule ? { group: rule[1], category: rule[2] } : null;
};


const exists = (p) => access(p).then(() => true, () => false);

async function main() {
  const args = refreshArgs(process.argv.slice(2));
  console.log(`Fetching ${SOURCE}`);
  const entries = uniqueEntries(await (await fetchRetry(SOURCE)).text());
  if (entries.length < 100) throw new Error(`Only ${entries.length} items parsed; page layout changed?`);
  // And the game's uniques the list leaves out, from their own pages (OFF_THE_LIST).
  entries.push(...offTheList(entries));
  const seen = new Set(entries.map((e) => e.name));

  // Each unique's own page: its picture where the list leaves it out, and
  // any other art it has (its variants, below). A box for another item, or
  // without a picture, counts for neither.
  // The uniques the game's stash gives a picture of their own, as the game's files were when read, and the items before this run (keepsBaseArt).
  const stashed = stashedOwn(JSON.parse(await readFile(FLAVOUR_FILE, 'utf8')));
  if (stashed.size < 400) throw new Error(`game-source/flavour.json names ${stashed.size} uniques: write it again (node scripts/game-files.mjs --flavour)`);
  const files = {
    stashed,
    had: new Set((await readFile(DATA_FILE, 'utf8').then(JSON.parse, () => [])).map((it) => it.name)),
    read: await readFile(READ_FILE, 'utf8').then((t) => JSON.parse(t).flavour ?? null, () => null),
    day: args.day ?? new Date().toISOString().slice(0, 10),
  };
  // And each base's picture, which such a unique shows where poe2db has none for it.
  const basePictures = JSON.parse(await readFile(TOOLTIPS_FILE, 'utf8')).basePictures ?? {};
  const basePicture = (e) => basePictureOf(e.name, e.base, files, basePictures);
  console.log(`Fetching each unique's page (${entries.length})`);
  const queue = [...entries];
  let read = 0;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let e; (e = queue.shift()); ) {
        const page = await (await fetchRetry(`https://poe2db.tw/us/${e.slug}`)).text();
        // A box with no picture is its base's, where the game draws it so (keepsBaseArt).
        const boxes = pageBoxes(page)
          .filter((b) => b.name === e.name)
          .map((b) => (b.art || !basePicture({ ...e, base: e.base ?? b.base }) ? b : { ...b, art: basePicture({ ...e, base: e.base ?? b.base }) }))
          .filter((b) => b.art);
        e.based = boxes.some((b) => baseArt(b.art));
        e.boxes = keepsBaseArt(e.name, files) ? boxes : boxes.filter((b) => !baseArt(b.art));
        // An item off the list has its base from its page.
        e.base ??= e.boxes[0]?.base;
        if (++read % 100 === 0) console.log(`${read} pages`);
      }
    }),
  );

  const items = [];
  // Left out: a unique with no picture yet, and one whose art folder no rule sorts (the summary names them).
  const noPicture = [];
  // Of those, new ones poe2db shows only with a base's picture and the game's stash has no row for, as its files were when read.
  const waitsForFiles = [];
  const unsorted = [];
  // Of those, the ones with not even a base's picture: if many, the pages weren't read right.
  let artless = 0;
  for (const { name, base, slug, img, boxes, based, off } of entries) {
    const src = (img && (!baseArt(img) || keepsBaseArt(name, files)) ? img : null) ?? (boxes[0] && ART + boxes[0].art);
    if (!src) {
      noPicture.push(name);
      if (!img && !based) artless++;
      // (One the game's files as read would give its base's picture, had they been read since it came: keepsBaseArt.)
      if ((based || (img && baseArt(img))) && !stashed.has(name)) waitsForFiles.push(name);
      continue;
    }
    const cat = categorize(src);
    if (!cat) {
      unsorted.push(`${name} (${path.posix.dirname(src.slice(ART.length))})`);
      continue;
    }
    items.push({ id: hashId(name), name, base, ...cat, kind: 'unique', slug, src, boxes, off });
  }
  // Before anything is deleted: a page that changed its layout leaves most items without a picture or a category.
  if (items.length < 100) throw new Error(`Only ${items.length} items have their art; page layout changed?`);
  if (artless > entries.length / 20)
    throw new Error(`${artless} of ${entries.length} uniques have no picture on the list or their page; page layout changed?`);

  console.log(`Fetching ${GEM_SOURCE}`);
  const gemHtml = await (await fetchRetry(GEM_SOURCE)).text();
  let gems = 0;
  for (const { colour, img, name } of gemEntries(gemHtml)) {
    if (seen.has(name)) continue;
    seen.add(name);
    const attr = GEM_COLOURS[colour] ?? 'Lineage';
    items.push({
      id: hashId(name),
      name,
      base: attr === 'Lineage' ? 'Lineage Support' : `${attr} Lineage Support`,
      group: attr,
      category: GEM_CATEGORY,
      kind: 'gem',
      src: img,
    });
    gems++;
  }
  if (gems < 20) throw new Error(`Only ${gems} lineage gems parsed; page layout changed?`);

  // Drop items whose art is shared with another item: they cannot be told apart.
  const artCount = new Map();
  for (const it of items) artCount.set(it.src, (artCount.get(it.src) ?? 0) + 1);
  const quiz = items.filter((it) => artCount.get(it.src) === 1);

  // Each unique's other art, from its own page: a box whose picture is
  // neither its own nor another item's. Boxes that differ only in their mods
  // (a league's version, a base it also drops as) share its art and add none.
  // Nor does a picture two items' pages both show: it tells neither apart.
  const pagesWith = new Map();
  for (const it of quiz) for (const src of new Set((it.boxes ?? []).map((b) => ART + b.art))) pagesWith.set(src, (pagesWith.get(src) ?? 0) + 1);
  for (const it of quiz) {
    const variants = [];
    for (const { base, art, html } of it.boxes ?? []) {
      const src = ART + art;
      if (artCount.has(src) || pagesWith.get(src) > 1 || variants.some((v) => v.src === src)) continue;
      variants.push({ id: hashId(art), base, src, html });
    }
    if (variants.length) it.variants = variants;
  }
  const withVariants = quiz.filter((it) => it.variants);
  if (withVariants.length) console.log(`Drawn more than one way: ${withVariants.map((it) => `${it.name} (${it.variants.length + 1})`).join(', ')}`);

  // Nor when the items would shrink a lot: art and data deleted by a broken
  // fetch is worse than none (--shrink, when poe2db really dropped them).
  const beforeItems = await readFile(DATA_FILE, 'utf8').then((t) => JSON.parse(t), () => []);
  if (quiz.length < beforeItems.length * 0.9 && !args.shrink)
    throw new Error(`${quiz.length} items, ${beforeItems.length} before: page layout changed? (--shrink keeps the fewer)`);
  // Each item gone explained (--rename, --drop), or the run stops here. A renamed item takes its old id.
  const plan = reconcile(beforeItems, quiz, args);

  // Nothing is written until everything is fetched and checked, so a run
  // that fails leaves the data and art as they were. First the tooltips:
  // each unique's own box is its page's box with its art (the list's empty
  // hovers fall back to it).
  const ownBoxes = new Map(quiz.flatMap((it) => (it.boxes?.length ? [[it.id, ownBox(it.boxes, it.src.slice(ART.length)).html]] : [])));
  const variantBoxes = new Map(quiz.flatMap((it) => (it.variants ?? []).map((v) => [v.id, v.html])));
  const committed = await readCommitted();
  const found = await collectStats(quiz, { ownBoxes, variantBoxes, committed, weaponDamage: JSON.parse(await readFile(TOOLTIPS_FILE, 'utf8')).weaponDamage });
  // A new item, or a new variant, with no tooltip waits for a refresh that has one.
  const bare = withoutTooltip(beforeItems, quiz, plan.added, found.missing);
  const leftOut = [...bare.items];
  for (const it of quiz)
    if (it.variants) {
      for (const v of it.variants) if (bare.variants.includes(v.id)) leftOut.push(`${it.name} (${v.base})`);
      it.variants = it.variants.filter((v) => !bare.variants.includes(v.id));
      if (!it.variants.length) delete it.variants;
    }
  const listed = quiz.filter((it) => !bare.items.includes(it.name));
  const added = plan.added.filter((name) => !bare.items.includes(name));
  /** Every picture to keep: each item's own, and its variants'. */
  const arts = listed.flatMap((it) => [it, ...(it.variants ?? [])]);

  // Each unique's flavour text as the game has it, in place of poe2db's.
  const flavour = JSON.parse(await readFile(FLAVOUR_FILE, 'utf8'));
  const ownFlavour = [];
  for (const it of listed)
    for (const pic of [it, ...(it.variants ?? [])]) {
      if (!found.stats[pic.id]) continue;
      const art = `Art/2DItems/${decodeURIComponent(pic.src.slice(ART.length)).replace(/\.webp$/, '.dds')}`;
      const { sections, changed } = gameFlavour(found.stats[pic.id], flavour[it.name], art);
      found.stats[pic.id] = sections;
      if (changed) ownFlavour.push(pic === it ? it.name : `${it.name} (${pic.base})`);
    }

  // Then in the game's own words where poe2db draws them its own way, and
  // the corrections to poe2db's mod lists (scripts/tooltip-corrections.mjs).
  const game = JSON.parse(await readFile(TOOLTIPS_FILE, 'utf8'));
  const oneOf = valueOneWording(game.valueOne);
  const many = rangeWording(game.rangeWording);
  const inGameWords = new Map();
  const unsureWords = [];
  for (const it of listed)
    for (const pic of [it, ...(it.variants ?? [])]) {
      if (!found.stats[pic.id]) continue;
      const label = pic === it ? it.name : `${it.name} (${pic.base})`;
      const { sections, changed, unsure } = gameTooltip(found.stats[pic.id], game, oneOf, many, pic.base, it.name);
      found.stats[pic.id] = sections;
      for (const what of changed) inGameWords.set(what, [...(inGameWords.get(what) ?? []), label]);
      for (const what of unsure) unsureWords.push(`${label} (${what})`);
    }
  const corrections = [];
  for (const [name, fix] of Object.entries(CORRECTIONS)) {
    const it = listed.find((x) => x.name === name);
    // On each of the item's pictures, as RANDOM_ROLLS below: a variant's tooltip has the line poe2db got wrong too.
    const pics = it ? [it, ...(it.variants ?? [])].filter((pic) => found.stats[pic.id]) : [];
    if (!pics.length) {
      corrections.push(`  ${name}: not in this refresh, nothing corrected`);
      continue;
    }
    const results = pics.map((pic) => {
      const result = corrected(found.stats[pic.id], fix, game);
      found.stats[pic.id] = result.sections;
      return result;
    });
    // (What it couldn't do and found done already, as the item's own picture says: a variant may not have the line at all.)
    const { sections, already, failed } = results[0];
    const done = [...new Set(results.flatMap((r) => r.done))];
    if (done.length) corrections.push(`  ${name}: ${done.join('; ')}`);
    if (failed.length) corrections.push(`  ${name}: COULDN'T: ${failed.join('; ')}`);
    // An entry's `order` is put in again after the game's order (below), so
    // poe2db having it right now doesn't make it stale while modOrder would
    // undo it (Arvil's Wheel: the game's order puts its Mana line first).
    const undone = () => {
      const sorted = it.kind === 'gem' ? modOrder(sections, game.gemOrder?.[it.name], true) : modOrder(sections, game.modOrder);
      return JSON.stringify(corrected(sorted, { evidence: '', order: fix.order }, game).sections) !== JSON.stringify(sorted);
    };
    if (!done.length && !failed.length && MOD_ORDER && fix.order && undone()) corrections.push(`  ${name}: poe2db has it right now (${already.join('; ')}); kept, as the game's order (modOrder) would undo it`);
    else if (!done.length && !failed.length) corrections.push(`  ${name}: poe2db has it right now (${already.join('; ')}): take its entry out`);
  }
  // Lines that roll one of several choices, in plain words (RANDOM_ROLLS), on
  // each of the item's pictures; a line not found on any of them is said.
  const rolls = [];
  for (const [name, fix] of Object.entries(RANDOM_ROLLS)) {
    const it = listed.find((x) => x.name === name);
    const pics = it ? [it, ...(it.variants ?? [])].filter((pic) => found.stats[pic.id]) : [];
    if (!pics.length) {
      rolls.push(`  ${name}: not in this refresh`);
      continue;
    }
    const results = pics.map((pic) => {
      const result = corrected(found.stats[pic.id], fix, game);
      found.stats[pic.id] = result.sections;
      return result;
    });
    const done = [...new Set(results.flatMap((r) => r.done))];
    const failed = results[0].failed.filter((f) => results.every((r) => r.failed.includes(f)));
    if (done.length) rolls.push(`  ${name}: ${done.join('; ').replace(/\n/g, ' / ')}`);
    if (failed.length) rolls.push(`  ${name}: COULDN'T: ${failed.join('; ')}`);
  }

  // A unique's mod lines in the game's order (fetch-stats' modOrder) come
  // last, once every line is in. On since December 2026: it agrees with every
  // listed copy of 169 of the 170 uniques that had copies; the other,
  // Unforeseen Consequences (two tablet lines of one mod, shown in neither
  // tablet_stat_descriptions' order nor the mod's), takes its copies' order
  // from a correction (`order`), which modOrder leaves be. A lineage gem's
  // support lines take its own order (gemOrder, gem_stat_descriptions').
  const reordered = [];
  if (MOD_ORDER)
    for (const it of listed)
      if (it.kind === 'unique' || (it.kind === 'gem' && game.gemOrder?.[it.name]))
        for (const pic of [it, ...(it.variants ?? [])]) {
          if (!found.stats[pic.id]) continue;
          // A correction's own order (`order`) overrides the game's.
          const fix = CORRECTIONS[it.name]?.order;
          const sorted = it.kind === 'gem' ? modOrder(found.stats[pic.id], game.gemOrder[it.name], true) : modOrder(found.stats[pic.id], game.modOrder);
          const sections = fix ? corrected(sorted, { evidence: '', order: fix }, game).sections : sorted;
          if (JSON.stringify(sections) !== JSON.stringify(found.stats[pic.id])) reordered.push(pic === it ? it.name : `${it.name} (${pic.base})`);
          found.stats[pic.id] = sections;
        }

  // What changed against the stored tooltips, once all of the above is in:
  // poe2db's raw tooltips differ on every item those fixes touch.
  found.finalDiffer = changedTooltips(listed, found.stats, committed);

  // Then the art, held here: a picture not on disk yet, and a renamed item's,
  // whose art may have changed with its name (its file is its old id's).
  const onDisk = await readdir(IMG_DIR).catch(() => []);
  const artToDo = artPlan(
    arts.map((it) => it.id),
    onDisk,
    new Set(plan.renamed.map((r) => r.id)),
  );
  const fresh = new Map();
  const newArt = [];
  const downloads = arts.filter((it) => artToDo.fetch.includes(it.id));
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let it; (it = downloads.shift()); ) {
        const file = path.join(IMG_DIR, `${it.id}.webp`);
        const had = onDisk.includes(`${it.id}.webp`);
        const buf = Buffer.from(await (await fetchRetry(it.src)).arrayBuffer());
        webpSize(buf, it.src); // only a whole WebP file is kept
        if (had) {
          if (buf.equals(await readFile(file))) continue;
          newArt.push(it.name);
        }
        fresh.set(it.id, buf);
      }
    }),
  );

  listed.sort((a, b) => a.name.localeCompare(b.name));
  // Each item's art size (px of the original art): the site's pictures are
  // a whole number of times larger (artScale in src/lib/ui-paths.ts).
  const size = async (id) => webpSize(fresh.get(id) ?? (await readFile(path.join(IMG_DIR, `${id}.webp`))), `${id}.webp`);
  const out = [];
  for (const { id, name, base, group, category, kind, variants } of listed) {
    const [w, h] = await size(id);
    const more = [];
    for (const v of variants ?? []) {
      const [vw, vh] = await size(v.id);
      more.push({ id: v.id, base: v.base, w: vw, h: vh });
    }
    out.push({ id, name, base, group, category, kind, w, h, ...(more.length ? { variants: more } : {}) });
  }
  // Each item's first day (`added`), kept from before; today's (UTC) for one new in this run.
  const day = args.day ?? new Date().toISOString().slice(0, 10);
  // Nor, before anything is written, items first seen in the month before a
  // listed release: stamped now, they would never count as its own (no week
  // on Today's unique, no lean). Most likely they are its own, shown early.
  const ahead = releaseAhead(day);
  if (ahead && added.length && !args.early)
    throw new Error(`${added.length} items added (${added.join(', ')}), ${ahead.name} starts ${ahead.from}: if they are its own, run again on its day; if they came before it, --early adds them now.`);
  // Items from before the newest release that no refresh had read (--older): no day of their own.
  const older = new Set(args.older);
  const unknownOlder = args.older.filter((name) => !out.some((it) => it.name === name));
  if (unknownOlder.length) throw new Error(`--older names no item: ${unknownOlder.join(', ')}`);
  firstSeen(beforeItems, out, day, older);

  // Now the writing: the art, then the items and their tooltips.
  await mkdir(IMG_DIR, { recursive: true });
  for (const [id, buf] of fresh) await writeFile(path.join(IMG_DIR, `${id}.webp`), buf);
  // The site's copies: AVIF, full size and in each THUMBS folder (scripts/upscale-art.py).
  // A kept item's that are of its old art go, so they are made again.
  const siteDirs = [SITE_DIR, ...THUMBS.map((t) => path.join(SITE_DIR, String(t)))];
  for (const dir of siteDirs) await mkdir(dir, { recursive: true });
  const redo = new Set(listed.filter((it) => newArt.includes(it.name)).map((it) => `${it.id}.avif`));
  const keepSite = new Set(arts.map((it) => `${it.id}.avif`).filter((f) => !redo.has(f)));
  for (const f of artToDo.prune) await unlink(path.join(IMG_DIR, f));
  for (const dir of siteDirs)
    for (const f of await readdir(dir, { withFileTypes: true })) if (f.isFile() && !keepSite.has(f.name)) await unlink(path.join(dir, f.name));
  const missing = [];
  for (const it of arts) if (!(await Promise.all(siteDirs.map((d) => exists(path.join(d, `${it.id}.avif`))))).every(Boolean)) missing.push(it.id);

  await mkdir(path.dirname(DATA_FILE), { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(out, null, 1) + '\n');
  await writeFile(IDS_FILE, itemIdsText(out));
  await writeFile(SOURCES_FILE, artSourcesText(arts, ART));
  await writeStats(listed, found.stats);

  const perCat = {};
  for (const it of listed) perCat[it.category] = (perCat[it.category] ?? 0) + 1;
  console.log(`${listed.length} items (${fresh.size} new images)`);
  console.table(perCat);
  for (const line of statsReport(listed, found)) console.log(line);
  if (ownFlavour.length) console.log(`The game's own flavour text, not poe2db's, for ${ownFlavour.length}: ${ownFlavour.join(', ')}`);
  for (const [what, names] of inGameWords) console.log(`In the game's own words (game-source/tooltips.json), ${what}, ${names.length}: ${names.join(', ')}`);
  if (unsureWords.length) console.log(`Left as poe2db has it, the game's value not known: ${unsureWords.join(', ')}`);
  console.log(`Corrections to poe2db's mod lists (scripts/tooltip-corrections.mjs):\n${corrections.join('\n')}`);
  if (rolls.length) console.log(`Random rolls in plain words (scripts/tooltip-corrections.mjs, RANDOM_ROLLS):\n${rolls.join('\n')}`);
  if (reordered.length) console.log(`Mod lines put in the game's order (modOrder), ${reordered.length}: ${reordered.join(', ')}`);
  if (missing.length) console.warn(`${missing.length} items have no upscaled art yet: run scripts/upscale-art.py (see its header).`);
  for (const line of summaryLines({ added, older: args.older, renamed: plan.renamed, dropped: plan.dropped, changed: changedItems(beforeItems, out), leftOut, noPicture, unsorted, newArt, day, categories: perCat, stamps: out.flatMap((it) => (it.added ? [it.added] : [])) }))
    console.log(line);
  if (plan.renamed.length || added.length) console.log('src/data/fakes.json is by name: a new or renamed item needs its two fakes (tests/fakes.test.ts).');
  if (waitsForFiles.length)
    console.log(
      `New, shown by poe2db only with their base's picture, and left out until the game's files are read again (last ${files.read ?? 'never'}: node scripts/game-files.mjs --flavour, then this run again; they keep that picture if the stash still has no row for them): ${waitsForFiles.join(', ')}`,
    );
}

main().catch((err) => {
  console.error(err.stop ? err.message : err);
  process.exit(1);
});
