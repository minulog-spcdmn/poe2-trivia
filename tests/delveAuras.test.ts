import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_AURAS, AURAS, BENCHED, CLASS_AURAS, auraMask, cleanAuraMask, holdsAura, type AuraKind } from '../src/lib/auraKinds.ts';
import {
  AURA_DROPS,
  BREACH_MS,
  DRY_FROM,
  KARUI_STRIKE,
  TABLETS,
  auraForcing,
  auraHolds,
  canTake,
  dealAura,
  dealTurnsAura,
  dryBoost,
  nextDry,
  type AuraSigns,
  type AuraTaker,
} from '../src/lib/auraDeal.ts';
import { FAST_MS } from '../src/lib/achievements.ts';
import {
  RUSH_DEFAULTS,
  VEIN_MAX_STRIKES,
  WAY_OUT,
  auraOffer,
  auraOn,
  aurasOf,
  digOf,
  findOn,
  fossilOffer,
  isWayOut,
  livesOf,
  missedAuras,
  runAuras,
  rushOf,
  shownDepth,
  sulphiteCard,
} from '../src/lib/delve.ts';
import { RECENT_RUNS, emptyRecords, recentBest, runEndsFor, runEvent, type DelveRun } from '../src/lib/delveRecord.ts';
import { DELVE_RULESET } from '../src/lib/delve.ts';
import type { AuraHeld, GameState } from '../src/lib/game.ts';
import { auraEvents } from '../src/lib/count.ts';
import { parseClientMsg } from '../src/lib/protocol.ts';
import type { PlayerClass } from '../src/lib/classSigils.ts';
import { countDryRun, emptyAuras, keepRunAuras, loadAuraDry, loadAuraStreak, loadAuras, parseAuraDry, saveAuraStreak, wearAura } from '../src/lib/auraStore.ts';
import { NONE, memoryStorage, right, room, seeded, wrong, wrongs } from './helpers.ts';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = memoryStorage(store);

/** Every aura owned but `kind`: only it can be dealt. */
const onlyLacks = (...kinds: AuraKind[]) => ALL_AURAS & ~auraMask(kinds);

const SIGNS: AuraSigns = { depth: 5, streak: 0, quick: 0, close: false, sealsRolled: false, ritual: false, players: 1, tablets: false, dug: false, ezomyteRolled: false, rushed: false };
const TAKER: AuraTaker = { owned: 0, sigil: null, detonated: false, lives: 3 };
const holds = (kind: AuraKind, g: Partial<AuraSigns> = {}, t: Partial<AuraTaker> = {}) => auraHolds(kind, { ...SIGNS, ...g }, { ...TAKER, ...t });

// ---- the table ----------------------------------------------------------------------

test('the table: every aura but Delve (blacksun) dealt once; rarest tier first; the chances as settled', () => {
  const kinds = AURA_DROPS.map((d) => d.kind);
  assert.equal(new Set(kinds).size, kinds.length);
  assert.deepEqual([...kinds].sort(), AURAS.filter((a) => a !== 'blacksun').sort());
  const tiers = ['mirror', 'deep', 'rare', 'uncommon', 'common'];
  const order = AURA_DROPS.map((d) => tiers.indexOf(d.tier));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'rarest tier first');
  assert.deepEqual(kinds, [
    'mirror',
    'abyss',
    'chayula',
    'ritual',
    'divine',
    'corrupted',
    'twilight',
    'shadow',
    'sanguar',
    'breach',
    'expedition',
    'ice',
    'delirium',
    'chronomancer',
    'slayer',
    'karui',
    'ezomyte',
    'maraketh',
    'lich',
    'runeseal',
    'tower',
    'azmeri',
  ]);
  const chance = Object.fromEntries(AURA_DROPS.map((d) => [d.kind, d.chance]));
  assert.deepEqual(chance, {
    mirror: 0.00008443,
    abyss: 0.01113,
    chayula: 0.002427,
    ritual: 0.005908,
    divine: 0.007036,
    corrupted: 0.00634,
    twilight: 0.001451,
    shadow: 0.001204,
    sanguar: 0.036,
    breach: 1,
    expedition: 0.01258,
    ice: 0.006879,
    delirium: 0.01068,
    chronomancer: 0.1453,
    slayer: 0.2588,
    karui: 0.87,
    ezomyte: 0.135,
    maraketh: 0.2,
    lich: 0.082,
    runeseal: 0.3,
    tower: 0.3705,
    azmeri: 0.007321,
  });
  assert.equal(BREACH_MS, FAST_MS, 'Breach’s 2 s is the achievements’ fast answer');
});

test('each condition, at its edges (shown depths)', () => {
  assert.ok(holds('mirror'));
  for (const [d, ok] of [[49, false], [50, true], [59, true], [60, false], [79, false], [80, true], [89, true], [90, false]] as const) assert.equal(holds('abyss', { depth: d }), ok, `abyss ${d}`);
  assert.ok(!holds('chayula', { depth: 50 }));
  assert.ok(holds('chayula', { depth: 51 }));
  assert.ok(holds('ritual', { ritual: true }));
  assert.ok(!holds('ritual'));
  assert.ok(holds('divine', { streak: 10, depth: 20 }));
  assert.ok(!holds('divine', { streak: 9, depth: 40 }));
  assert.ok(!holds('divine', { streak: 12, depth: 19 }));
  for (const [d, ok] of [[39, false], [40, true], [49, true], [50, false]] as const) assert.equal(holds('corrupted', { depth: d }), ok, `corrupted ${d}`);
  assert.ok(holds('twilight', { depth: 36 }, { lives: 1, lastLife: 31 }));
  assert.ok(!holds('twilight', { depth: 35 }, { lives: 1, lastLife: 31 }), 'only 4 depths on it');
  assert.ok(!holds('twilight', { depth: 30 }, { lives: 1, lastLife: 20 }), 'not past 30');
  assert.ok(!holds('twilight', { depth: 40 }, { lives: 2, lastLife: 20 }), 'not the last life');
  assert.ok(holds('shadow', { depth: 40 }));
  assert.ok(!holds('shadow', { depth: 39 }));
  assert.ok(holds('breach', { quick: 2 }));
  assert.ok(!holds('breach', { quick: 1 }));
  assert.ok(holds('expedition', {}, { detonated: true }));
  assert.ok(!holds('expedition'));
  for (const [d, ok] of [[19, false], [20, true], [29, true], [30, false]] as const) assert.equal(holds('ice', { depth: d }), ok, `ice ${d}`);
  assert.ok(holds('delirium', { depth: 14 }));
  assert.ok(!holds('delirium', { depth: 13 }));
  assert.ok(holds('chronomancer', { close: true }));
  assert.ok(!holds('chronomancer'));
  assert.ok(holds('slayer', { depth: 23 }, { best: 23 }));
  assert.ok(!holds('slayer', { depth: 22 }, { best: 23 }));
  assert.ok(!holds('slayer', { depth: 0 }), 'no earlier run');
  assert.ok(holds('runeseal', { streak: 3 }));
  assert.ok(!holds('runeseal', { streak: 4 }));
  assert.ok(!holds('runeseal', { streak: 3, sealsRolled: true }), 'once a streak');
  assert.ok(holds('tower', { tablets: true }));
  assert.ok(!holds('tower'));
  assert.ok(holds('azmeri', { players: 3 }));
  assert.ok(!holds('azmeri', { players: 2 }));
  assert.ok(!holds('blacksun', { depth: 60, streak: 20, quick: 5, close: true, ritual: true, players: 4, tablets: true, dug: true, rushed: true }, { bled: true, warded: true }), 'no line');
  // The five that waited on the bench, each with its line.
  assert.ok(holds('karui', { dug: true }));
  assert.ok(!holds('karui'));
  for (const [streak, depth, ok] of [[5, 25, true], [5, 24, false], [4, 40, false], [6, 40, false]] as const) assert.equal(holds('ezomyte', { streak, depth }), ok, `ezomyte ${streak} at ${depth}`);
  assert.ok(!holds('ezomyte', { streak: 5, depth: 30, ezomyteRolled: true }), 'once a streak');
  assert.ok(holds('maraketh', { rushed: true }));
  assert.ok(!holds('maraketh'));
  assert.ok(holds('lich', {}, { warded: true }));
  assert.ok(!holds('lich'));
  assert.ok(holds('sanguar', { depth: 30 }, { bled: true }));
  assert.ok(!holds('sanguar', { depth: 29 }, { bled: true }));
  assert.ok(!holds('sanguar', { depth: 50 }), 'no life lost');
  assert.equal(KARUI_STRIKE, VEIN_MAX_STRIKES, 'the vein’s last strike');
});

