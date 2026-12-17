// The Ezomyte aura's seal and sign (lib/auraEngraving: the seal in Sol's
// place on the face and at the back's heart, the sign in Luna's place).
//
// Ezomyr's heraldic emblem is the wolf: the Crest of Ezomyr, Wulfsbane and
// Count Geonor, the Mad Wolf of Ogham. The aura itself (fx/auras/ezomyte.ts)
// is a spirit direwolf prowling round the wearer in Ogham's freezing mist,
// lunging across the token to carve a razor crescent of Lunar Assault.
//
// The seal is the spirit wolf in its Lunar Assault: a fierce direwolf head
// in profile lunging to the right (toward the card's arch), its ears and
// wind-swept Ezomyte mane locks breaking cleanly out past the double ring,
// its eye cut bright, its jaws parted with sharp canines; and sweeping ahead
// of its lunge, Count Geonor's Lunar Assault, a tapering faceted crescent of
// cold moonlight breaking boldly out of the ring over the arch, hatched down
// its inner bevel, with frost shards flung off its leading edge. A wolf
// facing left read away from the arch, and a symmetric bottom crescent
// echoed the card back's moons; lunging right into an asymmetric sweeping
// slash gives both the face and the back a clear forward thrust.
//
// The sign is the Crest of Ezomyr: a front-facing heraldic direwolf head,
// its tall curved wolf ears rising high, its cheek ruff sweeping out in two
// layered fur locks either side, its furrowed brow over slanted bright eyes,
// its narrow tapered muzzle ending in a dark-framed nose shield, shaded down
// the right side turned from the light. Tried before it: a howling profile
// wolf with a moon (the tiny moon read as a horn on the snout at 26 px) and
// a bound wolf fang over a crescent (read as a claw or feather at small
// size, not distinctly Ezomyte).

import { angleOf, at, lerp, line, pt, type Pt } from '../arcane.ts';
import { bow, cutLine, disc, dist, LIGHT, piecesOf, poly, ringCuts, sealRing, type AuraSeal, type Clear, type Seal, type Sign } from './kit.ts';

const open = (ps: Pt[]) => `M${ps.map(pt).join('L')}`;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Chains bowed circular-arc segments into one polyline: each step gives [point, bowOffset, subdivisions]. */
function chain(segs: readonly (readonly [Pt, number?, number?])[]): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i + 1 < segs.length; i++) {
    const [p0, s = 0, n = 6] = segs[i];
    const [p1] = segs[i + 1];
    const seg = bow(p0, p1, s, n);
    pts.push(...(i === 0 ? seg : seg.slice(1)));
  }
  return pts;
}

/** Where the line `o` across `n`, running along `u`, lies inside `shape`: spans along `u`. */
function spans(shape: Pt[][], n: Pt, u: Pt, o: number): [number, number][] {
  const ts: number[] = [];
  for (const ps of shape) {
    ps.forEach((a, i) => {
      const b = ps[(i + 1) % ps.length];
      const [na, nb] = [a[0] * n[0] + a[1] * n[1], b[0] * n[0] + b[1] * n[1]];
      if (na <= o === nb <= o) return;
      const s = (o - na) / (nb - na);
      ts.push(a[0] * u[0] + a[1] * u[1] + s * (b[0] * u[0] + b[1] * u[1] - (a[0] * u[0] + a[1] * u[1])));
    });
  }
  ts.sort((x, y) => x - y);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i += 2) out.push([ts[i], ts[i + 1]]);
  return out;
}

/** The spans of `a` left once `b`'s are taken out. */
function without(a: [number, number][], b: [number, number][]): [number, number][] {
  let out = a;
  for (const [b0, b1] of b) {
    out = out.flatMap(([a0, a1]): [number, number][] =>
      b1 <= a0 || b0 >= a1 ? [[a0, a1]] : [...(b0 > a0 ? [[a0, b0] as [number, number]] : []), ...(b1 < a1 ? [[b1, a1] as [number, number]] : [])],
    );
  }
  return out;
}

/**
 * The side of `shape` turned away from the upper-left light, hatched in
 * strokes running with the light, `gap` apart, `depth` deep, stopping `pad`
 * short of the edges.
 */
