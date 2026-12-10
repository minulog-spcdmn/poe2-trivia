// The karui aura: the Karui sea of Ngamakanui churning round the wearer.
// A tilted 3D tidal maelstrom of dark ocean water swirls round the token,
// its far half behind the disc and its near crest curling across the lower
// rim. From the vortex rise sweeping 3D helical swells with dark abyssal
// troughs (shade_karui), luminous sea-jade subsurface light, wet specular
// glints, whipped seafoam lace, and spray droplets flung off the crests.
// Beneath the tide glows the volcanic heart of the archipelago: warm amber
// fire catching the wet undersides of the swells and waking carved Karui
// spiral currents in the depths.
//
// What it does when something happens to its player:
// - arrive: a tidal surge breaches up from below, dark swells and spray
//   breaking open into the spinning maelstrom.
// - vote: a crisp tidal pulse whips outward round the vortex and the
//   ancestral current flares warm amber-gold.
// - score: the sea draws back into a coiled dark trough as volcanic fire
//   ignites behind the token, then breaks outward in a surging 3D crest
//   with blazing foam, spray, and ancestral spiral light. A streak keeps
//   the tide higher, faster, and raises a third crowning crest.
// - miss: the current stalls into choppy grey deadwater and the volcanic
//   ember gutters out before gathering again.
// - hurt: the tide recoils violently, a breaker shatters into boiling
//   crimson-ash steam, and the sea runs lower with each life lost.
// - win: sovereign high tide: roaring maelstrom, three luminous curling
//   crests, volcanic amber-gold reflections, and twin breaking surges.
// - touch: an immediate splash ripples outward across the sea with a spray
//   of bright foam glints and a brief quickening of the spin.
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