test('the deal: rolled rarest first, within a tier in order, one draw each; the first hit is the card', () => {
  // Everything holds at once (depth 55 with a long fast streak, all a taker could have).
  const g: AuraSigns = { depth: 55, streak: 3, quick: 3, close: true, sealsRolled: false, ritual: true, players: 3, tablets: true, dug: false, ezomyteRolled: false, rushed: false };
  const t: AuraTaker = { owned: 0, sigil: 'monk', detonated: true, best: 55, lives: 1, lastLife: 40 };
  const none = dealAura(g, [t], () => 0.999999);
  // Breach's 100% always hits: nothing past it is rolled.
  assert.deepEqual(none.rolled, ['mirror', 'abyss', 'chayula', 'ritual', 'twilight', 'breach'], 'Shadow wants the Assassin sigil, Divinity 10 in a row');
  assert.equal(none.kind, 'breach');
  assert.equal(dealAura(g, [t], () => 0).kind, 'mirror');
  // Each roll its own draw, in order: a miss on the first few, then a hit.
  const rolls = [0.9, 0.9, 0.001];
  let drawn = 0;
  assert.equal(dealAura(g, [t], () => (drawn++, rolls.shift() ?? 0.9)).kind, 'chayula');
  assert.equal(drawn, 3);
  // Without Breach's: Uncommon then Common after it.
  const slow = dealAura({ ...g, quick: 0 }, [{ ...t, sigil: 'gladiator' }], () => 0.999999);
  assert.deepEqual(slow.rolled, ['mirror', 'abyss', 'ritual', 'twilight', 'expedition', 'delirium', 'slayer', 'runeseal', 'tower', 'azmeri']);
  assert.equal(slow.kind, null);
  // A roll at exactly its chance misses.
  assert.equal(dealAura({ ...SIGNS, depth: 5 }, [TAKER], () => 0.00008443).kind, null);
});

test('only auras the taker lacks are dealt, and a class aura only with its sigil', () => {
  assert.equal(dealAura({ ...SIGNS, depth: 55 }, [{ ...TAKER, owned: ALL_AURAS }], () => 0).kind, null);
  assert.equal(dealAura({ ...SIGNS, depth: 55 }, [{ ...TAKER, owned: onlyLacks('chayula') }], () => 0).kind, null, 'Chayula without the Monk sigil');
  assert.equal(dealAura({ ...SIGNS, depth: 55 }, [{ ...TAKER, owned: onlyLacks('chayula'), sigil: 'monk' }], () => 0).kind, 'chayula');
  for (const [aura, cls] of Object.entries(CLASS_AURAS) as [AuraKind, PlayerClass][]) {
    assert.ok(canTake(aura, { owned: 0, sigil: cls }));
    assert.ok(!canTake(aura, { owned: 0, sigil: null }));
    assert.ok(!canTake(aura, { owned: auraMask([aura]), sigil: cls }));
  }
  assert.ok(canTake('breach', { owned: 0, sigil: 'monk' }));
});

test('together: dealt if anyone standing meets its condition and lacks it', () => {
  const owner: AuraTaker = { ...TAKER, owned: ALL_AURAS };
  const lacker: AuraTaker = { ...TAKER, owned: onlyLacks('expedition'), detonated: false };
  const detonator: AuraTaker = { ...TAKER, owned: onlyLacks('expedition'), detonated: true };
  assert.equal(dealAura(SIGNS, [owner, lacker], () => 0).kind, null);
  assert.equal(dealAura(SIGNS, [owner, lacker, detonator], () => 0).kind, 'expedition');
  // Meeting it and lacking it must be the same player.
  assert.equal(dealAura(SIGNS, [{ ...owner, detonated: true }, lacker], () => 0).kind, null);
});

test('the forcing: Delirium mirrored, Shadow grey, Precursor Engine a tablet, the rest as asked', () => {
  assert.deepEqual(auraForcing('delirium'), { mirror: true });
  assert.deepEqual(auraForcing('shadow'), { gray: true });
  assert.deepEqual(auraForcing('tower'), { group: TABLETS });
  assert.deepEqual(auraForcing('breach'), {});
  assert.deepEqual(auraForcing(undefined), {});
});

// ---- masks and the hello -----------------------------------------------------------

test('masks: a bit an aura in AURAS’ order; a newer build’s further bits left out, the known kept', () => {
  assert.equal(auraMask(AURAS), ALL_AURAS);
  assert.ok(holdsAura(auraMask(['ice']), 'ice'));
  assert.ok(!holdsAura(auraMask(['ice']), 'breach'));
  assert.equal(cleanAuraMask(auraMask(['ice']) | (1 << 28)), auraMask(['ice']));
  for (const bad of [-1, 1.5, '3', null, undefined, 2 ** 40]) assert.equal(cleanAuraMask(bad), null);
});

test('the hello carries the auras a guest owns as a mask and their Slayer best; what isn’t is left out', () => {
  const hello = { t: 'hello', secret: 'a'.repeat(24), name: 'Ash', v: 35 };
  const m = parseClientMsg({ ...hello, auras: auraMask(['breach', 'mirror']) | (1 << 27), slayer: 31 }) as { auras?: number; slayer?: number };
  assert.equal(m.auras, auraMask(['breach', 'mirror']));
  assert.equal(m.slayer, 31);
  const old = parseClientMsg(hello)!;
  assert.ok(!('auras' in old) && !('slayer' in old), 'an older guest’s: none');
  for (const bad of [-1, 'x', 2.5]) assert.ok(!('auras' in parseClientMsg({ ...hello, auras: bad })!), `auras ${bad}`);
  for (const bad of [0, -3, 1000, 2.5, '9']) assert.ok(!('slayer' in parseClientMsg({ ...hello, slayer: bad })!), `slayer ${bad}`);
});

test('Slayer’s best: the deepest of the last 10 ended runs under these rules, alone and together; none without one', () => {
  const r = emptyRecords();
  assert.equal(recentBest(r), undefined);
  const run = (at: number, depth: number, more: Partial<DelveRun> = {}): DelveRun => ({ id: at, at, depth, players: 1, ruleset: DELVE_RULESET, mixed: false, ...more });
  r.runs = [run(1, 80), ...Array.from({ length: RECENT_RUNS }, (_, i) => run(10 + i, 20 + i, i === 3 ? { players: 2 } : {})), run(50, 99, { left: true }), run(51, 98, { mixed: true }), run(52, 97, { ruleset: DELVE_RULESET - 1 })];
  assert.equal(recentBest(r), 29, 'the deep one is 11 runs back; left, mixed and older rules never count');
});

// ---- in the game ------------------------------------------------------------------

interface RunOpts {
  depth?: number;
  players?: string[];
  owned?: (id: string) => number;
  best?: (id: string) => number | undefined;
  sigil?: PlayerClass;
  aura?: () => number;
  seed?: number;
  /** The Sulphite rush tuned (RUSH_DEFAULTS), as the session does. */
  rush?: true;
  /** Each one's dry spell, as their device holds it. */
  dry?: (id: string) => number;
}

