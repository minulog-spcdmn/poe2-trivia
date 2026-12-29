import { test } from 'node:test';
import assert from 'node:assert/strict';
import { announcedEntries, gemEntries, GEM_SOURCE, NOT_IN_GAME, offTheList, OFF_THE_LIST, SOURCE, uniqueEntries } from '../scripts/poe2db-lists.mjs';
import { compare, fingerprintOf, getPage, ITEM_PAGES, LEAST_GEMS, LEAST_UNIQUES, main, pageReads, Refused, reportOf } from '../scripts/items-watch.mjs';

// poe2db's list pages as the refresh (scripts/fetch-data.mjs) and the
// new-items watch (scripts/items-watch.mjs) read them
// (scripts/poe2db-lists.mjs), on snippets of their markup and no network.

const ART = 'https://cdn.poe2db.tw/image/Art/2DItems';

/** A unique's entry as poe2db listed it until late 2026. */
const oldUnique = (name: string, base: string, art = `${ART}/Rings/Uniques/${name.replace(/\W/g, '')}.webp`) =>
  `<div class="flex-shrink-0"><a class="UniqueItems UniqueItem" href="/us/${name.replace(/\W/g, '_')}"><img loading="lazy" src="${art}" alt="x" class="w1" /></a></div>` +
  `<div class="flex-grow-1 ms-2"><div><a class="UniqueItem" data-hover="x" href="/us/${name.replace(/\W/g, '_')}"><span class="uniqueName">${name.replace("'", '&#039;')}</span> <span class="uniqueTypeLine">${base}</span></a></div></div>`;

/** And as it does by Nov 2026: the picture takes `decoding`, its link goes relative. */
const newUnique = (name: string, base: string, art = `${ART}/Rings/Uniques/${name.replace(/\W/g, '')}.webp`) =>
  `<div class="flex-shrink-0"><a class="UniqueItems UniqueItem" data-hover="?s=x" href="${name.replace(/\W/g, '_')}"><img loading="lazy" decoding="async" src="${art}" alt="x" class="w1" /></a></div>` +
  `<div class="flex-grow-1 ms-2"><div><a class="UniqueItem" data-hover="x" href="/us/${name.replace(/\W/g, '_')}"><span class="uniqueName">${name}</span> <span class="uniqueTypeLine">${base}</span></a></div></div>`;

/** One the list leaves the picture out of. */
const bareUnique = (name: string, base: string) =>
  `<div class="flex-shrink-0"></div><div class="flex-grow-1 ms-2"><div><a class="UniqueItem" href="/us/${name.replace(/\W/g, '_')}"><span class="uniqueName">${name}</span> <span class="uniqueTypeLine">${base}</span></a></div></div>`;

/** An announced one: the announcement's picture, a deferred tooltip. */
const announced = (name: string, base: string, art = `https://web.poecdn.com/protected/image/poe2/announcements/conquerors/items/${name.replace(/\W/g, '')}.png?key=k&scale=1`) =>
  `<div class="flex-shrink-0"><img loading="lazy" decoding="async" src="${art}" alt="x" /></div><div class="flex-grow-1 ms-2"><div class="UniqueItem">` +
  `<a class="UniqueItem" href="${name.replace(/\W/g, '_')}" data-hover="?t=deferred&n=${encodeURIComponent(name)}&_=1">${name}</a> <span class="uniqueTypeLine">${base}</span></div></div>`;

const oldGem = (name: string, colour = 'gem_red') =>
  `<a class="${colour}" href="/us/${name.replace(/\W/g, '_')}"><img loading="lazy" src="${ART}/Gems/New/Lineage/${name.replace(/\W/g, '')}.webp" alt="x" class="w1" /></a></div>` +
  `<div class="flex-grow-1 ms-2"><div><a class="${colour}" href="/us/${name.replace(/\W/g, '_')}">${name}</a></div>`;
