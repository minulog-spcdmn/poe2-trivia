// The Maraketh aura's seal and sign (lib/auraEngraving: the seal in Sol's
// place on the face and at the back's heart, the sign in Luna's place).
//
// The seal comes from the aura's own form (fx/auras/maraketh.ts): the
// Ardura Caravan's twin forked silk pennants whipping round the ring from a
// hammered-bronze crescent clasp on the lower-left rim, its carnelian boss
// set bright at its heart, while the Vastiri sun shines through parted
// sandstorm arcs inside the ring and outer gale sweeps trail off with
// glinting quartz motes. The primary pennant crosses in front of the ring
// and breaks out to the right over the arch, its double hems, Vastiri
// diamond embroidery and shaded fold troughs engraved along its wave; the
// secondary pennant streams out from behind the upper-left rim to balance
// it. The ring stops short of the clasp and foreground pennant; the sun's
// rays and storm arcs stop short of the pennants, the clasp and each other.
//
// The sign is the Horn of the Vastiri, the relic Zarka fashions from
// mastodon tusk and the Flame Ruby that the aura sounds on a right answer
// to part the sandstorm. Seen diagonally from its stepped mouthpiece up to
// its wide, foreshortened open bell (shaded dark inside), bound by two
// engraved bronze collars linked by a sagging carrying cord on suspension
// rings, with the cut Flame Ruby gleaming in the broader bell collar (the
// collar lines stopping short of it) and lengthwise copperplate shading
// along the shadowed underside. The suspension rings and cord keep the
// silhouette unmistakably a warhorn at 26 px rather than a crescent moon or
// a pipe, and apart from every other aura's sign (Bound Djinn's tilted
// barya coin, Twilight's bell, Slayer's goblet, Shadow's dagger).

import { angleOf, at, lerp, line, pt, ring, type Pt } from '../arcane.ts';
import { cutLine, disc, dist, piecesOf, poly, ringCuts, sealRing, type AuraSeal, type Clear, type Seal, type Sign } from './kit.ts';

const run = (ps: Pt[]) => `M${ps.map(pt).join('L')}`;

/** A point on a cubic Bezier curve at `t` in [0, 1]. */
function bez3(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  const [u2, t2] = [u * u, t * t];
  return [
    u2 * u * p0[0] + 3 * u2 * t * p1[0] + 3 * u * t2 * p2[0] + t2 * t * p3[0],
    u2 * u * p0[1] + 3 * u2 * t * p1[1] + 3 * u * t2 * p2[1] + t2 * t * p3[1],
  ];
}

/** Unit tangent of a cubic Bezier curve at `t` in [0, 1]. */
function bez3Tan(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  const L = Math.hypot(dx, dy) || 1;
  return [dx / L, dy / L];
}

// ---- the seal: Ardura pennants, bronze clasp and Vastiri sun-storm --------------

type RibbonOpts = {
  orig: Pt;
  rotDeg: number;
  len: number;
  wMax: number;
  bowAmt: number;
  waveAmp: number;
  waveFreq: number;
  wavePhase: number;
  flipWave?: number;
  taperStart?: number;
  tailMin?: number;
};

/**
 * A forked Ardura silk pennant undulating along an analytical S-wave spine:
 * its spine, outer edges, inset embroidered hem edges, swallowtail notch
 * and fold slope along its length.
 */