/** A run with the aura deal on (the session's hook), its rolls from `aura` (0: the first rolled hits). */
function run(o: RunOpts = {}) {
  const h = room({ players: o.players ?? ['Ash'], seed: o.seed ?? 3, start: false, auraRng: o.aura ?? (() => 0) });
  h.engine.setAurasHeld((ids) => ids.map((id): AuraHeld => {
    const best = o.best?.(id);
    return { owned: o.owned?.(id) ?? 0, ...(best !== undefined ? { best } : {}), ...(o.dry ? { dry: o.dry(id) } : {}) };
  }));
  if (o.sigil) h.edit((c) => c.players.forEach((p) => (p.sigil = o.sigil)));
  if (o.rush) h.engine.setRush(RUSH_DEFAULTS);
  h.act({ type: 'start' }, 'p0');
  if (o.depth) h.edit((c) => (c.round = o.depth!));
  const x = Object.assign(h, {
    /** Puts `kind` on an ordinary card on offer, as a lucky roll would; its category. */
    plant(kind: AuraKind) {
      let cat = '';
      h.edit((c) => {
        const finds = (c.delve!.finds ?? []).map((f) => f.category);
        cat = c.offered.find((k) => !finds.includes(k) && !isWayOut(k) && c.delve!.fossil?.category !== k && sulphiteCard(c) !== k)!;
        c.delve!.aura = { category: cat, kind };
      });
      return cat;
    },
    /** A card holding nothing (no find, fossil, sulphite or aura). */
    plain() {
      const s = h.s;
      return s.offered.find((c) => !findOn(s, c) && !isWayOut(c) && fossilOffer(s)?.category !== c && sulphiteCard(s) !== c && auraOn(s, c) === null)!;
    },
    pick(category: string) {
      const together = h.s.players.length > 1;
      if (together) {
        for (const p of h.s.players) if (livesOf(h.s, p.id) > 0) h.act({ type: 'vote', category }, p.id);
        if (h.s.phase === 'choosing') h.act({ type: 'expire' }, null);
      } else h.act({ type: 'pick', category });
      h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
    },
    /** Answered (`ms` its time on the device, as a session sends it; a wrong one the first option nobody struck). */
    answer(ok: boolean, from: string | null = null, ms = 800) {
      const q = h.s.question!;
      const struck = new Set((q.struck ?? []).map((x) => x.index));
      const index = ok ? right(q) : wrongs(q).find((i) => !struck.has(i))!;
      return h.act({ type: 'answer', index, askedAt: q.askedAt, ms }, from ?? (h.s.players.length > 1 ? 'p0' : null));
    },
    /** A plain card picked and answered (right or not, at once), then on to the next offer. */
    step(ok = true, from: string | null = null) {
      x.pick(x.plain());
      x.answer(ok, from);
      h.act({ type: 'next' });
    },
    dealt: () => h.s.delve!.aura?.kind ?? null,
    /** None dealt, on an offer that had a card free for one. */
    nothing() {
      assert.ok(x.dealt() || x.plain(), 'a card free for one');
      return x.dealt();
    },
  });
  return x;
}

test('no hook, no auras: an engine nobody told what players own (tests, tools, the bot) deals none, and keeps nothing for them', () => {
  const h = room({ players: ['Ash'], seed: 3, auraRng: () => 0 });
  for (let i = 0; i < 30 && h.s.phase === 'choosing'; i++) {
    assert.equal(h.s.delve!.aura, undefined);
    assert.equal(h.s.delve!.auraFacts, undefined);
    const s = h.s;
    const cat = s.offered.find((c) => !findOn(s, c) && !isWayOut(c))!;
    h.act({ type: 'pick', category: cat });
    h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
    h.act({ type: 'answer', index: right(h.s.question!), askedAt: h.s.question!.askedAt });
    h.act({ type: 'next' });
  }
});

test('dealt in play: never on a find’s card, a fossil’s, the sulphite card or a way out; one an offer at most; none in a dig', () => {
  let dealt = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const h = run({ seed, aura: seeded(seed * 7), depth: 20 });
    for (let turn = 0; turn < 40 && h.s.phase === 'choosing'; turn++) {
      const a = h.s.delve!.aura;
      if (a) {
        dealt++;
        assert.ok(h.s.offered.includes(a.category));
        assert.ok(!isWayOut(a.category));
        assert.ok(!findOn(h.s, a.category), 'on a find’s card');
        assert.notEqual(fossilOffer(h.s)?.category, a.category, 'on a fossil’s');
        assert.notEqual(sulphiteCard(h.s), a.category, 'on the sulphite card');
        assert.deepEqual(auraOffer(h.s), a);
      }
      if (h.s.offered.some(isWayOut)) assert.equal(a, undefined, 'in a dig');
      const cat = h.s.offered.find((c) => !findOn(h.s, c) && !isWayOut(c) && c !== a?.category && sulphiteCard(h.s) !== c);
      if (!cat) break;
      h.pick(cat);
      h.answer(true);
      h.act({ type: 'next' });
    }
  }
  assert.ok(dealt > 20, `${dealt} dealt`);
});

test('no free card, no aura: every card on offer holds something else', () => {
  const h = run({ owned: () => onlyLacks('mirror') });
  h.edit((c) => (c.delve!.finds = c.offered.slice(0, 2).map((category, i) => ({ category, kind: i ? 'flare' : 'dynamite' }))));
  h.edit((c) => (c.delve!.fossil = { category: c.offered[2], tier: 'common' }));
  h.edit((c) => (c.offered = c.offered.slice(0, 3)));
  // The same offer dealt again (a miss at the depth), its cards as they were: hold the deal there by hand.
  const engine = h.engine as unknown as { rollAura(s: GameState, ids: string[]): unknown };
  assert.equal(engine.rollAura(structuredClone(h.s), ['p0']), undefined);
});

test('an aura’s card asks the depth’s own question; right, the aura is the answerer’s, noted in the run', () => {
  const h = run({ depth: 12 });
  const cat = h.plant('breach');
  assert.equal(auraOn(h.s, cat), 'breach');
  h.pick(cat);
  const q = h.s.question!;
  assert.equal(q.aura, 'breach');
  assert.equal(q.find, undefined);
  h.answer(true);
  assert.deepEqual(h.s.reveal!.aura, { kind: 'breach', to: ['p0'] });
  assert.deepEqual(runAuras(h.s).map((a) => [a.kind, a.depth, a.to]), [['breach', 12, ['p0']]]);
  assert.deepEqual(aurasOf(h.s, 'p0'), ['breach']);
  assert.deepEqual(missedAuras(h.s), []);
  // Owned now (the run's gift counted): never dealt to them again this run.
  h.act({ type: 'next' });
  const engine = h.engine as unknown as { auraTakers(s: GameState, ids: string[]): AuraTaker[] };
  assert.ok(holdsAura(engine.auraTakers(h.s, ['p0'])[0].owned, 'breach'));
});

test('a miss on an aura’s card costs a life as any miss, and the aura is gone; noted as missed', () => {
  const h = run({ depth: 12 });
  const cat = h.plant('mirror');
  h.pick(cat);
  h.answer(false);
  assert.equal(livesOf(h.s, 'p0'), 2);
  assert.equal(h.s.reveal!.aura, undefined);
  assert.deepEqual(runAuras(h.s), []);
  assert.deepEqual(missedAuras(h.s), [{ kind: 'mirror', depth: 12, to: ['p0'] }]);
});

test('owned already, or a class aura without its sigil: a right answer gives nothing', () => {
  const owned = run({ depth: 12, owned: () => auraMask(['ice']) });
  owned.pick(owned.plant('ice'));
  owned.answer(true);
  assert.equal(owned.s.reveal!.aura, undefined);
  const bare = run({ depth: 12 });
  bare.pick(bare.plant('chronomancer'));
  bare.answer(true);
  assert.equal(bare.s.reveal!.aura, undefined);
  const sorc = run({ depth: 12, sigil: 'sorceress' });
  sorc.pick(sorc.plant('chronomancer'));
  sorc.answer(true);
  assert.deepEqual(sorc.s.reveal!.aura, { kind: 'chronomancer', to: ['p0'] });
});

test('dynamite never fishes: a blast loses the aura with its card, says which went, and the new question is never one', () => {
  const h = run({ depth: 20 });
  h.give('p0', { ...NONE, dynamite: 1 });
  h.pick(h.plant('corrupted'));
  h.act({ type: 'blast', askedAt: h.s.question!.askedAt });
  assert.equal(h.s.question!.aura, undefined);
  assert.equal(h.s.question!.blast?.was.aura, 'corrupted');
  h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
  h.answer(true);
  assert.equal(h.s.reveal!.aura, undefined);
  assert.deepEqual(runAuras(h.s), []);
});

test('a reask keeps the aura and its forcing', () => {
  const h = run({ depth: 20 });
  const cat = h.plant('delirium');
  h.act({ type: 'pick', category: cat });
  h.act({ type: 'reask' });
  assert.equal(h.s.question!.aura, 'delirium');
  assert.ok(h.s.question!.mirrored!.every(Boolean));
});