const newGem = (name: string, colour = 'gem_blue') =>
  `<a class="${colour}" data-hover="x" href="/us/${name.replace(/\W/g, '_')}"><img loading="lazy" decoding="async" src="${ART}/Gems/New/Lineage/${name.replace(/\W/g, '')}.webp" alt="x" class="w1" /></a></div>` +
  `<div class="flex-grow-1 ms-2"><div><a class="${colour}" data-hover="x" href="/us/${name.replace(/\W/g, '_')}">${name}</a></div>`;

test('the uniques are read in either markup, a picture left out as undefined, each once, the cultivated ones left out', () => {
  const html =
    '<div id="WeaponUnique">' +
    oldUnique("Ventor's Gamble", 'Gold Ring') +
    newUnique('Andvarius', 'Gold Ring') +
    bareUnique('Ingenuity', 'Ring') +
    newUnique('Andvarius', 'Gold Ring') +
    announced('Keelhaul', 'Linen Belt') +
    '<div id="CultivatedUniques">' +
    newUnique('Cultivated One', 'Ruby Ring');
  const entries = uniqueEntries(html);
  assert.deepEqual(
    entries.map((e) => [e.name, e.base, e.slug]),
    [
      ["Ventor's Gamble", 'Gold Ring', 'Ventor_s_Gamble'],
      ['Andvarius', 'Gold Ring', 'Andvarius'],
      ['Ingenuity', 'Ring', 'Ingenuity'],
    ],
  );
  assert.equal(entries[1].img, `${ART}/Rings/Uniques/Andvarius.webp`);
  assert.equal(entries[2].img, undefined);
  assert.deepEqual(announcedEntries(html), [{ name: 'Keelhaul', base: 'Linen Belt' }]);
});

test("a unique whose list picture isn't the game's art is read without it, its art then from its own page", () => {
  const entries = uniqueEntries(newUnique('Andvarius', 'Gold Ring', 'https://web.poecdn.com/protected/image/x.png?key=k'));
  assert.deepEqual(entries.map((e) => [e.name, e.img]), [['Andvarius', undefined]]);
});

test('a name poe2db misspells (MISSPELT) is left out, the spelling the game uses read', () => {
  const art = `${ART}/Armours/BodyArmours/Uniques/TheDancingMirage.webp`;
  const entries = uniqueEntries(newUnique('Vow of Noama', 'Wayfarer Jacket', art) + newUnique('Vow of Naoma', 'Wayfarer Jacket', art));
  assert.deepEqual(entries.map((e) => [e.name, e.img]), [['Vow of Naoma', art]]);
});

test("the game's uniques the list leaves out (OFF_THE_LIST) are read from their own pages, a new one too, and not once the list has them again", () => {
  assert.deepEqual(OFF_THE_LIST.map((e) => e.name), ['From Nothing', 'Megalomaniac', 'Windripper']);
  assert.deepEqual(offTheList(uniqueEntries(newUnique('Andvarius', 'Gold Ring'))), [
    { name: 'From Nothing', base: undefined, slug: 'From_Nothing', img: undefined, off: true },
    { name: 'Megalomaniac', base: undefined, slug: 'Megalomaniac', img: undefined, off: true },
    { name: 'Windripper', base: undefined, slug: 'Windripper', img: undefined, off: true },
  ]);
  assert.deepEqual(offTheList(uniqueEntries(newUnique('Megalomaniac', 'Diamond') + newUnique('Windripper', 'Greatbow'))).map((e) => e.name), ['From Nothing']);
});

test('the lineage gems are read in either markup, with their colour and art, each once (the page lists each twice)', () => {
  const gems = gemEntries(oldGem("Atalui's Bloodletting") + newGem("Hyrri's Draw") + oldGem("Atalui's Bloodletting", 'gem_green'));
  assert.deepEqual(
    gems.map((g) => [g.name, g.colour]),
    [
      ["Atalui's Bloodletting", 'gem_red'],
      ["Hyrri's Draw", 'gem_blue'],
    ],
  );
  assert.equal(gems[1].img, `${ART}/Gems/New/Lineage/HyrrisDraw.webp`);
});

