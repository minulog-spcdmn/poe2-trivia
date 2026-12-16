// The Karui Sea aura's seal and sign (lib/auraEngraving: the seal in Sol's
// place on the face and at the back's heart, the sign in Luna's place).
//
// The aura churns the Ngamakanui sea round its wearer: dark swells breaking
// into foaming crests over carved pounamu koru, lit from within by the
// ancestral spirits (fx/auras/karui.ts). So the seal is a great Karui wave
// breaking over a carved koru, and the sign is a Karui waka-prow crest
// (tauihu) of twin koru unfurling from a cutwater blade.
//
// The seal: inside its double ring, a level sea trough hatched in fine
// horizontal strokes; rising from the left out of the trough, a monumental
// breaking crest sweeps up and over the ring, breaking out past its upper
// rim in three curving foam tongues and flung spray drops. Smooth
// longitudinal strokes crowd toward the dark concave underside of the curl,
// leaving the sunlit shoulder clean. Framed in the open hollow under the
// arch of the wave sits a carved Karui koru spiral round a bright spirit
// bead. Tried before it: a single ring-hugging wave (hid the ring and read
// as a spiked worm) and twin coiling crests (too close to Chayula's
// swirling streams).
//
// The sign: the carved pounamu prow-crest of a Karui war canoe cleaving the
// Ngamakanui sea. A diamond-faceted cutwater blade stands upright with a
// luminous ancestral eye at its heart and its shadowed right facet hatched;
// from behind its waist two carved koru wave-scrolls unfurl outward and curl
// tight round bright spirit beads. Tried before it: a single koru pendant
// (read as an ammonite fossil or snail shell at 28 px) and a pounamu
// hei matau fishhook (read as a letter b or U at the picker's small size).

import { angleOf, at, lerp, line, pt, ring, type Pt } from '../arcane.ts';
import { blade, bow, cutLine, disc, dist, inPoly, LIGHT, piecesOf, poly, ringCuts, sealRing, type AuraSeal, type Clear, type Seal, type Sign } from './kit.ts';

const open = (ps: Pt[]) => `M${ps.map(pt).join('L')}`;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A smooth band along `spine`, `wL(t)` to the left of travel and `wR(t)` to the right: its two edges and closed outline. */
function ribbon(spine: Pt[], wL: (t: number) => number, wR: (t: number) => number) {
  const n = spine.length - 1;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const [a, b] = [spine[Math.max(0, i - 1)], spine[Math.min(n, i + 1)]];
    const L = dist(a, b) || 1;
    const nrm: Pt = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    const t = i / n;
    const m = spine[i];
    left.push([m[0] + nrm[0] * wL(t), m[1] + nrm[1] * wL(t)]);
    right.push([m[0] - nrm[0] * wR(t), m[1] - nrm[1] * wR(t)]);
  }
  return { left, right, outline: [...left, ...right.slice(0, -1).reverse()] };
}

/** A teardrop spray drop: round head at `head` of radius `r`, drawn back to a point along `backDeg` of length `len`. */
function dropPoly(head: Pt, r: number, backDeg: number, len: number): Pt[] {
  const tip = at(head, backDeg, len);
  const tang = (Math.acos(Math.min(0.95, r / len)) * 180) / Math.PI;
  return [tip, ...Array.from({ length: 13 }, (_, i) => at(head, backDeg + tang + ((360 - 2 * tang) * i) / 12, r))];
}

/** Points along a spiral about `o`, from `r0` at `a0` to `r1` at `a1` (degrees clockwise from top). */
function spiral(o: Pt, a0: number, a1: number, r0: number, r1: number, n: number, pow = 1): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return at(o, mix(a0, a1, t), mix(r0, r1, t ** pow));
  });
}

/** Resamples polyline `ps` to `count` evenly indexed points. */
function resample(ps: Pt[], count: number): Pt[] {
  return Array.from({ length: count }, (_, i) => {
    const u = (i / (count - 1)) * (ps.length - 1);
    const j = Math.min(ps.length - 2, Math.floor(u));
    return lerp(ps[j], ps[j + 1], u - j);
  });
}

