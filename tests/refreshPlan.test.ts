import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEW_FADE_DAYS, NEW_HALF_DAYS, RELEASES } from '../src/lib/releases.ts';
import { artPlan, artSourcesText, BALANCE_LIMIT, baseArt, basePictureOf, keepsBaseArt, stashedOwn, balanceLines, changedItems, firstSeen, reconcile, refreshArgs, releaseAhead, summaryLines, withoutTooltip } from '../scripts/refresh-plan.mjs';

// A refresh (npm run fetch-data) on made-up lists, before and after: what it
// calls added, renamed, dropped and changed, and when it stops.

type Item = { id: string; name: string; base: string; group: string; category: string; kind: string; w: number; h: number; variants?: { id: string; base: string; w: number; h: number }[]; added?: string };
const item = (id: string, name: string, more: Partial<Item> = {}): Item => ({
  id,
  name,
  base: 'Ring',
  group: 'Rings',
  category: 'Rings',
  kind: 'unique',
  w: 1,
  h: 1,
  ...more,
});
const before = () => [item('aaa', 'Ventor’s Gamble'), item('bbb', 'Andvarius'), item('ccc', 'Blackheart')];

test('the options: --rename takes "Old=>New", --drop and --older a name, either as the next word or after =', () => {
  assert.deepEqual(refreshArgs(['--rename', 'Old One=>New One', '--drop=Gone', '--shrink', '--rename=A => B', '--drop', 'Also Gone', '--older', 'Old Gem']), {
    shrink: true,
    early: false,
    day: null,
    renames: [
      ['Old One', 'New One'],
      ['A', 'B'],
    ],
    drops: ['Gone', 'Also Gone'],
    older: ['Old Gem'],
  });
  assert.throws(() => refreshArgs(['--rename', 'No arrow']), /Old=>New/);
  assert.throws(() => refreshArgs(['--drop']), /needs a name/);
  assert.throws(() => refreshArgs(['--srhink']), /Unknown option/);
  // --day: the day items new in this run are first seen (1.0's, kept later).
  assert.equal(refreshArgs(['--day', '2026-12-14']).day, '2026-12-14');
  assert.equal(refreshArgs(['--day=2026-12-14']).day, '2026-12-14');
  assert.throws(() => refreshArgs(['--day', '14 Dec']), /YYYY-MM-DD/);
});

test("a unique poe2db shows with a base's picture keeps it only where the game's unique stash has no picture of its own for it", () => {
  const stashed = new Set(['Molten Tenet', 'Headhunter']);
  // The game's files read on the day of the run that first saw Caged Mammoth.
  const files = { stashed, had: new Set(['Headhunter']), read: '2026-12-16', day: '2026-12-14' };
  // Caged Mammoth: no stash row; its listed copies carry Gloves/Basetypes/GlovesStr07.
  assert.equal(keepsBaseArt('Caged Mammoth', files), true);
  // Molten Tenet: the stash gives it Infernoclasp; poe2db's Belt05 was a picture not drawn yet.
  assert.equal(keepsBaseArt('Molten Tenet', files), false);
  // A unique new in a run on a later day than the files were read (a refresh without the game installed): it may have a stash row now.
  const stale = { ...files, day: '2027-03-01' };
  assert.equal(keepsBaseArt('Next League Gloves', stale), false, 'new and the files older: no picture yet');
  assert.equal(keepsBaseArt('Next League Gloves', { ...stale, read: null }), false, 'nor with no date for them');
  assert.equal(keepsBaseArt('Caged Mammoth', { ...stale, had: new Set(['Caged Mammoth']) }), true, 'one kept before keeps it');
  assert.equal(keepsBaseArt('Next League Gloves', { ...stale, read: '2027-03-01' }), true, 'once the files are read again');
  const pictures = { 'Titan Mitts': 'Art/2DItems/Armours/Gloves/Basetypes/GlovesStr07.dds' };
  assert.equal(basePictureOf('Caged Mammoth', 'Titan Mitts', files, pictures), 'Armours/Gloves/Basetypes/GlovesStr07.webp');
  assert.equal(basePictureOf('Molten Tenet', 'Titan Mitts', files, pictures), null, 'a unique with a stash row waits for its own');
  assert.equal(basePictureOf('Next League Gloves', 'Titan Mitts', stale, pictures), null, 'and so does a new one the files may not know');
  assert.equal(basePictureOf('Caged Mammoth', 'Plate Gauntlets', files, pictures), null, 'a base the game gave no picture');
  assert.equal(baseArt('https://cdn.poe2db.tw/image/Art/2DItems/Armours/Gloves/Basetypes/GlovesStr07.webp'), true);
  assert.equal(baseArt('https://cdn.poe2db.tw/image/Art/2DItems/Belts/Uniques/Infernoclasp.webp'), false);
});