/** A score breaker under way: coil drawback, then one or more surging breaks. */
type ScoreSeq = { t: number; at: number; lev: number; breaks: number; gap: number; done: number; win: boolean };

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

  /** Tidal power and life: extra surge from streaks, life vigor (0.55 to 1). */
  let surge = 0;
  let streak = 0;
  let vigor = 1;
  /** Drawback coil right before a score breaker erupts (0 to 1). */
  let coil = 0;
  /** Volcanic Ngamakanui ember light (0.38 at rest, up to 1 on score/win). */
  let ember = 0.38;
  /** How high the 3D curling wave-ribbons lift (0.42 at rest, up to 1, negative on hurt collapse). */
  let crestLift = 0.42;
  /** Choppy deadwater breakup (miss/hurt) and scalding ash-crimson shock (hurt). */
  let churn = 0;
  let scorch = 0;
  let mendRate = 1.0;

  /** Expanding breaker or ripple event (kind 0: none; 1 touch, 2 vote, 3 arrive, 4 score, 5 streak score, 6 win). */
  const wave = { kind: 0, t: 0, dur: 0.9 };
  let seq: ScoreSeq | null = null;
  /** Extra quad room during dramatic surges (0 at rest, 1 during score/win). */
  let room = 0;

  const fireWave = (kind: number, dur: number) => {
    wave.kind = kind;
    wave.t = 0;
    wave.dur = dur;
  };

  const busy = () => !!seq || wave.kind > 0 || coil > 0.02 || churn > 0.04 || scorch > 0.04 || Math.abs(speed - 1) > 0.25;

  const light = auraShape(ctx, (f, _age, b) => {
    const R = b.w / 2;
    const tok = R + RIM * (b.w / 32) ** 0.5;
    // Wider horizontally than vertically so stacked lobby rows stay clean.
    f.hw = mix((2.55 * R + 5) / 0.72, (3.45 * tok + 6) / 0.72, room);
    f.hh = mix((1.68 * R + 5) / 0.72, (2.35 * tok + 6) / 0.72, room);
    f.k = come;
    f.calm = !busy();
    f.q[0] = R;
    f.q[1] = flow;
    f.q[2] = pack(surge, coil);
    f.q[3] = pack(clamp01((tilt - 0.26) / 0.36), clamp01((roll + 0.36) / 0.72));
    f.q[4] = vigor;
    f.q[5] = ember;
    f.q[6] = pack(churn, scorch);
    f.q[7] = wave.kind > 0 ? wave.kind + Math.min(wave.t / wave.dur, 0.999) : 0;
    f.q[9] = ribbonSpin;
    f.q[10] = crestLift;
    f.q[11] = streak;
  });

  const react = (e: AuraEvent) => {
    switch (e.kind) {
      case 'arrive':
        // A geyser breach rises out of the depths and opens into the maelstrom.
        come = 0.05;
        comeTime = 0.55;
        speed = 2.6;
        surge = Math.max(surge, 0.72);
        ember = Math.max(ember, 0.75);
        crestLift = 0.85;
        fireWave(3, 0.95);
        break;
      case 'vote':
        // One crisp tidal pulse whips outward and wakes the ancestral spiral.
        speed = Math.max(speed, 2.3);
        surge = Math.max(surge, 0.45);
        ember = Math.max(ember, 0.78);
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
        // The current stalls into choppy grey deadwater; volcanic ember gutters out.
        seq = null;
        coil = 0;
        churn = 0.92;
        scorch = 0;
        mendRate = 0.82;
        speed = 0.1;
        ember = 0.04;
        surge *= 0.25;
        streak *= 0.35;
        crestLift = 0.1;
        break;
      case 'hurt':
        // Violent inward recoil, shattered breaker, boiling ash-crimson steam.
        seq = null;
        coil = 0;
        churn = 1.0;
        scorch = 1.0;
        mendRate = 0.58;
        speed = -3.2;
        ember = 0.02;
        surge = 0;
        streak = 0;
        crestLift = -0.35;
        vigor = e.left <= 0 ? 0.58 : e.left === 1 ? 0.74 : Math.min(vigor, 0.88);
        break;
      case 'win':
        // Sovereign high tide: roaring maelstrom, twin surging crests, full fire.
        vigor = 1;
        churn = 0;
        scorch = 0;
        streak = 1;
        surge = 1;
        ember = 1;
        crestLift = 1;
        seq = { t: 0, at: 0.26, lev: 3, breaks: 3, gap: 0.75, done: 0, win: true };
        speed = 2.8;
        break;
      case 'touch':
        // Immediate tactile splash ripple and spray glint.
        speed = Math.max(speed, 2.2);
        surge = Math.max(surge, 0.38);
        ember = Math.max(ember, 0.6);
        crestLift = Math.max(crestLift, 0.65);
        if (wave.kind === 0 || wave.kind === 1) fireWave(1, 0.72);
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
      flow += dt * speed;
      ribbonSpin += dt * (0.95 * speed + 0.35 * surge);

      // Score and win choreography: brief coiled drawback, then breaking surge(s).
      let coilTo = 0;
      if (seq) {
        seq.t += dt;
        if (seq.t < seq.at) {
          coilTo = 0.75 + 0.08 * seq.lev;
          ember = ease(ember, 0.92 + 0.08 * seq.lev, 12, dt);
        }
        if (seq.breaks > 0 && seq.t >= seq.at + seq.gap * seq.done) {
          seq.breaks--;
          seq.done++;
          const k = seq.win ? 6 : seq.lev >= 1 ? 5 : 4;
          fireWave(k, seq.win ? 1.15 : 0.95 + 0.08 * seq.lev);
          speed = Math.max(speed, 2.6 + 0.35 * seq.lev);
          surge = Math.min(1, Math.max(surge, 0.72 + 0.1 * seq.lev));
          ember = 1;
          crestLift = 1;
          streak = Math.min(1, Math.max(streak, 0.28 + 0.26 * seq.lev));
        }
        const last = seq.at + seq.gap * Math.max(0, seq.done - 1);
        if (seq.breaks === 0 && seq.t > last + 0.9) seq = null;
      }
      coil = ease(coil, coilTo, coilTo > coil ? 18 : 9, dt);

      if (wave.kind) {
        wave.t += dt;
        if (wave.t >= wave.dur) wave.kind = 0;
      }

      // Natural oceanic sway on tilt and roll; sags lower when hurt, opens wider on surge.
      const tiltTarget = (0.37 + 0.06 * vigor + 0.05 * surge + 0.03 * Math.sin(age * 0.42 + seed * 7)) * (1 - 0.14 * coil);
      const rollTarget = baseRoll + 0.08 * Math.sin(age * 0.33 + seed * 11) + 0.035 * Math.sin(age * 0.79 + seed * 5) + 0.05 * coil;
      tilt = ease(tilt, tiltTarget, 2.8, dt);
      roll = ease(roll, rollTarget, 2.8, dt);

      // Gentle decay of surge, streak, ember, crestLift back to rich living rest.
      const restEmber = (0.36 + 0.34 * streak) * vigor;
      const restLift = (0.4 + 0.32 * streak) * vigor;
      surge = ease(surge, 0.25 * streak, 1.35, dt);
      streak *= Math.exp(-dt / (streak > 0.7 ? 16 : 11));
      ember = ease(ember, restEmber, ember < restEmber ? 2.2 : 1.1, dt);
      crestLift = ease(crestLift, restLift, crestLift < restLift ? 2.6 : 1.5, dt);
      churn = Math.max(0, churn - dt * mendRate);
      scorch = Math.max(0, scorch - dt * (mendRate * 1.15));

      const needRoom = !!seq || wave.kind >= 3 || surge > 0.38 || streak > 0.35;
      room = ease(room, needRoom ? 1 : 0, needRoom ? 12 : 3.5, dt);
    },
    stop() {
      light.stop(0.4);
    },
  };
}
