// The maraketh aura: the Vastiri desert's sandstorm and the Ardura Caravan's
// crimson-and-gold silk pennants, anchored to the wearer by a sculpted bronze
// crescent clasp on the lower-windward rim. One unified 3D scene drawn by the
// shader across both the light canvas and the shade canvas (maraketh.glsl.ts),
// from one shape:
//
// - Its shade (lib/fx/shade.ts, under the light): dense wind-carved billows
//   of dark burnt-umber and ochre sand swirling round the token and curling
//   over its lower rim; the two folded crimson-and-gold silk pennants with
//   deep velvet shadow troughs; the hammered dark-bronze crescent clasp; and
//   soft cast shadows thrown onto the token's rim and lower face where the
//   front pennant and clasp hover in front of it. The letter reads clean.
// - Its light (the effects' canvas, added over the page): scorching Vastiri
//   sunlight blazing along the sandstorm's sun-facing crests, wind-streaked
//   quartz sand grains glinting in 3D, backlit saffron-vermilion translucency
//   through the silk folds, anisotropic burnished-gold specular flashes down
//   the woven hems and bronze bevels, and the Horn of the Vastiri's golden
//   sonic waves and solar shafts parting the storm.
//
// What it does when something happens to its player:
// - arrive: a desert haboob sweeps in and unfurls both pennants from the
//   bronze clasp into the gale.
// - vote: a sharp golden wind-lash cuts past one side of the token and snaps
//   a metallic gold ripple down both pennants.
// - score: the Horn of the Vastiri sounds. A brief gathering hush draws the
//   storm tight, then a 3D tilted golden sonic shockwave parts the sandstorm
//   wide open as Vastiri sun-shafts break out behind the token and the
//   pennants ignite in the blast. Each right answer in a row adds nested
//   sonic waves, taller sun-shafts and longer solar charge in the storm.
// - miss: becalmed in parched haze. The wind dies, the pennants droop low,
//   and the gold dulls toward dusty terracotta before the gale picks up again.
// - hurt: sand-scour recoil. The flow snaps backward, ragged tears open in
//   the storm, and with each life lost the storm draws in tighter.
// - win: the grand Horn of the Vastiri: three staggered golden sonic waves,
//   full radiant sun-shafts, and proud roaring banners charged with gold.
// - touch: a brisk snap of wind whips a gold specular wave down the silk and
//   kicks up glinting sand grains.
//
// Its cost: one shape at all times (widened briefly during a Horn blast or
// wind-lash), drawn as light and shade. No DOM layers, nothing written to the
// page per frame.

import { auraShape, type AuraContext, type AuraEvent, type Burning } from './common';

/** The token's rim (px at 32 px across), as the avatar draws it. */
const RIM = 3;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (x: number, to: number, rate: number, dt: number) => x + (to - x) * (1 - Math.exp(-dt * rate));
/** Two numbers (0 to 1) in one, unpacked by mk_pair in the shader. */
const pack = (a: number, b: number) => Math.round(clamp01(a) * 1000) + Math.min(clamp01(b), 0.999);

/** A number (0 to 1) that drifts smoothly to new targets now and then. */
class Drift {
  x: number;
  private y: number;
  private to: number;
  private next = Math.random() * 2.5;
  constructor() {
    this.x = this.y = this.to = 0.25 + 0.5 * Math.random();
  }
  step(dt: number) {
    this.next -= dt;
    if (this.next <= 0) {
      this.to = 0.15 + 0.7 * Math.random();
      this.next = 2.2 + Math.random() * 3.0;
    }
    const k = 1 - Math.exp(-dt * 0.9);
    this.y += (this.to - this.y) * k;
    this.x += (this.y - this.x) * k;
  }
}

/** A Horn of the Vastiri sequence under way (score or win). */
type HornSeq = { t: number; at: number; hold: number; lev: number; blasts: number; gap: number; done: number; sunAmp: number };