test('a stash row with a base’s picture is no picture of its own: the item keeps the base’s (Caged Mammoth, 1.0.1)', () => {
  const own = stashedOwn({ 'Caged Mammoth': [{ art: 'Art/2DItems/Armours/Gloves/Basetypes/GlovesStr07.dds' }], 'Molten Tenet': [{ art: 'Art/2DItems/Belts/Uniques/Infernoclasp.dds' }] });
  assert.deepEqual([...own], ['Molten Tenet']);
});

test('the day the game’s files were read for flavour.json is noted (game-source/read.json), for keepsBaseArt', () => {
  const { flavour } = JSON.parse(readFileSync(new URL('../game-source/read.json', import.meta.url), 'utf8'));
  assert.match(flavour, /^\d{4}-\d{2}-\d{2}$/);
});

test('nothing gone: the new items are added, the rest kept', () => {
  const after = [...before(), item('ddd', 'Kalandra’s Touch')];
  assert.deepEqual(reconcile(before(), after), { added: ['Kalandra’s Touch'], renamed: [], dropped: [] });
});

test('an item gone with nothing to explain it stops the run, and says how to rerun', () => {
  const after = [item('aaa', 'Ventor’s Gamble'), item('bbb', 'Andvarius'), item('ddd', 'Black Heart')];
  assert.throws(
    () => reconcile(before(), after),
    (err: Error) =>
      (err as Error & { stop?: boolean }).stop === true &&
      err.message.includes('Gone from poe2db, unexplained: Blackheart') &&
      err.message.includes('New on poe2db: Black Heart') &&
      err.message.includes('Nothing was written') &&
      err.message.includes('npm run fetch-data -- --rename "Blackheart=>Black Heart"'),
  );
  // With nothing new to be renamed to, the example drops it.
  assert.throws(() => reconcile(before(), before().slice(0, 2)), /npm run fetch-data -- --drop "Blackheart"/);
});

test('a renamed item keeps its old id and takes the new name', () => {
  const after = [item('aaa', 'Ventor’s Gamble'), item('bbb', 'Andvarius'), item('ddd', 'Black Heart')];
  const plan = reconcile(before(), after, { renames: [['Blackheart', 'Black Heart']] });
  assert.deepEqual(plan, { added: [], renamed: [{ from: 'Blackheart', to: 'Black Heart', id: 'ccc' }], dropped: [] });
  assert.equal(after[2].id, 'ccc');
  assert.equal(after[2].name, 'Black Heart');
});

test('a dropped item goes', () => {
  assert.deepEqual(reconcile(before(), before().slice(0, 2), { drops: ['Blackheart'] }), { added: [], renamed: [], dropped: ['Blackheart'] });
});

test('a --rename or --drop that does not fit the lists stops the run', () => {
  const after = [item('aaa', 'Ventor’s Gamble'), item('bbb', 'Andvarius'), item('ddd', 'Black Heart')];
  const stops = (opts: { renames?: [string, string][]; drops?: string[] }, why: RegExp) => assert.throws(() => reconcile(before(), after, opts), why);
  stops({ renames: [['Nothing', 'Black Heart']], drops: ['Blackheart'] }, /there was no Nothing/);
  stops({ renames: [['Andvarius', 'Black Heart']], drops: ['Blackheart'] }, /Andvarius is still on poe2db/);
  stops({ renames: [['Blackheart', 'Nothing']] }, /poe2db has no Nothing/);
  stops({ drops: ['Andvarius', 'Blackheart'] }, /--drop "Andvarius": Andvarius is still on poe2db/);
  stops({ renames: [['Blackheart', 'Black Heart']], drops: ['Blackheart'] }, /renamed too/);
  // Renamed onto a name that was already there: that one is not new.
  stops({ renames: [['Blackheart', 'Andvarius']] }, /Andvarius is still on poe2db|already was/);
});