function ribbon(c: Pt, R: number, o: RibbonOpts) {
  const N = 44;
  const rot = (o.rotDeg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(rot), Math.sin(rot)];
  const flip = o.flipWave ?? 1;
  const tStart = o.taperStart ?? 0.24;
  const tMin = o.tailMin ?? 0.62;
  const toW = (lx: number, ly: number): Pt => [c[0] + o.orig[0] * R + (lx * cos - ly * sin), c[1] + o.orig[1] * R + (lx * sin + ly * cos)];
  const spine: Pt[] = [];
  const top: Pt[] = [];
  const bot: Pt[] = [];
  const hemT: Pt[] = [];
  const hemB: Pt[] = [];
  const ws: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const env = Math.min(1, s / 0.24);
    const lx = s * o.len;
    const arch = o.bowAmt * R * Math.sin(Math.PI * Math.min(1, s * 1.38)) * Math.exp(-s * 1.12);
    const wave = flip * o.waveAmp * R * env * Math.sin(s * o.waveFreq - o.wavePhase);
    const ly = arch + wave;
    const eps = 0.005;
    const s2 = Math.min(1, s + eps);
    const env2 = Math.min(1, s2 / 0.24);
    const ly2 = o.bowAmt * R * Math.sin(Math.PI * Math.min(1, s2 * 1.38)) * Math.exp(-s2 * 1.12) + flip * o.waveAmp * R * env2 * Math.sin(s2 * o.waveFreq - o.wavePhase);
    const [dx, dy] = [eps * o.len, ly2 - ly];
    const L = Math.hypot(dx, dy) || 1;
    const nrm: Pt = [-dy / L, dx / L];
    // Swells out from the clasp, holding enough width to the swallowtail tips so the fork reads sharp at spandrel size.
    const belly = Math.sin(Math.PI * Math.pow(s, 0.65));
    const tailKeep = tMin * Math.pow(s, 0.85);
    const w = o.wMax * R * (tStart + (1 - tStart) * Math.max(belly, tailKeep));
    ws.push(w);
    slopes.push(dy / L);
    spine.push(toW(lx, ly));
    top.push(toW(lx + nrm[0] * w, ly + nrm[1] * w));
    bot.push(toW(lx - nrm[0] * w, ly - nrm[1] * w));
    hemT.push(toW(lx + nrm[0] * w * 0.64, ly + nrm[1] * w * 0.64));
    hemB.push(toW(lx - nrm[0] * w * 0.64, ly - nrm[1] * w * 0.64));
  }
  const forkIdx = Math.round(N * 0.76);
  const notch = spine[forkIdx];
  const outline = [...top, notch, ...bot.slice().reverse()];
  return { spine, top, bot, hemT, hemB, notch, forkIdx, outline, ws, slopes, N };
}

/**
 * The Maraketh seal: the sculpted bronze crescent clasp on the lower-left
 * rim, the twin forked Ardura pennants streaming out over the arch and
 * upper-left, and the Vastiri sun breaking through parted desert wind arcs.
 */