test('forced questions: Delirium’s every picture mirrored, Shadow’s art grey, Precursor Engine’s a tablet', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const d = run({ depth: 20, seed });
    d.pick(d.plant('delirium'));
    assert.ok(d.s.question!.mirrored!.length && d.s.question!.mirrored!.every(Boolean), `mirrored, seed ${seed}`);
    const g = run({ depth: 5, seed });
    g.pick(g.plant('shadow'));
    assert.equal(g.s.question!.gray, true, `grey, seed ${seed}`);
    const t = run({ depth: 20, seed });
    const tablets = t.engine.items.find((it) => it.group === TABLETS)!.category;
    t.edit((c) => {
      c.offered[0] = tablets;
      c.delve!.finds = [];
      delete c.delve!.fossil;
      c.delve!.aura = { category: tablets, kind: 'tower' };
    });
    t.pick(tablets);
    assert.equal(t.engine.byId.get(t.s.question!.itemId)!.group, TABLETS, `a tablet, seed ${seed}`);
  }
});

test('Breach: after 2 right answers in a row each within 2 s; a slow one breaks it', () => {
  const h = run({ owned: () => onlyLacks('breach') });
  h.step(); // (answered at once: well within 2 s)
  assert.equal(h.nothing(), null, 'one is not enough');
  h.step();
  assert.equal(h.dealt(), 'breach');
  const slow = run({ owned: () => onlyLacks('breach') });
  slow.step();
  slow.pick(slow.plain());
  slow.clock.now += 3000;
  slow.answer(true, null, 3000);
  slow.act({ type: 'next' });
  assert.equal(slow.nothing(), null);
});

test('Runic Seals: as the streak reaches exactly 3, rolled once a streak', () => {
  const h = run({ owned: () => onlyLacks('runeseal'), aura: () => 0.5 });
  h.step();
  h.step();
  assert.equal(h.s.delve!.auraFacts?.seals, undefined);
  h.step();
  assert.equal(h.s.players[0].streak, 3);
  assert.equal(h.s.delve!.auraFacts?.seals, true, 'rolled (and missed at 0.5)');
  h.step();
  assert.equal(h.s.delve!.auraFacts?.seals, undefined);
  const hit = run({ owned: () => onlyLacks('runeseal') });
  hit.step();
  hit.step();
  hit.step();
  assert.equal(hit.dealt(), 'runeseal');
});

test('Chronomancer: right after a right answer with under 1 s left, and only with the Sorceress sigil', () => {
  for (const [sigil, left, want] of [
    ['sorceress', 500, 'chronomancer'],
    ['sorceress', 1500, null],
    [undefined, 500, null],
  ] as const) {
    const h = run({ owned: () => onlyLacks('chronomancer'), ...(sigil ? { sigil } : {}) });
    h.pick(h.plain());
    h.clock.now = h.s.question!.deadline! - left;
    h.answer(true);
    h.act({ type: 'next' });
    assert.equal(want ? h.dealt() : h.nothing(), want, `${sigil} ${left}`);
  }
});

test('Expedition: not for dynamite going off by itself at 0, only for Detonate pressed', () => {
  const h = run({ owned: () => onlyLacks('expedition') });
  h.give('p0', { ...NONE, dynamite: 1 });
  h.pick(h.plain());
  h.clock.now = h.s.question!.deadline! + 600;
  h.act({ type: 'answer', index: null, askedAt: h.s.question!.askedAt });
  assert.ok(h.s.question!.blast && h.s.question!.blast.by === undefined, 'it went off by itself');
  h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
  h.answer(true);
  h.act({ type: 'next' });
  assert.equal(h.nothing(), null);
});

test('Expedition: after pressing Detonate this run', () => {
  const h = run({ owned: () => onlyLacks('expedition') });
  h.give('p0', { ...NONE, dynamite: 1 });
  h.step();
  assert.equal(h.nothing(), null);
  h.pick(h.plain());
  h.act({ type: 'blast', askedAt: h.s.question!.askedAt });
  h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
  h.answer(true);
  h.act({ type: 'next' });
  assert.equal(h.dealt(), 'expedition');
});

test('the depths: Herald of Ice 20 to 29, Delirium from 14, Corruption 40 to 49, Shadow from 40, Abyss 50s and 80s, Chayula past 50', () => {
  const at = (kind: AuraKind, shown: number, sigil?: PlayerClass) => {
    // (The first seed whose offer there has a card free for an aura.)
    for (let seed = 1; ; seed++) {
      const h = run({ owned: () => onlyLacks(kind), depth: shown, seed, ...(sigil ? { sigil } : {}) });
      h.step(); // one right answer: on to `shown` + 1 internally, `shown` as seen
      assert.equal(shownDepth(h.s.round), shown);
      if (h.dealt() || h.plain()) return h.dealt();
    }
  };
  assert.equal(at('ice', 19), null);
  assert.equal(at('ice', 20), 'ice');
  assert.equal(at('ice', 29), 'ice');
  assert.equal(at('ice', 30), null);
  assert.equal(at('delirium', 13), null);
  assert.equal(at('delirium', 14), 'delirium');
  assert.equal(at('corrupted', 40), 'corrupted');
  assert.equal(at('corrupted', 50), null);
  assert.equal(at('shadow', 40), null, 'without the Assassin sigil');
  assert.equal(at('shadow', 40, 'assassin'), 'shadow');
  assert.equal(at('abyss', 50), 'abyss');
  assert.equal(at('abyss', 70), null);
  assert.equal(at('abyss', 85), 'abyss');
  assert.equal(at('chayula', 50, 'monk'), null);
  assert.equal(at('chayula', 51, 'monk'), 'chayula');
  assert.equal(at('mirror', 1), 'mirror');
});

test('Divinity: 10 right in a row from depth 20', () => {
  const h = run({ owned: () => onlyLacks('divine'), depth: 21 });
  h.edit((c) => (c.players[0].streak = 9));
  h.step();
  assert.equal(h.dealt(), 'divine');
  const shallow = run({ owned: () => onlyLacks('divine'), depth: 15 });
  shallow.edit((c) => (c.players[0].streak = 9));
  shallow.step();
  assert.equal(shallow.nothing(), null);
});

test('Twilight Order: on the last life, past depth 30, at least 5 depths after coming onto it', () => {
  const at = (lastLife: number) => {
    const h = run({ owned: () => onlyLacks('twilight'), depth: 31 });
    h.edit((c) => (c.delve!.losses.p0 = [10, lastLife]));
    h.step();
    return h.dealt();
  };
  // Now at internal 32, shown 31.
  assert.equal(at(27), 'twilight');
  assert.equal(at(28), null);
});

test('Twilight Order together: a life given away to bring a teammate back puts the giver on their last life from then', () => {
  const at = (depth: number) => {
    const h = run({ players: ['Ash', 'Brea'], depth, owned: (id) => (id === 'p1' ? ALL_AURAS : onlyLacks('twilight')) });
    h.edit((c) => {
      c.delve!.losses = { p0: [10], p1: [20, 22, 27] };
      c.delve!.revives = [{ by: 'p0', to: 'p1', depth: 28, fell: 27, at: 1 }];
    });
    assert.equal(livesOf(h.s, 'p0'), 1);
    h.step(true, 'p0');
    assert.ok(h.dealt() || h.plain(), 'a card free for one');
    return h.dealt();
  };
  assert.equal(at(31), null, 'shown 31: only 4 depths after giving it at shown 27');
  assert.equal(at(32), 'twilight');
});

test('Slayer: at the depth of the best of the last runs, so the next right answer beats it; the Gladiator sigil', () => {
  const h = run({ owned: () => onlyLacks('slayer'), depth: 14, best: () => 15, sigil: 'gladiator' });
  h.step();
  assert.equal(h.s.round, 15);
  assert.equal(h.dealt(), 'slayer');
  const none = run({ owned: () => onlyLacks('slayer'), depth: 14, sigil: 'gladiator' });
  none.step();
  assert.equal(none.nothing(), null, 'no earlier run');
});

test('Ritual: a zone’s first offer, the zone before (from 10 on) cleared without a miss; a ward’s miss counts', () => {
  const at = (miss: 'none' | 'wrong' | 'ward', zone: number) => {
    const h = run({ owned: () => onlyLacks('ritual') });
    // Into the zone before (internal 10 * zone + 1 to 10 * zone + 10), an offer dealt there, then on to the next zone's first.
    h.edit((c) => (c.round = zone * 10 + 1));
    h.step();
    if (miss === 'ward') h.give('p0', { ...NONE, wards: 1 });
    if (miss !== 'none') h.step(false);
    h.edit((c) => (c.round = zone * 10 + 10));
    h.step();
    assert.equal(h.s.round, zone * 10 + 11);
    assert.ok(h.dealt() || h.plain(), 'a card free for one');
    return h.dealt();
  };
  assert.equal(at('none', 1), 'ritual');
  assert.equal(at('wrong', 1), null);
  assert.equal(at('ward', 1), null);
  assert.equal(at('none', 0), null, 'the Mines never count');
});

