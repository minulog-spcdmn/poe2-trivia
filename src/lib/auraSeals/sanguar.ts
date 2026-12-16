// The Sanguar aura's seal and sign (lib/auraEngraving: the seal in Sol's
// place on the face and at the back's heart, the sign in Luna's place).
//
// The Sanguar are Path of Exile 2's ancient vampires. The seal is drawn
// directly from the aura's own form (fx/auras/sanguar.glsl.ts): inside the
// double ring sits the eclipsed blood moon, its upper-left rim caught in a
// bright lunar crescent and its shadowed lower-right limb cut in level
// strokes; wrapped around it are two crossing 3D tilted streams of living
// liquid blood that pass behind the ring on their far arcs and sweep in
// front on their near arcs, breaking the ring and each other cleanly, each
// swelling to a heavy liquid crest and tapering to a whipping tail, with
// detached ruby blood droplets levitating along their wake.
//
// The sign is the Sanguar crest: a solemn gothic heraldic vampire bat with
// swept angular ears, carpal spurs and scalloped cathedral-arch wings,
// soaring above a slender upturned blood-moon crescent that cradles a
// single bright drop of blood. It stays unmistakably vampiric even in stone
// grey at the picker's 26 px size, ties the bat and blood drop to the aura's
// blood moon, and keeps clear of Slayer's blood goblet, Shadow's dagger,
// Corrupted's catalyst egg and Ritual's altar rune.

import { angleOf, at, lerp, line, pt, rad, type Pt } from '../arcane.ts';
import { blocked, bow, cutLine, disc, dist, LIGHT, piecesOf, poly, ringCuts, sealRing, type AuraSeal, type Clear, type Seal, type Sign } from './kit.ts';

// ---- the blood moon and orbiting streams (seal) --------------------------------

/** A 3D point on a tilted, gently undulating orbital path (matching sanguar.glsl.ts sg_curve): [screenX, screenY, z/R]. */
function orbitPt(c: Pt, R: number, th: number, rx: number, cosP: number, rollDeg: number, waveAmp: number, wavePh: number): [number, number, number] {
  const sinP = Math.sqrt(Math.max(0, 1 - cosP * cosP));
  const r = rx * R * (1 + waveAmp * (0.06 * Math.sin(2 * th - wavePh) + 0.028 * Math.cos(3 * th + wavePh * 1.3)));
  const h = waveAmp * R * (0.07 * Math.sin(2 * th + wavePh * 0.8));
  const xo = r * Math.cos(th);
  const yo = r * Math.sin(th);
  const yp = yo * cosP - h * sinP;
  const zp = yo * sinP + h * cosP;
  const persp = 1 / (1 - 0.14 * (zp / R));
  const [cr, sr] = [Math.cos(rad(rollDeg)), Math.sin(rad(rollDeg))];
  return [c[0] + (xo * cr - yp * sr) * persp, c[1] + (xo * sr + yp * cr) * persp, zp / R];
}

/** One living liquid-blood stream along a 3D tilted orbit, scaled uniformly if needed so it never flattens against the card's edge. */
function bloodRibbon(
  c: Pt,
  R: number,
  room: (a: number) => number,
  o: { rx: number; cosP: number; roll: number; thStart: number; thEnd: number; maxW: number; headAt: number; wavePh: number; n?: number },
) {
  const n = o.n ?? 56;
  const raw: [number, number, number][] = [];
  let fit = 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const th = o.thStart + (o.thEnd - o.thStart) * t;
    const [x, y, z] = orbitPt(c, R, th, o.rx, o.cosP, o.roll, 0.65, o.wavePh);
    raw.push([x, y, z]);
    const d = Math.hypot(x - c[0], y - c[1]);
    const lim = Math.max(R * 0.8, room(angleOf(c, [x, y])) - o.maxW - 1.0);
    if (d > lim) fit = Math.min(fit, lim / d);
  }
  const spine: Pt[] = raw.map(([x, y]) => [c[0] + (x - c[0]) * fit, c[1] + (y - c[1]) * fit]);
  const zs = raw.map(([, , z]) => z);
  const [left, right]: Pt[][] = [[], []];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Heavy rounded liquid crest near headAt, tapering smoothly into a sharp whipping tail.
    const u = t < o.headAt ? Math.sin((t / o.headAt) * (Math.PI / 2)) ** 0.58 : Math.max(0, 1 - (t - o.headAt) / (1 - o.headAt)) ** 0.92;
    const swell = 0.9 + 0.14 * Math.sin(t * Math.PI * 3.2);
    const persp = 1 / (1 - 0.14 * zs[i]);
    const w = o.maxW * fit * u * swell * persp;
    const [a, b] = [spine[Math.max(0, i - 1)], spine[Math.min(n, i + 1)]];
    const L = dist(a, b) || 1;
    const nrm: Pt = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    left.push([spine[i][0] + nrm[0] * w, spine[i][1] + nrm[1] * w]);
    right.push([spine[i][0] - nrm[0] * w, spine[i][1] - nrm[1] * w]);
  }
  return { spine, zs, left, right, n };
}