const marakethSeal: Seal = (p, c, R, room) => {
  // 1. Hammered-bronze crescent clasp hugging the lower-left windward rim (218 deg clockwise from top),
  //    tapering to sharp crescent horns at either end, with the carnelian Sekhema boss at its heart.
  const claspA = 218;
  const claspSpan = 48;
  const cN = 32;
  const claspOut: Pt[] = [];
  const claspIn: Pt[] = [];
  const claspMid: Pt[] = [];
  for (let i = 0; i <= cN; i++) {
    const u = -1 + (2 * i) / cN;
    const a = claspA + u * claspSpan;
    const arch = Math.pow(Math.max(0, 1 - u * u), 0.78);
    const rOut = R + R * 0.13 * arch;
    const rIn = R - R * 0.135 * arch;
    claspOut.push(at(c, a, rOut));
    claspIn.push(at(c, a, rIn));
    claspMid.push(at(c, a, (rOut + rIn) / 2));
  }
  const bossC = at(c, claspA, R - R * 0.005);
  const bossR = R * 0.155;

  // 2. Primary foreground pennant fastened inside the clasp, sweeping across the lower rim
  //    and whipping far out to the right over the arch, clamped to `room`.
  let len1 = R * 2.55;
  let r1 = ribbon(c, R, { orig: [-0.56, 0.78], rotDeg: -14, len: len1, wMax: 0.25, bowAmt: 0.22, waveAmp: 0.125, waveFreq: 6.8, wavePhase: 0.45, taperStart: 0.22, tailMin: 0.64 });
  for (let iter = 0; iter < 20; iter++) {
    if (r1.outline.every((q) => dist(c, q) <= room(angleOf(c, q)) - 1.1)) break;
    len1 *= 0.94;
    r1 = ribbon(c, R, { orig: [-0.56, 0.78], rotDeg: -14, len: len1, wMax: 0.25, bowAmt: 0.22, waveAmp: 0.125, waveFreq: 6.8, wavePhase: 0.45, taperStart: 0.22, tailMin: 0.64 });
  }

  // 3. Secondary background pennant emerging from behind the upper-left rim and sweeping left in a counter-wave,
  //    staying clear of the face frame's upper-left filigree while flowing further out in the card back's mandorla.
  let len2 = R * 1.15;
  let r2 = ribbon(c, R, { orig: [-0.48, -0.56], rotDeg: 174, len: len2, wMax: 0.205, bowAmt: -0.14, waveAmp: 0.1, waveFreq: 5.8, wavePhase: 1.55, flipWave: -1, taperStart: 0.34, tailMin: 0.64 });
  for (let iter = 0; iter < 20; iter++) {
    if (r2.outline.every((q) => dist(c, q) <= Math.min(room(angleOf(c, q)) - 7, R * 1.56))) break;
    len2 *= 0.94;
    r2 = ribbon(c, R, { orig: [-0.48, -0.56], rotDeg: 174, len: len2, wMax: 0.205, bowAmt: -0.14, waveAmp: 0.1, waveFreq: 5.8, wavePhase: 1.55, flipWave: -1, taperStart: 0.34, tailMin: 0.64 });
  }

  // Seal double ring, cut cleanly wherever the clasp and foreground pennant pass in front of it.
  const frontOfRing: Clear = {
    polys: [...piecesOf(claspOut, claspIn), ...piecesOf(r1.top, r1.bot)],
    holes: [{ c: bossC, r: bossR + 0.5 }],
    pad: 0.65,
  };
  sealRing(p, c, R, ringCuts(c, R, frontOfRing));

  // Interior Vastiri sun breaking through parted desert gale arcs + outer wind sweeps.
  const clearAll: Clear = {
    polys: [...piecesOf(claspOut, claspIn), ...piecesOf(r1.top, r1.bot), ...piecesOf(r2.top, r2.bot)],
    holes: [{ c: bossC, r: bossR + 0.6 }],
    pad: 0.6,
  };

  // The Vastiri desert sun: slightly upper-left (the desert sun's quarter in the shader), ringed with a bright core.
  const sunC: Pt = [c[0] - R * 0.04, c[1] - R * 0.1];
  const sunR = R * 0.22;
  const clearSun: Clear = { ...clearAll, holes: [...clearAll.holes, { c: sunC, r: sunR + 1.0 }] };
  p.add(ring(sunC, sunR), 'thin');
  let motes = disc(sunC, sunR * 0.34);

  // Two parted inner sandstorm arcs sweeping round the lower-right and upper-left of the sun inside the ring.
  const tilt = -14 * (Math.PI / 180);
  const ellPt = (rx: number, ry: number, angDeg: number, dy = 0): Pt => {
    const th = (angDeg * Math.PI) / 180;
    const [lx, ly] = [rx * Math.cos(th), ry * Math.sin(th)];
    return [c[0] + lx * Math.cos(tilt) - ly * Math.sin(tilt), c[1] + lx * Math.sin(tilt) + ly * Math.cos(tilt) + dy];
  };
  let windHair = '';
  const innerArcs: [number, number, number, number, number][] = [
    [R * 0.72, R * 0.42, -162, -22, -R * 0.18],
    [R * 0.70, R * 0.38, 12, 148, R * 0.14],
  ];
  const arcPolys: Pt[][] = [];
  for (const [rx, ry, a0, a1, dy] of innerArcs) {
    const steps = 22;
    const pts = Array.from({ length: steps + 1 }, (_, i) => ellPt(rx, ry, a0 + ((a1 - a0) * i) / steps, dy));
    for (let i = 0; i < steps; i++) {
      if (dist(c, pts[i]) < R - 2.0 && dist(c, pts[i + 1]) < R - 2.0) {
        windHair += cutLine(pts[i], pts[i + 1], clearSun);
        arcPolys.push([pts[i], pts[i + 1], pts[i + 1], pts[i]]);
      }
    }
  }

  // Twelve desert sun rays radiating from the sun, stopping short of the parted wind arcs and foreground shapes.
  const clearRays: Clear = { polys: [...clearAll.polys, ...arcPolys], holes: clearAll.holes, pad: 0.65 };
  for (let i = 0; i < 12; i++) {
    const a = i * 30 + 15;
    const rEnd = i % 2 === 0 ? R * 0.62 : R * 0.43;
    const tip = at(sunC, a, rEnd);
    const lim = Math.min(rEnd, R - 2.2 - dist(c, sunC) * 0.4);
    windHair += cutLine(at(sunC, a, sunR + 1.05), dist(c, tip) < R - 2.1 ? tip : at(sunC, a, lim), clearRays);
  }

  // Outer wind-combed gale sweeps hugging the ring's upper-right and lower-left flanks, plus glinting quartz motes.
  let outerKnockD = '';
  for (const [r0, r1a, a0, a1] of [
    [R * 1.09, R * 1.24, 4, 72],
    [R * 1.15, R * 1.29, 24, 82],
    [R * 1.1, R * 1.24, 168, 236],
  ] as [number, number, number, number][]) {
    const steps = 20;
    for (let i = 0; i < steps; i++) {
      const [t0, t1] = [i / steps, (i + 1) / steps];
      const q0 = at(c, a0 + (a1 - a0) * t0, r0 + (r1a - r0) * t0);
      const q1 = at(c, a0 + (a1 - a0) * t1, r0 + (r1a - r0) * t1);
      if (dist(c, q0) < room(angleOf(c, q0)) - 1.2 && dist(c, q1) < room(angleOf(c, q1)) - 1.2) {
        const seg = cutLine(q0, q1, clearAll);
        if (seg) {
          windHair += seg;
          const L = dist(q0, q1) || 1;
          const n: Pt = [(-(q1[1] - q0[1]) / L) * 1.05, ((q1[0] - q0[0]) / L) * 1.05];
          outerKnockD += poly([
            [q0[0] + n[0], q0[1] + n[1]],
            [q1[0] + n[0], q1[1] + n[1]],
            [q1[0] - n[0], q1[1] - n[1]],
            [q0[0] - n[0], q0[1] - n[1]],
          ]);
        }
      }
    }
  }
  for (const [a, d] of [
    [38, 1.24],
    [66, 1.22],
    [140, 1.24],
    [304, 1.2],
  ] as [number, number][]) {
    const q = at(c, a, R * d);
    if (dist(c, q) < room(angleOf(c, q)) - 1.5) {
      motes += disc(q, R * 0.032);
      outerKnockD += disc(q, R * 0.032 + 0.95);
    }
  }
  p.add(windHair, 'hair');
  p.add(motes, 'fill');

  // Helper to engrave one silk pennant (outline, swallowtail fork, double embroidered hems,
  // Vastiri diamond lozenges and shadowed fold-trough hatching stopping short of the diamonds).
  const drawRibbon = (rb: ReturnType<typeof ribbon>, behind: Clear, diamonds: number[]) => {
    let edges = '';
    let hems = '';
    let shade = '';
    for (const arr of [rb.top, rb.bot]) {
      for (let i = 0; i < arr.length - 1; i++) edges += cutLine(arr[i], arr[i + 1], behind);
    }
    edges += cutLine(rb.top[rb.N], rb.notch, behind) + cutLine(rb.bot[rb.N], rb.notch, behind);
    for (const arr of [rb.hemT, rb.hemB]) {
      for (let i = 3; i < rb.forkIdx - 1; i++) hems += cutLine(arr[i], arr[i + 1], behind);
    }
    const diaPolys: Pt[][] = [];
    for (const s of diamonds) {
      const idx = Math.round(s * rb.N);
      const m = rb.spine[idx];
      const [dPrev, dNext] = [rb.spine[Math.max(0, idx - 2)], rb.spine[Math.min(rb.N, idx + 2)]];
      const L = dist(dPrev, dNext) || 1;
      const T: Pt = [(dNext[0] - dPrev[0]) / L, (dNext[1] - dPrev[1]) / L];
      const Nrm: Pt = [-T[1], T[0]];
      const [dl, dw] = [rb.ws[idx] * 0.62, rb.ws[idx] * 0.34];
      const dPts: Pt[] = [
        [m[0] + T[0] * dl, m[1] + T[1] * dl],
        [m[0] + Nrm[0] * dw, m[1] + Nrm[1] * dw],
        [m[0] - T[0] * dl, m[1] - T[1] * dl],
        [m[0] - Nrm[0] * dw, m[1] - Nrm[1] * dw],
      ];
      diaPolys.push(dPts);
      for (let k = 0; k < 4; k++) hems += cutLine(dPts[k], dPts[(k + 1) % 4], behind);
    }
    const shadeClear: Clear = { polys: [...behind.polys, ...diaPolys], holes: behind.holes, pad: 0.45 };
    for (let i = 4; i < rb.forkIdx; i += 2) {
      if (rb.slopes[i] < -0.02) continue;
      shade += cutLine(lerp(rb.hemT[i], rb.hemB[i], 0.14), lerp(rb.hemT[i], rb.hemB[i], 0.86), shadeClear);
    }
    p.add(edges, 'thin');
    p.add(hems, 'hair');
    p.add(shade, 'hatch');
  };

  // Back pennant passes behind the seal ring.
  const ringDisc: Clear = { polys: [...piecesOf(claspOut, claspIn), ...piecesOf(r1.top, r1.bot)], holes: [{ c, r: R + 0.6 }], pad: 0.5 };
  drawRibbon(r2, ringDisc, [0.58]);

  // Primary foreground pennant passes in front of the ring, tucked behind the clasp and boss.
  const claspClear: Clear = { polys: piecesOf(claspOut, claspIn), holes: [{ c: bossC, r: bossR + 0.5 }], pad: 0.5 };
  drawRibbon(r1, claspClear, [0.36, 0.56]);

  // Hammered-bronze crescent clasp and carnelian Sekhema boss stand in front of all.
  const bossHole: Clear = { polys: [], holes: [{ c: bossC, r: bossR + 0.45 }], pad: 0.35 };
  let cEdge = '';
  let cRidge = '';
  let cShade = '';
  for (let i = 0; i < cN; i++) {
    cEdge += cutLine(claspOut[i], claspOut[i + 1], bossHole) + cutLine(claspIn[i], claspIn[i + 1], bossHole);
    if (i > 2 && i < cN - 2) cRidge += cutLine(claspMid[i], claspMid[i + 1], bossHole);
    if (i > 2 && i < cN - 2 && i % 2 === 0) {
      cShade += cutLine(lerp(claspMid[i], claspOut[i], 0.18), lerp(claspMid[i], claspOut[i], 0.86), bossHole);
    }
  }
  p.add(cEdge, 'thin');
  p.add(cRidge, 'hair');
  p.add(cShade, 'hatch');
  p.add(ring(bossC, bossR), 'thin');
  p.add(disc(bossC, bossR * 0.56), 'fill');

  // Knockout: what the card plate's spandrel hatching and arch lines stop short of.
  const widen = (rb: ReturnType<typeof ribbon>, pad: number) =>
    rb.top
      .slice(1)
      .map((_, i) => {
        const m = lerp(rb.spine[i], rb.spine[i + 1], 0.5);
        const q = [rb.top[i], rb.top[i + 1], rb.bot[i + 1], rb.bot[i]].map((v) => lerp(m, v, 1 + pad / Math.max(0.8, dist(m, v))));
        return poly(q);
      })
      .join('');
  const claspKnock = claspOut
    .slice(1)
    .map((_, i) => {
      const m = lerp(claspMid[i], claspMid[i + 1], 0.5);
      return poly([claspOut[i], claspOut[i + 1], claspIn[i + 1], claspIn[i]].map((v) => lerp(m, v, 1 + 1.1 / Math.max(0.8, dist(m, v)))));
    })
    .join('');
  p.knockout += disc(c, R + 1.5) + disc(bossC, bossR + 1.2) + claspKnock + widen(r1, 1.25) + widen(r2, 1.2) + outerKnockD;
};

