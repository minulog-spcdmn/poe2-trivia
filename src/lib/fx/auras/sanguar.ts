// The Sanguar aura (lib/auraKinds.ts): the ancient vampires of Path of Exile 2.
// Heavy, glossy, levitating streams of living liquid blood orbit the token on
// gently precessing 3D tilted planes, passing behind the silhouette and sweeping
// in front of its outer bevel (casting a real offset shadow onto the face),
// accompanied by detached 3D ruby blood beads, an eclipsed blood-moon corona
// (cold lunar silver-rose crescent + arterial crimson rim), and dual-phase
// advected obsidian-velvet mist.
//
// Drawn in one single shape (sanguar.glsl.ts: `aura_sanguar` light over
// `shade_sanguar` dark liquid volume and mist), registered to the pixel, with
// zero DOM layers and zero per-frame allocations.
//
// Moments:
// - arrive: dark mist bursts and condenses as the blood-moon ignites and the
//   liquid streams whip outward into orbit.
// - vote: a sleek horizontal blood-whip lashes off one flank with a lunar
//   silver leading edge while the orbits tighten and pulse.
// - score: Blood Feast. Arterial siphon threads rush inward to feed the
//   wearer during a dark eclipse beat, then burst outward in a sweeping
//   crimson-and-silver crescent slash, spraying 3D ruby droplets and swelling
//   the orbiting blood. Streak >= 2 awakens a 3rd high-inclination blood
//   crown; streak >= 3 adds a staggered counter-sweep.
// - miss: starved and coagulated; flow stalls, specular luster drains toward
//   cold ash-rust, and holes tear open in the mist before recovering.
// - hurt: shattered vessel; violent outward splatter and recoil, mist torn
//   away, and thinner blood ribbons with each life lost.
// - win: Ascendant Sovereign; full 3-ribbon blood crown, blazing blood-moon
//   eclipse, and three staggered crescent sweeps.
// - touch: predatory flinch; a crisp liquid ripple and silver specular shimmer
//   races around the orbiting streams.

import { auraShape, type AuraContext, type AuraEvent, type Burning } from './common';

/** Token rim thickness (px at 32 px across), matching Avatar.svelte. */
const RIM = 3;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (x: number, to: number, rate: number, dt: number) => x + (to - x) * (1 - Math.exp(-dt * rate));
/** Pack two 0..1 numbers into one float (unpacked by sg_pair in GLSL). */
const pack = (a: number, b: number) => Math.round(clamp01(a) * 1000) + Math.min(clamp01(b), 0.999);

/** Smooth wandering 0..1 scalar for slow, non-repeating 3D orbital precession. */
class Drift {
  x: number;
  private y: number;
  private to: number;
  private next = 1 + Math.random() * 3;
  constructor(init = Math.random()) {
    this.x = this.y = this.to = init;
  }
  step(dt: number) {
    this.next -= dt;
    if (this.next <= 0) {
      this.to = 0.12 + 0.76 * Math.random();
      this.next = 2.4 + Math.random() * 3.6;
    }
    const k = 1 - Math.exp(-dt * 0.85);
    this.y += (this.to - this.y) * k;
    this.x += (this.y - this.x) * k;
  }
}

/** A score/win Blood Feast sequence: siphon -> eclipse beat -> crescent sweep(s). */
type Feast = { t: number; at: number; hold: number; lev: number; amp: number; slashes: number; gap: number; done: number };

