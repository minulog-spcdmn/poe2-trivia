import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { GameState, Item } from '../src/lib/game.ts';
import { useItems } from '../src/qa/build/engine.ts';
import { Table } from '../src/qa/build/play.ts';
import { useCaptured } from '../src/qa/scenes/captured.ts';
import { SIZES, WALK_SIZES, isSizeKey, sizeOf, PRESETS } from '../src/qa/sizes.ts';
import { SCREENS, placeIn, seatLabel, seatsIn, type Scene } from '../src/qa/scene.ts';
import { sceneStateAt, valuesOf, type Values } from '../src/qa/bench.ts';
import { TWEAK_KEYS, applyTweaks, buildScene } from '../src/qa/tweaks.ts';
import { matches, sizesFor } from '../src/qa/desk/walk.ts';
import { answered } from '../src/qa/frame/emulate.ts';
import { fakes, items } from './helpers.ts';

useItems(items, fakes);
// The scenes saved from live rooms, as the desk has them (src/qa/captured).
const capturedDir = new URL('../src/qa/captured/', import.meta.url);
useCaptured(Object.fromEntries((existsSync(capturedDir) ? readdirSync(capturedDir) : []).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(new URL(f, capturedDir), 'utf8'))])));
const { catalog } = await import('../src/qa/scenes/index.ts');
const { benches } = await import('../src/qa/benches/index.ts');

// The QA desk (qa.html) walks every scene from every seat at every size; a
// scene that can't be built, or names a seat or a size that isn't there,
// would only show up as a blank frame.
/** `s` built with `given`, its seats each someone in it (out of a game: nobody in particular). */
function builds(s: Scene, given: Values, what: string) {
  let built;
  try {
    built = buildScene(s, given).built;
  } catch (e) {
    assert.fail(`${s.key} (${what}) doesn't build: ${(e as Error).message}`);
  }
  const seats = seatsIn(s, built);
  assert.ok(seats.length > 0, `${s.key} (${what}) has no seat`);
  for (const seat of seats) {
    if (!built.state) {
      assert.equal(seat.me, null, `${s.key} has no room, but a seat is someone`);
      continue;
    }
    assert.notEqual(seat.mode, 'none', `${s.key} has a room, but a seat is in none`);
    if (seat.mode === 'local') continue;
    const ids = [...built.state.players, ...(built.state.spectators ?? [])].map((p) => p.id);
    assert.ok(ids.includes(seat.me!), `${s.key} (${what}): seat ${seat.me} isn't in the room`);
    assert.ok(seatLabel(seat, built.state));
  }
  return built;
}

test('every scene builds in every named state, and every seat is someone in it', () => {
  const all = catalog();
  assert.ok(all.length > 0);
  for (const s of all) {
    assert.ok(s.seats.length > 0, `${s.key} has no seat`);
    builds(s, {}, 'as it comes');
    for (const st of s.states ?? []) builds(s, st.values, st.label);
  }
});

test("every control's ends and choices build, its own and any game's, and its default is one it can be", () => {
  for (const s of catalog()) {
    const { controls } = buildScene(s);
    const own = (s.controls ?? []).map((c) => c.key);
    assert.equal(new Set(own).size, own.length, `${s.key} has two controls of one name`);
    for (const k of own) assert.ok(!TWEAK_KEYS.includes(k), `${s.key}'s control ${k} is one every game has`);
    for (const c of controls) {
      assert.deepEqual(valuesOf([c], { [c.key]: c.default }), { [c.key]: c.default }, `${s.key}: ${c.key} starts at ${c.default}, which it can't be`);
      const tried = c.kind === 'range' ? [c.min, c.max] : c.kind === 'toggle' ? [true, false] : c.kind === 'shuffle' ? [0, 1, 4242] : c.options.map((o) => o.value);
      for (const x of tried) builds(s, { [c.key]: x }, `${c.key}=${x}`);
      // A seat a scene's own choice picks (watching, say) stays in the room whoever else watches or drops out.
      if (c.kind === 'choice' && own.includes(c.key)) for (const x of tried) builds(s, { [c.key]: x, joining: 0, watching: 0, offline: '*' }, `${c.key}=${x}, nobody else`);
    }
  }
});