/** The parts of the line `p..q` inside polygon `ps`, less any `holes`. */
function within(p: Pt, q: Pt, ps: Pt[], ...holes: Pt[][]) {
  const ts = [0, 1];
  const d1: Pt = [q[0] - p[0], q[1] - p[1]];
  for (const rg of [ps, ...holes]) {
    for (let i = 0; i < rg.length; i++) {
      const [a, b] = [rg[i], rg[(i + 1) % rg.length]];
      const d2: Pt = [b[0] - a[0], b[1] - a[1]];
      const den = d1[0] * d2[1] - d1[1] * d2[0];
      if (Math.abs(den) < 1e-12) continue;
      const t = ((a[0] - p[0]) * d2[1] - (a[1] - p[1]) * d2[0]) / den;
      const u = ((a[0] - p[0]) * d1[1] - (a[1] - p[1]) * d1[0]) / den;
      if (t > 0 && t < 1 && u >= 0 && u < 1) ts.push(t);
    }
  }
  ts.sort((x, y) => x - y);
  let d = '';
  for (let i = 0; i + 1 < ts.length; i++) {
    if (ts[i + 1] - ts[i] < 1e-3) continue;
    const m = lerp(p, q, (ts[i] + ts[i + 1]) / 2);
    if (inPoly(m, ps) && !holes.some((h) => inPoly(m, h))) d += line(lerp(p, q, ts[i]), lerp(p, q, ts[i + 1]));
  }
  return d;
}

/**
 * The Karui Sea's seal: a great Ngamakanui breaking wave rising from a
 * hatched sea trough inside the ring, arching up and breaking out past the
 * upper-right rim in three curved foam tongues and flung spray drops, with a
 * carved Karui koru spiral gleaming inside the hollow beneath its curl.
 */