function shadeShadow(shape: Pt[], depth: number, gap: number, pad: number) {
  const out = [shape];
  const lit = [shape.map(([x, y]): Pt => [x + LIGHT[0] * depth, y + LIGHT[1] * depth])];
  const u: Pt = [-LIGHT[0], -LIGHT[1]];
  const n: Pt = [-u[1], u[0]];
  const across = shape.map((q) => q[0] * n[0] + q[1] * n[1]);
  const [lo, hi] = [Math.min(...across), Math.max(...across)];
  let d = '';
  for (let o = lo + gap / 2; o < hi; o += gap) {
    const P = (t: number): Pt => [n[0] * o + u[0] * t, n[1] * o + u[1] * t];
    for (const [t0, t1] of without(spans(out, n, u, o), spans(lit, n, u, o))) {
      if (t1 - t0 < pad * 2.4) continue;
      d += line(P(t0 + pad), P(t1 - pad));
    }
  }
  return d;
}

// ---- the seal: Spirit Wolf & Lunar Assault -------------------------------------

/**
 * Count Geonor's Lunar Assault: an asymmetric tapering crescent blade
 * sweeping from `a0` to `a1` (degrees clockwise from the top), swelling
 * boldly past the ring at `peakT` up to `reach * R` (within `room`).
 */
function lunarSlash(c: Pt, R: number, room: (a: number) => number, a0: number, a1: number, peakT: number, reach: number, width: number) {
  const N = 40;
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  const mid: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = mix(a0, a1, t);
    const u = t < peakT ? 0.5 * (t / peakT) : 0.5 + 0.5 * ((t - peakT) / (1 - peakT));
    const env = Math.sin(Math.PI * u) ** 0.8;
    const wEnv = Math.sin(Math.PI * u) ** 0.88;
    const lim = room(a) - 1.0;
    // Starts cleanly at the lower-left ring rim, whips far out over the arch,
    // and tapers to a needle point curving past the upper-right rim.
    const baseR = mix(R * 0.92, R * 1.04, t);
    const ro = Math.min(lim, baseR + (R * reach - baseR) * env);
    const w = R * width * wEnv;
    const ri = Math.max(R * 0.56, ro - w);
    outer.push(at(c, a, ro));
    inner.push(at(c, a, ri));
    mid.push(at(c, a, ro - w * 0.42));
  }
  return { outline: [...outer, ...inner.slice(1, -1).reverse()], outer, inner, mid };
}

/**
 * The Ezomyte's seal: the Spirit Wolf of Ezomyr lunging forward in its ring,
 * ears and wind-swept mane locks breaking cleanly past the rim behind, and
 * Count Geonor's Lunar Assault crescent slashing boldly ahead of its jaws
 * over the arch, throwing off crisp shards of frost.
 */
