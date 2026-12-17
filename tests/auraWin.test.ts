// An aura won, as its moment shows it (lib/auraWin.ts): held back from the
// winners' avatars until it lands (lib/auraHold.svelte.ts), let go as it
// does, or at the latest after HOLD_MAX_MS; and the QA desk's places that
// play it give the aura in their reveal, to those they say.
import './asVite.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useItems } from '../src/qa/build/engine.ts';
import { buildScene } from '../src/qa/tweaks.ts';
import { placeIn } from '../src/qa/scene.ts';
import type { GameState } from '../src/lib/game.ts';
import { fakes, items } from './helpers.ts';

const { HOLD_MAX_MS, auraHold, heldBack, holdAura, letGo } = await import('../src/lib/auraHold.svelte.ts');

test('held: the aura won shows as what they wore before, only on the winners and only that aura', () => {
  holdAura('breach', { Kalguur: null, Doryani: 'ritual' });
  assert.equal(heldBack('Kalguur', 'breach'), null);
  assert.equal(heldBack('Doryani', 'breach'), 'ritual');
  assert.equal(heldBack('Una', 'breach'), 'breach', 'not a winner');
  assert.equal(heldBack('Kalguur', 'ice'), 'ice', 'another aura (taken off and changed meanwhile)');
  letGo('Kalguur');
  assert.equal(heldBack('Kalguur', 'breach'), 'breach', 'landed');
  assert.equal(heldBack('Doryani', 'breach'), 'ritual', 'still on its way');
  letGo('Doryani');
  assert.equal(auraHold.kind, null, 'every one landed: nothing held');
});

test('let go all at once (pressed on, the question gone), and never held past HOLD_MAX_MS', async (t) => {
  holdAura('breach', { Kalguur: null, Doryani: null });
  letGo();
  assert.equal(heldBack('Kalguur', 'breach'), 'breach');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  holdAura('mirror', { Kalguur: null });
  t.mock.timers.tick(HOLD_MAX_MS - 1);
  assert.equal(heldBack('Kalguur', 'mirror'), null);
  t.mock.timers.tick(1);
  assert.equal(heldBack('Kalguur', 'mirror'), 'mirror');
  t.mock.timers.reset();
});

useItems(items, fakes);
const { catalog } = await import('../src/qa/scenes/index.ts');

/** The reveal a place plays (its step's state), built as the desk builds it. */
function revealOf(key: string): GameState {
  const place = placeIn(catalog(), key);
  assert.ok(place, `${key} is on the desk`);
  const { built } = buildScene(place.scene, place.values);
  const step = built.steps?.find((x): x is { then: GameState } => 'then' in x);
  assert.ok(step, `${key} plays its answer`);
  return step.then;
}

test('the desk’s places that win an aura give it in their reveal, worn by the winners', () => {
  const alone = revealOf('game/delve-aura-won');
  assert.equal(alone.reveal?.aura?.kind, 'breach');
  assert.deepEqual(alone.reveal?.aura?.to, [alone.players[0].id]);
  assert.equal(alone.players[0].aura, 'breach');

  const team = revealOf('game/delve-together-aura-won');
  assert.equal(team.reveal?.aura?.kind, 'azmeri');
  assert.equal(team.reveal?.aura?.to.length, 3, 'everyone standing');

  const turns = revealOf('game/turns-aura-won');
  assert.equal(turns.reveal?.aura?.kind, 'breach');
  assert.equal(turns.reveal?.aura?.to.length, 1);
  assert.equal(turns.players.find((p) => p.id === turns.reveal!.aura!.to[0])?.aura, 'breach');

  for (const key of ['game/delve-aura-lost', 'game/turns-aura-lost']) assert.equal(revealOf(key).reveal?.aura, undefined, key);
});
