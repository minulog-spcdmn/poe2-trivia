// poe2db's two list pages, the uniques and the lineage support gems, read
// the one way: by the refresh (scripts/fetch-data.mjs) and by the new-items
// watch (scripts/items-watch.mjs), so the watch sees what a refresh would.
//
// poe2db changes its markup now and then (by Nov 2026 its pictures took a
// `decoding` attribute and the picture's link went relative), so the
// patterns take any attributes around the ones they read.

import { decode as decodeText } from './fetch-stats.mjs';

export const SOURCE = 'https://poe2db.tw/us/Unique_item';
export const GEM_SOURCE = 'https://poe2db.tw/us/Lineage_Supports';

/** A picture under Art/2DItems/ in an <img> with any other attributes; its URL the group. */
const img = (under) => `<img[^>]*?\\ssrc="(https://cdn\\.poe2db\\.tw/image/Art/2DItems/${under}[^"]+)"[^>]*>`;

// The list leaves some items' pictures out, or shows one that isn't the
// game's art: those come from the item's own page (`img` undefined).
const ENTRY = new RegExp(
  `<div class="flex-shrink-0">(?:<a[^>]*>(?:${img('')}|<img[^>]*>)</a>)?</div>` +
    '<div class="flex-grow-1 ms-2"><div><a class="UniqueItem"[^>]*href="(?:/us/)?([^"]+)">' +
    '<span class="uniqueName">([^<]+)</span>\\s*<span class="uniqueTypeLine">([^<]*)</span>',
  'g',
);

// A gem's colour is its links' class: gem_red, gem_green, gem_blue, or
// gemitem for a gem with no attribute (23 Lineage Supports on the list by
// December 2026, two of them NOT_IN_GAME, which the refresh missed until then).
const GEM_ENTRY = new RegExp(
  `<a class="(gem_\\w+|gemitem)"[^>]*>${img('Gems/')}</a></div>` +
    '<div class="flex-grow-1 ms-2"><div><a class="(?:gem_\\w+|gemitem)"[^>]*>([^<]+)</a>',
  'g',
);

// As fetch-stats decodes the item pages' names (pageBoxes), so the two match.
export const decode = (s) => decodeText(s).trim();

// Names poe2db lists that the game spells otherwise, left out: each beside
// the game's own spelling, with the same art (which would leave both out).
// With 1.0 (December 2026) poe2db kept The Dancing Mirage's page under the
// patch notes' "Vow of Noama" beside the game's Vow of Naoma (as its flavour
// text and GGG's trade site spell it), and its old "Horns of Bynden" beside
// the game's Horns of Brynden.
export const MISSPELT = new Set(['Vow of Noama', 'Horns of Bynden']);

// Items poe2db lists that the game doesn't drop, no longer or not yet,
// left out of the quiz, each with how that was settled (one not yet out
// comes off once GGG's trade site item list has it); and any name poe2db marks [DNT] ("do not
// translate": the game files' unreleased). (The gems the game files hold but
// the game hasn't released sit on the gem page's second tab, which isn't
// read: gemEntries.)
export const NOT_IN_GAME = new Map([
  ["Brutus' Brain", 'GGG\'s 1.0 notes: "Can no longer be obtained"'],
  ["Catha's Brilliance", 'GGG\'s 1.0 notes: "Can no longer be obtained"'],
  // poe2db listed it on 17 Dec 2026, a day after 1.0's refresh, with
  // placeholder stats ("dummy display stat bejewelled"); GGG's 1.0 notes call
  // it new, as they do 12 uniques neither poe2db nor the trade site has yet.
  ['Echo of Kalandra', "not yet out: GGG's trade site item list has neither it nor its base, Primordial Blade (17 Dec 2026)"],
]);

/** Whether the quiz leaves out a name poe2db lists (MISSPELT, NOT_IN_GAME, [DNT]). */
export const leftOut = (name) => MISSPELT.has(name) || NOT_IN_GAME.has(name) || name.startsWith('[');