test('Ritual together: a wrong answer on a question blasted away since is a miss of the zone’s too', () => {
  const at = (miss: boolean) => {
    const h = run({ players: ['Ash', 'Brea'], owned: () => onlyLacks('ritual') });
    h.edit((c) => (c.round = 11));
    h.give('p1', { ...NONE, dynamite: 1 });
    h.pick(h.plain());
    if (miss) h.answer(false, 'p0');
    h.act({ type: 'blast', askedAt: h.s.question!.askedAt }, 'p1');
    h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
    h.answer(true, 'p1');
    assert.deepEqual(h.s.reveal!.hits, [], 'the new question’s own: nobody missed it');
    h.act({ type: 'next' });
    h.edit((c) => (c.round = 20));
    h.step(true, 'p0');
    assert.equal(h.s.round, 21);
    assert.ok(h.dealt() || h.plain(), 'a card free for one');
    return h.dealt();
  };
  assert.equal(at(false), 'ritual');
  assert.equal(at(true), null);
});

test('Precursor Engine: on the tablets’ card when it’s free, never elsewhere', () => {
  let on = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const h = run({ owned: () => onlyLacks('tower'), seed });
    for (let i = 0; i < 12 && h.s.phase === 'choosing'; i++) {
      const tablets = h.engine.items.find((it) => it.group === TABLETS)!.category;
      const free = h.s.offered.includes(tablets) && !findOn(h.s, tablets) && fossilOffer(h.s)?.category !== tablets && sulphiteCard(h.s) !== tablets;
      assert.deepEqual(h.s.delve!.aura ?? null, free ? { category: tablets, kind: 'tower' } : null);
      if (free) on++;
      const cat = h.s.offered.find((c) => c !== tablets && !findOn(h.s, c) && !isWayOut(c) && sulphiteCard(h.s) !== c);
      if (!cat) break;
      h.pick(cat);
      h.answer(true);
      h.act({ type: 'next' });
    }
  }
  assert.ok(on > 5, `${on}`);
});

test('together: Azmeri Spirits with 3 or more; the team’s streak; on the right answer everyone standing who lacks it and could find it keeps it', () => {
  const two = run({ players: ['Ash', 'Brea'], owned: () => onlyLacks('azmeri') });
  two.step();
  assert.equal(two.nothing(), null);
  const three = run({ players: ['Ash', 'Brea', 'Cole'], owned: () => onlyLacks('azmeri') });
  three.step();
  assert.equal(three.dealt(), 'azmeri');

  // Chronomancer: Ash wears the Sorceress sigil and lacks it, Brea wears it and owns it, Cole lacks it without the sigil.
  const h = run({ players: ['Ash', 'Brea', 'Cole'], depth: 20, owned: (id) => (id === 'p1' ? auraMask(['chronomancer']) : 0) });
  h.edit((c) => c.players.forEach((p) => p.id !== 'p2' && (p.sigil = 'sorceress')));
  h.pick(h.plant('chronomancer'));
  h.answer(true, 'p2');
  assert.deepEqual(h.s.reveal!.aura, { kind: 'chronomancer', to: ['p0'] });

  // Breach for a team: two right answers within 2 s, the team's.
  const team = run({ players: ['Ash', 'Brea'], owned: () => onlyLacks('breach') });
  team.step(true, 'p1');
  team.step(true, 'p0');
  assert.equal(team.dealt(), 'breach');
  // A team's miss on the offer (someone wrong, then someone right) breaks it.
  const missed = run({ players: ['Ash', 'Brea'], owned: () => onlyLacks('breach') });
  missed.step(true, 'p1');
  missed.pick(missed.plain());
  missed.answer(false, 'p0');
  missed.answer(true, 'p1');
  missed.act({ type: 'next' });
  assert.equal(missed.nothing(), null);
});

test('together: a card nobody standing could take isn’t dealt; a miss by all is noted for those who could', () => {
  const h = run({ players: ['Ash', 'Brea'], owned: () => ALL_AURAS });
  for (let i = 0; i < 5; i++) {
    assert.equal(h.nothing(), null);
    h.step(true, 'p0');
  }
  const m = run({ players: ['Ash', 'Brea'], depth: 20, owned: (id) => (id === 'p0' ? 0 : ALL_AURAS) });
  m.pick(m.plant('ice'));
  m.answer(false, 'p0');
  m.answer(false, 'p1');
  assert.deepEqual(missedAuras(m.s).map((a) => [a.kind, a.to]), [['ice', ['p0']]]);
});

test('its own random source: the same seed deals and asks exactly the same with the aura deal on or off', () => {
  const play = (on: boolean) => {
    // (A seed whose run never meets an aura on the card it picks: one there moves the pick, so the two runs part.)
    const h = room({ players: ['Ash'], seed: 3, start: false, auraRng: seeded(5) });
    if (on) h.engine.setAurasHeld((ids) => ids.map(() => ({ owned: 0 })));
    h.act({ type: 'start' }, 'p0');
    const seen: string[] = [];
    for (let i = 0; i < 40 && h.s.phase === 'choosing'; i++) {
      const s = h.s;
      seen.push(s.offered.join('|'), JSON.stringify(s.delve!.finds), JSON.stringify(s.delve!.fossil ?? null), JSON.stringify(s.delve!.rush ?? null));
      const cat = s.offered.find((c) => !findOn(s, c) && !isWayOut(c) && auraOn(s, c) === null && sulphiteCard(s) !== c)!;
      h.act({ type: 'pick', category: cat });
      h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
      const q = h.s.question!;
      seen.push(q.itemId, q.options.join('|'), JSON.stringify(q.mirrored), String(q.gray));
      h.act({ type: 'answer', index: i % 7 === 6 ? wrong(q) : right(q), askedAt: q.askedAt });
      h.act({ type: 'next' });
    }
    return { seen, auras: h.s.delve?.auraFacts };
  };
  const off = play(false);
  const on = play(true);
  assert.deepEqual(on.seen, off.seen);
  assert.ok(on.auras && !off.auras, 'the deal ran beside it');
});

test('older states without the fields read as none', () => {
  const h = run({ depth: 12 });
  h.edit((c) => {
    delete c.delve!.aura;
    delete c.delve!.auras;
    delete c.delve!.aurasMissed;
    delete c.delve!.auraFacts;
  });
  assert.equal(auraOffer(h.s), null);
  assert.deepEqual(runAuras(h.s), []);
  assert.deepEqual(missedAuras(h.s), []);
  // Damaged ones too: an aura this build doesn't know, or benched, on a card or in the run.
  h.edit((c) => {
    c.delve!.aura = { category: c.offered[0], kind: 'blacksun' };
    (c.delve as { auras?: unknown }).auras = [{ kind: 'nope', depth: 3, at: 1, to: ['p0'] }, { kind: 'ice', depth: 3, at: 1, to: 'p0' }];
  });
  assert.equal(auraOffer(h.s), null);
  assert.deepEqual(runAuras(h.s), []);
  h.step();
  assert.ok(h.s.phase === 'choosing');
});

test('counts: an aura card dealt once an offer, one won, one missed', () => {
  const h = run({ depth: 20 });
  const plain = h.s;
  const cat = h.plant('ice');
  assert.deepEqual(auraEvents({ ...plain, phase: 'reveal' }, h.s), ['aura/seen']);
  assert.deepEqual(auraEvents(h.s, { ...h.s, version: h.s.version + 1 }), [], 'once');
  h.pick(cat);
  const asked = h.s;
  h.answer(true);
  assert.deepEqual(auraEvents(asked, h.s), ['aura/won']);
  assert.deepEqual(auraEvents(h.s, h.s), []);
  const m = run({ depth: 20 });
  m.pick(m.plant('ice'));
  const q = m.s;
  m.answer(false);
  assert.deepEqual(auraEvents(q, m.s), ['aura/missed']);
});