test("a gem with no attribute (gemitem) is read; one the game hasn't (NOT_IN_GAME), poe2db marks [DNT] or keeps on its second tab is left out", () => {
  const gems = gemEntries(
    newGem("Olroth's Conviction", 'gemitem') + newGem("Brutus' Brain", 'gem_red') + newGem('[DNT] Greybeard Fuse', 'gemitem') + '<div id="LineageSupportsRef" class="tab-pane">' + newGem("Dreamer's Knell", 'gem_blue'),
  );
  assert.deepEqual(gems.map((g) => [g.name, g.colour]), [["Olroth's Conviction", 'gemitem']]);
  assert.ok(NOT_IN_GAME.has("Brutus' Brain"));
  assert.deepEqual(uniqueEntries(newUnique("Brutus' Brain", 'Gold Ring')), []);
});

test('what poe2db lists is held against the game: new, announced new, announced in the game, gone', () => {
  const items = ['Andvarius', 'Keelhaul', 'Old Gone', "Atalui's Bloodletting"].map((name) => ({ name }));
  const c = compare(
    items,
    uniqueEntries(newUnique('Andvarius', 'Gold Ring') + newUnique('Brand New', 'Iron Ring')),
    gemEntries(oldGem("Atalui's Bloodletting") + newGem("Hyrri's Draw") + newGem("Hyrri's Draw")),
    [
      { name: 'Keelhaul', base: 'Linen Belt' },
      { name: 'Siegebreaker', base: 'Ornate Belt' },
    ],
  );
  assert.deepEqual(c, {
    added: [
      { name: 'Brand New', base: 'Iron Ring' },
      { name: "Hyrri's Draw", base: 'Lineage support gem' },
    ],
    announcedNew: [{ name: 'Siegebreaker', base: 'Ornate Belt' }],
    reworked: [{ name: 'Keelhaul', base: 'Linen Belt' }],
    gone: [{ name: 'Old Gone' }],
  });
  const report = reportOf(c);
  assert.match(report, /### New, with the game's art \(2\)\n\nA refresh can take these now[^\n]*\n\n- Brand New \(Iron Ring\)\n- Hyrri's Draw \(Lineage support gem\)/);
  assert.match(report, /### In the game now, listed as announced \(1\)[\s\S]*Don't: wait until they're back with the game's art\.\n\n- Keelhaul \(Linen Belt\)/);
  assert.match(report, /### In the game, no longer on poe2db \(1\)[\s\S]*- Old Gone/);
});

test('nothing to say when the lists and the game agree, and the same finding has the same fingerprint in any order', () => {
  const none = { added: [], announcedNew: [], reworked: [], gone: [] };
  assert.equal(reportOf(none), '');
  const a = { ...none, added: [{ name: 'A' }, { name: 'B' }], gone: [{ name: 'C' }] };
  const b = { ...none, added: [{ name: 'B' }, { name: 'A' }], gone: [{ name: 'C' }] };
  assert.equal(fingerprintOf(a), fingerprintOf(b));
  // The same names in another section is another finding: one now announced is not the same as one gone.
  assert.notEqual(fingerprintOf(a), fingerprintOf({ ...none, added: a.added, reworked: a.gone }));
});

/** An item's own page as poe2db shows it: its box, with its name and picture (fetch-stats.mjs pageBoxes). */
const itemPage = (name: string) =>
  `<div class="newItemPopup UniquePopup"><div class="itemName">\n<span class="lc">${name}</span></div><div class="itemName typeLine">\n<span class="lc">Ring</span></div>` +
  `<div class="itemboximage">\n<img loading="lazy" decoding="async" src="${ART}/Rings/Uniques/x.webp" /></div></div>`;

/** And as by late December 2026 (Winter's Bite's, trimmed): the box's tag opens with `realm` before its class. */
const realmItemPage = (name: string) =>
  `<div class="d-flex flex-wrap">\n\n<div realm="poe2" class="newItemPopup UniquePopup  item-popup--poe2 "\n>\n    <div class="itemHeader doubleLine">\n\n` +
  `        <div class="itemName">\n            <span class="lc">${name}</span>\n        </div>\n        <div class="itemName typeLine">\n            <span class="lc">Glass Shank</span>\n        </div>\n    </div>\n` +
  `    <div class="content">\n        <div class="Stats">\n            <div class="property">Ezomyte Daggers</div>\n        </div>\n    </div>\n</div>\n\n` +
  `    <div class="itemboximage">\n\n            <img loading="lazy" class="" src="${ART}/Weapons/OneHandWeapons/Daggers/Uniques/Nevermelt.webp"/>\n\n    </div>\n\n</div>\n</div>`;

test("an item's own page reads where it shows the item's box with its name and picture, in either markup", () => {
  assert.ok(pageReads(itemPage('Andvarius'), 'Andvarius'));
  assert.ok(!pageReads(itemPage('Andvarius'), 'Ingenuity'));
  assert.ok(!pageReads('<div class="itemCard">Andvarius</div>', 'Andvarius'));
  assert.ok(pageReads(realmItemPage("Winter's Bite"), "Winter's Bite"));
  assert.ok(!pageReads(realmItemPage("Winter's Bite"), "Seske's Spoon"));
});

/** Pages with enough items to pass the layout checks, and `extra` uniques; each unique's own page as `item` draws it. */
const pages = (extra = '', item: (name: string) => string = itemPage) => {
  const site: Record<string, string> = {
    [SOURCE]: Array.from({ length: LEAST_UNIQUES }, (_, i) => newUnique(`Unique ${i}`, 'Ring')).join('') + extra,
    [GEM_SOURCE]: Array.from({ length: LEAST_GEMS }, (_, i) => newGem(`Gem ${i}`)).join(''),
  };
  for (let i = 0; i < LEAST_UNIQUES; i++) site[`https://poe2db.tw/us/Unique_${i}`] = item(`Unique ${i}`);
  return site;
};
// (With the uniques off the list, which a refresh reads from their own pages: OFF_THE_LIST.)
const known = [...Array.from({ length: LEAST_UNIQUES }, (_, i) => `Unique ${i}`), ...Array.from({ length: LEAST_GEMS }, (_, i) => `Gem ${i}`), ...OFF_THE_LIST.map((e) => e.name)].map((name) => ({ name }));

const run = async (site: Record<string, string> | null, items = known, refused: Record<string, number> = {}) => {
  const lines: string[] = [];
  const out: string[] = [];
  const asked: string[] = [];
  const written: Record<string, string> = {};
  const code = await main(['report.md'], {}, {
    get: async (url) => {
      asked.push(url);
      if (refused[url]) throw new Refused(url, refused[url]);
      if (!site?.[url]) throw new Error('poe2db.tw: 503 Service Unavailable');
      return site[url];
    },
    items,
    write: (file, text) => void (written[file] = text),
    output: (line) => void out.push(line),
    log: (line) => void lines.push(line),
  });
  return { code, lines, out, asked, written };
};

test('a quiet day writes no report and says found=false, with its fingerprint, from the two lists and one item page', async () => {
  const r = await run(pages());
  assert.equal(r.code, 0);
  assert.deepEqual(r.asked, [SOURCE, GEM_SOURCE, 'https://poe2db.tw/us/Unique_0']);
  assert.deepEqual(r.written, {});
  assert.equal(r.out.length, 2);
  assert.match(r.out[0], /^fingerprint=[0-9a-f]{12}$/);
  assert.equal(r.out[1], 'found=false');
});

test('a new item writes the report and says found=true', async () => {
  const r = await run(pages(newUnique('Brand New', 'Iron Ring')));
  assert.equal(r.code, 0);
  assert.equal(r.out[1], 'found=true');
  assert.match(r.written['report.md'], /- Brand New \(Iron Ring\)/);
});

test("poe2db not answering passes with a warning: a day it couldn't read", async () => {
  const r = await run(null);
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, ['found=false']);
  assert.match(r.lines[0], /^::warning::The new-items watch couldn't read poe2db: .*503/);
});

test('lists too thin to read hand the watch to Claude: broken, with why, and no failed run to mail', async () => {
  const r = await run({ [SOURCE]: '<html>nothing</html>', [GEM_SOURCE]: '<html></html>' });
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, ['broken=true', `why=poe2db's layout changed: only 0 uniques read from ${SOURCE}`, 'found=false']);
  assert.match(r.lines.at(-1)!, /^::warning::The new-items watch can't read poe2db .*Claude is asked to mend it\.$/);
});

test('item pages that no longer show the item are a changed layout too, after a few tried', async () => {
  const r = await run(pages('', () => '<div class="itemCard">changed</div>'));
  assert.equal(r.code, 0);
  assert.equal(r.asked.length, 2 + ITEM_PAGES);
  assert.equal(r.out[0], 'broken=true');
  assert.match(r.out[1], /^why=poe2db's layout changed: no item's own page showed its name and picture \(Unique 0, Unique 1, Unique 2\)$/);
});

test("item pages in late December 2026's markup read: no changed layout", async () => {
  const r = await run(pages('', realmItemPage));
  assert.equal(r.code, 0);
  assert.deepEqual(r.asked, [SOURCE, GEM_SOURCE, 'https://poe2db.tw/us/Unique_0']);
  assert.match(r.out[0], /^fingerprint=/);
});

test('one item page that reads is enough', async () => {
  const site = pages();
  site['https://poe2db.tw/us/Unique_0'] = '<div class="itemCard">odd one</div>';
  const r = await run(site);
  assert.equal(r.asked.length, 4);
  assert.match(r.out[0], /^fingerprint=/);
});

test("an item page poe2db doesn't answer is a day it couldn't read, not a changed layout", async () => {
  const site = pages();
  delete site['https://poe2db.tw/us/Unique_0'];
  const r = await run(site);
  assert.equal(r.code, 0);
  assert.deepEqual(r.out, ['found=false']);
  assert.match(r.lines[0], /^::warning::The new-items watch couldn't read poe2db/);
});

test('a list page that answers 403 or 404 is broken, not a day it couldn\'t read: moved, or poe2db turning the runner away', async () => {
  for (const status of [403, 404]) {
    const r = await run(pages(), known, { [SOURCE]: status });
    assert.equal(r.code, 0);
    assert.deepEqual(r.out, ['broken=true', `why=poe2db moved the page or turned the watch away: ${SOURCE} answered ${status}`, 'found=false']);
  }
});

test("an item page that's gone is one that doesn't read: the next is tried, and all of them gone is broken", async () => {
  const one = await run(pages(), known, { 'https://poe2db.tw/us/Unique_0': 404 });
  assert.match(one.out[0], /^fingerprint=/);
  const all = await run(pages(), known, Object.fromEntries(Array.from({ length: ITEM_PAGES }, (_, i) => [`https://poe2db.tw/us/Unique_${i}`, 404])));
  assert.equal(all.out[0], 'broken=true');
  assert.match(all.out[1], /no item's own page showed its name and picture \(Unique 0, Unique 1, Unique 2\)/);
});

test('the item pages are checked even where the list pictures none, and with fewer than ITEM_PAGES to try', async () => {
  const bare = Array.from({ length: LEAST_UNIQUES }, (_, i) => bareUnique(`Unique ${i}`, 'Ring')).join('');
  const site = { ...pages(), [SOURCE]: bare };
  const r = await run(site);
  assert.match(r.out[0], /^fingerprint=/);
  assert.ok(r.asked.includes('https://poe2db.tw/us/Unique_0'));
  // No list pictures, and the item pages changed: broken.
  const broken = await run({ ...pages('', () => '<div class="itemCard">changed</div>'), [SOURCE]: bare });
  assert.equal(broken.out[0], 'broken=true');
});

test('a page that answers 404 is asked once, not again and again', async () => {
  const calls: string[] = [];
  const fake = (async (url: string) => {
    calls.push(url);
    return new Response('', { status: 404 });
  }) as unknown as typeof globalThis.fetch;
  await assert.rejects(getPage('https://poe2db.tw/us/Gone', fake), (e: unknown) => e instanceof Refused && e.status === 404);
  assert.equal(calls.length, 1);
  const ok = (async () => new Response('page')) as unknown as typeof globalThis.fetch;
  assert.equal(await getPage('https://poe2db.tw/us/Here', ok), 'page');
});