const karuiSeal: Seal = (p, c, R, room) => {
  const X = (x: number, y: number): Pt => [c[0] + x * R, c[1] + y * R];

  // Fit the breaking crown cleanly inside the room above and to the upper right
  // (on the tall face, the nameplate sits to the right of Sol's spandrel).
  const cap = Math.min(1.42, (room(-10) - 1.2) / R, (room(20) - 1.2) / R, (room(45) - 1.2) / R);
  const s = Math.max(0.72, cap / 1.42);

  // The sea trough's level line across the lower third of the ring.
  const seaY = 0.42;
  const seaHalf = Math.sqrt(Math.max(0, (R - 1.8) ** 2 - (seaY * R) ** 2));
  const seaSurf = bow([c[0] - seaHalf, c[1] + seaY * R], [c[0] + seaHalf, c[1] + seaY * R], R * 0.06, 16);
  // Sample the sea surface y at a given x (in radii) so the wave's foot sits flush on the water.
  const surfAt = (rx: number): Pt => {
    const x = c[0] + rx * R;
    for (let i = 0; i < seaSurf.length - 1; i++) {
      if (seaSurf[i][0] <= x && x <= seaSurf[i + 1][0]) {
        return lerp(seaSurf[i], seaSurf[i + 1], (x - seaSurf[i][0]) / (seaSurf[i + 1][0] - seaSurf[i][0] || 1));
      }
    }
    return X(rx, seaY);
  };

  // The wave's outer back: sweeps from the lower-left trough up over the top of
  // the ring and hooks clockwise down-right into a sharp overhanging lip.
  const backA = surfAt(-0.84);
  const crown = X(0.04, -1.24 * s);
  const lipTip = X(0.92 * s, -0.34 * s);
  const outer = [...bow(backA, crown, R * 0.4, 20), ...bow(crown, lipTip, R * 0.34 * s, 18).slice(1)];

  // Its concave inner barrel: rises steeply from the trough, arches deeply
  // under the crown, and meets the overhanging lip tip.
  const footIn = surfAt(-0.3);
  const barrelTop = X(0.04, -0.6 * s);
  const inner = [...bow(footIn, barrelTop, R * 0.24, 16), ...bow(barrelTop, lipTip, R * 0.26 * s, 16).slice(1)];
  const wavePoly = [...outer, ...inner.slice(0, -1).reverse()];

  // Three curved copperplate foam tongues peeling forward off the breaking crest.
  const talonSpecs = [
    { root: outer[19], tip: X(0.76 * s, -1.2 * s), bend: 0.24, hw: 0.1 },
    { root: outer[26], tip: X(1.26 * s, -0.74 * s), bend: 0.24, hw: 0.095 },
    { root: outer[31], tip: X(1.26 * s, -0.14 * s), bend: 0.2, hw: 0.08 },
  ];
  const talons = talonSpecs.flatMap(({ root, tip, bend, hw }) => {
    const a = angleOf(c, tip);
    const maxR = room(a) - 1.0;
    const clampedTip = dist(c, tip) > maxR ? at(c, a, maxR) : tip;
    if (dist(root, clampedTip) < 2) return [];
    const sp = bow(root, clampedTip, bend * dist(root, clampedTip), 10);
    return [{ ...blade(sp, R * hw, 0.72), sp, tip: clampedTip }];
  });

  // Flung spray drops arcing ahead of the breaking crest.
  const drops = [
    { a: 32, d: 1.56 * s, r: 0.065 },
    { a: 55, d: 1.58 * s, r: 0.072 },
    { a: 78, d: 1.44 * s, r: 0.052 },
  ].flatMap(({ a, d, r }) => {
    const rad = Math.min(R * d, room(a) - 1.0);
    if (rad < R * 1.12) return [];
    const head = at(c, a, rad);
    const polyD = dropPoly(head, R * r, a + 115, R * r * 3.0);
    return polyD.every((q) => dist(c, q) < room(angleOf(c, q)) - 0.6) ? [{ head, r: R * r, poly: polyD }] : [];
  });

  // The double seal ring, cut cleanly where the wave and foam break over it.
  const front: Clear = {
    polys: [wavePoly, ...talons.flatMap((t) => piecesOf(t.left, t.right))],
    holes: [],
    pad: 0.65,
  };
  sealRing(p, c, R, ringCuts(c, R, front));

  // The trough's surface and horizontal copperplate water hatching below it.
  let seaLine = '';
  for (let i = 0; i < seaSurf.length - 1; i++) seaLine += cutLine(seaSurf[i], seaSurf[i + 1], front);
  p.add(seaLine, 'thin');

  let waterHatch = '';
  const rIn = R - 2.0;
  for (let y = seaY * R + 1.3; y < rIn - 0.8; y += 1.2) {
    const hw = Math.sqrt(Math.max(0, rIn * rIn - y * y));
    if (hw < 1.5) continue;
    waterHatch += cutLine([c[0] - hw, c[1] + y], [c[0] + hw, c[1] + y], front);
  }
  p.add(waterHatch, 'hatch');

  // The carved Karui koru spiral nestled in the open hollow under the wave's arch.
  const koruC = X(0.24, 0.04);
  const koruSp = spiral(koruC, 195, 505, R * 0.34, R * 0.11, 28, 0.9);
  const koruRib = ribbon(
    koruSp,
    (t) => R * (0.052 * (1 - 0.42 * t)),
    (t) => R * (0.052 * (1 - 0.42 * t)),
  );
  const bulbR = R * 0.115;
  const kClear: Clear = { polys: [wavePoly], holes: [{ c: koruC, r: bulbR + 0.2 }], pad: 0.4 };
  let koruD = '';
  for (const side of [koruRib.left, koruRib.right]) {
    for (let i = 0; i < side.length - 1; i++) koruD += cutLine(side[i], side[i + 1], kClear);
  }
  koruD += line(koruRib.left[0], koruRib.right[0]);
  p.add(koruD + ring(koruC, bulbR), 'thin');
  p.add(disc(koruC, bulbR * 0.48), 'fill');

  // Wave and foam-tongue outlines, open where the tongues peel from the crest.
  const talonClear: Clear = { polys: talons.flatMap((t) => piecesOf(t.left, t.right)), holes: [], pad: 0 };
  const waveClear: Clear = { polys: [wavePoly], holes: [], pad: 0 };
  let waveEdges = '';
  for (let i = 0; i < outer.length - 1; i++) waveEdges += cutLine(outer[i], outer[i + 1], talonClear);
  waveEdges += open(inner) + line(outer[0], inner[0]);
  for (const t of talons) {
    for (let i = 0; i < t.left.length - 1; i++) waveEdges += cutLine(t.left[i], t.left[i + 1], waveClear);
    for (let i = 0; i < t.right.length - 1; i++) waveEdges += cutLine(t.right[i], t.right[i + 1], waveClear);
  }
  p.add(waveEdges, 'thin');

  // Longitudinal copperplate flow-lines modeling the dark concave barrel
  // (crowding toward the underside, leaving the upper-left back sunlit).
  const oS = resample(outer, 30);
  const iS = resample(inner, 30);
  p.add(open(oS.slice(3, -3).map((q, k) => lerp(q, iS[k + 3], 0.22))), 'hair');
  let flowLines = '';
  for (const frac of [0.46, 0.62, 0.76, 0.88]) {
    flowLines += open(oS.slice(2, -2).map((q, k) => lerp(q, iS[k + 2], frac)));
  }
  for (const t of talons) {
    const mid = Math.floor(t.sp.length / 2);
    const dark = (t.left[mid][0] - t.sp[mid][0]) * LIGHT[0] + (t.left[mid][1] - t.sp[mid][1]) * LIGHT[1] < 0 ? t.left : t.right;
    flowLines += open(t.sp.slice(1, -1).map((q, k) => lerp(q, dark[k + 1], 0.48)));
  }
  p.add(flowLines, 'hatch');
  p.add(drops.map((d) => poly(d.poly)).join(''), 'fill');

  // Knockout: what the card's spandrel hatching and back glory stop short of.
  const growPoly = (ps: Pt[], g: number) => poly(ps.map((q) => lerp(c, q, 1 + g / Math.max(1, dist(c, q)))));
  p.knockout +=
    disc(c, R + 1.4) +
    growPoly(wavePoly, 1.1) +
    talons.map((t) => growPoly(t.outline, 1.1)).join('') +
    drops.map((d) => disc(d.head, d.r + 1.2)).join('');
};

