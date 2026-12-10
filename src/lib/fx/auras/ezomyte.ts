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
// - score: turns into a leap from where it stands, lunges boldly across the
//   token and carves Count Geonor's Lunar Assault (a crisp silver crescent of
//   moonlight), then lands and runs on; a streak sends it bounding rapidly
//   round the token once it lands and, from the third in a row, ignites a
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
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/**
 * A heading's angle round (yaw) cut where it faces straight away from the
 * viewer, -PI/2 .. 3PI/2: a turn between two such is never through facing
 * away, as ez_wolfPose turns into a leap.
 */
const frontYaw = (h: V3) => {
  const a = Math.atan2(h[2], h[0]) + Math.PI / 2;
  return a - Math.PI * 2 * Math.floor(a / (Math.PI * 2)) - Math.PI / 2;
};
/** An angle as a fraction of a turn, 0..1. */
const turns = (a: number) => (((a / (Math.PI * 2)) % 1) + 1) % 1;
const smooth = (u: number) => u * u * (3 - 2 * u);
/** When in a lunge (0..1) the wolf's place starts into the leap, and starts back out of it. */
const LUNGE_IN = 0.06;
const LUNGE_OUT = 0.68;
/** Where the wolf is all in the leap (its place wholly the leap's). */
const LUNGE_ALL = LUNGE_IN + 0.32;
/**
 * How much of the wolf's place is the leap's, over a lunge (u 0..1): eased in
 * and out, so it leaves and rejoins its prowl without a jump in place or
 * speed. It comes in a little after its heading does (ez_wolfPose), so the
 * wolf turns into the leap before it goes.
 */
const lungeWeight = (u: number) => smooth(clamp01((u - LUNGE_IN) / 0.32)) * (1 - smooth(clamp01((u - LUNGE_OUT) / (1 - LUNGE_OUT))));
type V3 = [number, number, number];
const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** A value that follows its target as a critically damped spring (closed form, steady at any dt): never a jump in place or speed when the target jumps. */
type Spring = { x: number; v: number };
const spring = (s: Spring, to: number, w: number, dt: number) => {
  const d = s.x - to;
  const e = Math.exp(-w * dt);
  const k = s.v + w * d;
  s.x = to + (d + k * dt) * e;
  s.v = (s.v - w * k * dt) * e;
};

// turn: how far the lunge carries the orbit angle (eased in over the lunge) so the
// wolf lands on its orbit where the leap ends.
// kick: the score's kick to the speed, to come as it lands; after: a miss's
// or hurt's recoil, to come as it lands; reach: how much of its wake lay
// behind it as it set off.
type Lunge = { t: number; dur: number; dir: number; lev: number; slashed: boolean; turn: number; kick: number; after: number | null; reach: number };
type WinSeq = { t: number; stage: number; t3: number };