test('changed: by id, so a renamed item is held to what it was; its name aside', () => {
  const was = [item('aaa', 'Ventor’s Gamble'), item('ccc', 'Blackheart', { variants: [{ id: 'v1', base: 'Ruby', w: 1, h: 1 }] })];
  const now = [
    item('aaa', 'Ventor’s Gamble', { base: 'Gold Ring', w: 2 }),
    item('ccc', 'Black Heart', { variants: [{ id: 'v2', base: 'Ruby', w: 1, h: 1 }] }),
    item('ddd', 'Kalandra’s Touch'),
  ];
  assert.deepEqual(changedItems(was, now), [
    { name: 'Ventor’s Gamble', fields: ['base Ring => Gold Ring', 'w 1 => 2'] },
    { name: 'Black Heart', fields: ['variants'] },
  ]);
  assert.deepEqual(changedItems(was, was), []);
});

test('a new item or variant with no tooltip is left out; one that was there before is not', () => {
  const was = [item('aaa', 'Ventor’s Gamble', { variants: [{ id: 'v1', base: 'Ruby', w: 1, h: 1 }] })];
  const now = [
    item('aaa', 'Ventor’s Gamble', {
      variants: [
        { id: 'v1', base: 'Ruby', w: 1, h: 1 },
        { id: 'v2', base: 'Emerald', w: 1, h: 1 },
      ],
    }),
    item('ddd', 'Kalandra’s Touch'),
    item('eee', 'Death Rush'),
  ];
  assert.deepEqual(withoutTooltip(was, now, ['Kalandra’s Touch', 'Death Rush'], ['aaa', 'v1', 'v2', 'ddd']), { items: ['Kalandra’s Touch'], variants: ['v2'] });
});

test('the summary names what came, went, was renamed, changed and was left out', () => {
  assert.deepEqual(
    summaryLines({
      added: ['Kalandra’s Touch'],
      renamed: [{ from: 'Blackheart', to: 'Black Heart', id: 'ccc' }],
      dropped: ['Andvarius'],
      changed: [{ name: 'Ventor’s Gamble', fields: ['base Ring => Gold Ring'] }],
      leftOut: ['Death Rush'],
      noPicture: ['Molten Tenet'],
      unsorted: ['Agnar (Weapons/TwoHandWeapons/TwoHandSwords/Uniques)'],
      newArt: ['Black Heart'],
    }),
    [
      'Summary:',
      '  Added (1): Kalandra’s Touch',
      '  Renamed (1): Blackheart => Black Heart',
      '  Dropped (1): Andvarius',
      '  Changed (1): Ventor’s Gamble (base Ring => Gold Ring)',
      '  New art for an item kept (1): Black Heart',
      '  Left out, no tooltip (1): Death Rush',
      '  Left out, no picture yet (1): Molten Tenet',
      '  Left out, no rule for its art folder (CATEGORY_RULES in scripts/fetch-data.mjs) (1): Agnar (Weapons/TwoHandWeapons/TwoHandSwords/Uniques)',
    ],
  );
  assert.deepEqual(summaryLines({}).slice(1), [
    '  Added (0)',
    '  Renamed (0)',
    '  Dropped (0)',
    '  Changed (0)',
    '  New art for an item kept (0)',
    '  Left out, no tooltip (0)',
    '  Left out, no picture yet (0)',
    '  Left out, no rule for its art folder (CATEGORY_RULES in scripts/fetch-data.mjs) (0)',
  ]);
});

test('a renamed item keeps its old id on every later run too, and its art is neither fetched again nor deleted', () => {
  // Each run fetches ids as the names' hashes: here, the name with a #.
  const fetched = (names: string[]) => names.map((name) => item(`#${name}`, name));
  const run1 = fetched(['Ventor’s Gamble', 'Andvarius', 'Black Heart']);
  reconcile(before(), run1, { renames: [['Blackheart', 'Black Heart']] });
  assert.deepEqual(run1.map((it) => it.id), ['aaa', 'bbb', 'ccc']);
  // The next refresh, with no options: items.json is run 1's.
  const run2 = fetched(['Ventor’s Gamble', 'Andvarius', 'Black Heart', 'Kalandra’s Touch']);
  assert.deepEqual(reconcile(run1, run2), { added: ['Kalandra’s Touch'], renamed: [], dropped: [] });
  assert.deepEqual(run2.map((it) => it.id), ['aaa', 'bbb', 'ccc', '#Kalandra’s Touch']);
  // Only the new item's art is fetched, and none is deleted.
  assert.deepEqual(artPlan(run2.map((it) => it.id), ['aaa.webp', 'bbb.webp', 'ccc.webp']), { fetch: ['#Kalandra’s Touch'], prune: [] });
});