/**
 * The uniques on the list page, each once by name, in its order: `img` is
 * undefined where the list leaves the picture out. Only the regular
 * sections: "Cultivated Uniques" repeats items with mutated mods. Names
 * poe2db misspells, and items the game hasn't, are left out (leftOut).
 */
export function uniqueEntries(html) {
  const cut = html.indexOf('<div id="CultivatedUniques"');
  const body = cut > 0 ? html.slice(0, cut) : html;
  const entries = [];
  const seen = new Set();
  for (const [, img, slug, rawName, rawBase] of body.matchAll(ENTRY)) {
    const name = decode(rawName);
    if (seen.has(name) || leftOut(name)) continue;
    seen.add(name);
    entries.push({ name, base: decode(rawBase), slug, img });
  }
  return entries;
}

// Uniques the game has that poe2db's list page leaves out, each named by
// hand with its evidence: from 1.0 (December 2026) the Diamonds From Nothing
// and Megalomaniac, though their own pages and GGG's trade site still have
// them, and Windripper, new in 1.0 (GGG's notes, its trade site and its own
// poe2db page). A refresh reads each from its own page, as it does an item
// the list shows without a picture, tooltip too, but a page box with no mod
// gives way to the committed tooltip with some (From Nothing's and
// Megalomaniac's boxes leave out the mods the list's hover had:
// fetch-stats.mjs); once the list has it again, from the list's hover.
export const OFF_THE_LIST = [
  { name: 'From Nothing', slug: 'From_Nothing' },
  { name: 'Megalomaniac', slug: 'Megalomaniac' },
  { name: 'Windripper', slug: 'Windripper' },
];

/**
 * The game's uniques off the list (OFF_THE_LIST) that `entries` (uniqueEntries)
 * doesn't have, as entries without a picture or a base (both from the
 * item's own page), marked `off`.
 * @param {{ name: string }[]} entries
 */
export function offTheList(entries) {
  const listed = new Set(entries.map((e) => e.name));
  return OFF_THE_LIST.filter((e) => !listed.has(e.name)).map(({ name, slug }) => ({ name, base: undefined, slug, img: undefined, off: true }));
}

/**
 * The lineage support gems on their list page, each once by name (the page
 * lists each twice), in its order, but those leftOut: `colour` its class
 * (gem_red, gem_green, gem_blue, gemitem). Only the page's first tab: its
 * second (LineageSupportsRef) adds the gems the game files hold that the
 * game hasn't released (by 1.0 Dreamer's Knell, Styrn's Anthem, Atziri's
 * Call and [DNT] ones).
 */
export function gemEntries(html) {
  const seen = new Set();
  const out = [];
  const ref = html.indexOf('<div id="LineageSupportsRef"');
  for (const [, colour, img, rawName] of (ref < 0 ? html : html.slice(0, ref)).matchAll(GEM_ENTRY)) {
    const name = decode(rawName);
    if (seen.has(name) || leftOut(name)) continue;
    seen.add(name);
    out.push({ name, colour, img });
  }
  return out;
}

// An item GGG has announced but the game files don't have yet (1.0's, in
// Nov 2026): poe2db lists it with the announcement's picture
// (web.poecdn.com, not the game's art) and a deferred tooltip, and no item
// page. Read apart from the uniques, which a refresh can take: these it
// can't until the patch is out.
const ANNOUNCED = new RegExp(
  '<div class="UniqueItem"><a class="UniqueItem"[^>]*data-hover="\\?t=deferred[^"]*"[^>]*>([^<]+)</a>\\s*<span class="uniqueTypeLine">([^<]*)</span>',
  'g',
);

/** The announced uniques on the list page (ANNOUNCED), each once by name, in its order, from the regular sections as uniqueEntries. */
export function announcedEntries(html) {
  const cut = html.indexOf('<div id="CultivatedUniques"');
  const body = cut > 0 ? html.slice(0, cut) : html;
  const seen = new Set();
  const out = [];
  for (const [, rawName, rawBase] of body.matchAll(ANNOUNCED)) {
    const name = decode(rawName);
    if (seen.has(name)) continue;
    seen.add(name);
    out.push({ name, base: decode(rawBase) });
  }
  return out;
}