export function burn(ctx: AuraContext): Burning {
  let come = 0;
  let comeTime = 0.9;

  // Continuous 3D orbit angle (each token starts at its own point on the loop,
  // avoiding pure rear start so it reads immediately on load).
  let orbit = rand(-0.6, 0.8) + (Math.random() < 0.5 ? 0 : Math.PI * 0.75);
  // The moments never set the speed itself: they set `surge`, which the speed
  // follows quickly (and which settles back to the prowl), so the wolf never
  // changes pace in a single frame.
  let orbitSpeed = 0.78;
  let surge = 0.78;
  // How long a moment's surge holds before it settles (so the speed reaches it).
  let surgeHold = 0;
  let gait = rand(0, 40);

  // Orbit radius (0..1 -> 1.05..1.85 tok) and vertical lift (0..1 -> -0.45..0.95 tok).
  // Default rest: rOrb ~ 1.44 (0.49), lift ~ 0.0 (0.32).
  const orbitR: Spring = { x: 0.49, v: 0 };
  let orbitRTo = 0.49;
  const lift: Spring = { x: 0.32, v: 0 };
  let liftTo = 0.32;

  // Head articulation: jaw (0..1) and pitch (0..1 -> -0.28..0.88 rad; 0.24 = level).
  // A moment holds a pose for a moment (jawHold, pitchHold) and the head
  // springs to it and back, rather than being set.
  const jaw: Spring = { x: 0.11, v: 0 };
  let jawTo = 0.11;
  const pitch: Spring = { x: 0.24, v: 0 };
  let pitchTo = 0.24;
  const jawHold = { to: 0, t: 0 };
  const pitchHold = { to: 0, t: 0 };
  const hold = (h: { to: number; t: number }, to: number, t = 0.24) => {
    h.to = to;
    h.t = t;
  };

  // Mood / power states.
  let frenzy = 0;
  let extraFrenzy = 0;
  let crimson = 0;
  let crimsonTo = 0;
  let vigor = 1;
  // torn follows tornTo quickly (tearing the tail's edge in a few frames, not one).
  let torn = 0;
  let tornTo = 0;
  let mendRate = 1.0;

  // Expanding moonlit howl ring (0 = none, 0..1 = expanding).
  let howlRing = 0;
  let howlTimer = 0;

  // Active lunge across the token (score / win); a score during one waits for it
  // to land (queued: its level), so a lunge never restarts in mid-air.
  let lunge: Lunge | null = null;
  let queued = -1;
  let queuedKick = 0;
  let lungeMix = 0;
  let leapPhase = 0;
  // How much of its mist wake lies behind it (0..1, as a part of its span
  // WAKE_SPAN): it thins away as the wolf leaps and grows back from where it
  // lands (wakeFrom, its orbit angle there).
  let wakeReach = 1;
  let wakeFrom: number | null = null;
  let leapDir = 0;
  let leapFrom = 0;
  let lungeTurn = 0;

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

  /** How far (rad) the wolf runs on its orbit before its wake is whole again (as ez_mistWake reads wakeReach). */
  const WAKE_SPAN = 4.5;
  const busy = () => !!lunge || !!winSeq || slash.t > 0 || howlRing > 0 || torn > 0.03 || Math.abs(orbitSpeed - 0.78) > 0.35;

  /** How fast the speed follows `surge` (1/s): a kick lands in about 70 ms, never in one frame. */
  const FOLLOW = 18;
  /** How much a landing weighs heading on the same way against landing nearest. */
  const LAND_TURN = 0.6;
  /** How much longer (s) a lunge takes for each radian the wolf turns into it, past the first. */
  const LUNGE_TURN_TIME = 0.3;
  /** A moment's kick to the speed, held until the speed has nearly reached it. */
  const kick = (to: number) => {
    surge = to;
    surgeHold = 0.15;
  };
  /** A miss's or hurt's kick back: at once, or as it lands from a leap (it can't recoil in mid-air). */
  const recoil = (to: number) => {
    if (lunge) {
      lunge.kick = 0;
      lunge.after = to;
    } else kick(to);
  };
  /** The prowl's own speed, which `surge` settles back to. */
  const prowlSpeed = () => (0.62 + 0.18 * vigor) * (1 + 0.55 * frenzy);

  /**
   * Where on its orbit (as an angle) a lunge toward `dir` lands: near the
   * leap's end (ez_leap in ezomyte.glsl.ts), heading on as the leap does.
   */
  const landing = (dir: number) => {
    const rOrb = mix(1.08, 1.88, orbitR.x);
    const lf = mix(-0.45, 0.95, lift.x);
    const ex = 1.52 * Math.cos(dir);
    const ey = 1.52 * Math.sin(dir) * 0.34 - 0.1;
    // Near the leap's end, and where the orbit runs on the way the leap does
    // (so it lands running, not turning round).
    const end = leapHeading(1, dir, 0, rOrb, lf);
    const far = (th: number) => {
      const z = rOrb * 0.88 * Math.sin(th);
      const o = orbitHeading(th, rOrb);
      const off = (rOrb * 1.12 * Math.cos(th) - ex) ** 2 + (-0.56 * z + 0.12 + lf - ey) ** 2 + (z - 0.34) ** 2;
      return off + LAND_TURN * (1 - (o[0] * end[0] + o[1] * end[1] + o[2] * end[2]));
    };
    const n = 72;
    let best = 0;
    for (let i = 1; i < n; i++) if (far((i / n) * Math.PI * 2) < far(best)) best = (i / n) * Math.PI * 2;
    const around = best;
    for (let i = -8; i <= 8; i++) {
      const th = around + (i * Math.PI * 2) / n / 8;
      if (far(th) < far(best)) best = th;
    }
    return best;
  };

  /** The orbit's tangent as ez_wolfPose turns the wolf along it. */
  const orbitHeading = (th: number, rOrb: number): V3 => {
    const rx = rOrb * 1.12;
    const rz = rOrb * 0.88;
    const raw = unit([-rx * Math.sin(th), -0.56 * rz * Math.cos(th), rz * Math.cos(th)]);
    return unit([raw[0], raw[1] * 0.68, raw[2] * 0.62]);
  };
  /** The leap's heading at phase t (ez_leap's tangent, as ez_wolfPose flattens it). */
  const leapHeading = (t: number, dir: number, from: number, rOrb: number, lf: number): V3 => {
    const cx = 0.05 * Math.cos(dir);
    const cy = 0.017 * Math.sin(dir) + 0.46;
    const zs = rOrb * 0.88 * Math.sin(from);
    const S = [rOrb * 1.12 * Math.cos(from), -0.56 * zs + 0.12 + lf, zs];
    const E = [1.52 * Math.cos(dir), 0.517 * Math.sin(dir) - 0.1, 0.34];
    const C = [cx, cy, 2.14];
    const T = [0, 1, 2].map((i) => 2 * (1 - t) * (C[i] - S[i]) + 2 * t * (E[i] - C[i]));
    return unit([T[0], 0.45 * T[1], 0.2 * T[2]]);
  };
  /**
   * A lunge across the token, from where the wolf is (ez_leap starts there).
   * The orbit angle keeps running under it and is carried (by `turn`, eased
   * in) to where the leap lands, so the wolf hands over to its prowl there
   * without a jump. tilt: the crescent's slant; it goes one of two mirrored ways.
   */
  const startLunge = (lev: number, base: number, tilt: number, kickTo: number) => {
    // It gathers for the leap: the speed settles to its prowl (any kick or
    // recoil let go), so its orbit never races off under the leap's start.
    surge = prowlSpeed();
    surgeHold = 0;
    const rOrb = mix(1.08, 1.88, orbitR.x);
    const lf = mix(-0.45, 0.95, lift.x);
    const from = orbit;
    const side = Math.cos(from);
    const ways = [tilt, Math.PI - tilt].map((dir) => {
      // How far the wolf turns into the leap where it stands (ez_wolfPose's
      // yaw), and a little longer over the leap for a big one, so it never
      // turns round in a flash.
      const o = orbitHeading(from, rOrb);
      const l = leapHeading(0, dir, from, rOrb, lf);
      const turnIn = Math.abs(frontYaw(l) - frontYaw(o));
      const dur = base + LUNGE_TURN_TIME * Math.max(0, turnIn - 1);
      // How far the orbit runs by itself over the lunge, from its speed now
      // (its kick comes as it lands).
      let s = surge;
      let v = orbitSpeed;
      let travel = 0;
      const h = 1 / 120;
      for (let t = 0; t < dur; t += h) {
        if (t >= surgeHold) s = ease(s, prowlSpeed(), 1.9, h);
        v = ease(v, s, FOLLOW, h);
        travel += v * h;
      }
      const land = landing(dir);
      const turn = wrapPi(land - (orbit + travel));
      const e = leapHeading(1, dir, from, rOrb, lf);
      const oe = orbitHeading(land, rOrb);
      const turnOut = Math.abs(wrapPi(Math.atan2(e[2], e[0]) - Math.atan2(oe[2], oe[0])));
      // (And the leap's own turn, from its start to its end.)
      const sweep = Math.abs(wrapPi(Math.atan2(e[2], e[0]) - Math.atan2(l[2], l[0])));
      return { dir, turn, dur, turning: turnIn + sweep + turnOut };
    });
    // From either side it crosses to the other; near the top or the bottom it
    // goes the way it turns least.
    const way = Math.abs(side) > 0.45 ? ways[Math.cos(ways[0].dir) * side < 0 ? 0 : 1] : ways[ways[0].turning <= ways[1].turning ? 0 : 1];
    lunge = { t: 0, dur: way.dur, dir: way.dir, lev, slashed: false, turn: way.turn, kick: kickTo, after: null, reach: wakeReach };
    wakeFrom = null;
    leapDir = way.dir;
    leapFrom = from;
    leapPhase = 0;
  };

  /**
   * How far (rad) the wolf's heading turns round (yaw) from its orbit's in a
   * lunge, weighed in a little ahead of its place (lungeWeight) and out with
   * it: into the leap the way set where it started, never round through
   * facing away (it starts heading toward the viewer, and its orbit's heading
   * where it left is fixed), the yaws followed from there so never round the
   * wrong way; and out of the leap on round to its orbit's heading (ahead, or
   * not far behind: it lands where its orbit heads near the way the leap does,
   * and only runs on fast once it has landed).
   */
  const leapTurn = (u: number) => leapTurnFull(u) * smooth(clamp01(u / 0.26)) * (1 - smooth(clamp01((u - LUNGE_OUT) / (1 - LUNGE_OUT))));
  const leapTurnFull = (u: number) => {
    const rOrb = mix(1.08, 1.88, orbitR.x);
    const th = orbit + lungeTurn;
    const yaw = (h: V3) => Math.atan2(h[2], h[0]);
    const oy = yaw(orbitHeading(th, rOrb));
    const ly = yaw(leapHeading(smooth(u), leapDir, leapFrom, rOrb, 0));
    if (u >= 0.5) return 1.2 - (((oy - ly + 1.2) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const l0 = leapHeading(0, leapDir, leapFrom, rOrb, 0);
    const o0 = orbitHeading(leapFrom, rOrb);
    const ran = wrapPi(th - leapFrom);
    return frontYaw(l0) - frontYaw(o0) + wrapPi(ly - yaw(l0)) - (wrapPi(oy - yaw(o0) - ran) + ran);
  };

  // One shape: drives both aura_ezomyte and shade_ezomyte from the exact same numbers.
  const light = auraShape(ctx, (f, _age, b) => {
    const R = b.w / 2;
    const tok = R + RIM * (b.w / 32) ** 0.5;
    f.hw = mix((2.55 * tok + 5) / 0.72, (3.25 * tok + 6) / 0.72, room);
    f.hh = mix((1.95 * tok + 5) / 0.72, (2.65 * tok + 6) / 0.72, room);
    f.k = come;
    f.calm = !busy();
    f.q[0] = R;
    f.q[1] = orbit + lungeTurn;
    f.q[2] = gait;
    f.q[3] = pack(jaw.x, pitch.x);
    // (The lunge's time in 2000ths, 0 out of one, and its turn, none out of
    // one: ez_lunge.)
    f.q[4] = lunge ? Math.max(1, Math.round(leapPhase * 2000)) + Math.min(0.999, clamp01((leapTurn(leapPhase) + 10) / 20)) : 0.5;
    f.q[5] = pack(orbitR.x, lift.x);
    f.q[6] = pack(frenzy, crimson);
    f.q[7] = pack(vigor, torn);
    f.q[9] = slash.t > 0 ? slash.idx * 64 + slash.lev * 8 + Math.min(slash.t, 7.9) : 0;
    // (Its wake's reach in 64ths, above: ez_mistWake.)
    // (come at most 252/256: at this size a float's steps are 1/256, and
    // 0.999 would round up to the next whole number.)
    f.q[10] = Math.round(clamp01(howlRing) * 1000) + 0.984375 * clamp01(come) + 1001 * Math.round(wakeReach * 63);
    f.q[11] = pack(turns(leapDir), turns(leapFrom));
  });

  const react = (e: AuraEvent) => {
    switch (e.kind) {
      case 'arrive':
        // Emerges out of freezing mist, sweeps round and lifts its head in a howl.
        come = 0.05;
        comeTime = 0.55;
        tornTo = 0;
        mendRate = 6;
        vigor = 1;
        kick(2.6);
        hold(jawHold, 0.72);
        hold(pitchHold, 0.76);
        howlTimer = 0.9;
        howlRing = 0.01;
        extraFrenzy = Math.max(extraFrenzy, 0.35);
        break;
      case 'vote':
        // Brisk stalking dart quarter-way round the token with flaring eyes.
        kick(Math.max(surge, 3.8));
        hold(jawHold, Math.max(jawHold.t > 0 ? jawHold.to : 0, 0.38));
        hold(pitchHold, 0.14);
        extraFrenzy = Math.max(extraFrenzy, 0.32);
        frostSparks(5, orbit, false);
        break;
      case 'score': {
        // Lunar Assault! Wolf lunges across the token and carves a crescent of
        // silver moonlight; streaks accelerate the hunt and ignite Blood Moon crimson.
        const streak = Math.max(1, e.streak);
        const lev = Math.min(streak - 1, 3);
        tornTo = 0;
        mendRate = 6;
        extraFrenzy = clamp01(Math.max(extraFrenzy, 0.38 + 0.22 * lev));
        if (streak >= 3) crimson = Math.max(crimson, 0.55 + 0.15 * Math.min(streak - 3, 3));
        // (Its kick to the speed comes as it lands, so it lands and runs on,
        // its orbit never racing round under the leap.)
        if (lunge) {
          queuedKick = Math.max(queued >= 0 ? queuedKick : 0, 2.8 + 1.15 * Math.min(streak, 4));
          queued = Math.max(queued, lev);
        } else startLunge(lev, 0.58 + 0.06 * lev, rand(-0.38, 0.38), 2.8 + 1.15 * Math.min(streak, 4));
        break;
      }
      case 'miss':
        // Recoils backward; freezing mist tears off it and light drains grey.
        // (A lunge in the air lands first, as it never stops dead, but carves
        // no crescent if it hasn't yet.)
        queued = -1;
        if (lunge) lunge.slashed = true;
        winSeq = null;
        tornTo = 0.85;
        mendRate = 0.95;
        recoil(-2.2);
        hold(jawHold, 0.02);
        hold(pitchHold, 0.08);
        extraFrenzy *= 0.35;
        crimson *= 0.4;
        break;
      case 'hurt':
        // Wounded wolf: staggers low behind the token, crimson stains the mist,
        // vigor drops with each life lost.
        queued = -1;
        if (lunge) lunge.slashed = true;
        winSeq = null;
        tornTo = 1.0;
        mendRate = 0.6;
        recoil(-3.0);
        hold(jawHold, 0.52);
        hold(pitchHold, 0.05);
        extraFrenzy = 0;
        crimson = 0.92;
        vigor = e.left <= 0 ? 0.48 : e.left === 1 ? 0.68 : Math.min(vigor, 0.84);
        break;
      case 'win':
        // The Greatwolf's triumph: rapid pack bounds, crossed Lunar Assault
        // crescents, then rises behind the crown for a majestic moonlit howl.
        vigor = 1;
        tornTo = 0;
        mendRate = 6;
        extraFrenzy = 1;
        crimson = Math.max(crimson, 0.55);
        kick(5.4);
        queued = -1;
        winSeq = { t: 0, stage: 0, t3: 0 };
        break;
      case 'touch':
        // Snaps its jaws with glinting fangs and gives a springy bound.
        kick(Math.max(surge, 3.1));
        hold(jawHold, 0.68);
        hold(pitchHold, 0.38);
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
      orbitRTo = mix(0.36, 0.49, vigor);
      liftTo = mix(0.22, 0.32, vigor);
      jawTo = 0.11 + 0.06 * frenzy;
      pitchTo = 0.24 + 0.04 * Math.sin(gait * 0.5);
      crimsonTo = 0;
      // A moment's held pose.
      if (jawHold.t > 0) {
        jawHold.t -= dt;
        jawTo = jawHold.to;
      }
      if (pitchHold.t > 0) {
        pitchHold.t -= dt;
        pitchTo = pitchHold.to;
      }

      // Active win choreography: two crossed Lunar Assaults, then majestic howl
      // behind the upper rim. Each step waits for the lunge before it to land.
      let steer = false;
      if (winSeq) {
        winSeq.t += dt;
        if (winSeq.stage === 0 && !lunge) {
          winSeq.stage = 1;
          startLunge(3, 0.58, -0.22, 5.4);
        } else if (winSeq.stage === 1 && winSeq.t >= 0.72 && !lunge) {
          winSeq.stage = 2;
          startLunge(3, 0.58, -0.22, 5.4);
        } else if (winSeq.stage === 2 && winSeq.t >= 1.45 && !lunge) {
          winSeq.stage = 3;
          winSeq.t3 = winSeq.t;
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
          // Run on round to -PI/2 (crowned directly behind the top) and stop
          // there: the speed is steered, the angle never set. (Not while a
          // score's leap is in the air: it lands where it was aimed, then
          // runs on round.)
          if (!lunge) {
            const ahead = (((-Math.PI / 2 - orbit) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            surge = 2.4 * (ahead > Math.PI * 2 - 0.4 ? ahead - Math.PI * 2 : ahead);
            steer = true;
          }
        }
        if (winSeq.stage === 3 && winSeq.t - winSeq.t3 > 2.15) winSeq = null;
      }

      // Active Lunar Assault lunge across the token.
      if (lunge) {
        lunge.t += dt;
        const u = clamp01(lunge.t / lunge.dur);
        // Quick predator lunge peaking across the chest, then easing back into
        // orbit: the mix in and out are smooth steps, so it leaves and rejoins
        // its prowl without a jump in place or speed.
        // (The shader eases the leap's own phase: ez_wolfPose.)
        leapPhase = u;
        // (Never quite 0 in a lunge, so the shader can tell.)
        lungeMix = Math.max(0.001, lungeWeight(u));
        // The orbit angle is carried to where the leap lands only while the
        // wolf is all in the leap, so the orbit never races under its start.
        lungeTurn = lunge.turn * smooth(clamp01((u - LUNGE_ALL) / (LUNGE_OUT - LUNGE_ALL)));
        // Its wake thins away behind it as it leaves its orbit, and grows back
        // from where it lands (wakeFrom), so it lies only where it ran.
        if (u < LUNGE_ALL) wakeReach = Math.min(wakeReach, lunge.reach * (1 - smooth(u / LUNGE_ALL)));
        else if (u < LUNGE_OUT) wakeReach = 0;
        else if (wakeFrom === null) wakeFrom = orbit + lungeTurn;
        jawTo = Math.max(jawTo, 0.72 * Math.sin(Math.PI * u));
        pitchTo = 0.16 + 0.14 * Math.sin(Math.PI * u);
        if (!lunge.slashed && u >= 0.24) {
          lunge.slashed = true;
          triggerSlash(lunge.lev, lunge.dir);
          frostSparks(8 + 4 * lunge.lev, lunge.dir, lunge.lev >= 2);
        }
        if (lunge.t >= lunge.dur) {
          // Landed on its orbit: the carried turn becomes part of the orbit angle.
          orbit += lunge.turn;
          // It runs on (the score's kick) or recoils (a miss or hurt in the air).
          if (lunge.after !== null) kick(lunge.after);
          else if (lunge.kick > 0) kick(Math.max(surge, lunge.kick));
          lungeTurn = 0;
          lungeMix = 0;
          lunge = null;
          if (queued >= 0) {
            const lev = queued;
            queued = -1;
            startLunge(lev, 0.58 + 0.06 * lev, rand(-0.38, 0.38), queuedKick);
            queuedKick = 0;
          }
        }
      }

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

      // Advance orbit and stride gait: the speed follows the surge, the surge
      // settles back to the prowl.
      if (surgeHold > 0) surgeHold -= dt;
      else if (!steer) surge = ease(surge, prowlSpeed(), 1.9, dt);
      orbitSpeed = ease(orbitSpeed, surge, FOLLOW, dt);
      orbit += dt * orbitSpeed;
      gait += dt * (1.25 + 0.85 * Math.abs(orbitSpeed) + 1.8 * lungeMix);
      // Its wake grows back behind it from where it landed.
      if (wakeFrom !== null) {
        wakeReach = clamp01(Math.abs(orbit + lungeTurn - wakeFrom) / WAKE_SPAN);
        if (wakeReach >= 1 && !lunge) wakeFrom = null;
      }

      // Articulation springs toward its targets.
      spring(orbitR, orbitRTo, 8.5, dt);
      spring(lift, liftTo, 8.5, dt);
      spring(jaw, jawTo, jawTo > jaw.x ? 30 : 13, dt);
      spring(pitch, pitchTo, pitchHold.t > 0 ? 22 : 13, dt);

      if (slash.t > 0) {
        slash.t += dt;
        if (slash.t > 1.45) slash.t = 0;
      }

      extraFrenzy *= Math.exp(-dt / 9);
      frenzy = ease(frenzy, extraFrenzy, 5, dt);
      crimson = ease(crimson, crimsonTo, crimsonTo > crimson ? 10 : 1.4, dt);
      tornTo = Math.max(0, tornTo - dt * mendRate);
      torn = ease(torn, tornTo, 18, dt);

      room = ease(room, lunge || slash.t > 0 || howlRing > 0 || !!winSeq ? 1 : 0, 12, dt);
    },
    stop() {
      light.stop(0.4);
    },
  };
}