test('the art: fetched when not on disk or renamed, deleted when no item has it', () => {
  assert.deepEqual(artPlan(['aaa', 'ccc', 'ddd'], ['aaa.webp', 'bbb.webp', 'ccc.webp'], new Set(['ccc'])), { fetch: ['ccc', 'ddd'], prune: ['bbb.webp'] });
});

test('an item from before the newest release (--older) has no day, new in the run or stamped before', () => {
  const stamped = { ...item('s', 'Stamped Old'), added: '2026-12-14' };
  const out = firstSeen([stamped], [{ ...item('s', 'Stamped Old') }, item('n', 'New Old'), item('f', 'Fresh')], '2026-12-15', new Set(['Stamped Old', 'New Old']));
  assert.deepEqual(
    out.map((it) => [it.id, it.added]),
    [
      ['s', undefined],
      ['n', undefined],
      ['f', '2026-12-15'],
    ],
  );
  const lines = summaryLines({ added: ['New Old', 'Fresh'], older: ['Stamped Old', 'New Old'], day: '2026-12-15' });
  assert.ok(lines.includes('  Added (2): New Old, Fresh'));
  assert.ok(lines.includes('  Left unstamped, from before the newest release (--older) (2): Stamped Old, New Old'));
  assert.ok(lines.some((l) => /The 1 added are first seen 2026-12-15/.test(l)));
});

test('each item keeps its first day through later refreshes; one new in a run takes the run’s day', () => {
  // The first refresh with stamps: the items before have none, the new one the run's day.
  const first = firstSeen([item('k', 'Keep')], [item('k', 'Keep'), item('n', 'New One')], '2026-12-12');
  assert.deepEqual(
    first.map((it) => [it.id, it.added]),
    [
      ['k', undefined],
      ['n', '2026-12-12'],
    ],
  );
  assert.equal('added' in first[0], false);
  // A later one: both keep theirs (a renamed item keeps its id, so its day), and only the newcomer takes the day.
  const later = firstSeen(first, [item('k', 'Kept, renamed'), item('n', 'New One'), item('l', 'Later')], '2027-03-06');
  assert.deepEqual(
    later.map((it) => [it.id, it.added]),
    [
      ['k', undefined],
      ['n', '2026-12-12'],
      ['l', '2027-03-06'],
    ],
  );
});