test('kept on this device: owned with its mode and depth and worn at once; a second pass never puts it back on; only the player it went to', () => {
  store.clear();
  const given = [{ kind: 'ice' as const, depth: 21, at: 1_700_000_000_000, to: ['p0', 'p1'] }];
  assert.deepEqual(keepRunAuras(given, 'p2', false), [], 'not given to this device’s player');
  assert.deepEqual(loadAuras(), emptyAuras());
  assert.deepEqual(keepRunAuras(given, 'p1', false), ['ice']);
  assert.deepEqual(loadAuras().owned.ice, { at: 1_700_000_000_000, mode: 'delve', depth: 21 });
  assert.equal(loadAuras().worn, 'ice');
  // Taken off since (or another worn): a reload reading the run again leaves it so.
  wearAura(null);
  assert.deepEqual(keepRunAuras(given, 'p1', false), []);
  assert.equal(loadAuras().worn, null);
  // On one device, whoever played.
  store.clear();
  assert.deepEqual(keepRunAuras([{ kind: 'breach', depth: 5, at: 1_700_000_000_000, to: ['p0'] }], null, true), ['breach']);
  assert.equal(loadAuras().worn, 'breach');
});

// ---- the bench: Karui, Ezomyte, Maraketh, Sanguar and the Lich waited there, so each is put back on it here ----

/** Runs `fn` with BENCHED as `to` makes it of what it is (dealAura reads BENCHED as it deals), put back after. */
function benchAs<T>(to: (was: AuraKind[]) => AuraKind[], fn: () => T): T {
  const bench = BENCHED as AuraKind[];
  const was = [...bench];
  bench.splice(0, bench.length, ...to(was));
  try {
    return fn();
  } finally {
    bench.splice(0, bench.length, ...was);
  }
}
/** `fn` with `kinds` off the bench, as the day they leave it. */
const offBench = <T>(kinds: AuraKind[], fn: () => T) => benchAs((was) => was.filter((k) => !kinds.includes(k)), fn);
/** `fn` with `kinds` on the bench, as they are till they leave it. */
const onBench = <T>(kinds: AuraKind[], fn: () => T) => benchAs((was) => [...new Set([...was, ...kinds])], fn);

const FIVE = ['karui', 'ezomyte', 'maraketh', 'sanguar', 'lich'] as const;

test('benched, never dealt: each of the five passed over unrolled though its sign is there, and dealt once off the bench', () => {
  const g: AuraSigns = { ...SIGNS, depth: 40, streak: 5, dug: true, rushed: true };
  const t: AuraTaker = { ...TAKER, sigil: 'witch', bled: true, warded: true };
  for (const kind of FIVE) {
    assert.ok(holds(kind, g, t), `${kind}: its sign is there`);
    const lacking = { ...t, owned: onlyLacks(kind) };
    const r = dealAura(g, [lacking], () => 0, [kind]);
    assert.equal(r.kind, null, kind);
    assert.ok(!r.rolled.includes(kind), `${kind}: not rolled, so no draw of the deal moves`);
    assert.equal(dealAura(g, [lacking], () => 0, []).kind, kind, `${kind}: off the bench`);
    assert.equal(onBench([kind], () => dealAura(g, [lacking], () => 0).kind), null, `${kind}: BENCHED read as it deals`);
    assert.equal(offBench([kind], () => dealAura(g, [lacking], () => 0).kind), kind, `${kind}: and off it`);
  }
});

test('in play, benched: the five are never dealt, their signs or not', () => {
  onBench([...FIVE], () => {
    const h = run({ owned: () => onlyLacks(...FIVE), sigil: 'witch', depth: 40 });
    h.edit((c) => (c.delve!.inventory = { p0: { wards: 1, flares: 0, dynamite: 0 } }));
    h.step(false); // the ward takes it (the Lich's sign)
    assert.equal(h.nothing(), null);
    h.step(false); // a life (Sanguar's)
    assert.equal(h.nothing(), null);
    for (let i = 0; i < 5; i++) h.step(); // 5 in a row from 40 (Ezomyte's)
    assert.equal(h.s.players[0].streak, 5);
    assert.equal(h.nothing(), null);
  });
});

/** A vein on a plain card of this offer, dug `strikes` strikes right (then the way out, if it runs on), and on to the next offer; together p1 missing first on strike `miss`. */
function dig(h: ReturnType<typeof run>, strikes: number, miss?: number) {
  h.edit((c) => {
    const cat = c.offered.find((k) => !isWayOut(k))!;
    c.delve!.finds = [{ category: cat, kind: 'azurite' }];
    delete c.delve!.fossil;
    delete c.delve!.aura;
  });
  h.pick(h.s.offered.find((c) => findOn(h.s, c) === 'azurite')!);
  for (let n = 1; ; n++) {
    if (n === miss) h.answer(false, 'p1');
    h.answer(true);
    assert.equal(h.s.reveal!.strike, n);
    h.act({ type: 'next' });
    if (!digOf(h.s)) return;
    if (n === strikes) {
      h.act({ type: 'pick', category: WAY_OUT });
      return;
    }
    h.pick(h.s.offered.find((c) => c !== WAY_OUT)!);
  }
}

test('Karui: the first offer after an Azurite Vein dug to its third strike, all three right; not after two', () => {
  offBench(['karui'], () => {
    const h = run({ owned: () => onlyLacks('karui'), depth: 30 });
    dig(h, 3);
    assert.equal(h.s.phase, 'choosing');
    assert.equal(h.dealt(), 'karui');
    assert.equal(h.s.delve!.auraFacts?.dug, undefined, 'used up by this offer');
    const two = run({ owned: () => onlyLacks('karui'), depth: 30 });
    dig(two, 2);
    assert.equal(two.s.phase, 'choosing', 'out of the vein by the way out');
    assert.equal(two.nothing(), null);
    // Only the first offer after it: missed by a 0.99 roll, the next has none.
    const once = run({ owned: () => onlyLacks('karui'), depth: 30, aura: () => 0.99 });
    dig(once, 3);
    assert.equal(once.dealt(), null);
    once.step();
    assert.equal(once.s.delve!.auraFacts?.dug, undefined);
  });
});

test('Ezomyte: the streak at exactly 5, from shown depth 25, rolled once a streak', () => {
  offBench(['ezomyte'], () => {
    const h = run({ owned: () => onlyLacks('ezomyte'), depth: 25, aura: () => 0.5 });
    for (let i = 0; i < 5; i++) h.step();
    assert.equal(h.s.players[0].streak, 5);
    assert.ok(shownDepth(h.s.round) >= 25);
    assert.equal(h.s.delve!.auraFacts?.ezomyte, true, 'rolled (and missed at 0.5)');
    h.step();
    assert.equal(h.s.delve!.auraFacts?.ezomyte, undefined);
    const hit = run({ owned: () => onlyLacks('ezomyte'), depth: 25 });
    for (let i = 0; i < 4; i++) hit.step();
    assert.equal(hit.nothing(), null, '4 in a row');
    hit.step();
    assert.equal(hit.dealt(), 'ezomyte');
    const shallow = run({ owned: () => onlyLacks('ezomyte'), depth: 10 });
    for (let i = 0; i < 5; i++) shallow.step();
    assert.ok(shownDepth(shallow.s.round) < 25);
    assert.equal(shallow.nothing(), null, 'above depth 25');
  });
});

/** The sulphite card put on this offer and taken, its questions answered as `plan` says (each right or not; 'mixed', together p1 wrong, then p0 right), to the first offer after it. */
function rush(h: ReturnType<typeof run>, plan: (boolean | 'mixed')[]) {
  h.edit((c) => {
    c.delve!.finds = [];
    delete c.delve!.fossil;
    delete c.delve!.aura;
    c.delve!.rush!.card = c.offered[0];
  });
  const card = h.s.offered[0];
  assert.equal(sulphiteCard(h.s), card);
  h.act({ type: 'pick', category: card });
  for (const ok of plan) {
    assert.equal(h.s.question!.rush, true);
    const at = h.s.delve!.dealAt;
    if (at !== undefined && at > h.clock.now) h.clock.now = at;
    h.act({ type: 'clock', askedAt: h.s.question!.askedAt });
    if (ok === 'mixed') h.answer(false, 'p1');
    h.answer(ok !== false);
    h.act({ type: 'next' });
  }
  assert.equal(h.s.phase, 'choosing');
  assert.equal(rushOf(h.s)!.on, undefined, 'the rush over');
}