const wolfSeal: Seal = (p, c, R, room) => {
  // Local wolf frame: lunges right (+x) tilted slightly down (+10 deg) toward
  // the arch, scaled so the near ear and longest mane lock break cleanly
  // through the double ring instead of tangentially grazing it.
  const rot = (10 * Math.PI) / 180;
  const [cr, sr] = [Math.cos(rot), Math.sin(rot)];
  const sR = R * 1.09;
  const [ox, oy] = [c[0] - 0.1 * R, c[1] - 0.08 * R];
  // Local -lx maps right (mirroring the canonical left-facing profile cleanly).
  const X = (lx: number, ly: number): Pt => {
    const x0 = -lx;
    return [ox + (x0 * cr - ly * sr) * sR, oy + (x0 * sr + ly * cr) * sR];
  };
  const B = (s: number) => -s * sR;
  const clamp = (q: Pt): Pt => {
    const d = dist(c, q);
    const a = angleOf(c, q);
    const lim = room(a) - 1.2;
    return d > lim ? at(c, a, lim) : q;
  };

  // Sculpted direwolf head & three wind-swept Ezomyte mane locks (Wulfsbane / Crest of Ezomyr).
  const wolf = chain([
    [X(-0.77, -0.05), B(-0.02), 3], // nose tip
    [X(-0.69, -0.15), B(-0.02), 5], // top of nose
    [X(-0.39, -0.21), B(0.03), 5], // strong straight muzzle bridge
    [X(-0.23, -0.35), B(-0.04), 5], // heavy brow stop
    [X(-0.02, -0.43), B(-0.02), 4], // crown
    [X(0.16, -0.9), B(-0.06), 6], // near wolf ear (breaks cleanly through top rim)
    [X(0.25, -0.42), B(-0.03), 4], // ear back base
    [X(0.68, -0.46), B(0.07), 6], // upper nape hackle
    [X(0.46, -0.2), B(-0.05), 6], // tuck 1
    [X(1.04, -0.05), B(0.09), 7], // longest mid mane lock (breaks cleanly through left rim)
    [X(0.58, 0.16), B(-0.05), 6], // tuck 2
    [X(0.86, 0.42), B(0.08), 7], // lower mane wave
    [X(0.42, 0.46), B(-0.05), 5], // tuck 3
    [X(0.32, 0.7), B(0.06), 5], // chest hackle
    [X(0.02, 0.46), B(0.03), 5], // throat
    [X(-0.28, 0.36), B(-0.03), 4], // chin ruff
    [X(-0.62, 0.27), B(-0.01), 3], // lower jaw tip
    [X(-0.6, 0.19), 0, 2], // lower lip
    [X(-0.52, 0.18), 0, 2], // lower canine front
    [X(-0.5, 0.09), 0, 2], // lower canine tip
    [X(-0.45, 0.17), 0, 2], // behind lower canine
    [X(-0.22, 0.14), B(-0.02), 4], // mouth corner
    [X(-0.44, 0.04), 0, 2], // behind upper canine
    [X(-0.54, 0.11), 0, 2], // upper canine tip
    [X(-0.59, 0.01), B(-0.02), 3], // upper lip front
    [X(-0.73, 0.03), 0, 2], // under nose
    [X(-0.77, -0.05)],
  ])
    .slice(0, -1)
    .map(clamp);

  // Far ear peeking cleanly behind the brow inside the ring.
  const farEar = chain([
    [X(-0.18, -0.37), B(-0.02), 4],
    [X(-0.05, -0.74), B(-0.05), 5],
    [X(0.08, -0.41)],
  ]).map(clamp);

  // Count Geonor's Lunar Assault sweeping ahead of the lunge and breaking out over the arch.
  const cres = lunarSlash(c, R, room, 224, 54, 0.64, 1.76, 0.28);
  const cresPieces = piecesOf(cres.outer, cres.inner);

  // Double seal ring, broken cleanly wherever the wolf, ear or crescent cross it.
  const over: Clear = { polys: [wolf, farEar, ...cresPieces], holes: [], pad: 0.7 };
  sealRing(p, c, R, ringCuts(c, R, over));

  // Lunar Assault crescent: edges, central bevel ridge, and copperplate hatching down its inner bevel.
  const wolfClear: Clear = { polys: [wolf], holes: [], pad: 0.6 };
  let cresEdges = '';
  for (const side of [cres.outer, cres.inner]) {
    for (let i = 0; i + 1 < side.length; i++) cresEdges += cutLine(side[i], side[i + 1], wolfClear);
  }
  let cresRidge = '';
  for (let i = 3; i + 2 < cres.mid.length; i++) cresRidge += cutLine(cres.mid[i], cres.mid[i + 1], wolfClear);
  let cresHatch = '';
  let last: Pt | null = null;
  const step = Math.max(0.62, R * 0.04);
  for (let i = 3; i < cres.mid.length - 2; i++) {
    if (last && dist(cres.mid[i], last) < step) continue;
    const p0 = lerp(cres.mid[i], cres.inner[i], 0.16);
    const p1 = lerp(cres.mid[i], cres.inner[i], 0.86);
    if (dist(p0, p1) > 0.55) {
      cresHatch += cutLine(p0, p1, wolfClear);
      last = cres.mid[i];
    }
  }
  p.add(cresEdges, 'thin');
  p.add(cresRidge, 'hair');
  p.add(cresHatch, 'hatch');

  // Crisp frost shards flung off the leading edge of the Lunar Assault slash.
  let shards = '';
  let shardKo = '';
  for (const { a, d, s, dirOff } of [
    { a: 74, d: 1.6, s: 0.12, dirOff: -74 },
    { a: 102, d: 1.86, s: 0.105, dirOff: -78 },
    { a: 132, d: 1.84, s: 0.085, dirOff: -82 },
  ]) {
    const m = at(c, a, R * d);
    if (dist(c, m) + R * s * 1.5 > room(a) - 1) continue;
    const dir = a + dirOff;
    shards += poly([at(m, dir, R * s * 1.45), at(m, dir + 90, R * s * 0.42), at(m, dir + 180, R * s * 1.45), at(m, dir - 90, R * s * 0.42)]);
    shardKo += disc(m, R * s * 1.5 + 1.1);
  }
  p.add(shards, 'fill');

  // The wolf: far ear, head and mane outline, curved fur-flow lines, bright eye, one-sided hatching.
  p.add(open(farEar), 'thin');
  p.add(poly(wolf), 'thin');
  const detail = [
    chain([
      [X(-0.46, -0.18), B(-0.02), 4],
      [X(-0.24, -0.28), B(-0.03), 4],
      [X(-0.04, -0.22)],
    ]),
    bow(X(-0.58, -0.07), X(-0.41, -0.08), B(-0.02), 4),
    chain([
      [X(-0.18, 0.24), B(0.04), 5],
      [X(0.16, 0.24), B(0.05), 5],
      [X(0.5, 0.14)],
    ]),
    bow(X(0.1, -0.32), X(0.82, -0.06), B(-0.07), 6),
    bow(X(0.16, -0.02), X(0.7, 0.34), B(-0.06), 6),
    bow(X(0.07, -0.44), X(0.15, -0.75), B(-0.02), 4),
  ];
  p.add(detail.map(open).join(''), 'hair');
  // Lit predator almond eye, cut solid bright ink.
  p.add(poly([X(-0.36, -0.15), X(-0.21, -0.21), X(-0.1, -0.15), X(-0.23, -0.09)]), 'fill');
  p.add(shadeShadow(wolf, R * 0.16, R * 0.055, R * 0.025), 'hatch');

  // What the plate stops short of: the ring, the wolf, the crescent and the frost shards.
  const expand = (ps: Pt[], pad: number) => poly(ps.map((q) => lerp(c, q, 1 + pad / Math.max(2, dist(c, q)))));
  p.knockout += disc(c, R + 1.4) + expand(wolf, 1.3) + expand(farEar, 1.1) + expand(cres.outline, 1.2) + shardKo;
};

