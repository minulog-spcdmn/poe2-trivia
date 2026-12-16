import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allArt, type Item } from '../src/lib/game.ts';

const ROOT = join(import.meta.dirname, '..');
const items: Item[] = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'items.json'), 'utf8'));
const stats: Record<string, [string, string][][]> = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'itemStats.json'), 'utf8'));
/**
 * Items whose tooltip has no line, as a copy shows it: Tabula Rasa's only
 * line was poe2db's "Has 6 Jewel Sockets (Hidden)", which the game draws as
 * sockets, not text; its Garment base has no properties and its flavour text
 * is empty. Each must stay exactly empty, so a line poe2db adds is seen.
 */
const NO_LINES = ['Tabula Rasa'];

test('every item has its tooltip, and each of its variants, and only they do (npm run fetch-stats)', () => {
  const arts = items.flatMap(allArt);
  assert.deepEqual(
    arts.filter((it) => !NO_LINES.includes(it.name) && !stats[it.art]?.length).map((it) => `${it.name} (${it.base})`),
    [],
  );
  for (const it of arts.filter((a) => NO_LINES.includes(a.name))) assert.deepEqual(stats[it.art], [], `${it.name} (${it.base}) has no line`);
  const ids = new Set(arts.map((it) => it.art));
  assert.deepEqual(
    Object.keys(stats).filter((id) => !ids.has(id)),
    [],
  );
});

test('tooltip lines are of a kind ItemDetails draws, their values marked whole', () => {
  const bad: string[] = [];
  for (const [id, sections] of Object.entries(stats))
    for (const section of sections) {
      if (!section.length) bad.push(`${id}: an empty section`);
      for (const [kind, text] of section) {
        if (!'priedcft'.includes(kind) || kind.length !== 1) bad.push(`${id}: kind ${kind}`);
        // Coloured values written {x|value} (x one of ItemDetails' COLOURS), never nested or left open.
        if (!/^(?:[^{}]|\{[wapfclh]\|[^{}|]*\})*$/.test(text)) bad.push(`${id}: ${text}`);
        if (!text.trim()) bad.push(`${id}: an empty line`);
      }
    }
  assert.deepEqual(bad, []);
});

test('every unique tells its mods, and every gem what it does', () => {
  const bare = items.filter((it) => {
    if (NO_LINES.includes(it.name)) return false;
    const lines = stats[it.id].flat();
    return !lines.some(([k]) => k === 'e' || k === 'i' || (it.kind === 'gem' && k === 'd'));
  });
  assert.deepEqual(
    bare.map((it) => it.name),
    [],
  );
});
