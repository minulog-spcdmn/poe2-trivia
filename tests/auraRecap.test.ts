import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_WON, runAuraFacts, turnsAuraLines } from '../src/lib/auraRecap.ts';
import type { GameState } from '../src/lib/game.ts';
import type { AuraKind } from '../src/lib/auraKinds.ts';

/** A Delve run as far as the end screen's aura lines read it: its entrants, its players (and what they wear), its auras. */
function delve(o: { ids?: string[]; wears?: Record<string, AuraKind>; auras?: unknown; missed?: unknown }): GameState {
  const ids = o.ids ?? ['p0'];
  return {
    players: ids.map((id) => ({ id, name: id, ...(o.wears?.[id] ? { aura: o.wears[id] } : {}) })),
    delve: { entrants: ids, ...(o.auras !== undefined ? { auras: o.auras } : {}), ...(o.missed !== undefined ? { aurasMissed: o.missed } : {}) },
  } as unknown as GameState;
}

test('alone: an aura won, at the depth players see, worn now', () => {
  const s = delve({ wears: { p0: 'breach' }, auras: [{ kind: 'breach', depth: 10, at: 1, to: ['p0'] }] });
  assert.deepEqual(runAuraFacts(s, 'p0'), [{ kind: 'won', aura: 'breach', depth: 9, to: [], worn: true }]);
  // On one device (no player of this device's own), the delver's.
  assert.deepEqual(runAuraFacts(s, null), [{ kind: 'won', aura: 'breach', depth: 9, to: [], worn: true }]);
});

test('alone: two won, the last worn; more than two, one line names them', () => {
  const two = delve({
    wears: { p0: 'runeseal' },
    auras: [
      { kind: 'breach', depth: 6, at: 1, to: ['p0'] },
      { kind: 'runeseal', depth: 9, at: 2, to: ['p0'] },
    ],
  });
  assert.deepEqual(
    runAuraFacts(two, 'p0').map((f) => f.kind === 'won' && [f.aura, f.worn]),
    [
      ['breach', false],
      ['runeseal', true],
    ],
  );
  const three = delve({
    auras: [
      { kind: 'breach', depth: 6, at: 1, to: ['p0'] },
      { kind: 'runeseal', depth: 9, at: 2, to: ['p0'] },
      { kind: 'chronomancer', depth: 12, at: 3, to: ['p0'] },
    ],
  });
  assert.equal(MAX_WON, 2);
  assert.deepEqual(runAuraFacts(three, 'p0'), [{ kind: 'many', auras: ['breach', 'runeseal', 'chronomancer'] }]);
});

test('alone: a card missed is lost, with its depth; several, each aura once and no depth', () => {
  const one = delve({ missed: [{ kind: 'delirium', depth: 15, to: ['p0'] }] });
  assert.deepEqual(runAuraFacts(one, 'p0'), [{ kind: 'lost', auras: ['delirium'], depth: 14 }]);
  const more = delve({
    missed: [
      { kind: 'breach', depth: 5, to: ['p0'] },
      { kind: 'breach', depth: 8, to: ['p0'] },
      { kind: 'ice', depth: 21, to: ['p0'] },
    ],
  });
  assert.deepEqual(runAuraFacts(more, 'p0'), [{ kind: 'lost', auras: ['breach', 'ice'], depth: null }]);
});

test('alone: won and lost in one run, won first', () => {
  const s = delve({ wears: { p0: 'breach' }, auras: [{ kind: 'breach', depth: 4, at: 1, to: ['p0'] }], missed: [{ kind: 'runeseal', depth: 7, to: ['p0'] }] });
  assert.deepEqual(
    runAuraFacts(s, 'p0').map((f) => f.kind),
    ['won', 'lost'],
  );
});

test('together: each aura names who kept it, the party’s, whoever views it', () => {
  const s = delve({
    ids: ['p0', 'p1', 'p2'],
    auras: [{ kind: 'azmeri', depth: 13, at: 1, to: ['p0', 'p2'] }],
    missed: [{ kind: 'breach', depth: 20, to: ['p0', 'p1', 'p2'] }],
  });
  const facts = [{ kind: 'won', aura: 'azmeri', depth: 12, to: ['p0', 'p2'], worn: false }, { kind: 'lost', auras: ['breach'], depth: 19 }];
  assert.deepEqual(runAuraFacts(s, 'p1'), facts);
  assert.deepEqual(runAuraFacts(s, null), facts);
});

test('older or damaged saves, and games not Delve, tell none', () => {
  assert.deepEqual(runAuraFacts(delve({}), 'p0'), []);
  assert.deepEqual(runAuraFacts(delve({ auras: 'nope', missed: [{ kind: 'nope', depth: 3, to: ['p0'] }] }), 'p0'), []);
  assert.deepEqual(runAuraFacts(delve({ auras: [{ kind: 'blacksun', depth: 3, at: 1, to: ['p0'] }] }), 'p0'), [], 'a benched aura');
  assert.deepEqual(runAuraFacts({ players: [] } as unknown as GameState, null), []);
});

/** An online Take turns game at Merciless as far as its aura lines read it. */
function turns(turnAuras: unknown): GameState {
  return { players: [], turnAuras } as unknown as GameState;
}

test('Take turns: a line for each aura won, then each lost, the player named', () => {
  const s = turns({
    streak: { a: 0, b: 0 },
    given: [{ kind: 'breach', at: 5, to: ['a'] }],
    missed: [{ kind: 'divine', to: ['b'] }],
  });
  assert.deepEqual(turnsAuraLines(s), [
    { icon: { aura: 'breach' }, parts: [{ who: 'a' }, ' won the ', { aura: 'breach' }, ' aura.'] },
    { icon: { aura: 'divine', lost: true }, parts: [{ who: 'b' }, ' missed the ', { aura: 'divine' }, ' aura.'] },
  ]);
});

test('Take turns: none outside a counted game, in older saves, or damaged', () => {
  assert.deepEqual(turnsAuraLines(turns(undefined)), []);
  assert.deepEqual(turnsAuraLines(turns({ given: [{ kind: 'breach', at: 1, to: ['a'] }] })), [], 'no streak: not a counted game');
  assert.deepEqual(turnsAuraLines(turns({ streak: {}, given: [{ kind: 'nope', at: 1, to: ['a'] }], missed: 'x' })), []);
  // (Delve's own are its facts', never Take turns' lines.)
  assert.deepEqual(turnsAuraLines({ ...turns({ streak: {}, given: [{ kind: 'breach', at: 1, to: ['a'] }] }), delve: { entrants: [] } } as unknown as GameState), []);
});