export function burn(ctx: AuraContext): Burning {
  let come = 0;
  let comeTime = 0.95;
  /** Sandstorm advection clock (s) and pace. */
  let flow = Math.random() * 40;
  let flowSpeed = 1;
  /** Pennant wind ripple clock (s) and pace. */
  let wind = Math.random() * 40;
  let windSpeed = 1;
  /** Body fullness (lives left) and lingering golden solar charge from streaks. */
  let vigor = 1;
  let charge = 0;
  /** Gust flutter (0 to 1), becalmed droop (0 to 1), parched dulling (0 to 1), hurt tear (0 to 1). */
  let gust = 0;
  let droop = 0;
  let dull = 0;
  let torn = 0;
  /** Brief gathering hush right before the Horn sounds. */
  let hush = 0;
  /** Active Horn blast (t === 0: none). */
  const horn = { lev: 0, t: 0 };
  /** Solar break light behind the parted storm (0 at rest). */
  let sun = 0;
  let seq: HornSeq | null = null;
  /** Crisp directional wind-lash (vote / touch): side 1 or 2, progress 0 to 1. */
  const lash = { side: 0, t: 0, dur: 0.52 };
  /** Quad expansion (0 at rest, 1 during Horn blast or wind-lash). */
  let room = 0;

  const sway = new Drift();

  const fireLash = (side: number, dur = 0.52) => {
    lash.side = side;
    lash.t = 0;
    lash.dur = dur;
  };

  const fireHorn = (lev: number) => {
    horn.lev = lev;
    horn.t = 0.001;
  };

  const busy = () => !!seq || horn.t > 0 || sun > 0.01 || lash.side > 0 || gust > 0.06 || torn > 0.04 || droop > 0.04 || Math.abs(windSpeed - 1) > 0.25;

  // One shape: draws both the HDR light (aura_maraketh) and the 3D shade (shade_maraketh).
  const light = auraShape(ctx, (f, _age, b) => {
    const R = b.w / 2;
    const tok = R + RIM * (b.w / 32) ** 0.5;
    f.hw = mix(tok * 3.15, tok * 4.45, room);
    f.hh = mix(tok * 2.15, tok * 3.25, room);
    f.k = come;
    f.calm = !busy();
    f.q[0] = R;
    f.q[1] = flow;
    f.q[2] = wind;
    f.q[3] = pack(vigor, charge);
    f.q[4] = pack(gust, droop);
    f.q[5] = pack(dull, torn);
    f.q[6] = pack(sway.x, hush);
    f.q[7] = lash.side > 0 ? lash.side + Math.min(lash.t / lash.dur, 0.999) : 0;
    f.q[9] = horn.t > 0 ? horn.lev * 10 + Math.min(horn.t, 9.8) : 0;
    f.q[10] = sun;
    f.q[11] = come;
  });

  const react = (e: AuraEvent) => {
    switch (e.kind) {
      case 'arrive':
        come = 0;
        comeTime = 0.72;
        gust = 0.95;
        flowSpeed = 2.4;
        windSpeed = 2.1;
        droop = 0;
        dull = 0;
        torn = 0;
        break;
      case 'vote':
        fireLash(Math.random() < 0.5 ? 1 : 2, 0.48);
        gust = Math.max(gust, 0.9);
        flowSpeed = Math.max(flowSpeed, 2.3);
        windSpeed = Math.max(windSpeed, 2.2);
        droop *= 0.3;
        break;
      case 'score': {
        const lev = Math.min(Math.max(1, e.streak) - 1, 3);
        seq = { t: 0, at: 0.14, hold: 0.48 + 0.14 * lev, lev, blasts: 1, gap: 0, done: 0, sunAmp: 0.92 + 0.22 * lev };
        droop = 0;
        dull = 0;
        torn = 0;
        break;
      }
      case 'miss':
        seq = null;
        droop = 0.95;
        dull = 0.85;
        flowSpeed = 0.18;
        windSpeed = 0.16;
        gust = 0;
        charge *= 0.45;
        break;
      case 'hurt':
        seq = null;
        torn = 1;
        dull = Math.max(dull, 0.45);
        flowSpeed = -2.4;
        windSpeed = -1.6;
        gust = 0.75;
        charge = 0;
        vigor = e.left <= 0 ? 0.65 : e.left === 1 ? 0.78 : Math.min(vigor, 0.9);
        break;
      case 'win':
        vigor = 1;
        droop = 0;
        dull = 0;
        torn = 0;
        seq = { t: 0, at: 0.16, hold: 1.15, lev: 3, blasts: 3, gap: 0.62, done: 0, sunAmp: 1.55 };
        break;
      case 'touch':
        if (!lash.side) fireLash(1, 0.44);
        gust = Math.max(gust, 0.85);
        windSpeed = Math.max(windSpeed, 2.5);
        flowSpeed = Math.max(flowSpeed, 2.0);
        break;
    }
  };

  return {
    react,
    step(dt) {
      come = Math.min(1, come + dt / comeTime);
      flowSpeed = ease(flowSpeed, 1, 1.8, dt);
      windSpeed = ease(windSpeed, 1, 1.9, dt);
      flow += dt * flowSpeed;
      wind += dt * windSpeed;
      sway.step(dt);

      let sunTo = 0;
      let hushTo = 0;
      if (seq) {
        seq.t += dt;
        const last = seq.at + seq.gap * (seq.blasts + seq.done - 1);
        if (seq.t < seq.at) {
          hushTo = 1;
          sunTo = 0.15 * seq.sunAmp;
        } else if (seq.t < last + seq.hold) {
          sunTo = seq.sunAmp;
        }
        if (seq.blasts > 0 && seq.t >= seq.at + seq.gap * seq.done) {
          seq.blasts--;
          seq.done++;
          fireHorn(seq.lev);
          gust = 1;
          flowSpeed = Math.max(flowSpeed, 2.9 + 0.35 * seq.lev);
          windSpeed = Math.max(windSpeed, 2.7 + 0.3 * seq.lev);
          charge = Math.min(1, charge + 0.32 + 0.16 * seq.lev);
        }
        if (seq.blasts === 0 && seq.t > last + seq.hold + 0.55) seq = null;
      }

      hush = ease(hush, hushTo, hushTo > hush ? 26 : 12, dt);
      sun = ease(sun, sunTo, sunTo > sun ? 14 : 3.2, dt);
      if (sunTo === 0 && sun < 0.005) sun = 0;

      if (horn.t > 0) {
        horn.t += dt;
        if (horn.t > 1.75) horn.t = 0;
      }
      if (lash.side) {
        lash.t += dt;
        if (lash.t >= lash.dur) lash.side = 0;
      }

      gust = Math.max(0, gust - dt * 1.45);
      droop = Math.max(0, droop - dt * 0.55);
      dull = Math.max(0, dull - dt * 0.65);
      torn = Math.max(0, torn - dt * 0.82);
      charge *= Math.exp(-dt / (vigor >= 1 && charge > 0.6 ? 12 : 7.5));

      const wantRoom = seq || horn.t > 0 || sun > 0.02 || lash.side > 0 ? 1 : 0;
      room = ease(room, wantRoom, wantRoom > room ? 15 : 4.5, dt);
    },
    stop() {
      light.stop(0.4);
    },
  };
}