/** A teardrop blood droplet: round head of radius `rr` at `head`, drawn to a tail point `len` along `tailDirDeg`. */
function droplet(head: Pt, rr: number, tailDirDeg: number, len: number): Pt[] {
  const tip = at(head, tailDirDeg, len);
  const tang = (Math.acos(Math.min(0.99, rr / len)) * 180) / Math.PI;
  return [tip, ...Array.from({ length: 17 }, (_, i) => at(head, tailDirDeg + tang + ((360 - 2 * tang) * i) / 16, rr))];
}

/**
 * The Sanguar's seal: the eclipsed blood moon in its double ring, encircled
 * by two crossing 3D tilted streams of living blood and detached ruby drops.
 */
const sanguarSeal: Seal = (p, c, R, room) => {
  // Primary heavy stream sweeping across the lower-right front and passing behind above.
  const r0 = bloodRibbon(c, R, room, {
    rx: 1.62,
    cosP: 0.46,
    roll: -24,
    thStart: -0.32 * Math.PI,
    thEnd: 1.22 * Math.PI,
    maxW: R * 0.175,
    headAt: 0.28,
    wavePh: 0.35,
  });
  // Secondary counter-orbit tilted steeply across the first, passing under r0 at the front crossing.
  const r1 = bloodRibbon(c, R, room, {
    rx: 1.48,
    cosP: -0.46,
    roll: 40,
    thStart: -1.18 * Math.PI,
    thEnd: 0.38 * Math.PI,
    maxW: R * 0.13,
    headAt: 0.68,
    wavePh: 2.3,
  });

  const frontPieces = (rb: typeof r0) => {
    const ps: Pt[][] = [];
    for (let i = 0; i < rb.n; i++) {
      if ((rb.zs[i] + rb.zs[i + 1]) / 2 > -0.02) ps.push([rb.left[i], rb.left[i + 1], rb.right[i + 1], rb.right[i]]);
    }
    return ps;
  };
  const r0Front = frontPieces(r0);
  const r1Front = frontPieces(r1);
  const allFront: Clear = { polys: [...r0Front, ...r1Front], holes: [], pad: 0.65 };
  const allStreams: Clear = { polys: [...piecesOf(r0.left, r0.right), ...piecesOf(r1.left, r1.right)], holes: [{ c, r: R + 1.2 }], pad: 1.0 };

  // The seal's double ring, broken where the near arcs of the blood streams pass over it.
  sealRing(p, c, R, ringCuts(c, R - 0.65, { ...allFront, pad: 1.1 }));

  // The eclipsed blood moon at the heart: bright upper-left lunar crescent, shadowed lower-right limb hatched in level strokes.
  const Ri = R - 2.6;
  const crescentA = 318;
  const span = 64;
  const steps = 36;
  const outArc = Array.from({ length: steps + 1 }, (_, i) => at(c, crescentA - span + (2 * span * i) / steps, Ri));
  const inArc = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return at(c, crescentA + span - 2 * span * t, Ri - Ri * 0.21 * Math.sin(t * Math.PI) ** 0.85);
  });
  p.add(poly([...outArc, ...inArc.slice(1, -1)]), 'fill');

  let moonShade = '';
  const shC = at(c, crescentA, Ri * 0.44);
  const rLit = Ri * 0.94;
  for (let y = -Ri + 1.2; y < Ri - 0.8; y += 1.05) {
    const half = Math.sqrt(Math.max(0, (Ri - 0.5) ** 2 - y * y));
    if (half < 1) continue;
    const yy = c[1] + y;
    const dy = yy - shC[1];
    let x0 = c[0] - half;
    const x1 = c[0] + half;
    if (Math.abs(dy) < rLit) {
      const litRight = shC[0] + Math.sqrt(rLit * rLit - dy * dy);
      if (litRight > x0) x0 = litRight;
    }
    if (x1 - x0 > 1.2) moonShade += cutLine([x0, yy], [x1, yy], allFront);
  }
  p.add(moonShade, 'hatch');

  // Engrave each liquid stream: edges, specular highlight along the lit side, lengthwise shading on the dark side.
  const drawRibbon = (rb: typeof r0, inFrontOfMe: Pt[][]) => {
    let edges = '';
    let spec = '';
    let shade = '';
    for (let i = 0; i < rb.n; i++) {
      const zm = (rb.zs[i] + rb.zs[i + 1]) / 2;
      const clear: Clear = { polys: inFrontOfMe, holes: zm < 0 ? [{ c, r: R + 0.7 }] : [], pad: 0.55 };
      edges += cutLine(rb.left[i], rb.left[i + 1], clear) + cutLine(rb.right[i], rb.right[i + 1], clear);
      const w = dist(rb.left[i], rb.right[i]);
      const isLeftLit = (rb.left[i][0] - rb.spine[i][0]) * LIGHT[0] + (rb.left[i][1] - rb.spine[i][1]) * LIGHT[1] > 0;
      const [lit0, lit1] = isLeftLit ? [rb.left[i], rb.left[i + 1]] : [rb.right[i], rb.right[i + 1]];
      const [dark0, dark1] = isLeftLit ? [rb.right[i], rb.right[i + 1]] : [rb.left[i], rb.left[i + 1]];
      if (w > 1.7) spec += cutLine(lerp(rb.spine[i], lit0, 0.44), lerp(rb.spine[i + 1], lit1, 0.44), clear);
      if (w > 1.35) shade += cutLine(lerp(rb.spine[i], dark0, 0.32), lerp(rb.spine[i + 1], dark1, 0.32), clear);
      if (w > 2.2) shade += cutLine(lerp(rb.spine[i], dark0, 0.68), lerp(rb.spine[i + 1], dark1, 0.68), clear);
    }
    p.add(edges, 'thin');
    p.add(spec, 'hair');
    p.add(shade, 'hatch');
  };
  drawRibbon(r1, r0Front);
  drawRibbon(r0, []);

  // Detached ruby blood droplets hovering along the outer orbital wake, kept clear of both streams and the card's bounds.
  const dropsCfg = [
    { a: 122, d: 1.88, rr: 0.11, tail: 46 },
    { a: 148, d: 1.74, rr: 0.08, tail: 72 },
    { a: 222, d: 1.62, rr: 0.092, tail: 148 },
    { a: 28, d: 1.54, rr: 0.078, tail: 304 },
  ];
  let dropFill = '';
  let dropKo = '';
  for (const d of dropsCfg) {
    const rr = R * d.rr;
    for (const k of [1, 1.08, 0.92, 1.15]) {
      const reach = Math.min(R * d.d * k, room(d.a) - rr * 2.4 - 0.8);
      if (reach < R + 2.4) continue;
      const head = at(c, d.a, reach);
      const outline = droplet(head, rr, d.tail, rr * 2.55);
      if (outline.every((q) => dist(c, q) < room(angleOf(c, q)) - 0.6 && !blocked(q, allStreams))) {
        dropFill += poly(outline);
        dropKo += poly(outline.map((q) => lerp(head, q, 1 + 1.1 / Math.max(0.5, dist(head, q)))));
        break;
      }
    }
  }
  p.add(dropFill, 'fill');

  // Knockout so the card plate's lines stop short of the ring, streams and droplets.
  const growRibbon = (rb: typeof r0) =>
    poly([
      ...rb.left.map((q, i) => lerp(rb.spine[i], q, 1 + 1.1 / Math.max(0.6, dist(rb.spine[i], q)))),
      ...rb.right
        .slice(0, -1)
        .reverse()
        .map((q, idx) => {
          const i = rb.n - 1 - idx;
          return lerp(rb.spine[i], q, 1 + 1.1 / Math.max(0.6, dist(rb.spine[i], q)));
        }),
    ]);
  p.knockout += disc(c, R + 1.4) + growRibbon(r0) + growRibbon(r1) + dropKo;
};

