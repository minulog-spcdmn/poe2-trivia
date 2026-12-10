// The karui aura: the Karui sea of Ngamakanui churning round the wearer.
// A tilted 3D tidal maelstrom of dark ocean water swirls round the token,
// its far half behind the disc and its near crest curling across the lower
// rim. From the vortex rise sweeping 3D helical swells with dark abyssal
// troughs (shade_karui), luminous teal subsurface light, wet specular
// glints, whipped seafoam lace, and spray droplets flung off the crests.
// Beneath the tide glow the ancestral spirits: a bright blue-teal light
// catching the wet undersides of the swells and waking carved Karui spiral
// currents, carved in jade, in the depths.
//
// What it does when something happens to its player:
// - arrive: a tidal surge breaches up from below, dark swells and spray
//   breaking open into the spinning maelstrom.
// - vote: a crisp tidal pulse whips outward round the vortex and the
//   ancestral current flares spirit blue.
// - score: the sea draws back into a coiled dark trough as the spirits'
//   light gathers behind the token, then breaks outward in a surging 3D
//   crest with blazing foam, spray, and ancestral spiral light. A streak
//   keeps the tide higher, faster, and raises a third crowning crest.
// - miss: the current stalls into choppy grey deadwater and the spirit light
//   gutters out before gathering again.
// - hurt: the tide recoils violently, a breaker shatters into boiling
//   crimson-ash steam, and the sea runs lower with each life lost.
// - win: sovereign high tide: roaring maelstrom, three luminous curling
//   crests, the spirits' light at its brightest, and twin breaking surges.
// - touch: an immediate splash ripples outward across the sea with a spray
//   of bright foam glints and a brief quickening of the spin.
//
// Every moment sets where its numbers are headed; what the shader is given
// follows them on a critically damped spring (follow), so nothing jumps in
// place or in speed, and one moment carries on from the last. Two breakers
// can run at once, so a new one never cuts one still showing.
//
// Its cost: one shape at all times, drawn twice (its light and its shade
// from one shared 3D field). No DOM layers, no textures painted per frame.

import { auraShape, type AuraContext, type AuraEvent, type Burning } from './common';

/** The token's rim (px at 32 px across), as Avatar.svelte draws it. */
const RIM = 3;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (x: number, to: number, rate: number, dt: number) => x + (to - x) * (1 - Math.exp(-dt * rate));
/** Two numbers (0 to 1) packed into one float (read back by kr_pair). */
const pack = (a: number, b: number) => Math.round(clamp01(a) * 1000) + Math.min(clamp01(b), 0.999);

/** A number as the shader is given it: its place and its speed. */
type Follow = { x: number; v: number };
const held = (x: number): Follow => ({ x, v: 0 });
/**
 * Moves `s` toward `to` on a critically damped spring of rate `w` (per s),
 * solved exactly over dt (steady at any frame rate): its place and its speed
 * never jump, however suddenly `to` does, and it never overshoots from rest.
 */
const follow = (s: Follow, to: number, w: number, dt: number) => {
  const d = s.x - to;
  const a = s.v + w * d;
  const e = Math.exp(-w * dt);
  s.x = to + (d + a * dt) * e;
  s.v = (s.v - w * a * dt) * e;
};
/** The same spring, quicker on the way up than back down. */
const follow2 = (s: Follow, to: number, up: number, down: number, dt: number) => follow(s, to, to > s.x ? up : down, dt);
/** 0 to 1, eased in and out (the light's fade-in on arrival). */
const smooth = (x: number) => x * x * (3 - 2 * x);

/** A score breaker under way: coil drawback, then one or more surging breaks. */
type ScoreSeq = { t: number; at: number; lev: number; breaks: number; gap: number; done: number; win: boolean };
/** An expanding breaker or ripple (kind 0: none; 1 touch, 2 vote, 3 arrive, 4 score, 5 streak score, 6 win). */
type Wave = { kind: number; t: number; dur: number };

