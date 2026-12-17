// The aura picker's words and pictures (components/AuraPicker.svelte): a
// line on how each aura that can be worn is found (lib/auraKinds.ts
// AURA_HINTS), and each one's sign drawn alone (lib/auraEngraving.ts
// auraSign), inside the box the picker shows it in; and one not found yet
// can't be picked, as a locked class sigil can't (components/SigilPicker.svelte).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AURA_HINTS, AURA_NAMES, CLASS_AURAS, WORN } from '../src/lib/auraKinds.ts';
import { className } from '../src/lib/classSigils.ts';
import { SIGN_BOX, auraSign } from '../src/lib/auraEngraving.ts';

test('every aura that can be worn has a line on how it is found', () => {
  assert.deepEqual(Object.keys(AURA_HINTS).sort(), [...WORN].sort());
  for (const k of Object.keys(AURA_HINTS) as (keyof typeof AURA_HINTS)[]) {
    const h = AURA_HINTS[k]!;
    assert.match(h, /^Found .+\.$/, `${k}: a line of its own`);
    assert.doesNotMatch(h, /['"]/, `${k}: curly quotes only`);
  }
});

test('a class aura’s line names the sigil it is found with', () => {
  for (const [k, cls] of Object.entries(CLASS_AURAS)) {
    assert.ok(AURA_HINTS[k as keyof typeof AURA_HINTS]!.includes(`the ${className(cls)} sigil`), k);
  }
});

test('every aura that can be worn has a name', () => {
  for (const k of WORN) assert.ok(AURA_NAMES[k].name.length > 0, k);
});

test('each sign is drawn, and inside its box', () => {
  for (const k of WORN) {
    const strokes = auraSign(k);
    assert.ok(strokes.length > 0, `${k}: drawn`);
    assert.equal(auraSign(k), strokes, `${k}: kept`);
    // Every number in its paths, x and y alike, as a loose check on its extent (arcs' radii and flags fall inside too).
    const nums = strokes.flatMap((s) => (s.d.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number));
    assert.ok(nums.length > 0, k);
    const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
    // (The Lich's brooch, drawn a quarter larger as the owner settled it, puts its longest thorn's tip 0.62 past the top.)
    const slack = k === 'lich' ? 0.7 : 0.5;
    assert.ok(lo >= -slack && hi <= 2 * SIGN_BOX + slack, `${k}: within the box (${lo} to ${hi})`);
  }
});

test('an aura not found yet can’t be picked: disabled, no hover, greyed as a locked sigil', () => {
  const src = readFileSync('src/components/AuraPicker.svelte', 'utf8');
  assert.match(src, /disabled=\{!have\}/, 'not found: disabled');
  assert.doesNotMatch(src, /\basked?\b/, 'nothing asked about');
  assert.match(src, /\.kind:hover:not\(:disabled\)/, 'no hover border on one not found');
  assert.doesNotMatch(src, /\.kind:hover\s*\{/, 'no hover rule for every tile');
  assert.match(src, /\.kind:disabled\s*\{\s*cursor: default;/, 'its cursor the default');
  const sigil = readFileSync('src/components/SigilPicker.svelte', 'utf8').match(/\.class:not\(\.have\) \.art \{[^}]*?(filter: [^;]+;)/)![1];
  assert.ok(src.includes(sigil), `greyed as a locked sigil (${sigil})`);
});