/**
 * The Karui Sea's sign: a carved pounamu waka-prow crest (tauihu). An upright
 * diamond-faceted cutwater blade holds a bright ancestral eye at its heart
 * with its right facet hatched; two carved koru wave-scrolls unfurl outward
 * from behind its waist and curl tight round luminous spirit beads.
 */
const wakaProwSign: Sign = (p, c, r) => {
  const X = (x: number, y: number): Pt => [c[0] + x * r, c[1] + y * r];

  const prow = [
    X(0, -1.0),
    X(0.21, -0.44),
    X(0.14, 0.06),
    X(0.21, 0.38),
    X(0, 0.96),
    X(-0.21, 0.38),
    X(-0.14, 0.06),
    X(-0.21, -0.44),
  ];

  let scrollEdges = '';
  let shade = '';
  for (const s of [1, -1] as const) {
    const sc = X(s * 0.56, -0.02);
    const sp: Pt[] = Array.from({ length: 34 }, (_, i) => {
      const t = i / 33;
      const a = s > 0 ? 215 - t * 340 : 145 + t * 340;
      const rx = r * (0.54 * (1 - 0.68 * t ** 0.88));
      const ry = r * (0.64 * (1 - 0.68 * t ** 0.88));
      const rad = (a * Math.PI) / 180;
      return [sc[0] + rx * Math.sin(rad), sc[1] - ry * Math.cos(rad)] as Pt;
    });
    const rib = ribbon(
      sp,
      (t) => r * (0.125 * (1 - 0.38 * t)),
      (t) => r * (0.105 * (1 - 0.38 * t)),
    );
    const bulb = sp.at(-1)!;
    const bulbR = r * 0.13;
    const scClear: Clear = { polys: [prow], holes: [{ c: bulb, r: bulbR + 0.15 }], pad: 0.35 };
    for (const side of [rib.left, rib.right]) {
      for (let i = 0; i < side.length - 1; i++) scrollEdges += cutLine(side[i], side[i + 1], scClear);
    }
    scrollEdges += ring(bulb, bulbR);
    p.add(disc(bulb, bulbR * 0.48), 'fill');

    // One-sided carved bevel shade along the spiral's shadowed side.
    const flow = sp.slice(2, -4).map((q, idx) => {
      const i = idx + 2;
      const [a, b] = [sp[i - 1], sp[i + 1]];
      const L = dist(a, b) || 1;
      const nrm: Pt = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      const dark = nrm[0] * LIGHT[0] + nrm[1] * LIGHT[1] < 0 ? rib.left[i] : rib.right[i];
      return lerp(q, dark, 0.52);
    });
    for (let i = 0; i < flow.length - 1; i++) shade += cutLine(flow[i], flow[i + 1], scClear);
  }

  p.add(scrollEdges, 'sign');
  p.add(poly(prow), 'sign');

  // Ancestral spirit eye lozenge & sharp vertical bevel ridge.
  const eye = [X(0, -0.34), X(0.095, -0.09), X(0, 0.16), X(-0.095, -0.09)];
  p.add(poly(eye), 'fill');
  p.add(line(X(0, -0.96), X(0, -0.4)) + line(X(0, 0.22), X(0, 0.92)), 'hair');

  // Right facet of the cutwater hatched (turned away from the upper-left light).
  const rightFacet = [X(0, -1.0), X(0.21, -0.44), X(0.14, 0.06), X(0.21, 0.38), X(0, 0.96)];
  const eyePad = [X(0, -0.42), X(0.13, -0.09), X(0, 0.24), X(-0.13, -0.09)];
  for (let y = -0.84; y <= 0.84; y += 0.12) {
    shade += within(X(0.01, y), X(0.25, y), rightFacet, eyePad);
  }
  p.add(shade, 'hatch');
};

export const seals: AuraSeal = { seal: karuiSeal, sign: wakaProwSign };