test('a named state sets only controls its scene has, to values they can be, and the desk finds it again', () => {
  for (const b of benches()) {
    if (b.kind !== 'scenes') continue;
    for (const [i, st] of b.states.entries()) {
      const { controls, values } = buildScene(st.scene, st.values);
      for (const [k, x] of Object.entries(st.values)) {
        const c = controls.find((c) => c.key === k);
        assert.ok(c, `${st.scene.key}'s “${st.label}” sets ${k}, which it hasn't`);
        assert.equal(valuesOf([c], { [k]: x })[k], x, `${st.scene.key}'s “${st.label}” sets ${k} to ${x}, which it can't be`);
      }
      assert.equal(sceneStateAt(b, st.scene, controls, values), i, `${st.scene.key}'s “${st.label}” is the same as another, or isn't found`);
    }
  }
});

test('the controls every game has change only what they say, and leave who is seen from be', () => {
  // (The boards' first, its scene's row: the scene as it comes.)
  const won = placeIn(catalog(), 'over/n-won')!.scene;
  const as = buildScene(won).built.state!;
  const gone = buildScene(won, { offline: '*' }).built.state!;
  assert.deepEqual(
    gone.players.filter((p) => p.connected).map((p) => p.name),
    ['Kalguur'],
  );
  // (The scene's own state isn't changed in place: built again, it's as it was.)
  assert.ok(buildScene(won).built.state!.players.every((p) => p.connected));
  const watched = buildScene(won, { joining: 5, watching: 3 }).built.state!;
  assert.equal(watched.spectators!.filter((o) => !o.stay).length, 5);
  assert.equal(watched.spectators!.filter((o) => o.stay).length, 3);
  const long = buildScene(won, { names: 'long' }).built.state!;
  assert.deepEqual(
    long.players.map((p) => p.id),
    as.players.map((p) => p.id),
  );
  assert.ok(long.players.every((p, i) => p.name !== as.players[i].name));
  // A spectator seen from stays, however few watch.
  const spec = placeIn(catalog(), 'over/n-spec')!;
  const seen = buildScene(spec.scene, { ...spec.values, joining: 0 }).built;
  assert.ok(seen.state!.spectators!.some((o) => o.id === seen.seat!.me));
});

test('a game set by its controls seen by a watcher holds nothing of this device: no result, codex log, runs or achievements', () => {
  for (const key of ['over/game', 'over/alone', 'over/together']) {
    const s = catalog().find((x) => x.key === key)!;
    const you = key === 'over/game' ? { place: 'joins' } : { you: 'watching' };
    const { built } = buildScene(s, you);
    assert.equal(built.seat?.mode, 'client', `${key} isn't seen by a watcher`);
    for (const k of ['delveResult', 'log', 'runs'] as const) assert.equal(built[k], undefined, `${key} seen by a watcher has a ${k}`);
    assert.ok(!built.earned?.length, `${key} seen by a watcher earned something`);
  }
});

test("Offline on a game played through the engine goes the engine's way: a race's state is the one the room reaches", () => {
  const { scene: race, values: waiting } = placeIn(catalog(), 'game/race-answered')!;
  const shown = buildScene(race, { ...waiting, offline: '*' }).built.state!;
  // The same race played again, everyone but those seen from dropping as the room reports it
  // (the players among them: the seat watching has no one at the table).
  const t = new Table(['Kalguur', 'Doryani', 'Una of the Vaal', 'Rog', 'Alva'], { mode: 'race' }).start().answer('Doryani', false, 1800);
  const seen = race.seats.map((s) => s.me).filter((id) => t.s.players.some((p) => p.id === id));
  for (const p of t.s.players) if (!seen.includes(p.id)) t.act({ type: 'connection', playerId: p.id, connected: false }, null);
  assert.deepEqual(shown, t.s);
  assert.deepEqual(
    shown.players.filter((p) => p.connected).map((p) => p.id).sort(),
    [...seen].sort(),
  );
  // Seen from Doryani alone, who has answered: with everyone else gone no one is left to wait on, and the answer shows.
  const doryani = t.s.players.find((p) => p.name === 'Doryani')!.id;
  const alone = applyTweaks(race.build(waiting), { offline: '*' }, [doryani]).state!;
  const u = new Table(['Kalguur', 'Doryani', 'Una of the Vaal', 'Rog', 'Alva'], { mode: 'race' }).start().answer('Doryani', false, 1800);
  for (const p of u.s.players) if (p.id !== doryani) u.act({ type: 'connection', playerId: p.id, connected: false }, null);
  assert.equal(alone.phase, 'reveal');
  assert.deepEqual(alone, u.s);
});