// ---- the blood-moon bat crest (sign) -------------------------------------------

/** An upright pointed blood drop about `c`, tip at `topY * r`, round belly centered at `cy * r` with radius `rx * r`. */
function bloodDrop(c: Pt, r: number, topY: number, cy: number, rx: number): Pt[] {
  const head: Pt = [c[0], c[1] + cy * r];
  const tip: Pt = [c[0], c[1] + topY * r];
  const rr = rx * r;
  const len = (cy - topY) * r;
  const tang = (Math.acos(Math.min(0.99, rr / len)) * 180) / Math.PI;
  const leftSide = bow(tip, at(head, -tang, rr), -r * 0.025, 8);
  const arcPts = Array.from({ length: 17 }, (_, i) => at(head, 360 - tang - ((360 - 2 * tang) * i) / 16, rr));
  const rightSide = bow(at(head, tang, rr), tip, -r * 0.025, 8);
  return [...leftSide, ...arcPts.slice(1, -1), ...rightSide.slice(0, -1)];
}

/**
 * The Sanguar's sign: a solemn gothic heraldic vampire bat soaring above a
 * slender upturned blood-moon crescent that cradles a bright drop of blood.
 */
const bloodMoonBatSign: Sign = (p, c, r) => {
  const scale = 0.92;
  const yOff = -0.22;
  const X = (x: number, y: number): Pt => [c[0] + x * r * scale, c[1] + (y * scale + yOff) * r];

  let outline = '';
  let ribs = '';
  let shade = '';

  // Narrow angular head with swept gothic ears and a pointed V-torso.
  const [shL, earL, crown, earR, shR] = [X(-0.12, -0.26), X(-0.18, -0.78), X(0, -0.44), X(0.18, -0.78), X(0.12, -0.26)];
  const [hipL, tail, hipR] = [X(-0.075, 0.14), X(0, 0.36), X(0.075, 0.14)];
  outline += `M${[...bow(shL, earL, -r * 0.03 * scale, 5), crown, ...bow(earR, shR, -r * 0.03 * scale, 5)].map(pt).join('L')}`;
  outline += `M${[hipL, tail, hipR].map(pt).join('L')}`;
  ribs += line(X(0, -0.22), X(0, 0.24));

  // Swept cathedral-arch bat wings, carpal spurs and radial wing-ribs; airy shading on the right side turned from the light.
  for (const s of [-1, 1] as const) {
    const sh = X(s * 0.12, -0.26);
    const wrist = X(s * 0.44, -0.62);
    const spur = X(s * 0.42, -0.82);
    const tip1 = X(s * 1.08, -0.58);
    const tip2 = X(s * 0.9, 0.1);
    const tip3 = X(s * 0.54, 0.36);
    const hip = X(s * 0.075, 0.14);

    const wTop1 = bow(sh, wrist, -s * r * 0.05 * scale, 5);
    const wTop2 = bow(wrist, tip1, s * r * 0.13 * scale, 10);
    const sc1 = bow(tip1, tip2, -s * r * 0.12 * scale, 8);
    const sc2 = bow(tip2, tip3, -s * r * 0.11 * scale, 8);
    const sc3 = bow(tip3, hip, -s * r * 0.09 * scale, 6);
    outline += `M${[...wTop1, ...wTop2.slice(1), ...sc1.slice(1), ...sc2.slice(1), ...sc3.slice(1)].map(pt).join('L')}`;

    ribs += line(wrist, spur) + line(wrist, tip2) + line(wrist, tip3);
    if (s > 0) {
      for (const t of [0.28, 0.48, 0.68, 0.85]) {
        const a = lerp(wrist, tip2, t);
        const b = lerp(wrist, tip3, t);
        shade += line(lerp(a, b, 0.2), lerp(a, b, 0.82));
      }
      shade += line(X(0.045, -0.16), X(0.045, 0.14));
    }
  }

  // Slender upturned blood-moon crescent cleanly separated beneath the wings, hatched down its right shadow side.
  const crC: Pt = [c[0], c[1] + r * 0.08];
  const crR = r * 0.88;
  const crOut = Array.from({ length: 29 }, (_, i) => at(crC, 112 + (136 * i) / 28, crR));
  const crIn = Array.from({ length: 29 }, (_, i) => {
    const t = i / 28;
    return at(crC, 248 - 136 * t, crR - r * 0.15 * Math.sin(t * Math.PI) ** 0.85);
  });
  outline += poly([...crOut, ...crIn.slice(1, -1)]);

  for (const a of [130, 144, 158, 172]) {
    const t = (a - 112) / 136;
    const thk = r * 0.15 * Math.sin(t * Math.PI) ** 0.85;
    if (thk > 0.85) shade += line(at(crC, a, crR - 0.35), at(crC, a, crR - thk + 0.35));
  }

  p.add(outline, 'sign');
  p.add(ribs, 'hair');
  p.add(shade, 'hatch');

  // Narrow slanted vampiric eye glints and the single bright drop of blood cradled in the crescent.
  const eye = (s: 1 | -1) => poly([X(s * 0.02, -0.32), X(s * 0.095, -0.39), X(s * 0.08, -0.31)]);
  p.add(poly(bloodDrop(c, r, 0.22, 0.56, 0.135)) + eye(-1) + eye(1), 'fill');
};

export const seals: AuraSeal = { seal: sanguarSeal, sign: bloodMoonBatSign };