test('Maraketh: the first offer after a Sulphite rush answered all seven right; one miss, and none', () => {
  assert.equal(RUSH_DEFAULTS.length, 7);
  offBench(['maraketh'], () => {
    // (Deep, past every find's first depth: no find a rush passed is owed to the offer after it.)
    const h = run({ owned: () => onlyLacks('maraketh'), depth: 40, rush: true });
    rush(h, Array(7).fill(true));
    assert.equal(h.dealt(), 'maraketh');
    assert.equal(h.s.delve!.auraFacts?.rushed, undefined, 'used up by this offer');
    const missed = run({ owned: () => onlyLacks('maraketh'), depth: 40, rush: true });
    rush(missed, [true, true, true, true, true, true, false]);
    assert.equal(missed.nothing(), null);
    const first = run({ owned: () => onlyLacks('maraketh'), depth: 40, rush: true });
    rush(first, [false, true, true, true, true, true, true]);
    assert.equal(first.nothing(), null, 'a miss early on counts too');
    assert.equal(first.s.delve!.auraFacts?.rushMissed, undefined, 'forgotten with the rush');
  });
});

test('Sanguar: the offer right after a question that cost a life, from shown depth 30; a ward taking it doesn’t count', () => {
  offBench(['sanguar'], () => {
    const h = run({ owned: () => onlyLacks('sanguar'), depth: 31 });
    h.step(false);
    assert.equal(livesOf(h.s, 'p0'), 2);
    assert.equal(h.dealt(), 'sanguar');
    // Only right after it: a right answer between, and it is gone.
    const later = run({ owned: () => onlyLacks('sanguar'), depth: 31, aura: () => 0.99 });
    later.step(false);
    assert.equal(later.dealt(), null);
    later.step();
    assert.equal(later.s.delve!.auraFacts?.bled, undefined);
    const warded = run({ owned: () => onlyLacks('sanguar'), depth: 31 });
    warded.edit((c) => (c.delve!.inventory = { p0: { wards: 1, flares: 0, dynamite: 0 } }));
    warded.step(false);
    assert.equal(livesOf(warded.s, 'p0'), 3);
    assert.equal(warded.nothing(), null, 'the ward took it');
    const shallow = run({ owned: () => onlyLacks('sanguar'), depth: 30 });
    shallow.step(false);
    assert.equal(shownDepth(shallow.s.round), 29);
    assert.equal(shallow.nothing(), null, 'above depth 30');
  });
});

test('Sanguar after a rush: only its last question counts as the one before', () => {
  offBench(['sanguar'], () => {
    const late = run({ owned: () => onlyLacks('sanguar'), depth: 31, rush: true });
    rush(late, [true, true, true, true, true, true, false]);
    assert.equal(late.dealt(), 'sanguar');
    const early = run({ owned: () => onlyLacks('sanguar'), depth: 31, rush: true });
    rush(early, [false, true, true, true, true, true, true]);
    assert.equal(early.nothing(), null);
  });
});

test('the Lich: the first offer after an Azurite Ward took a loss in place of a life, with the Witch sigil', () => {
  offBench(['lich'], () => {
    const at = (sigil: PlayerClass) => {
      const h = run({ owned: () => onlyLacks('lich'), sigil, depth: 12 });
      h.edit((c) => (c.delve!.inventory = { p0: { wards: 1, flares: 0, dynamite: 0 } }));
      h.step(false);
      assert.equal(livesOf(h.s, 'p0'), 3);
      return h.dealt();
    };
    assert.equal(at('witch'), 'lich');
    assert.equal(at('monk'), null, 'only with the Witch sigil');
    // No ward, a life lost: none.
    const bare = run({ owned: () => onlyLacks('lich'), sigil: 'witch', depth: 12 });
    bare.step(false);
    assert.equal(bare.nothing(), null);
  });
});

test('together: Sanguar shown if anyone standing who lost a life lacks it; on the right answer everyone standing who lacks it keeps it', () => {
  offBench(['sanguar'], () => {
    const at = (owned: (id: string) => number) => {
      const h = run({ players: ['Ash', 'Brea'], depth: 31, owned });
      h.pick(h.plain());
      h.answer(false, 'p1');
      h.answer(true, 'p0');
      assert.equal(livesOf(h.s, 'p1'), 2);
      h.act({ type: 'next' });
      return h;
    };
    // p1 lost the life but owns it; p0 lacks it but lost nothing.
    assert.equal(at((id) => (id === 'p1' ? ALL_AURAS : onlyLacks('sanguar'))).nothing(), null);
    const h = at(() => onlyLacks('sanguar'));
    assert.equal(h.dealt(), 'sanguar');
    h.pick(auraOffer(h.s)!.category);
    h.answer(true, 'p0');
    assert.equal(h.s.reveal!.aura?.kind, 'sanguar');
    assert.deepEqual([...h.s.reveal!.aura!.to].sort(), ['p0', 'p1']);
  });
});

test('a run saved before the five had signs reads none of them, and deals on', () => {
  const h = run({ owned: () => onlyLacks('runeseal'), depth: 31 });
  h.edit((c) => (c.delve!.auraFacts = { quick: 1, zone: 3 }));
  h.step();
  h.step();
  h.step();
  assert.equal(h.dealt(), 'runeseal');
  for (const k of ['dug', 'rushed', 'bled', 'warded', 'ezomyte'] as const) assert.equal(h.s.delve!.auraFacts?.[k], undefined, k);
});

test('together: Karui and Maraketh want every strike, every rush question, cleared with nobody missing', () => {
  offBench(['karui', 'maraketh'], () => {
    const two = { players: ['Ash', 'Brea'], owned: () => onlyLacks('karui', 'maraketh') };
    const clean = run({ ...two, depth: 30 });
    dig(clean, 3);
    assert.equal(clean.dealt(), 'karui');
    const missed = run({ ...two, depth: 30 });
    dig(missed, 3, 2);
    assert.equal(missed.nothing(), null, 'a teammate missed strike 2');
    const rushed = run({ ...two, depth: 40, rush: true });
    rush(rushed, Array(7).fill(true));
    assert.equal(rushed.dealt(), 'maraketh');
    const mixed = run({ ...two, depth: 40, rush: true });
    rush(mixed, [true, true, true, 'mixed', true, true, true]);
    assert.equal(mixed.nothing(), null, 'a teammate missed one');
  });
});

test('together: the Lich for a Witch whose own ward took the loss; on the right answer every Witch standing who lacks it keeps it', () => {
  offBench(['lich'], () => {
    const at = (sigils: Record<string, PlayerClass>) => {
      const h = run({ players: ['Ash', 'Brea'], depth: 12, owned: () => onlyLacks('lich') });
      h.edit((c) => {
        c.players.forEach((p) => (p.sigil = sigils[p.id]));
        c.delve!.inventory = { p1: { wards: 1, flares: 0, dynamite: 0 } };
      });
      h.pick(h.plain());
      h.answer(false, 'p1');
      h.answer(true, 'p0');
      assert.equal(livesOf(h.s, 'p1'), 3, 'the ward took it');
      h.act({ type: 'next' });
      return h;
    };
    assert.equal(at({ p0: 'witch', p1: 'monk' }).nothing(), null, 'the Witch’s ward took nothing');
    const h = at({ p0: 'witch', p1: 'witch' });
    assert.equal(h.dealt(), 'lich');
    h.pick(auraOffer(h.s)!.category);
    h.answer(true, 'p0');
    assert.deepEqual([...h.s.reveal!.aura!.to].sort(), ['p0', 'p1']);
  });
});

// ---- the dry spell: runs in a row with no aura found lift every chance but the Mirror's ----

test('the dry spell’s lift: none under 20 runs, 2x at 20, 3x at 21, one more each run after, no cap', () => {
  assert.equal(DRY_FROM, 20);
  for (const dry of [undefined, 0, 1, 19]) assert.equal(dryBoost(dry), 1, String(dry));
  assert.equal(dryBoost(20), 2);
  assert.equal(dryBoost(21), 3);
  assert.equal(dryBoost(30), 12);
  assert.equal(dryBoost(120), 102);
});

test('the dry spell: an aura found sets it back to none; a run that found none, one longer', () => {
  assert.equal(nextDry(0, false), 1);
  assert.equal(nextDry(24, false), 25);
  assert.equal(nextDry(24, true), 0);
  assert.equal(nextDry(0, true), 0);
});