// ---- the sign: Crest of Ezomyr -------------------------------------------------

/**
 * The Ezomyte's sign: the Crest of Ezomyr, a front-facing heraldic direwolf
 * head. Tall curved wolf ears, two layered sweeping cheek-ruff hackles either
 * side, a furrowed brow over slanted bright eyes, a tapered muzzle bridge and
 * bold nose shield, shaded in copperplate hatching down the right side turned
 * from the upper-left light.
 */
const wolfCrest: Sign = (p, c, r) => {
  const X = (x: number, y: number): Pt => [c[0] + x * r, c[1] + y * r];
  const mirror = (q: Pt): Pt => [2 * c[0] - q[0], q[1]];
  const half = chain([
    [X(0, -0.56), -r * 0.02, 4], // poll
    [X(0.2, -0.6), -r * 0.03, 6], // inner ear base
    [X(0.5, -1.04), -r * 0.1, 8], // tall curved wolf ear tip
    [X(0.58, -0.38), -r * 0.03, 5], // temple
    [X(0.88, 0.02), r * 0.06, 6], // sweeping upper cheek hackle
    [X(0.62, 0.2), -r * 0.03, 4], // ruff notch
    [X(0.72, 0.46), r * 0.06, 6], // lower cheek hackle
    [X(0.32, 0.54), -r * 0.04, 6], // jaw side
    [X(0.2, 0.8), -r * 0.03, 4], // muzzle side
    [X(0.08, 0.92), -r * 0.01, 3], // chin
    [X(0, 0.95)], // chin tip
  ]);
  const outline = [...half, ...half.slice(1, -1).reverse().map(mirror)];
  p.add(poly(outline), 'sign');

  // Interior anatomy: ear hollows, furrowed brow, cheek contour, muzzle bridge and chin cleft.
  let detail = '';
  for (const s of [-1, 1] as const) {
    detail += open(bow(X(s * 0.27, -0.52), X(s * 0.45, -0.84), -s * r * 0.03, 5));
    detail += open(bow(X(s * 0.45, -0.84), X(s * 0.49, -0.4), -s * r * 0.05, 5));
    detail += open(
      chain([
        [X(0, -0.18), -s * r * 0.03, 4],
        [X(s * 0.24, -0.34), -s * r * 0.04, 5],
        [X(s * 0.48, -0.22)],
      ]),
    );
    detail += open(bow(X(s * 0.12, 0.46), X(s * 0.56, 0.1), s * r * 0.08, 6));
    detail += open(bow(X(s * 0.09, -0.1), X(s * 0.12, 0.52), s * r * 0.02, 5));
  }
  detail += line(X(0, -0.5), X(0, -0.22)) + line(X(0, 0.74), X(0, 0.91));
  p.add(detail, 'hair');

  // Slanted lit predator eyes and sculpted nose shield, cut solid.
  let fills = '';
  for (const s of [-1, 1] as const) {
    fills += poly([X(s * 0.13, -0.07), X(s * 0.39, -0.19), X(s * 0.31, -0.03), X(s * 0.16, -0.01)]);
  }
  fills += poly([X(0, 0.54), X(0.15, 0.59), X(0.08, 0.74), X(0, 0.78), X(-0.08, 0.74), X(-0.15, 0.59)]);
  p.add(fills, 'fill');

  // Copperplate hatching down the right side turned from the light.
  p.add(shadeShadow(outline, r * 0.22, r * 0.095, r * 0.04), 'hatch');
};

export const seals: AuraSeal = { seal: wolfSeal, sign: wolfCrest };