test('the long base type scene still asks for what it shows: a mirrored picture of an item with a long base type, named', () => {
  const place = placeIn(catalog(), 'game/delve-long-base')!;
  const shows = ({ state }: { state?: GameState | null }) => {
    const q = state!.question!;
    const item = items.find((i) => i.id === q.itemId)!;
    return state!.phase === 'reveal' && q.mode !== 'art' && !!q.mirrored?.[0] && item.base.length >= 20;
  };
  if (shows(buildScene(place.scene, place.values).built)) return;
  // New items (or a new curve) moved it: the first seed that shows it again (the desk's dice offer only the scene's own).
  const own = valuesOf(place.scene.controls ?? [], place.values);
  const seed = Array.from({ length: 1000 }, (_, i) => String(i + 1)).find((dice) => shows(place.scene.build({ ...own, dice })));
  assert.fail(`seed ${place.values.dice} no longer shows it${seed ? `; seed ${seed} does (its value, label and note in src/qa/scenes/game.ts)` : ''}`);
});

test('scene keys are unique and well formed, and scenes come in the order of the screens', () => {
  const all = catalog();
  const keys = all.map((s) => s.key);
  assert.equal(new Set(keys).size, keys.length, 'two scenes share a key');
  for (const s of all) {
    assert.match(s.key, /^[a-z]+\/[a-z0-9-]+$/, `${s.key} isn't screen/slug`);
    assert.ok(s.key.startsWith(`${s.screen}/`), `${s.key} isn't under its screen ${s.screen}`);
  }
  const order = SCREENS.map((x) => x.key);
  const seen = all.map((s) => order.indexOf(s.screen));
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
});

test("every size a scene names is a size, and every board is the design's", () => {
  for (const s of catalog()) {
    for (const k of s.sizes ?? []) assert.ok(isSizeKey(k), `${s.key} names size ${k}`);
    for (const [k, board] of Object.entries(s.boards ?? {})) {
      assert.ok(isSizeKey(k), `${s.key} has a board at size ${k}`);
      assert.ok(existsSync(`docs/handoff/end-screen/screens/${board}.webp`), `${s.key}'s board ${board} isn't in the handoff`);
    }
  }
});

test('every scene is walked at the walk sizes and its own, smallest first, and the search finds by words', () => {
  const all = catalog();
  const order = SIZES.map((s) => s.key);
  for (const s of all) {
    const sizes = sizesFor(s);
    for (const k of WALK_SIZES) assert.ok(sizes.includes(k), `${s.key} isn't walked at ${k}`);
    for (const k of s.sizes ?? []) assert.ok(sizes.includes(k), `${s.key} isn't walked at its own ${k}`);
    assert.deepEqual(sizes, [...sizes].sort((a, b) => order.indexOf(a) - order.indexOf(b)), `${s.key}'s sizes are out of order`);
  }
  assert.ok(matches(all[0], all[0].label.split(' ')[0].toUpperCase()));
  assert.ok(!matches(all[0], 'zzzz-nothing-like-it'));
});

test('the sizes are one list: unique keys, a 4K screen at each scaling, the design canvas in the quick set', () => {
  const keys = SIZES.map((s) => s.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const [w, h, dpr] of [[3840, 2160, 1], [2560, 1440, 1.5], [1920, 1080, 2]]) assert.ok(SIZES.some((s) => s.w === w && s.h === h && s.dpr === dpr), `no 4K size ${w}x${h} at ${dpr}`);
  for (const k of Object.values(PRESETS).flat()) assert.ok(isSizeKey(k));
  // docs/design-rules.md: 1440 x 900, 1440 x 725 and 390 x 844.
  const quick = PRESETS.quick.map((k) => SIZES.find((s) => s.key === k)!).map((s) => `${s.w}x${s.h}`);
  assert.deepEqual(quick.sort(), ['1440x725', '1440x900', '390x844']);
});

// CLAUDE.md: a game never scrolls on a phone either way up, in its browser
// with its bars up. On its side that is two heights apart: an iPhone's 340
// and an Android phone's in Chrome, 285 to 310, where the category cards
// first scrolled unseen, and then the team's vote only at the low end of
// it. The walk takes the iPhone and both ends of the Android phones' band,
// so every sweep checks them, and an Android phone in fullscreen (Chrome's
// bars away, 401 to 418 tall), where the team's cards scrolled.
test('the walk takes a phone on its side in its browser at an iPhone’s height and at both ends of an Android phone’s', () => {
  const side = WALK_SIZES.map((k) => sizeOf(k)).filter((s) => s.touch && s.w > s.h && s.h <= 500);
  assert.ok(side.some((s) => s.h === 340), 'no iPhone on its side, its bars up');
  assert.ok(side.some((s) => s.h > 290 && s.h <= 310), 'no Android phone on its side, its bars up');
  assert.ok(side.some((s) => s.h <= 290), 'no Android phone on its side at the low end of their heights');
  assert.ok(side.some((s) => s.h > 400 && s.h < 419), 'no Android phone on its side in fullscreen');
});