// ---- the sign: the Horn of the Vastiri ------------------------------------------

/**
 * The Maraketh sign: the Horn of the Vastiri, carved from mastodon tusk and
 * bound in bronze collars with the Flame Ruby set near its flared bell.
 * Curved from its stepped mouthpiece at lower-left up to its foreshortened
 * open bell at upper-right, two suspension rings and a sagging carrying cord
 * slung along its inner curve, shaded lengthwise down its shadowed belly.
 */
const hornSign: Sign = (p, c0, r) => {
  // Optical centering inside the 2*SIGN_BOX square so mouthpiece and bell share even margins.
  const c: Pt = [c0[0] + r * 0.06, c0[1] - r * 0.02];
  const X = (q: Pt): Pt => [c[0] + q[0] * r, c[1] + q[1] * r];
  const [P0, P1, P2, P3] = [X([-0.86, 0.46]), X([-0.14, 0.96]), X([0.44, 0.4]), X([0.58, -0.54])];
  const [w0, wBell, flare, bellFlat] = [0.09, 0.44, 0.145, 0.4];
  const hw = (t: number) => r * (w0 + (wBell - w0 - flare) * t ** 1.3 + flare * t ** 4.0);

  const N = 40;
  const spine: Pt[] = [];
  const tans: Pt[] = [];
  const nrms: Pt[] = [];
  const upper: Pt[] = [];
  const lower: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const m = bez3(P0, P1, P2, P3, t);
    const T = bez3Tan(P0, P1, P2, P3, t);
    const nrm: Pt = [T[1], -T[0]];
    const w = hw(t);
    spine.push(m);
    tans.push(T);
    nrms.push(nrm);
    upper.push([m[0] + nrm[0] * w, m[1] + nrm[1] * w]);
    lower.push([m[0] - nrm[0] * w, m[1] - nrm[1] * w]);
  }

  /** Foreshortened elliptical cross-section at `t` along the tusk. */
  const cross = (t: number, ang: number, expand = 1): Pt => {
    const m = bez3(P0, P1, P2, P3, t);
    const T = bez3Tan(P0, P1, P2, P3, t);
    const nrm: Pt = [T[1], -T[0]];
    const w = hw(t) * expand;
    const depth = w * bellFlat * (0.45 + 0.55 * t);
    return [m[0] + nrm[0] * w * Math.cos(ang) + T[0] * depth * Math.sin(ang), m[1] + nrm[1] * w * Math.cos(ang) + T[1] * depth * Math.sin(ang)];
  };

  // Open bell mouth (outer rolled rim and fine inner lip).
  const bellPts = Array.from({ length: 36 }, (_, i) => cross(1, (i / 36) * Math.PI * 2));
  const bellIn = Array.from({ length: 30 }, (_, i) => lerp(spine[N], cross(1, (i / 30) * Math.PI * 2), 0.78));

  // Two bronze binding collars and the Flame Ruby set in the broader bell collar.
  const band1 = { t: 0.28, w: 0.052 };
  const band2 = { t: 0.73, w: 0.095 };
  const rgM = bez3(P0, P1, P2, P3, band2.t);
  const rgT = bez3Tan(P0, P1, P2, P3, band2.t);
  const rgN: Pt = [rgT[1], -rgT[0]];
  const gemC: Pt = [rgM[0] + rgN[0] * hw(band2.t) * 0.14 - rgT[0] * hw(band2.t) * 0.16, rgM[1] + rgN[1] * hw(band2.t) * 0.14 - rgT[1] * hw(band2.t) * 0.16];
  const [gL, gW] = [r * 0.135, r * 0.092];
  const gemPts: Pt[] = [
    [gemC[0] + rgT[0] * gL, gemC[1] + rgT[1] * gL],
    [gemC[0] + rgN[0] * gW, gemC[1] + rgN[1] * gW],
    [gemC[0] - rgT[0] * gL, gemC[1] - rgT[1] * gL],
    [gemC[0] - rgN[0] * gW, gemC[1] - rgN[1] * gW],
  ];
  const gemClear: Clear = { polys: [gemPts], holes: [], pad: 0.55 };

  // Horn walls, open bell mouth, and stepped flanged mouthpiece.
  let signD = run(upper) + run(lower) + poly(bellPts);
  const [T0, N0] = [tans[0], nrms[0]];
  const mpW = r * (w0 * 1.72);
  const mpTip: Pt = [P0[0] - T0[0] * r * 0.14, P0[1] - T0[1] * r * 0.14];
  const mpNeck: Pt = [P0[0] - T0[0] * r * 0.03, P0[1] - T0[1] * r * 0.03];
  signD += poly([
    [mpTip[0] + N0[0] * mpW, mpTip[1] + N0[1] * mpW],
    [mpNeck[0] + N0[0] * mpW * 0.8, mpNeck[1] + N0[1] * mpW * 0.8],
    [mpNeck[0] - N0[0] * mpW * 0.8, mpNeck[1] - N0[1] * mpW * 0.8],
    [mpTip[0] - N0[0] * mpW, mpTip[1] - N0[1] * mpW],
  ]);

  // Visible front arcs of both bronze binding collars, stopping cleanly short of the Flame Ruby.
  const arcFront = (t: number, expand = 1.03) =>
    Array.from({ length: 17 }, (_, i): Pt => {
      const ang = (i / 16) * Math.PI;
      const m = bez3(P0, P1, P2, P3, t);
      const T = bez3Tan(P0, P1, P2, P3, t);
      const nrm: Pt = [T[1], -T[0]];
      const w = hw(t) * expand;
      const depth = w * bellFlat * (0.45 + 0.55 * t);
      return [m[0] + nrm[0] * w * Math.cos(ang) - T[0] * depth * Math.sin(ang), m[1] + nrm[1] * w * Math.cos(ang) - T[1] * depth * Math.sin(ang)];
    });
  for (const b of [band1, band2]) {
    for (const sgn of [-1, 1]) {
      const pts = arcFront(b.t + sgn * (b.w / 2));
      for (let i = 0; i < pts.length - 1; i++) signD += cutLine(pts[i], pts[i + 1], gemClear);
    }
  }

  // Suspension rings on both collars and the sagging carrying cord slung between them.
  let hairD = poly(bellIn);
  const ringAt = (bt: number): Pt => {
    const m = bez3(P0, P1, P2, P3, bt);
    const T = bez3Tan(P0, P1, P2, P3, bt);
    const nrm: Pt = [T[1], -T[0]];
    return [m[0] + nrm[0] * (hw(bt) + r * 0.105), m[1] + nrm[1] * (hw(bt) + r * 0.105)];
  };
  const [lc1, lc2] = [ringAt(band1.t), ringAt(band2.t)];
  const lr = r * 0.092;
  hairD += ring(lc1, lr) + ring(lc2, lr);
  const midSag = lerp(lc1, lc2, 0.5);
  const dir: Pt = [-(lc2[1] - lc1[1]), lc2[0] - lc1[0]];
  const dL = Math.hypot(dir[0], dir[1]) || 1;
  const ctrl: Pt = [midSag[0] + (dir[0] / dL) * r * 0.14, midSag[1] + (dir[1] / dL) * r * 0.14];
  const cord: Pt[] = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const u = 1 - t;
    return [u * u * lc1[0] + 2 * u * t * ctrl[0] + t * t * lc2[0], u * u * lc1[1] + 2 * u * t * ctrl[1] + t * t * lc2[1]];
  });
  const ringHoles: Clear = {
    polys: [],
    holes: [
      { c: lc1, r: lr + 0.25 },
      { c: lc2, r: lr + 0.25 },
    ],
    pad: 0,
  };
  for (let i = 0; i < cord.length - 1; i++) hairD += cutLine(cord[i], cord[i + 1], ringHoles);

  // Shading: dark hollow throat inside the bell, and lengthwise contour strokes down the shadowed belly.
  let hatchD = '';
  const [TN, NN] = [tans[N], nrms[N]];
  const bW = hw(1) * 0.74;
  const bD = bW * bellFlat;
  for (let s = -0.72; s <= 0.72; s += 0.28) {
    const span = Math.sqrt(Math.max(0, 1 - s * s));
    const pA: Pt = [spine[N][0] + NN[0] * bW * s - TN[0] * bD * span * 0.85, spine[N][1] + NN[1] * bW * s - TN[1] * bD * span * 0.85];
    const pB: Pt = [spine[N][0] + NN[0] * bW * s + TN[0] * bD * span * 0.85, spine[N][1] + NN[1] * bW * s + TN[1] * bD * span * 0.85];
    if (dist(pA, pB) > 0.65) hatchD += line(pA, pB);
  }
  const spans: [number, number][] = [
    [0.05, band1.t - band1.w * 0.85],
    [band1.t + band1.w * 0.85, band2.t - band2.w * 0.8],
    [band2.t + band2.w * 0.8, 0.93],
  ];
  for (const [tA, tB] of spans) {
    for (const frac of [0.35, 0.65]) {
      const steps = 12;
      const pts: Pt[] = Array.from({ length: steps + 1 }, (_, i) => {
        const t = tA + ((tB - tA) * i) / steps;
        const m = bez3(P0, P1, P2, P3, t);
        const T = bez3Tan(P0, P1, P2, P3, t);
        const nrm: Pt = [T[1], -T[0]];
        return [m[0] - nrm[0] * hw(t) * frac, m[1] - nrm[1] * hw(t) * frac];
      });
      for (let i = 0; i < pts.length - 1; i++) hatchD += cutLine(pts[i], pts[i + 1], gemClear);
    }
  }

  p.add(signD, 'sign');
  p.add(hairD, 'hair');
  p.add(hatchD, 'hatch');
  p.add(poly(gemPts), 'fill');
};

export const seals: AuraSeal = { seal: marakethSeal, sign: hornSign };