export function burn(ctx: AuraContext): Burning {
  const seed = Math.random();
  /** Fade-in as the token arrives (0 to 1) and its duration (s). */
  let come = 0;
  let comeTime = 1.1;
  /** The tide's clock (s) and pace: 1 at rest, stalled on miss, recoiled on hurt. */
  let flow = Math.random() * 60;
  let speed = 1;
  /** Orbital phase of the 3D curling crest-ribbons (rad). */
  let ribbonSpin = Math.random() * Math.PI * 2;
  /** Oceanic sway phase (s) and per-token base roll. */
  let age = 0;
  const baseRoll = (seed - 0.5) * 0.24;
  let tilt = 0.43;
  let roll = baseRoll;

  // What the moments set: where each number is headed. The shader is given
  // `shown`, which follows these (follow), never these themselves.
  /** Tidal power and life: extra surge from streaks, life vigor (0.55 to 1). */
  let surge = 0;
  let streak = 0;
  let vigor = 1;
  /** Drawback coil right before a score breaker erupts (0 to 1). */
  let coilTo = 0;
  /** The ancestral spirits' light (0.38 at rest, up to 1 on score/win). */
  let spirit = 0.38;
  /** How high the 3D curling wave-ribbons lift (0.42 at rest, up to 1, negative on hurt collapse). */
  let crestLift = 0.42;
  /** Choppy deadwater breakup (miss/hurt) and scalding ash-crimson shock (hurt). */
  let churn = 0;
  let scorch = 0;
  let mendRate = 1.0;

  const shown = {
    speed: held(1),
    surge: held(0),
    streak: held(0),
    vigor: held(1),
    coil: held(0),
    spirit: held(0.38),
    lift: held(0.42),
    churn: held(0),
    scorch: held(0),
  };

  /** Two breakers, so a new one never cuts one still showing; one more waits while both are. */
  const waves: Wave[] = [
    { kind: 0, t: 0, dur: 0.9 },
    { kind: 0, t: 0, dur: 0.9 },
  ];
  let waiting: { kind: number; dur: number } | null = null;
  let seq: ScoreSeq | null = null;
  /** Extra quad room during dramatic surges (0 at rest, 1 during score/win). */
  const room = held(0);

  /**
   * Starts a breaker in a free slot; with none, it waits for one. A touch's
   * ripple only starts with both free (so a moment's breaker never waits on
   * one), and is let go otherwise.
   */
  const fireWave = (kind: number, dur: number) => {
    const w = waves.find((w) => !w.kind);
    if (kind === 1 && waves.some((w) => w.kind)) return;
    if (!w) {
      waiting = { kind, dur };
      return;
    }
    w.kind = kind;
    w.t = 0;
    w.dur = dur;
  };
  const waveOut = (w: Wave) => (w.kind > 0 ? w.kind + Math.min(w.t / w.dur, 0.999) : 0);

  const settled = (s: Follow, to: number, by: number) => Math.abs(s.x - to) < by && Math.abs(s.v) < by * 4;
  const busy = () =>
    !!seq ||
    !!waiting ||
    waves[0].kind > 0 ||
    waves[1].kind > 0 ||
    shown.coil.x > 0.02 ||
    shown.churn.x > 0.04 ||
    shown.scorch.x > 0.04 ||
    Math.abs(shown.speed.x - 1) > 0.25 ||
    !settled(shown.lift, crestLift, 0.05) ||
    !settled(shown.surge, surge, 0.05);

  const light = auraShape(ctx, (f, _age, b) => {
    const R = b.w / 2;
    const tok = R + RIM * (b.w / 32) ** 0.5;
    // Wider horizontally than vertically so stacked lobby rows stay clean.
    f.hw = mix((2.55 * R + 5) / 0.72, (3.45 * tok + 6) / 0.72, room.x);
    f.hh = mix((1.68 * R + 5) / 0.72, (2.35 * tok + 6) / 0.72, room.x);
    f.k = smooth(come);
    f.calm = !busy();
    f.q[0] = R;
    f.q[1] = flow;
    f.q[2] = pack(shown.surge.x, shown.coil.x);
    f.q[3] = pack(clamp01((tilt - 0.26) / 0.36), clamp01((roll + 0.36) / 0.72));
    f.q[4] = pack((shown.vigor.x - 0.5) * 2, shown.spirit.x);
    f.q[5] = waveOut(waves[1]);
    f.q[6] = pack(shown.churn.x, shown.scorch.x);
    f.q[7] = waveOut(waves[0]);
    f.q[9] = ribbonSpin;
    f.q[10] = shown.lift.x;
    f.q[11] = clamp01(shown.streak.x);
  });

  const react = (e: AuraEvent) => {
    switch (e.kind) {
      case 'arrive':
        // A geyser breach rises out of the depths and opens into the maelstrom.
        // (Its light fades in as it comes; one already shown stays lit.)
        comeTime = 0.55;
        speed = Math.max(speed, 2.6);
        surge = Math.max(surge, 0.72);
        spirit = Math.max(spirit, 0.75);
        crestLift = Math.max(crestLift, 0.85);
        fireWave(3, 0.95);
        break;
      case 'vote':
        // One crisp tidal pulse whips outward and wakes the ancestral spiral.
        speed = Math.max(speed, 2.3);
        surge = Math.max(surge, 0.45);
        spirit = Math.max(spirit, 0.78);
        crestLift = Math.max(crestLift, 0.72);
        fireWave(2, 0.78);
        break;
      case 'score': {
        // Drawback coil, then a surging Karui tidal breaker; grows with streak.
        const lev = Math.min(Math.max(1, e.streak) - 1, 3);
        seq = { t: 0, at: 0.22, lev, breaks: lev >= 2 ? 2 : 1, gap: 0.55, done: 0, win: false };
        churn = 0;
        scorch = 0;
        speed = Math.max(speed, 1.8 + 0.3 * lev);
        break;
      }
      case 'miss':
        // The current stalls into choppy grey deadwater; the spirit light gutters out.
        seq = null;
        churn = 0.92;
        scorch = 0;
        mendRate = 0.82;
        speed = 0.1;
        spirit = 0.04;
        surge *= 0.25;
        streak *= 0.35;
        crestLift = 0.1;
        break;
      case 'hurt':
        // Violent inward recoil, shattered breaker, boiling ash-crimson steam.
        seq = null;
        churn = 1.0;
        scorch = 1.0;
        mendRate = 0.58;
        speed = -4.5; // (as shown it eases in, peaking near the -3.2 it once snapped to)
        spirit = 0.02;
        surge = 0;
        streak = 0;
        crestLift = -0.35;
        vigor = e.left <= 0 ? 0.58 : e.left === 1 ? 0.74 : Math.min(vigor, 0.88);
        break;
      case 'win':
        // Sovereign high tide: roaring maelstrom, twin surging crests, the spirits at their brightest.
        vigor = 1;
        churn = 0;
        scorch = 0;
        streak = 1;
        surge = 1;
        spirit = 1;
        crestLift = 1;
        seq = { t: 0, at: 0.26, lev: 3, breaks: 3, gap: 0.75, done: 0, win: true };
        speed = 2.8;
        break;
      case 'touch':
        // Immediate tactile splash ripple and spray glint.
        speed = Math.max(speed, 2.2);
        surge = Math.max(surge, 0.38);
        spirit = Math.max(spirit, 0.6);
        crestLift = Math.max(crestLift, 0.65);
        fireWave(1, 0.72);
        break;
    }
  };

  return {
    react,
    step(dt) {
      age += dt;
      come = Math.min(1, come + dt / comeTime);
      const restSpeed = (0.72 + 0.28 * vigor) * (1 + 0.45 * streak);
      speed = ease(speed, restSpeed, 1.9, dt);

      // Score and win choreography: brief coiled drawback, then breaking surge(s).
      coilTo = 0;
      if (seq) {
        seq.t += dt;
        if (seq.t < seq.at) {
          coilTo = 0.75 + 0.08 * seq.lev;
          spirit = ease(spirit, 0.92 + 0.08 * seq.lev, 12, dt);
        }
        if (seq.breaks > 0 && seq.t >= seq.at + seq.gap * seq.done) {
          seq.breaks--;
          seq.done++;
          const k = seq.win ? 6 : seq.lev >= 1 ? 5 : 4;
          fireWave(k, seq.win ? 1.15 : 0.95 + 0.08 * seq.lev);
          speed = Math.max(speed, 2.6 + 0.35 * seq.lev);
          surge = Math.min(1, Math.max(surge, 0.72 + 0.1 * seq.lev));
          spirit = 1;
          crestLift = 1;
          streak = Math.min(1, Math.max(streak, 0.28 + 0.26 * seq.lev));
        }
        const last = seq.at + seq.gap * Math.max(0, seq.done - 1);
        if (seq.breaks === 0 && seq.t > last + 0.9) seq = null;
      }

      for (const w of waves) {
        if (!w.kind) continue;
        w.t += dt;
        if (w.t >= w.dur) w.kind = 0;
      }
      if (waiting) {
        const w = waiting;
        waiting = null;
        fireWave(w.kind, w.dur);
      }

      // Gentle decay of surge, streak, spirit, crestLift back to rich living rest.
      const restSpirit = (0.36 + 0.34 * streak) * vigor;
      const restLift = (0.4 + 0.32 * streak) * vigor;
      surge = ease(surge, 0.25 * streak, 1.35, dt);
      streak *= Math.exp(-dt / (streak > 0.7 ? 16 : 11));
      spirit = ease(spirit, restSpirit, spirit < restSpirit ? 2.2 : 1.1, dt);
      crestLift = ease(crestLift, restLift, crestLift < restLift ? 2.6 : 1.5, dt);
      churn = Math.max(0, churn - dt * mendRate);
      scorch = Math.max(0, scorch - dt * (mendRate * 1.15));

      // What the shader is given follows all that: quick on a moment's way in, softer on its way out.
      const s = shown;
      follow(s.speed, speed, 20, dt);
      follow2(s.surge, surge, 24, 12, dt);
      follow(s.streak, streak, 10, dt);
      follow(s.vigor, vigor, 9, dt);
      follow2(s.coil, coilTo, 22, 12, dt);
      follow2(s.spirit, spirit, 24, 12, dt);
      follow2(s.lift, crestLift, 22, 12, dt);
      follow2(s.churn, churn, 22, 10, dt);
      follow2(s.scorch, scorch, 22, 10, dt);

      flow += dt * s.speed.x;
      ribbonSpin += dt * (0.95 * s.speed.x + 0.35 * s.surge.x);

      // Natural oceanic sway on tilt and roll; sags lower when hurt, opens wider on surge.
      const coil = s.coil.x;
      const tiltTarget = (0.37 + 0.06 * s.vigor.x + 0.05 * s.surge.x + 0.03 * Math.sin(age * 0.42 + seed * 7)) * (1 - 0.14 * coil);
      const rollTarget = baseRoll + 0.08 * Math.sin(age * 0.33 + seed * 11) + 0.035 * Math.sin(age * 0.79 + seed * 5) + 0.05 * coil;
      tilt = ease(tilt, tiltTarget, 2.8, dt);
      roll = ease(roll, rollTarget, 2.8, dt);

      const needRoom = !!seq || waves[0].kind >= 3 || waves[1].kind >= 3 || s.surge.x > 0.38 || s.streak.x > 0.35;
      follow(room, needRoom ? 1 : 0, needRoom ? 16 : 6, dt);
    },
    stop() {
      light.stop(0.4);
    },
  };
}
