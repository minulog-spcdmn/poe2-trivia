// The Lich aura (lib/auraKinds.ts): the Witch who tore out her soul and
// anchored it in a Crystalline Phylactery.
//
// Round the wearer curves a 3D gothic reliquary cradle of weathered dark bone
// ribs, lit in real time by the faceted 3D obsidian Phylactery orbiting on a
// tilted plane behind and in front of the token, trailed by smaller tumbling
// obsidian shards, a siphoning soul tether, and dark Unholy Might smoke.
//
// Rendered with a single auraShape (drawn as both `aura_lich` light and
// `shade_lich` true darkness, pixel-registered on the same quad), plus sparse
// crystal splinters and soul embers on score/hurt/win.
//
// Reactions to player moments:
// - arrive: the bone rib-cradle unfolds from closed behind the token as dark
//   smoke blooms and the Phylactery flashes into orbit.
// - vote: the Phylactery dips inward with a crisp spin impulse, the ribs
//   clench, and a curse ripple expands across the tilted orbital plane.
// - score: Rupture the Soul! A jagged 3D fracture shockwave and needle rays
//   burst from the Phylactery and token while crystal splinters fly; streaks
//   build Unholy Might charge, awakening up to two more orbiting shards and
//   intensifying the soulfire inside the crystals and along the bone ribs.
// - miss: Price of Power; the tether sputters, the crystal stumbles off-axis
//   and its soulfire dims toward ashen grey, and the ribs shudder inward.
// - hurt: Eternal Life cracked; violent recoil, glowing fractures across the
//   crystal and bone, and with each life lost the orbit sags lower and the
//   ribs close protectively around the fading soul.
// - win: Ascended Lich; all shards awaken at peak Unholy Might, ribs spread
//   wide, and a grand Rupture shockwave pulses with rising soul embers.
// - touch: the Phylactery snaps into a fast spin, the ribs flinch and bounce
//   back, and a bright arc of soulfire races along the tether.

import { budget, particle, type Box } from '../core';
import { rand } from '../effects';
import { Shape } from '../particles';
import { auraShape, type AuraContext, type AuraEvent, type Burning } from './common';

/** The token's rim width (px at 32 px across), matching Avatar.svelte. */
const RIM = 3;

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const ease = (x: number, to: number, rate: number, dt: number) => x + (to - x) * (1 - Math.exp(-dt * rate));
/** Packs two 0..1 values into one float (unpacked by li_pair in lich.glsl.ts). */
const pack = (a: number, b: number) => Math.round(clamp(a) * 1000) + Math.min(clamp(b), 0.999);

/** Damped harmonic spring for tactile physical motion (rib spread, wobble). */
type Spring = { x: number; v: number };
function pull(s: Spring, target: number, w: number, z: number, dt: number) {
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += (-w * w * (s.x - target) - 2 * z * w * s.v) * h;
    s.x += s.v * h;
  }
}

