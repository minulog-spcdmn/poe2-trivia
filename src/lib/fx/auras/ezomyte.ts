// The Ezomyte aura: the Spirit Wolf of Ezomyr and Count Geonor's freezing
// Ogham mist. Drawn in one shape (light in ezomyte.glsl.ts's aura_ezomyte,
// dark volumetric form and mist in shade_ezomyte), plus brief frost-silver
// sparks on Lunar Assault impacts.
//
// At rest: the sculpted 3D spirit wolf prowls continuously in a tilted 3D
// orbit round the wearer, its mane and shoulders dissolving smoothly into a
// curved wake of Ogham winter mist and silver fur-wisps. On the far side it
// crests behind the token's rim; on the near side it glides low across the
// lower rim so the avatar's letter stays clear.
//
// What it does when something happens to its player:
// - arrive: emerges from a burst of freezing mist, leaps round and lifts its
//   head in a moonlit howl.
// - vote: snaps forward in a brisk stalking dart, eyes flaring.
// - score: lunges boldly across the token and carves Count Geonor's Lunar
//   Assault (a crisp silver crescent of moonlight); a streak sends it
//   bounding rapidly round the token and, from the third in a row, ignites a
//   Blood Moon crimson rim inside the crescent and eyes.
// - miss: recoils backward as freezing mist tears off it and drains grey.
// - hurt: staggers low behind the token, crimson staining the mist, and loses
//   vigor with each life lost.
// - win: bounds twice round the token with crossed Lunar Assault crescents,
//   then rises behind the crown with jaws wide in a triumphant howl.
// - touch: whips its head, snaps its jaws with glinting fangs and bounds.

import { budget, particle, type Box } from '../core';
import { rand } from '../effects';
import { Shape } from '../particles';
import { auraShape, type AuraContext, type AuraEvent, type Burning } from './common';

/** How far the token's own rim reaches past its face (Avatar.svelte), px at 32 px. */
const RIM = 3;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (x: number, to: number, rate: number, dt: number) => x + (to - x) * (1 - Math.exp(-dt * rate));
/** Pack two 0..1 numbers into one float (unpacked by ez_pair in ezomyte.glsl.ts). */
const pack = (a: number, b: number) => Math.round(clamp01(a) * 1000) + Math.min(clamp01(b), 0.999);

type Lunge = { t: number; dur: number; dir: number; lev: number; slashed: boolean };
type WinSeq = { t: number; stage: number };