test('lifted in the deal: the chance times the lift, at most 100%; under 20 runs as it was', () => {
  // Delirium alone holds (depth 14 to 19, nothing else asked for but the Mirror, which is owned).
  const g = { ...SIGNS, depth: 15 };
  const t = { ...TAKER, owned: onlyLacks('delirium') };
  const delirium = AURA_DROPS.find((d) => d.kind === 'delirium')!.chance;
  const at = (dry: number | undefined, draw: number) => dealAura(g, [{ ...t, dry }], () => draw).kind;
  // Just under its chance hits, just over misses, under 20 runs.
  assert.equal(at(19, delirium * 0.999), 'delirium');
  assert.equal(at(19, delirium * 1.001), null);
  assert.equal(at(undefined, delirium * 1.001), null, 'none known: no lift');
  // 2x at 20, 3x at 21.
  assert.equal(at(20, delirium * 1.999), 'delirium');
  assert.equal(at(20, delirium * 2.001), null);
  assert.equal(at(21, delirium * 2.999), 'delirium');
  assert.equal(at(21, delirium * 3.001), null);
  // Capped at 100%: a draw just under 1 hits, and none can reach past it.
  assert.equal(at(500, 0.999999), 'delirium');
  assert.equal(at(500, 1), null);
});

test('the Mirror of Kalandra is never lifted, whatever the spell', () => {
  const mirror = AURA_DROPS.find((d) => d.kind === 'mirror')!.chance;
  const t = { ...TAKER, owned: onlyLacks('mirror'), dry: 500 };
  assert.equal(dealAura(SIGNS, [t], () => mirror * 1.001).kind, null);
  assert.equal(dealAura(SIGNS, [t], () => mirror * 0.999).kind, 'mirror');
});

test('the lift takes no draw of its own: the same auras rolled, one draw each, with it or without', () => {
  const g: AuraSigns = { depth: 55, streak: 3, quick: 0, close: true, sealsRolled: false, ritual: true, players: 3, tablets: true, dug: false, ezomyteRolled: false, rushed: false };
  const t: AuraTaker = { owned: 0, sigil: 'monk', detonated: true, best: 55, lives: 1, lastLife: 40 };
  const deal = (dry: number) => {
    let drawn = 0;
    const r = dealAura(g, [{ ...t, dry }], () => (drawn++, 0.999999));
    return { ...r, drawn };
  };
  // At 2x every chance rolled here stays under the draw (Precursor Engine's 74% the highest), so nothing hits either way.
  const dry = deal(20);
  assert.deepEqual(dry, deal(0));
  assert.equal(dry.drawn, dry.rolled.length);
});

test('together: an aura is lifted by the longest spell of those it could go to, never by one who couldn’t take it', () => {
  const g = { ...SIGNS, depth: 15 };
  const delirium = AURA_DROPS.find((d) => d.kind === 'delirium')!.chance;
  const lacks = { ...TAKER, owned: onlyLacks('delirium') };
  const owns = { ...TAKER, owned: ALL_AURAS };
  const draw = () => delirium * 2.5;
  assert.equal(dealAura(g, [{ ...lacks, dry: 0 }, { ...lacks, dry: 21 }], draw).kind, 'delirium', 'the longer spell, 3x');
  assert.equal(dealAura(g, [{ ...lacks, dry: 20 }, { ...lacks, dry: 3 }], draw).kind, null, '2x: under the draw');
  assert.equal(dealAura(g, [{ ...lacks, dry: 0 }, { ...owns, dry: 60 }], draw).kind, null, 'the long spell is one who owns it');
});

test('Take turns isn’t lifted', () => {
  const g = { eternal: true, streak: 0, carried: 0, quick: 0, close: false, timer: false, sealsRolled: false, score: 0, target: 10, players: 2, tablets: false, lead: false };
  const delirium = AURA_DROPS.find((d) => d.kind === 'delirium')!.chance;
  const t = { owned: onlyLacks('delirium'), sigil: null, dry: 80 } as AuraTaker;
  assert.equal(dealTurnsAura(g, t, () => Math.min(0.5, delirium * 2)).kind, null);
});

test('in play: each one’s spell from their device; a run that gave them an aura ends it at once', () => {
  const h = run({ depth: 15, dry: () => 30 });
  const engine = h.engine as unknown as { auraTakers(s: GameState, ids: string[]): AuraTaker[] };
  assert.equal(engine.auraTakers(h.s, ['p0'])[0].dry, 30);
  h.pick(h.plant('breach'));
  h.answer(true);
  assert.equal(engine.auraTakers(h.s, ['p0'])[0].dry, 0);
  // Nobody told: none.
  const bare = run({ depth: 15 });
  assert.equal((bare.engine as unknown as typeof engine).auraTakers(bare.s, ['p0'])[0].dry, 0);
});

test('kept on this device: one more for a run ended with none, counted once however often it is read; a find sets it to none', () => {
  store.clear();
  assert.equal(loadAuraDry(), 0, 'an older save, without it: none');
  assert.ok(countDryRun(1_000, false));
  assert.equal(loadAuraDry(), 1);
  assert.ok(!countDryRun(1_000, false), 'the same run read again (a reload of its end)');
  assert.equal(loadAuraDry(), 1);
  for (let run = 1_001; run < 1_025; run++) countDryRun(run, false);
  assert.equal(loadAuraDry(), 25);
  // A find mid-run sets it to none at once; that run's end adds nothing.
  assert.ok(countDryRun(2_000, true));
  assert.equal(loadAuraDry(), 0);
  assert.ok(!countDryRun(2_000, true));
  assert.ok(!countDryRun(2_000, false));
  assert.equal(loadAuraDry(), 0);
  assert.ok(countDryRun(2_001, false));
  assert.equal(loadAuraDry(), 1);
  assert.ok(!countDryRun(-1, false) && !countDryRun(1.5, false));
});

test('a stored dry spell, cleaned up: none for nothing stored or a damaged entry', () => {
  assert.deepEqual(parseAuraDry(null), { dry: 0, run: null });
  for (const bad of ['', '7', 'x:1', '-3:1', '1.5:2', '99999999:1', '3:', ':4']) assert.deepEqual(parseAuraDry(bad), { dry: 0, run: null }, bad);
  assert.deepEqual(parseAuraDry('41:1700000000000'), { dry: 41, run: 1_700_000_000_000 });
});

test('the hello carries the dry spell; what isn’t one is left out', () => {
  const hello = { t: 'hello', secret: 'a'.repeat(24), name: 'Ash', v: 38 };
  assert.equal((parseClientMsg({ ...hello, dry: 23 }) as { dry?: number }).dry, 23);
  assert.equal((parseClientMsg({ ...hello, dry: 0 }) as { dry?: number }).dry, 0);
  assert.ok(!('dry' in parseClientMsg(hello)!), 'an older guest’s: none');
  for (const bad of [-1, 2.5, '9', 2_000_000]) assert.ok(!('dry' in parseClientMsg({ ...hello, dry: bad })!), `dry ${bad}`);
});

test('an older save, from before the dry spell: its auras and streak read as they were, the spell as none, and counting leaves them be', () => {
  store.clear();
  keepRunAuras([{ kind: 'ice', depth: 21, at: 1_700_000_000_000, to: ['p0'] }], 'p0', false);
  saveAuraStreak(7);
  const saved = new Map(store);
  assert.ok(![...saved.keys()].some((k) => k.includes('aura-dry')), 'no spell in it');
  assert.equal(loadAuraDry(), 0);
  assert.ok(countDryRun(5_000, false));
  assert.equal(loadAuraDry(), 1);
  assert.deepEqual(loadAuras().owned.ice, { at: 1_700_000_000_000, mode: 'delve', depth: 21 });
  assert.equal(loadAuraStreak(), 7);
  for (const [k, v] of saved) assert.equal(store.get(k), v, k);
});

test('a run ends for the spell as for the records: alone at the fall, once; a page reading it afresh sees it again (the store counts it once)', () => {
  const h = run({ depth: 15 });
  let prev = structuredClone(h.s);
  for (let lost = 0; lost < 3; lost++) {
    prev = structuredClone(h.s);
    assert.equal(runEndsFor(prev, h.s, 'p0'), null);
    h.pick(h.plain());
    h.answer(false);
    if (lost < 2) h.act({ type: 'next' });
  }
  assert.equal(runEndsFor(prev, h.s, 'p0'), 'p0', 'the fall');
  assert.equal(runEvent(prev, h.s, 'p0')?.id, h.s.delve!.startedAt, 'the records’ run, the same id');
  assert.equal(runEndsFor(h.s, h.s, 'p0'), null, 'read again in the same page');
  assert.equal(runEndsFor(null, h.s, 'p0'), 'p0', 'a reload');
  assert.equal(runEndsFor(prev, h.s, 'p9'), null, 'not in it');
});