export function burn(ctx: AuraContext): Burning {
  let come = 0;
  let comeTime = 1.0;

  let flow = Math.random() * 40;
  let speed = 1;
  let feastFlow = Math.random() * 100;
  let feastSpeed = 1.2;

  // Heartbeat cadence (~2.2s double-beat lub-dub) plus reactive arterial pulse.
  let heartClock = Math.random() * 2.2;
  let pulseBoost = 0;
  let pulsePhase = 0;

  // Liquid richness, streak crown, remaining vitality, coagulation, eclipse beat.
  let swell = 0.32;
  let extra = 0;
  let crown = 0;
  let vigor = 1;
  let torn = 0;
  let mend = 0.9;
  let beat = 0;
  let scatter = 0;
  let siphon = 0;
  let eclipse = 0.35;
  let room = 0;

  const roll0 = new Drift(0.35);
  const roll1 = new Drift(0.55);

  const lash = { kind: 0, t: 0, dur: 0.55 };
  const slash = { idx: 0, lev: 0, t: 0 };
  let feast: Feast | null = null;

  const triggerLash = (kind: number, dur = 0.55) => {
    lash.kind = kind;
    lash.t = 0;
    lash.dur = dur;
  };

  const triggerSlash = (lev: number) => {
    slash.idx = Math.floor(Math.random() * 64);
    slash.lev = lev;
    slash.t = 0.001;
  };

  const busy = () =>
    !!feast ||
    slash.t > 0 ||
    lash.kind > 0 ||
    siphon > 0.02 ||
    scatter > 0.03 ||
    torn > 0.03 ||
    Math.abs(speed - 1) > 0.2;

  const light = auraShape(ctx, (f, _age, b) => {
    const R = b.w / 2;
    const tok = R + RIM * (b.w / 32) ** 0.5;
    // Quad sized tightly at rest for cheap fillrate in 12-player lobbies,
    // expanding smoothly during feast/slash/lash moments.
    f.hw = mix((2.55 * tok + 4) / 0.72, tok * 4.4, room);
    f.hh = mix((1.85 * tok + 4) / 0.72, tok * 3.3, room);
    f.k = come;
    f.calm = !busy();
    f.q[0] = R;
    f.q[1] = flow;
    f.q[2] = pack(pulsePhase, swell);
    f.q[3] = pack(roll0.x, roll1.x);
    f.q[4] = pack(siphon, vigor);
    f.q[5] = pack(torn, beat);
    f.q[6] = pack(crown, scatter);
    f.q[7] = lash.kind > 0 ? lash.kind + Math.min(lash.t / lash.dur, 0.999) : 0;
    f.q[9] = eclipse;
    f.q[10] = feastFlow;
    f.q[11] = slash.t > 0 ? slash.idx * 64 + slash.lev * 8 + Math.min(slash.t, 7.9) : 0;
  });

  const react = (e: AuraEvent) => {
    switch (e.kind) {
      case 'arrive':
        come = 0;
        comeTime = 0.55;
        extra = Math.max(extra, 0.4);
        pulseBoost = 0.9;
        speed = 2.4;
        eclipse = 1.0;
        triggerLash(1, 0.65);
        break;
      case 'vote':
        triggerLash(Math.random() < 0.5 ? 3 : 4, 0.5);
        speed = Math.max(speed, 2.3);
        pulseBoost = Math.max(pulseBoost, 0.85);
        eclipse = Math.max(eclipse, 0.78);
        break;
      case 'score': {
        const lev = Math.min(Math.max(1, e.streak) - 1, 3);
        feast = {
          t: 0,
          at: 0.26 + 0.04 * lev,
          hold: 0.42 + 0.12 * lev,
          lev,
          amp: 1.05 + 0.14 * lev,
          slashes: 1,
          gap: 0,
          done: 0,
        };
        feastSpeed = 3.8;
        torn = 0;
        speed = Math.max(speed, 1.7);
        break;
      }
      case 'miss':
        feast = null;
        torn = 0.88;
        mend = 0.85;
        speed = 0.12;
        extra *= 0.35;
        siphon = 0;
        eclipse = 0.1;
        break;
      case 'hurt':
        feast = null;
        torn = 1.0;
        mend = 0.52;
        speed = -2.2;
        extra = 0;
        scatter = Math.max(scatter, 0.95);
        siphon = 0;
        eclipse = 0.15;
        vigor = e.left <= 0 ? 0.56 : e.left === 1 ? 0.72 : Math.min(vigor, 0.88);
        break;
      case 'win':
        vigor = 1;
        torn = 0;
        feast = { t: 0, at: 0.32, hold: 1.25, lev: 3, amp: 1.45, slashes: 3, gap: 0.72, done: 0 };
        feastSpeed = 4.6;
        extra = 1;
        break;
      case 'touch':
        if (!lash.kind) triggerLash(2, 0.52);
        speed = Math.max(speed, 2.8);
        pulseBoost = 1.0;
        eclipse = Math.max(eclipse, 0.82);
        scatter = Math.max(scatter, 0.52);
        break;
    }
  };

  return {
    react,
    step(dt) {
      come = Math.min(1, come + dt / comeTime);
      speed = ease(speed, 1 + 0.45 * extra, 1.9, dt);
      flow += dt * speed;
      feastSpeed = ease(feastSpeed, 1.2, 2.4, dt);
      feastFlow += dt * feastSpeed;

      roll0.step(dt);
      roll1.step(dt);

      // Organic vampiric double-beat heartbeat (~2.2s cycle: lub-dub).
      heartClock = (heartClock + dt) % 2.2;
      const lub = Math.exp(-(((heartClock - 0.18) / 0.08) ** 2));
      const dub = 0.68 * Math.exp(-(((heartClock - 0.42) / 0.11) ** 2));
      pulseBoost = Math.max(0, pulseBoost - dt * 1.8);
      const hb = Math.min(1, lub + dub + pulseBoost);
      pulsePhase = (pulsePhase + dt * (0.42 + 0.55 * hb + 0.35 * extra)) % 1;

      // Score/win Blood Feast state machine.
      let eclipseTo = 0.35 + 0.42 * extra;
      let siphonTo = 0;
      if (feast) {
        feast.t += dt;
        const last = feast.at + feast.gap * (feast.slashes + feast.done - 1);
        if (feast.t < feast.at - 0.05) {
          // Phase 1: inward blood siphon & tense eclipse buildup.
          siphonTo = 1.0;
          eclipseTo = 0.72 * feast.amp;
        } else if (feast.t < feast.at) {
          // Dark contraction beat right before the crescent feast.
          siphonTo = 0.5;
          eclipseTo = 0.28 * feast.amp;
          beat = 1.0;
        } else if (feast.t < last + feast.hold) {
          eclipseTo = feast.amp;
        }
        if (feast.slashes > 0 && feast.t >= feast.at + feast.gap * feast.done) {
          feast.slashes--;
          feast.done++;
          triggerSlash(feast.lev);
          extra = Math.min(1, extra + 0.35 + 0.18 * feast.lev);
          scatter = Math.min(1, scatter + 0.72 + 0.12 * feast.lev);
          pulseBoost = 1.0;
          speed = Math.max(speed, 2.8);
        }
        if (feast.slashes === 0 && feast.t > last + feast.hold + 0.45) feast = null;
      }

      siphon = ease(siphon, siphonTo, siphonTo > siphon ? 14 : 6, dt);
      eclipse = ease(eclipse, eclipseTo * (1 - 0.55 * torn), eclipseTo > eclipse ? 12 : 4.5, dt);
      beat = Math.max(0, beat - dt * 8.5);
      scatter = ease(scatter, 0, 1.5, dt);

      if (slash.t > 0) {
        slash.t += dt;
        if (slash.t > 1.55) slash.t = 0;
      }
      if (lash.kind) {
        lash.t += dt;
        if (lash.t >= lash.dur) lash.kind = 0;
      }

      // Streak richness & 3rd blood crown ebb over ~12 seconds (longer on win).
      extra *= Math.exp(-dt / (vigor >= 1 && extra > 0.75 ? 16 : 11));
      const crownTo = extra > 0.48 ? clamp01((extra - 0.48) / 0.35) : 0;
      crown = ease(crown, crownTo, crownTo > crown ? 5 : 1.8, dt);
      swell = ease(swell, clamp01(0.32 + 0.62 * extra + 0.14 * hb - 0.22 * torn), 4.5, dt);
      torn = Math.max(0, torn - dt * mend);
      room = ease(room, feast || slash.t > 0 || lash.kind >= 3 || siphon > 0.04 || scatter > 0.08 ? 1 : 0, 12, dt);
    },
    stop() {
      light.stop(0.4);
    },
  };
}
