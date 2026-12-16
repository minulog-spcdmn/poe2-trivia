import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { allArt, type Item } from '../src/lib/game.ts';
import { artScale, ITEM_THUMBS as THUMBS } from '../src/lib/ui-paths.ts';
import { webpSize as parse } from '../scripts/webp-size.mjs';
import { gameDir, outName, STEAM_DIR } from '../scripts/game-files.mjs';

/** An original's width and height (the WebP files in art-source/). */
const webpSize = (file: string): [number, number] => parse(readFileSync(file), file) as [number, number];

const ROOT = join(import.meta.dirname, '..');
const items: Item[] = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'items.json'), 'utf8'));
/** Every picture: each item's art, and its variants' (Item.variants). */
const arts = items.flatMap(allArt);
const SITE = join(ROOT, 'public', 'items');

/** An AVIF file's width and height (its first 'ispe' box), and the file is whole: its top-level boxes add up to its length. */
function avifSize(file: string): [number, number] {
  const b = readFileSync(file);
  assert.equal(b.toString('latin1', 4, 8), 'ftyp', file);
  let at = 0;
  while (at < b.length) {
    const size = b.readUInt32BE(at);
    assert.ok(size >= 8, `${file}: a box of ${size} bytes`);
    at += size;
  }
  assert.equal(at, b.length, `${file} is cut short`);
  const ispe = b.indexOf('ispe', 0, 'latin1');
  assert.ok(ispe > 0, `${file}: no size`);
  return [b.readUInt32BE(ispe + 8), b.readUInt32BE(ispe + 12)];
}

const files = (dir: string) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => f.name)
    .sort();

test('every item (and each of its variants) has its original art (its size in items.json), an upscaled copy artScale times its size and its smaller copies, and nothing else', () => {
  const ids = arts.map((it) => it.art).sort();
  assert.deepEqual(files(join(ROOT, 'art-source', 'items')), ids.map((id) => `${id}.webp`));
  assert.deepEqual(files(SITE), ids.map((id) => `${id}.avif`));
  for (const t of THUMBS) assert.deepEqual(files(join(SITE, String(t))), ids.map((id) => `${id}.avif`), `public/items/${t}/`);
  for (const it of arts) {
    const [w, h] = webpSize(join(ROOT, 'art-source', 'items', `${it.art}.webp`));
    const [W, H] = avifSize(join(SITE, `${it.art}.avif`));
    assert.deepEqual([it.w, it.h], [w, h], `${it.name}: its size in items.json (npm run fetch-data)`);
    const k = artScale(w, h);
    assert.deepEqual([W, H], [w * k, h * k], `${it.name}: run scripts/upscale-art.py`);
    for (const t of THUMBS) {
      const [tw, th] = avifSize(join(SITE, String(t), `${it.art}.avif`));
      assert.equal(Math.max(tw, th), Math.min(t, Math.max(W, H)), `${it.name}: ${t} px copy`);
      assert.ok(Math.abs(tw / th - W / H) < 0.05, `${it.name}: ${t} px copy keeps its shape`);
    }
  }
});

test("every picture's path in the game (art-source/sources.json, scripts/game-art.py) is known, for it alone", () => {
  const sources: Record<string, string> = JSON.parse(readFileSync(join(ROOT, 'art-source', 'sources.json'), 'utf8'));
  assert.deepEqual(Object.keys(sources).sort(), arts.map((it) => it.art).sort(), 'npm run fetch-data');
  for (const [id, src] of Object.entries(sources)) assert.match(src, /^[\w' -]+(\/[\w' -]+)*\.webp$/, `${id}: ${src}`);
});

test("a game file's name in game-files.mjs's out folder is its path, each / as @; the game's folder is POE2_DIR, else Steam's", () => {
  assert.equal(outName('Art/2DItems/Belts/Uniques/Mageblood.dds'), 'Art@2DItems@Belts@Uniques@Mageblood.dds');
  assert.equal(gameDir({ POE2_DIR: 'D:/Games/PoE2' }), 'D:/Games/PoE2');
  assert.equal(gameDir({}), STEAM_DIR);
});

test('items up to 2 x 2 cells get 4 pixels per art pixel, larger ones 2', () => {
  assert.equal(artScale(108, 108), 4, 'a ring');
  assert.equal(artScale(212, 212), 4, 'a helmet');
  assert.equal(artScale(105, 212), 4, 'a flask, 1 x 2');
  assert.equal(artScale(236, 80), 4, 'a relic, about 2 x 1');
  assert.equal(artScale(108, 316), 2, 'a wand, 1 x 3');
  assert.equal(artScale(212, 420), 2, 'a bow');
});