test('the summary says which day the items added are stamped with, and where that counts', () => {
  assert.ok(summaryLines({ added: ['A', 'B'], day: '2026-12-12' }).some((l) => /The 2 added are first seen 2026-12-12: .*src\/lib\/releases\.ts/.test(l)));
  assert.deepEqual(summaryLines({ day: '2026-12-12' }), summaryLines({}), 'no day line without an item added');
  // A run in the days before a listed release: its items would never count as that release's.
  const release = RELEASES.at(-1)!;
  const before = new Date(Date.parse(`${release.from}T00:00:00Z`) - 2 * 86_400_000).toISOString().slice(0, 10);
  assert.ok(summaryLines({ added: ['A'], day: before }).at(-1)!.startsWith(`  ${release.name} starts ${release.from}, after this run's day`));
  assert.ok(!summaryLines({ added: ['A'], day: release.from }).some((l) => l.includes('after this run')), 'on its day: theirs');
  // In its first weeks a page from before can't name its items; long after, items of a league not listed yet.
  const later = (days: number) => new Date(Date.parse(`${release.from}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
  assert.ok(summaryLines({ added: ['A'], day: release.from }).some((l) => l.includes('bump PROTOCOL_VERSION')));
  assert.ok(summaryLines({ added: ['A'], day: later(NEW_HALF_DAYS + NEW_FADE_DAYS) }).some((l) => l.includes('bump PROTOCOL_VERSION')));
  assert.ok(summaryLines({ added: ['A'], day: later(NEW_HALF_DAYS + NEW_FADE_DAYS + 1) }).some((l) => l.includes('add its row to RELEASES')));
  // Its items first came with a refresh twenty days late: the lean counts from them, as the games' does.
  const late = { added: ['A'], day: later(NEW_HALF_DAYS + NEW_FADE_DAYS + 10), stamps: [later(20), later(NEW_HALF_DAYS + NEW_FADE_DAYS + 10)] };
  assert.ok(summaryLines(late).some((l) => l.includes('bump PROTOCOL_VERSION')), 'from its first items');
  assert.ok(!summaryLines({ added: ['A'], day: before }).some((l) => l.includes('PROTOCOL_VERSION') || l.includes('add its row')), 'before any release: neither');
});

test('a run in the month before a listed release stops before it stamps items, but with --early', () => {
  const release = RELEASES.at(-1)!;
  const daysBefore = (n: number) => new Date(Date.parse(`${release.from}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  assert.equal(releaseAhead(daysBefore(1)), release, 'the day before');
  assert.equal(releaseAhead(daysBefore(30)), release, 'a month before');
  assert.equal(releaseAhead(daysBefore(31)), undefined, 'further off');
  assert.equal(releaseAhead(release.from), undefined, 'its own day');
  assert.equal(refreshArgs(['--early']).early, true);
  assert.equal(refreshArgs([]).early, false);
});

test('the summary ends on how the categories’ sizes compare, with a word when they grow far apart', () => {
  assert.deepEqual(balanceLines({ Rings: 39, 'Body Armours': 55, Helmets: 51 }), ['  Categories, largest first: Body Armours 55, Helmets 51, Rings 39 (the largest 1.41 times the smallest)']);
  assert.deepEqual(summaryLines({ categories: { Rings: 39 } }).at(-1), '  Categories, largest first: Rings 39 (the largest 1.00 times the smallest)');
  const apart = balanceLines({ Rings: 30, 'Body Armours': 30 * BALANCE_LIMIT + 1 });
  assert.equal(apart.length, 2);
  assert.match(apart[1], new RegExp(`Body Armours has grown past ${BALANCE_LIMIT} times Rings`));
  assert.equal(balanceLines({ Rings: 30, 'Body Armours': 30 * BALANCE_LIMIT }).length, 1, 'up to the limit, no word');
  assert.deepEqual(balanceLines({}), []);
});

test('a new item that would take a renamed one’s id stops the run', () => {
  const was = [item('#Blackheart', 'Black Heart')];
  assert.throws(() => reconcile(was, [item('#Blackheart', 'Black Heart'), item('#Blackheart', 'Blackheart')]), /Black Heart and Blackheart would both have the id #Blackheart/);
});

test('the example rerun renames only a gone item to the one new item like it, never by position', () => {
  const was = [item('z', 'Zealot Oath', { base: 'Amulet', group: 'Amulets' }), item('k', 'Keep')];
  const now = [item('k', 'Keep'), item('a', 'Abyssal Tide', { base: 'Spear', group: 'Spears' }), item('o', 'Zealot’s Oath', { base: 'Amulet', group: 'Amulets' })];
  assert.throws(() => reconcile(was, now), (err: Error) => err.message.includes('npm run fetch-data -- --rename "Zealot Oath=>Zealot’s Oath"') && !err.message.includes('Abyssal Tide"'));
  // Two new items like it: no guess.
  const two = [...now, item('p', 'Zealot’s Vow', { base: 'Amulet', group: 'Amulets' })];
  assert.throws(() => reconcile(was, two), /npm run fetch-data -- --drop "Zealot Oath"$/m);
});

test("each picture's path on poe2db, by id and sorted, is the game's own path for it; one from elsewhere stops the run", () => {
  const ART = 'https://cdn.poe2db.tw/image/Art/2DItems/';
  const arts = [
    { id: 'b2', src: `${ART}Belts/Uniques/Mageblood.webp` },
    { id: 'a1', src: `${ART}Weapons/TwoHandWeapons/Bows/Uniques/Windripper.webp` },
    { id: 'c3', src: `${ART}Armours/BodyArmours/Uniques/The%20Auspex.webp` },
  ];
  assert.equal(
    artSourcesText(arts, ART),
    '{\n "a1": "Weapons/TwoHandWeapons/Bows/Uniques/Windripper.webp",\n "b2": "Belts/Uniques/Mageblood.webp",\n "c3": "Armours/BodyArmours/Uniques/The Auspex.webp"\n}\n',
  );
  assert.throws(() => artSourcesText([{ id: 'c3', src: 'https://elsewhere/x.webp' }], ART), /c3's picture isn't in/);
});