test("a frame answers media queries as its device would, and leaves width to the frame", () => {
  const phone = SIZES.find((s) => s.key === 'phone')!;
  const desk = SIZES.find((s) => s.key === 'desktop')!;
  const yes = '(min-width: 0px)';
  const no = '(max-width: 0px)';
  assert.equal(answered('(hover: hover)', phone), no);
  assert.equal(answered('(hover: hover)', desk), yes);
  assert.equal(answered('(hover: none) and (pointer: coarse)', phone), `${yes} and ${yes}`);
  assert.equal(answered('(any-pointer: fine)', desk), yes);
  assert.equal(answered('(min-resolution: 2dppx)', phone), yes);
  assert.equal(answered('(min-resolution: 2dppx)', desk), no);
  assert.equal(answered('(min-resolution: 192dpi)', phone), yes);
  assert.equal(answered('(max-width: 700px) and (hover:hover)', phone), `(max-width: 700px) and ${no}`);
  assert.equal(answered('(prefers-reduced-motion: reduce)', phone), '(prefers-reduced-motion: reduce)');
});

// A frame loads only its own screen's scenes (scenes/one.ts), so the code
// before a change that adds what one screen uses still shows the others.
// A place (a state with a key of its own) too, with its controls.
test('a frame finds every scene and place from its own screen file alone', async () => {
  const { sceneOf } = await import('../src/qa/scenes/one.ts');
  for (const s of catalog()) {
    const found = await sceneOf(s.key);
    assert.equal(found?.scene.key, s.key, `${s.key} isn't found from its screen's file (scenes/one.ts)`);
    assert.equal(found.scene.label, s.label);
    for (const st of s.states ?? []) {
      if (!st.key) continue;
      const place = await sceneOf(st.key);
      assert.equal(place?.scene.key, s.key, `the place ${st.key} isn't found in ${s.key} from its screen's file`);
      assert.deepEqual(place.values, st.values);
    }
  }
});

// A place's key is an address of its own: no other scene or place has it,
// it names its screen first (a frame loads that screen's file alone by it),
// and a scene's first state, its own row, is always listed.
test('every place has a key of its own, under its screen, and every scene a listed first state', () => {
  const seen = new Set<string>();
  for (const s of catalog()) {
    assert.ok(!seen.has(s.key), `${s.key} is a scene's key and another's too`);
    seen.add(s.key);
  }
  for (const s of catalog()) {
    assert.notEqual(s.states?.[0]?.listed, false, `${s.key}: its first state is its row in the panel, so it can't be listed: false`);
    for (const st of s.states ?? []) {
      if (!st.key) continue;
      assert.ok(!seen.has(st.key), `${st.key} (a state of ${s.key}) is another scene's or place's key too`);
      seen.add(st.key);
      assert.equal(st.key.split('/')[0], s.key.split('/')[0], `${st.key} is a state of ${s.key}: its key starts with its screen`);
    }
  }
});

// A control shown only with others as `when` says (what one of a scene's
// moments has) names controls of its scene and values they can take: one
// that names nothing would never show.
test('a control shown only at some moments names its scene’s controls and their values', () => {
  for (const s of catalog()) {
    const own = new Map((s.controls ?? []).map((c) => [c.key, c]));
    for (const c of s.controls ?? []) {
      for (const [k, xs] of Object.entries(c.when ?? {})) {
        const by = own.get(k);
        assert.ok(by && by !== c, `${s.key}'s ${c.key} shows only by ${k}, which isn't another of its controls`);
        for (const x of xs) assert.equal(valuesOf([by], { [k]: x })[k], x, `${s.key}'s ${c.key} shows only when ${k} is ${x}, which ${k} can't be`);
      }
    }
  }
});

// This change tells a scene built anew from one only moved about by what
// each place builds (src/qa/builds.ts), so every place must build, and the
// same each time: the clock and chance held still, and let go after.
test('every place builds the same each time, and the clock is the real one after', async () => {
  const { placeBuilds, placesOf } = await import('../src/qa/builds.ts');
  const now = Date.now;
  const once = placeBuilds(catalog());
  assert.equal(Date.now, now);
  assert.deepEqual(placeBuilds(catalog()), once);
  assert.deepEqual(Object.keys(once), placesOf(catalog()).map((p) => p.key));
  assert.deepEqual(Object.keys(once).filter((k) => once[k] === 'failed'), [], 'these places fail to build');
  assert.ok(new Date() instanceof Date && new Date().getTime() !== Date.UTC(2026, 10, 1, 12));
});