export function burn(ctx: AuraContext): Burning {
  const seed = Math.random();
  /** Entry fade (0..1) and duration (s). */
  let come = 0;
  let comeTime = 0.9;
  /** Orbital angle and self-spin of the Crystalline Phylactery (rad). */
  let orbit = 0.55 + seed * Math.PI * 2;
  let orbSpeed = 0.68;
  let spin = seed * Math.PI * 2;
  let spinSpeed = 1.15;
  /** Smoke flow clock (s). */
  let flow = seed * 30;
  /** Bone rib-cradle spread spring (0 shut, 1 rest, >1 flared). */
  const open: Spring = { x: 0.35, v: 0 };
  /** Crystal tilt wobble spring (-1..1). */
  const wobble: Spring = { x: 0, v: 0 };
  /** Unholy Might charge (0 rest, up to 1.4 on streak/win), slowly ebbing. */
  let charge = 0;
  /** Ashen desaturation (0..1) on miss/hurt. */
  let ash = 0;
  /** Fracture severity (0..1) and orbital sag (0..1) from lost lives. */
  let crackTarget = 0;
  let crack = 0;
  let sagTarget = 0;
  let sag = 0;
  /** Instant flare boost (0..2.5). */
  let flare = 0;
  /** Active Rupture the Soul wave: level (0 none, 1..4) and age (s). */
  let rupLev = 0;
  let rupAge = 0;
  /** Vote pulse progress (0..1; 0 inactive) and touch arc progress (1..0). */
  let voteP = 0;
  let touchP = 0;
  /** Quad expansion for wide Rupture bursts (0 rest, 1 expanded). */
  let room = 0;
  /** Win celebration ember stream timer (s remaining). */
  let winEmbers = 0;
  let emberAcc = 0;
  let box: Box | null = null;

  const unit = (w: number) => w / 2 + RIM * Math.sqrt(w / 32);

  /** Approximate screen-space offset of the Hero Phylactery for particle bursts. */
  const phScreen = (b: Box): [number, number] => {
    const U = unit(b.w);
    const big = clamp((U - 16) / 18);
    const fit = 0.81 + 0.19 * big;
    const rx = (1.42 + 0.1 * clamp(charge, 0, 1.2)) * (0.88 + 0.12 * open.x) * fit;
    const ry = (0.86 + 0.06 * sag) * (0.82 + 0.18 * big);
    const fx = Math.cos(orbit) * rx;
    const fy = Math.sin(orbit) * ry;
    const c = Math.cos(-0.22);
    const s = Math.sin(-0.22);
    return [b.x + (c * fx - s * fy) * U, b.y + (s * fx + c * fy + 0.08 * fit) * U];
  };

  /** Emits obsidian splinters and spectral soul embers from the Phylactery / token. */
  const burstParticles = (countBase: number, speedScale: number, soulShare: number, fromCrystal: boolean) => {
    const b = box;
    if (!b) return;
    const sc = Math.sqrt(b.w / 32);
    const n = Math.max(2, Math.round((countBase * budget(100)) / 100));
    const [px, py] = fromCrystal ? phScreen(b) : [b.x, b.y];
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const isSoul = Math.random() < soulShare;
      const spd = rand(36, 95) * sc * speedScale;
      particle({
        x: px + Math.cos(a) * rand(2, 8) * sc,
        y: py + Math.sin(a) * rand(2, 8) * sc,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - rand(10, 26) * sc,
        life: rand(0.45, 0.95),
        size: (isSoul ? rand(1.1, 1.9) : rand(1.2, 2.2)) * sc,
        sizeEnd: 0.35,
        color: isSoul ? [0.75, 2.2, 2.4] : [1.8, 0.45, 2.4],
        colorEnd: isSoul ? [0.2, 0.65, 1.1] : [0.45, 0.08, 0.85],
        gravity: isSoul ? -28 * sc : 75 * sc,
        drag: isSoul ? 2.4 : 1.7,
        shape: isSoul ? Shape.Ember : Shape.Shard,
        rot: rand(0, Math.PI * 2),
        spin: rand(-9, 9),
        fadeIn: 0.02,
        delay: rand(0, 0.08),
      });
    }
  };

  const busy = () =>
    rupLev > 0 || voteP > 0 || touchP > 0.02 || flare > 0.08 || ash > 0.05 || Math.abs(open.v) > 0.1 || Math.abs(wobble.v) > 0.1 || winEmbers > 0;

  const light = auraShape(ctx, (f, _age, b) => {
    const tok = unit(b.w);
    f.hw = ((2.25 + 1.1 * room) * tok + 6) / 0.72;
    f.hh = ((1.65 + 0.9 * room) * tok + 6) / 0.72;
    f.k = come;
    f.calm = !busy();
    f.q[0] = tok;
    f.q[1] = orbit;
    f.q[2] = spin;
    f.q[3] = flow;
    f.q[4] = clamp(open.x, 0.1, 1.55);
    f.q[5] = charge;
    f.q[6] = pack(ash, crack);
    f.q[7] = pack(sag, clamp(wobble.x * 0.5 + 0.5));
    f.q[9] = rupLev > 0 ? rupLev * 10 + Math.min(rupAge, 9.9) : 0;
    f.q[10] = pack(voteP, touchP);
    f.q[11] = flare;
  });

  const react = (e: AuraEvent) => {
    switch (e.kind) {
      case 'arrive':
        come = 0;
        comeTime = 0.55;
        open.x = 0.12;
        open.v = 3.2;
        spinSpeed = 6.5;
        orbSpeed = 2.6;
        flare = 1.4;
        ash = 0;
        crackTarget = 0;
        sagTarget = 0;
        break;
      case 'vote':
        voteP = 0.004;
        open.v -= 2.2;
        spinSpeed = Math.max(spinSpeed, 5.2);
        orbSpeed = Math.max(orbSpeed, 1.7);
        flare = Math.max(flare, 0.85);
        break;
      case 'score': {
        const lev = Math.min(Math.max(1, e.streak), 4);
        rupLev = lev;
        rupAge = 0;
        charge = clamp(Math.max(charge, 0.28 * lev + 0.12), 0, 1.35);
        ash = 0;
        open.v += 3.0 + 0.55 * lev;
        spinSpeed = Math.max(spinSpeed, 5.5 + 1.4 * lev);
        orbSpeed = Math.max(orbSpeed, 2.0 + 0.45 * lev);
        flare = Math.max(flare, 1.15 + 0.25 * lev);
        burstParticles(5 + 3 * lev, 1 + 0.14 * lev, 0.52, true);
        break;
      }
      case 'miss':
        ash = 0.92;
        charge *= 0.45;
        open.v -= 3.2;
        wobble.v += (Math.random() < 0.5 ? -1 : 1) * 7.5;
        orbSpeed = -0.75;
        spinSpeed = -2.2;
        flare = 0;
        break;
      case 'hurt':
        ash = 1.0;
        charge = 0;
        crackTarget = e.left <= 0 ? 1.0 : e.left === 1 ? 0.68 : Math.max(crackTarget, 0.36);
        sagTarget = e.left <= 0 ? 1.0 : e.left === 1 ? 0.62 : Math.max(sagTarget, 0.28);
        open.v -= 4.5;
        wobble.v += (Math.random() < 0.5 ? -1 : 1) * 11.0;
        orbSpeed = -1.8;
        spinSpeed = -4.2;
        flare = 0.55;
        burstParticles(7, 0.85, 0.2, true);
        break;
      case 'win':
        ash = 0;
        crackTarget = 0;
        sagTarget = 0;
        charge = 1.4;
        rupLev = 4;
        rupAge = 0;
        open.v += 4.6;
        spinSpeed = 9.0;
        orbSpeed = 2.8;
        flare = 2.0;
        winEmbers = 3.2;
        burstParticles(18, 1.35, 0.6, true);
        break;
      case 'touch':
        touchP = 1.0;
        open.v += 2.6;
        wobble.v += (Math.random() < 0.5 ? -1 : 1) * 4.5;
        spinSpeed = Math.max(spinSpeed, 7.2);
        orbSpeed = Math.max(orbSpeed, 2.1);
        flare = Math.max(flare, 0.9);
        break;
    }
  };

  return {
    react,
    step(dt, b) {
      box = b;
      come = Math.min(1, come + dt / comeTime);

      // Orbital and crystal spin speeds settle toward charge-driven rest pace.
      const baseOrb = (0.64 + 0.36 * clamp(charge)) * (1 - 0.35 * sag);
      const baseSpin = (1.1 + 0.9 * clamp(charge)) * (1 - 0.3 * sag);
      orbSpeed = ease(orbSpeed, baseOrb, 2.2, dt);
      spinSpeed = ease(spinSpeed, baseSpin, 2.6, dt);
      orbit += dt * orbSpeed;
      spin += dt * spinSpeed;
      flow += dt * (0.95 + 0.45 * clamp(charge)) * (1 - 0.55 * ash);

      // Physical springs for the rib cradle and crystal wobble.
      const openTarget = 1 + 0.22 * clamp(charge) - 0.22 * sag;
      pull(open, openTarget, 7.5, 0.52, dt);
      pull(wobble, 0, 11.0, 0.36, dt);

      // Charge ebbs slowly over ~18 s; flare, ash, vote pulse and touch arc decay cleanly.
      charge *= Math.exp(-dt / 18);
      if (charge < 0.004) charge = 0;
      flare *= Math.exp(-dt * 3.2);
      if (flare < 0.004) flare = 0;
      ash = Math.max(0, ash - dt * 0.65);
      crack = ease(crack, crackTarget, 3.0, dt);
      sag = ease(sag, sagTarget, 2.0, dt);

      if (rupLev > 0) {
        rupAge += dt;
        if (rupAge > 1.8) {
          rupLev = 0;
          rupAge = 0;
        }
      }
      if (voteP > 0) {
        voteP += dt / 0.72;
        if (voteP >= 1) voteP = 0;
      }
      if (touchP > 0) touchP = Math.max(0, touchP - dt / 0.52);

      // Expand quad smoothly during wide Rupture the Soul / Vote waves.
      room = ease(room, rupLev > 0 || voteP > 0 ? 1 : 0, 14, dt);

      // Sustained soul embers rising during a win celebration.
      if (winEmbers > 0) {
        winEmbers = Math.max(0, winEmbers - dt);
        emberAcc += dt * 7;
        while (emberAcc >= 1) {
          emberAcc -= 1;
          burstParticles(1, 0.75, 0.75, true);
        }
      }
    },
    stop() {
      light.stop(0.4);
    },
  };
}