export function burn(ctx: AuraContext): Burning {
  let come = 0;
  let comeTime = 0.9;

  // Continuous 3D orbit angle (each token starts at its own point on the loop,
  // avoiding pure rear start so it reads immediately on load).
  let orbit = rand(-0.6, 0.8) + (Math.random() < 0.5 ? 0 : Math.PI * 0.75);
  let orbitSpeed = 0.78;
  let gait = rand(0, 40);

  // Orbit radius (0..1 -> 1.05..1.85 tok) and vertical lift (0..1 -> -0.45..0.95 tok).
  // Default rest: rOrb ~ 1.44 (0.49), lift ~ 0.0 (0.32).
  let orbitR = 0.49;
  let orbitRTo = 0.49;
  let lift = 0.32;
  let liftTo = 0.32;

  // Head articulation: jaw (0..1) and pitch (0..1 -> -0.28..0.88 rad; 0.24 = level).
  let jaw = 0.11;
  let jawTo = 0.11;
  let pitch = 0.24;
  let pitchTo = 0.24;

  // Mood / power states.
  let frenzy = 0;
  let extraFrenzy = 0;
  let crimson = 0;
  let crimsonTo = 0;
  let vigor = 1;
  let torn = 0;
  let mendRate = 1.0;

  // Expanding moonlit howl ring (0 = none, 0..1 = expanding).
  let howlRing = 0;
  let howlTimer = 0;

  // Active lunge across the token (score / win).
  let lunge: Lunge | null = null;
  let lungeMix = 0;
  let leapPhase = 0;
  let leapDir = 0;

  // Active Lunar Assault crescent slash.
  const slash = { idx: 0, lev: 0, t: 0 };
  let winSeq: WinSeq | null = null;

  // Quad room: 0 at rest, 1 expanded during Lunar Assault / howl.
  let room = 0;
  let box: Box | null = null;

  const triggerSlash = (lev: number, dir: number) => {
    // Place the Lunar Assault crescent centered right along the wolf's lunge exit side.
    const slot = Math.floor((((dir / (Math.PI * 2)) % 1) + 1) % 1 * 31);
    const sideBit = dir >= 0 && dir < Math.PI ? 0 : 32;
    slash.idx = (slot + sideBit) & 63;
    slash.lev = Math.min(3, Math.max(0, lev));
    slash.t = 0.001;
  };

  /** Crisp silver-frost motes thrown along the Lunar Assault arc. */
  const frostSparks = (n: number, dir: number, red: boolean) => {
    const b = box;
    if (!b) return;
    const R = b.w / 2;
    const tok = R + RIM * Math.sqrt(b.w / 32);
    const sc = Math.sqrt(b.w / 32);
    const count = Math.round((n * budget(100)) / 100);
    for (let i = 0; i < count; i++) {
      const a = dir + rand(-1.05, 1.05);
      const rad = tok * rand(0.9, 1.45);
      const sp = rand(38, 95) * sc;
      const isRed = red && Math.random() < 0.3;
      particle({
        x: b.x + Math.cos(a) * rad,
        y: b.y + Math.sin(a) * rad * 0.72,
        vx: Math.cos(a + rand(-0.4, 0.4)) * sp,
        vy: Math.sin(a + rand(-0.4, 0.4)) * sp * 0.75 - rand(8, 28) * sc,
        life: rand(0.45, 0.85),
        size: rand(0.9, 1.7) * sc,
        sizeEnd: 0.35,
        color: isRed ? [2.1, 0.25, 0.28] : [1.45, 1.85, 2.35],
        colorEnd: isRed ? [0.65, 0.06, 0.09] : [0.35, 0.58, 0.95],
        drag: 2.2,
        shape: Shape.Shard,
        rot: a,
        spin: rand(-6, 6),
        fadeIn: 0.03,
        delay: rand(0, 0.08),
      });
    }
  };

  const busy = () => !!lunge || !!winSeq || slash.t > 0 || howlRing > 0 || torn > 0.03 || Math.abs(orbitSpeed - 0.78) > 0.35;

  // One shape: drives both aura_ezomyte and shade_ezomyte from the exact same numbers.
  const light = auraShape(ctx, (f, _age, b) => {
    const R = b.w / 2;
    const tok = R + RIM * (b.w / 32) ** 0.5;
    f.hw = mix((2.55 * tok + 5) / 0.72, (3.25 * tok + 6) / 0.72, room);
    f.hh = mix((1.95 * tok + 5) / 0.72, (2.65 * tok + 6) / 0.72, room);
    f.k = come;
    f.calm = !busy();
    f.q[0] = R;
    f.q[1] = orbit;
    f.q[2] = gait;
    f.q[3] = pack(jaw, pitch);
    f.q[4] = pack(lungeMix, leapPhase);
    f.q[5] = pack(orbitR, lift);
    f.q[6] = pack(frenzy, crimson);
    f.q[7] = pack(vigor, torn);
    f.q[9] = slash.t > 0 ? slash.idx * 64 + slash.lev * 8 + Math.min(slash.t, 7.9) : 0;
    f.q[10] = pack(howlRing, come);
    f.q[11] = leapDir;
  });

  const react = (e: AuraEvent) => {
    switch (e.kind) {
      case 'arrive':
        // Emerges out of freezing mist, sweeps round and lifts its head in a howl.
        come = 0.05;
        comeTime = 0.55;
        torn = 0;
        vigor = 1;
        orbitSpeed = 2.6;
        jaw = 0.72;
        pitch = 0.76;
        howlTimer = 0.9;
        howlRing = 0.01;
        extraFrenzy = Math.max(extraFrenzy, 0.35);
        break;
      case 'vote':
        // Brisk stalking dart quarter-way round the token with flaring eyes.
        orbitSpeed = Math.max(orbitSpeed, 3.8);
        jaw = Math.max(jaw, 0.38);
        pitch = 0.14;
        extraFrenzy = Math.max(extraFrenzy, 0.32);
        frostSparks(5, orbit, false);
        break;
      case 'score': {
        // Lunar Assault! Wolf lunges across the token and carves a crescent of
        // silver moonlight; streaks accelerate the hunt and ignite Blood Moon crimson.
        const streak = Math.max(1, e.streak);
        const lev = Math.min(streak - 1, 3);
        const dir = rand(-0.38, 0.38) + (Math.random() < 0.5 ? 0 : Math.PI);
        lunge = { t: 0, dur: 0.58 + 0.06 * lev, dir, lev, slashed: false };
        leapDir = dir;
        torn = 0;
        extraFrenzy = clamp01(Math.max(extraFrenzy, 0.38 + 0.22 * lev));
        orbitSpeed = Math.max(orbitSpeed, 2.8 + 1.15 * Math.min(streak, 4));
        if (streak >= 3) crimson = Math.max(crimson, 0.55 + 0.15 * Math.min(streak - 3, 3));
        break;
      }
      case 'miss':
        // Recoils backward; freezing mist tears off it and light drains grey.
        lunge = null;
        winSeq = null;
        torn = 0.85;
        mendRate = 0.95;
        orbitSpeed = -2.2;
        jaw = 0.02;
        pitch = 0.08;
        extraFrenzy *= 0.35;
        crimson *= 0.4;
        break;
      case 'hurt':
        // Wounded wolf: staggers low behind the token, crimson stains the mist,
        // vigor drops with each life lost.
        lunge = null;
        winSeq = null;
        torn = 1.0;
        mendRate = 0.6;
        orbitSpeed = -3.0;
        jaw = 0.52;
        pitch = 0.05;
        extraFrenzy = 0;
        crimson = 0.92;
        vigor = e.left <= 0 ? 0.48 : e.left === 1 ? 0.68 : Math.min(vigor, 0.84);
        break;
      case 'win':
        // The Greatwolf's triumph: rapid pack bounds, crossed Lunar Assault
        // crescents, then rises behind the crown for a majestic moonlit howl.
        vigor = 1;
        torn = 0;
        extraFrenzy = 1;
        crimson = Math.max(crimson, 0.55);
        orbitSpeed = 5.4;
        winSeq = { t: 0, stage: 0 };
        break;
      case 'touch':
        // Snaps its jaws with glinting fangs and gives a springy bound.
        orbitSpeed = Math.max(orbitSpeed, 3.1);
        jaw = 0.68;
        pitch = 0.38;
        extraFrenzy = Math.max(extraFrenzy, 0.3);
        frostSparks(4, orbit, crimson > 0.3);
        break;
    }
  };

  return {
    react,
    step(dt, b) {
      box = b;
      come = Math.min(1, come + dt / comeTime);

      // Base rest targets (adapted to vigor).
      const baseSpeed = 0.62 + 0.18 * vigor;
      orbitRTo = mix(0.36, 0.49, vigor);
      liftTo = mix(0.22, 0.32, vigor);
      jawTo = 0.11 + 0.06 * frenzy;
      pitchTo = 0.24 + 0.04 * Math.sin(gait * 0.5);
      crimsonTo = 0;

      // Active win choreography: two crossed Lunar Assaults, then majestic howl
      // behind the upper rim.
      if (winSeq) {
        winSeq.t += dt;
        if (winSeq.stage === 0) {
          winSeq.stage = 1;
          lunge = { t: 0, dur: 0.58, dir: -0.22, lev: 3, slashed: false };
          leapDir = -0.22;
        } else if (winSeq.stage === 1 && winSeq.t >= 0.72) {
          winSeq.stage = 2;
          lunge = { t: 0, dur: 0.58, dir: Math.PI + 0.22, lev: 3, slashed: false };
          leapDir = Math.PI + 0.22;
        } else if (winSeq.stage === 2 && winSeq.t >= 1.45) {
          winSeq.stage = 3;
          // Rise behind the upper rim and throw head back in a howl.
          howlTimer = 1.8;
          howlRing = 0.01;
        }
        if (winSeq.stage === 3) {
          liftTo = 0.78;
          orbitRTo = 0.32;
          jawTo = 0.88;
          pitchTo = 0.86;
          crimsonTo = 0.45;
          // Steer orbit smoothly toward -PI/2 (crowned directly behind the top).
          const diff = Math.atan2(Math.sin(-Math.PI / 2 - orbit), Math.cos(-Math.PI / 2 - orbit));
          orbit += diff * (1 - Math.exp(-dt * 4.5));
          orbitSpeed = ease(orbitSpeed, 0, 5, dt);
        }
        if (winSeq.t > 3.6) winSeq = null;
      }

      // Active Lunar Assault lunge across the token.
      let lungeTarget = 0;
      if (lunge) {
        lunge.t += dt;
        const u = clamp01(lunge.t / lunge.dur);
        // Quick predator lunge peaking across the chest, then easing back into orbit.
        leapPhase = u * u * (3 - 2 * u);
        lungeTarget = Math.sin(Math.PI * u);
        jawTo = Math.max(jawTo, 0.72 * Math.sin(Math.PI * u));
        pitchTo = 0.16 + 0.14 * Math.sin(Math.PI * u);
        if (!lunge.slashed && u >= 0.24) {
          lunge.slashed = true;
          triggerSlash(lunge.lev, lunge.dir);
          frostSparks(8 + 4 * lunge.lev, lunge.dir, lunge.lev >= 2);
        }
        if (lunge.t >= lunge.dur) {
          // Hand off seamlessly to the orbit side the lunge exited toward.
          orbit = lunge.dir;
          lunge = null;
        }
      }
      lungeMix = ease(lungeMix, lungeTarget, lunge ? 18 : 8, dt);

      // Howl sequence (arrive / win).
      if (howlTimer > 0) {
        howlTimer = Math.max(0, howlTimer - dt);
        jawTo = Math.max(jawTo, 0.78);
        pitchTo = Math.max(pitchTo, 0.8);
      }
      if (howlRing > 0) {
        howlRing += dt * 1.15;
        if (howlRing >= 1) howlRing = 0;
      }

      // Advance orbit and stride gait.
      if (!winSeq || winSeq.stage < 3) {
        orbitSpeed = ease(orbitSpeed, baseSpeed * (1 + 0.55 * frenzy), 1.9, dt);
        orbit += dt * orbitSpeed;
      }
      gait += dt * (1.25 + 0.85 * Math.abs(orbitSpeed) + 1.8 * lungeMix);

      // Smoothly ease articulation and atmospheric channels.
      orbitR = ease(orbitR, orbitRTo, 4, dt);
      lift = ease(lift, liftTo, 4, dt);
      jaw = ease(jaw, jawTo, jawTo > jaw ? 14 : 6, dt);
      pitch = ease(pitch, pitchTo, 6, dt);

      if (slash.t > 0) {
        slash.t += dt;
        if (slash.t > 1.45) slash.t = 0;
      }

      extraFrenzy *= Math.exp(-dt / 9);
      frenzy = ease(frenzy, extraFrenzy, 5, dt);
      crimson = ease(crimson, crimsonTo, crimsonTo > crimson ? 10 : 1.4, dt);
      torn = Math.max(0, torn - dt * mendRate);

      room = ease(room, lunge || slash.t > 0 || howlRing > 0 || !!winSeq ? 1 : 0, 12, dt);
    },
    stop() {
      light.stop(0.4);
    },
  };
}
