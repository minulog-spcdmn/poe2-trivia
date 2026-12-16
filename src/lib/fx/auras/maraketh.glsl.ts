// The maraketh aura in the effects' shaders (shaders.ts): its light,
// `aura_maraketh`, added over the page, and its shade, `shade_maraketh`, laid
// over the page under that light (lib/fx/shade.ts). Both evaluate one unified
// 3D Vastiri scene from the same parameters in the same frame:
//
// 1. A 3D wind-combed Vastiri sandstorm: two-life advected streamlines of
//    desert sand with deep burnt-umber shadowed troughs (in shade, occluding
//    light behind them) and razor-sharp sunlit ochre-gold crests (in light),
//    sweeping round the token and curling a dark-shaded veil over the lower rim.
// 2. Twin 3D wind-whipped Maraketh crimson-and-gold silk pennants: analytical
//    3D undulating and twisting cloth surfaces with exact surface normals,
//    deep oxblood velvet fold troughs and cast shadow on the token rim in
//    shade, backlit saffron-vermilion rim translucency and anisotropic
//    burnished-gold embroidery specular on sunlit wave crests in light.
// 3. A 3D sculpted hammered-bronze Maraketh crescent clasp hugging the
//    lower-windward rim where the primary pennant fastens, with dark patinated
//    bronze bevels, crisp sun-struck gold ridges and a carnelian boss.
// 4. The Horn of the Vastiri (on score and win): 3D perspective-tilted golden
//    sonic shockwaves that part the sandstorm on the same tilted plane,
//    diagonal shafts of Vastiri sunlight breaking from upper-left through the
//    parted dust, and a molten gold wave racing down both pennants.
//
//   q: token face radius (px), sandstorm flow clock (s), pennant wind clock
//      (s), pack(vigor, charge).
//   r: pack(gust, droop), pack(dull, torn), pack(sway, hush), lash (0 none,
//      else side 1..2 + progress 0..0.999).
//   s: horn (0 none, else lev 0..3 * 10 + age s), sun break intensity (0+),
//      come unfurl (0..1).

const SHARED = `
const float MK_TAU = 6.2831853;
const float MK_LIFE = 2.4;
// Consistent 3D desert lighting: scorching Vastiri sun high upper-left.
const vec3 MK_SUN = vec3(-0.487, -0.682, 0.545);
const vec3 MK_HALF = vec3(-0.278, -0.389, 0.878);

// Palette: burnished desert gold, Vastiri sun, rich crimson silk, warm ochre, dark bronze.
const vec3 MK_GOLD = vec3(1.52, 0.96, 0.28);
const vec3 MK_SUNHOT = vec3(2.45, 1.92, 0.98);
const vec3 MK_OCHRE = vec3(1.08, 0.60, 0.20);
const vec3 MK_CRIMSON = vec3(1.32, 0.19, 0.08);
const vec3 MK_BRONZE = vec3(1.15, 0.72, 0.28);

vec2 mk_pair(float v) {
  float a = floor(v);
  return vec2(a / 1000.0, v - a);
}

float mk_wrap(float a) {
  return atan(sin(a), cos(a));
}

struct MkParams {
  float R;
  float tok;
  float px;
  float big;
  float flow;
  float wind;
  float vigor;
  float charge;
  float gust;
  float droop;
  float dull;
  float torn;
  float sway;
  float hush;
  float hornOn;
  float hornLev;
  float hornAge;
  float sun;
  float come;
  float lashSide;
  float lashAge;
};

MkParams mk_params(vec4 q, vec4 r, vec3 s) {
  MkParams m;
  m.R = max(q.x, 1.0);
  m.tok = m.R + 3.0 * sqrt(m.R / 16.0);
  m.px = 1.0 / m.tok;
  m.big = smoothstep(14.0, 36.0, m.R);
  m.flow = q.y;
  m.wind = q.z;
  vec2 vc = mk_pair(q.w);
  m.vigor = vc.x;
  m.charge = vc.y;
  vec2 gd = mk_pair(r.x);
  m.gust = gd.x;
  m.droop = gd.y;
  vec2 dt = mk_pair(r.y);
  m.dull = dt.x;
  m.torn = dt.y;
  vec2 sh = mk_pair(r.z);
  m.sway = sh.x * 2.0 - 1.0;
  m.hush = sh.y;
  m.lashSide = floor(r.w);
  m.lashAge = r.w - m.lashSide;
  m.hornOn = step(0.001, s.x);
  m.hornLev = floor(s.x / 10.0);
  m.hornAge = s.x - m.hornLev * 10.0;
  m.sun = s.y;
  m.come = s.z;
  return m;
}

// Counter-clockwise tilted desert vortex advection: traces u backward along
// streamlines that wrap tightly around the token and peel off into the gale.
vec2 mk_from(vec2 u, float a, float sway) {
  vec2 v = rot2(u, 0.14 - 0.08 * sway);
  vec2 e = vec2(v.x, v.y * 1.56);
  float r = max(length(e), 0.35);
  float ang = (0.78 / (0.42 + 0.52 * r)) * a;
  vec2 o = rot2(e, ang);
  float pull = exp(-0.22 * a * exp(-max(r - 1.0, 0.0) * 1.2));
  return vec2(o.x * pull, (o.y * pull) / 1.56);
}

// Two-life advected wind-combed desert sand:
// x = sculpted billow height, y = crisp wind-combed sand filaments.
vec2 mk_sandSample(vec2 u, float t, float ph, float sway, float seed) {
  vec2 acc = vec2(0.0);
  float w2 = 0.0;
  for (int i = 0; i < 2; i++) {
    float c = t / MK_LIFE + 0.5 * float(i) + ph;
    float cyc = floor(c);
    float a = c - cyc;
    float wgt = 1.0 - abs(2.0 * a - 1.0);
    vec2 o = mk_from(u, a * MK_LIFE, sway);
    vec2 off = vec2(cyc * 7.13 + float(i) * 11.7, cyc * 3.71 + seed * 5.3);
    vec2 eo = vec2(o.x, o.y * 1.56);
    float rho = length(eo);
    float mass = vnoise(o * vec2(1.55, 3.3) + off) - 0.5;
    float ang = atan(eo.y, eo.x) / MK_TAU + 0.075 * mass;
    float fil = pnoise(vec2(ang * 14.0 + off.x * 0.4, rho * 11.5 + off.y), 14.0) - 0.5;
    acc += wgt * vec2(mass + 0.48 * fil, fil + 0.35 * mass);
    w2 += wgt * wgt;
  }
  return acc * inversesqrt(max(w2, 1e-4));
}

// Evaluates the 3D sculpted Vastiri sandstorm at u:
// x = dark dust mass (0..1+), y = sun-facing slope (-1..1), z = combed filament (-1..1), w = lower-rim front veil.
vec4 mk_sand(vec2 u, MkParams m, float seed, float clear) {
  vec2 v = rot2(u, 0.14 - 0.08 * m.sway);
  // Compact on 22-32 px lobby tokens, wider and grander on 96 px hero tokens.
  float rx = mix(1.56, 2.02, m.big) * (1.0 + 0.08 * m.charge) * mix(0.76, 1.0, m.vigor) * mix(0.74, 1.0, m.come);
  float ry = mix(1.15, 1.30, m.big) * mix(0.80, 1.0, m.vigor) * mix(0.76, 1.0, m.come);
  float tight = 1.0 - 0.14 * m.hush;
  float ell = length(vec2(v.x / (rx * tight), v.y / (ry * tight)));
  float lr = length(u);

  // Horn of the Vastiri parts the sandstorm on the 3D tilted elliptical plane.
  float partWave = 0.0;
  float partClear = 0.0;
  if (m.hornOn > 0.5) {
    vec2 ep = vec2(v.x, v.y / 0.52);
    float er = length(ep);
    float p = clamp(m.hornAge / (0.82 + 0.14 * m.hornLev), 0.0, 1.0);
    float easeP = 1.0 - pow(1.0 - p, 2.5);
    float wallR = 0.96 + (1.55 + 0.30 * m.hornLev) * easeP;
    float fade = (1.0 - smoothstep(0.42, 1.0, p)) * smoothstep(0.0, 0.07, p);
    partClear = (1.0 - smoothstep(wallR - 0.42, wallR + 0.04, er)) * fade * 0.85;
    partWave = exp(-pow((er - wallR) / 0.18, 2.0)) * fade * (0.72 + 0.2 * m.hornLev);
  }

  float ph = 0.52 * vnoise(u * 0.85 + seed * 3.7);
  vec2 s0 = mk_sandSample(u, m.flow, ph, m.sway, seed);
  // Hardware screen-space derivative normalized to token radii gives the exact 3D sun slope at zero extra noise cost!
  vec2 du = max(vec2(fwidth(u.x), fwidth(u.y)), vec2(1e-4));
  vec2 grad = vec2(dFdx(s0.x) / du.x, dFdy(s0.x) / du.y);
  float slope = clamp(dot(grad, -MK_SUN.xy) * 0.28 + partWave * 0.78, -1.0, 1.0);

  // Balanced asymmetric vortex envelope across both flanks.
  float flank = 0.64 + 0.22 * smoothstep(-0.35, 0.65, u.y) + 0.26 * (u.x * u.x / max(lr * lr, 0.05));
  float outerEnv = (1.0 - smoothstep(0.40, 1.0, ell)) * flank;
  float raw = (0.42 + 1.22 * s0.x + 0.62 * s0.y) * outerEnv + partWave * 0.52 - partClear;
  raw -= m.torn * (0.35 + 0.95 * vnoise(u * 2.5 + seed * 9.1));

  // Foreground sand veil curling over the lower rim (keeps center letter crystal clear).
  float lowArc = smoothstep(0.36, 0.88, u.y) * smoothstep(0.70, 0.96, lr) * (1.0 - smoothstep(1.02, 1.30, lr));
  float frontMask = lowArc * smoothstep(0.06, 0.42, raw + 0.14) * (1.0 - clear);

  float dens = max(raw, 0.0) * mix(frontMask * 0.86, 1.0, clear);
  return vec4(dens, slope, s0.y, frontMask);
}

// Result of evaluating one 3D Maraketh crimson-and-gold silk pennant.
struct MkPennant {
  float cov;
  float front;
  float trim;
  float diff;
  float spec;
  float trans;
  float rim;
  float fold;
  float s;
  float v;
};

// Analytic 3D cloth ribbon with travelling wind waves, 3D axial twist, forked
// Maraketh swallowtail tip and exact analytical surface normals (zero loops).
MkPennant mk_pennant(vec2 u, vec2 orig, float rotA, float len, float wScale, float bow, float zBase, float phase, MkParams m) {
  MkPennant res;
  res.cov = 0.0;
  res.front = 0.0;
  res.trim = 0.0;
  res.diff = 0.0;
  res.spec = 0.0;
  res.trans = 0.0;
  res.rim = 0.0;
  res.fold = 0.5;
  res.s = 0.0;
  res.v = 0.0;

  vec2 d = rot2(u - orig, -rotA);
  float s = d.x / max(len, 0.1);
  float sc = clamp(s, 0.0, 1.0);
  float inLen = smoothstep(-0.012, 0.024, s) * (1.0 - smoothstep(0.985, 1.015, s));

  float env = smoothstep(0.04, 0.34, sc);
  float archArg = clamp(sc * 1.55, 0.0, 1.0);
  float yBow = bow * sin(PI * archArg) * exp(-sc * 1.48);
  float yLift = -0.21 * smoothstep(0.28, 1.0, sc) * sign(bow + 0.001) + 0.34 * m.droop * sc * sc;

  float amp = (1.0 + 0.55 * m.gust + 0.52 * min(m.sun, 1.2)) * (1.0 - 0.68 * m.droop) * env;
  float k1 = 8.0;
  float k2 = 14.6;
  float ph1 = sc * k1 - m.wind * 5.1 + phase;
  float ph2 = sc * k2 - m.wind * 8.2 + phase * 1.63;
  float wy = amp * (0.105 * sin(ph1) + 0.032 * sin(ph2));
  float wz = amp * (0.24 * cos(ph1 - 0.85) + 0.072 * sin(ph2 + 0.45));

  float dArch = (sc * 1.55 < 1.0 ? 1.55 * PI * cos(PI * archArg) : 0.0);
  float dyBow = bow * (dArch - 1.48 * sin(PI * archArg)) * exp(-sc * 1.48);
  float dyWave = amp * (0.105 * k1 * cos(ph1) + 0.032 * k2 * cos(ph2));
  float dzWave = amp * (-0.24 * k1 * sin(ph1 - 0.85) + 0.072 * k2 * cos(ph2 + 0.45));
  float dyDs = (dyBow + dyWave) / max(len, 0.1);
  float dzDs = dzWave / max(len, 0.1);

  float tw = 0.26 + 0.44 * sc + amp * (0.68 * sin(ph1 * 0.78 + 0.55) + 0.28 * cos(ph2 * 0.58));
  float cosT = cos(tw);
  float sinT = sin(tw);

  float rootTuck = smoothstep(0.0, 0.12, sc);
  float baseW = wScale * (0.055 + 0.045 * rootTuck + 0.125 * sin(PI * pow(sc, 0.72))) * (1.0 - 0.34 * smoothstep(0.65, 1.0, sc)) * mix(1.18, 1.0, m.big);
  float edgeThick = max(0.020, 1.1 * m.px);
  float hw = sqrt(baseW * baseW * cosT * cosT + edgeThick * edgeThick);

  float ySpine = yBow + yLift + wy;
  float dy = d.y - ySpine;
  float v = dy / max(hw, 1e-4);
  float av = abs(v);

  float aa = max(1.1 * m.px / max(hw, 1e-4), 0.032);
  float edgeCov = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, av);

  float tailT = clamp((sc - 0.75) / 0.25, 0.0, 1.0);
  float forkCut = smoothstep(tailT * 0.70 - aa * 0.9, tailT * 0.70 + aa * 0.9, av);
  float cov = inLen * edgeCov * mix(1.0, forkCut, step(0.74, sc));
  float fray = m.torn * smoothstep(0.35, 0.95, sc) * smoothstep(0.45, 0.78, vnoise(vec2(sc * 11.0, v * 4.0) + phase));
  cov *= 1.0 - 0.7 * fray;

  // Keep the foreground pennant cleanly in front while wrapping the lower rim,
  // and keep the background pennant (zBase < 0) always behind the token.
  float wzClip = zBase > 0.0 ? wz * smoothstep(0.22, 0.52, sc) : wz;
  float zPos = zBase + wzClip + sinT * baseW * v * 0.45;
  float front = smoothstep(-0.14, 0.14, zPos) * step(0.0, zBase);

  vec3 Tloc = normalize(vec3(1.0, dyDs, dzDs));
  vec3 Bloc = normalize(vec3(0.0, cosT, sinT + 0.28 * v));
  vec3 Nloc = normalize(cross(Tloc, Bloc));
  vec2 Nxy = rot2(Nloc.xy, rotA);
  vec3 N = vec3(Nxy, Nloc.z);
  float backFace = step(0.0, -N.z);
  N = N * mix(1.0, -1.0, backFace);

  float ndl = max(dot(N, MK_SUN), 0.0);
  float ndh = max(dot(N, MK_HALF), 0.0);
  float fres = pow(1.0 - clamp(N.z, 0.0, 1.0), 2.3);
  float trans = pow(clamp(1.0 - abs(dot(N, MK_SUN)), 0.0, 1.0), 1.8) * (0.25 + 0.75 * av * av) * mix(1.0, 0.65, backFace);

  float hemOut = smoothstep(0.70, 0.78, av) * (1.0 - smoothstep(0.91, 0.98, av));
  float hemIn = exp(-pow((av - 0.56) / 0.048, 2.0)) * 0.65;
  float cellS = fract(sc * 9.5) - 0.5;
  float dia = abs(cellS) * 2.1 + av * 2.3;
  float motif = (exp(-pow((dia - 0.54) / 0.10, 2.0)) + 0.5 * smoothstep(0.26, 0.13, dia)) * smoothstep(0.14, 0.30, sc) * (1.0 - smoothstep(0.70, 0.80, sc)) * m.big;
  float trim = clamp(hemOut + hemIn + motif * 0.82, 0.0, 1.0);

  float specGold = pow(ndh, 22.0) * 1.25 + pow(ndh, 64.0) * 1.9;
  float specSilk = pow(ndh, 11.0) * 0.28;
  float edgeFold = exp(-cosT * cosT / 0.075) * 0.62;

  res.cov = cov;
  res.front = front;
  res.trim = trim;
  res.diff = ndl * mix(1.0, 0.52, backFace);
  res.spec = mix(specSilk, specGold, trim) + edgeFold * (0.3 + 0.7 * trim);
  res.trans = trans;
  res.rim = fres;
  res.fold = clamp(0.08 + 0.92 * pow(ndl, 1.25) * mix(1.0, 0.48, backFace), 0.0, 1.0);
  res.s = sc;
  res.v = v;
  return res;
}

// Lightweight 3D cast-shadow check for the primary foreground pennant onto the token face/rim.
float mk_pennantShadow(vec2 u, MkParams m) {
  vec2 us = u + vec2(-0.07, -0.10);
  float rotA = -0.14 + 0.06 * m.sway;
  float len = mix(2.02, 2.66, m.big) * (1.0 + 0.08 * m.gust) * mix(0.84, 1.0, m.come) * mix(0.76, 1.0, m.vigor);
  vec2 d = rot2(us - vec2(-0.64, 0.78), -rotA);
  float s = d.x / max(len, 0.1);
  float sc = clamp(s, 0.0, 1.0);
  float inLen = smoothstep(-0.02, 0.05, s) * (1.0 - smoothstep(0.95, 1.02, s));
  float archArg = clamp(sc * 1.55, 0.0, 1.0);
  float yBow = 0.25 * sin(PI * archArg) * exp(-sc * 1.48);
  float env = smoothstep(0.04, 0.34, sc);
  float amp = (1.0 + 0.55 * m.gust + 0.52 * min(m.sun, 1.2)) * (1.0 - 0.68 * m.droop) * env;
  float ph1 = sc * 8.0 - m.wind * 5.1 + 0.7;
  float ySpine = yBow - 0.21 * smoothstep(0.28, 1.0, sc) + 0.34 * m.droop * sc * sc + amp * 0.105 * sin(ph1);
  float baseW = (0.09 + 0.12 * sin(PI * pow(sc, 0.72))) * mix(1.18, 1.0, m.big);
  return inLen * (1.0 - smoothstep(baseW * 0.4, baseW * 1.4, abs(d.y - ySpine)));
}

// Sculpted 3D hammered-bronze Maraketh crescent clasp hugging the lower-left
// windward rim where the primary pennant fastens.
vec4 mk_clasp(vec2 u, MkParams m) {
  float lr = length(u);
  float th = atan(u.y, u.x);
  float centerA = 2.24 + 0.04 * m.sway;
  float span = 0.90 * mix(0.76, 1.0, m.come);
  float da = mk_wrap(th - centerA);
  float ta = da / max(span, 0.1);
  float inArc = step(abs(ta), 1.04);
  float arch = pow(max(1.0 - ta * ta, 0.0), 0.72);

  float rMid = 1.012 + 0.02 * arch;
  float hw = (0.018 + 0.056 * arch) * mix(1.26, 1.0, m.big);
  float dr = (lr - rMid) / max(hw, 1e-4);
  float aa = max(1.05 * m.px / max(hw, 1e-4), 0.05);
  float cov = inArc * smoothstep(0.0, 0.14, arch) * (1.0 - smoothstep(1.0 - aa, 1.0 + aa, abs(dr)));

  vec2 er = u / max(lr, 1e-3);
  vec2 et = vec2(-er.y, er.x);
  float bevel = clamp(dr * 1.25, -1.0, 1.0);
  float flute = sin(ta * 16.0) * 0.22 * smoothstep(0.05, 0.75, dr) * m.big;
  vec3 N = normalize(vec3(er * (0.82 * bevel) + et * flute, sqrt(max(1.0 - 0.67 * bevel * bevel, 0.12))));

  vec2 bossC = vec2(cos(centerA), sin(centerA)) * rMid;
  float bossR = 0.062 * mix(1.22, 1.0, m.big);
  vec2 bd = (u - bossC) / max(bossR, 1e-3);
  float bl = length(bd);
  float bossMask = 1.0 - smoothstep(0.84, 1.06, bl);
  vec3 Nboss = normalize(vec3(bd * 0.85, sqrt(max(1.0 - 0.72 * min(bl * bl, 1.0), 0.1))));
  N = normalize(mix(N, Nboss, bossMask));

  float diff = max(dot(N, MK_SUN), 0.0);
  float ndh = max(dot(N, MK_HALF), 0.0);
  float ridge = exp(-dr * dr / 0.10) * arch * (0.25 + 0.75 * diff);
  float spec = pow(ndh, 28.0) * 1.15 + pow(ndh, 80.0) * 1.85 + ridge * 0.55;
  float edgeGlint = exp(-pow((abs(dr) - 0.84) / 0.14, 2.0)) * 0.32 * diff;
  return vec4(cov, diff, spec + edgeGlint, bossMask * cov);
}

void mk_bothPennants(vec2 u, MkParams m, float seed, out MkPennant p1, out MkPennant p2) {
  float sOff = seed * 6.283;
  float rot1 = -0.14 + 0.06 * m.sway;
  float len1 = mix(2.02, 2.66, m.big) * (1.0 + 0.08 * m.gust) * mix(0.84, 1.0, m.come) * mix(0.76, 1.0, m.vigor);
  p1 = mk_pennant(u, vec2(-0.64, 0.78), rot1, len1, 1.0, 0.25, 0.44, 0.7 + sOff, m);

  float rot2 = PI - 0.18 + 0.06 * m.sway;
  float len2 = mix(1.88, 2.46, m.big) * (1.0 + 0.08 * m.gust) * mix(0.84, 1.0, m.come) * mix(0.76, 1.0, m.vigor);
  p2 = mk_pennant(u, vec2(0.54, -0.78), rot2, len2, 0.88, -0.22, -0.52, 3.1 + sOff, m);
}
`;

const LIGHT = `
// Chaotic wind-blown 3D quartz sand grains (single pass, staggered columns +
// differential orbital velocity + radial wave warp: zero concentric rings, fast compile).
float mk_grains(vec2 u, MkParams m, float seed, float clear, float lr) {
  vec2 v = rot2(u, 0.14 - 0.08 * m.sway);
  vec2 pl = vec2(v.x, v.y * 1.56);
  float rho = length(pl);
  float maxRho = mix(1.72, 2.22, m.big);
  float inBand = smoothstep(0.88, 1.10, rho) * (1.0 - smoothstep(maxRho - 0.45, maxRho, rho));
  if (inBand < 0.002) return 0.0;

  float phi = atan(pl.y, pl.x);
  float cols = mix(18.0, 32.0, m.big);
  float rings = mix(5.0, 9.0, m.big);
  float wRho = rho + 0.22 * sin(phi * 3.0 + seed * 5.0) + 0.10 * cos(phi * 5.0 - m.flow * 0.4);
  float ang = phi - m.flow * (0.95 / (0.45 + 0.55 * rho));
  vec2 g = vec2((ang / MK_TAU) * cols + wRho * 2.8, wRho * rings);
  g.y += 0.5 * mod(floor(g.x), 2.0);
  vec2 cell = floor(g);
  vec2 key = vec2(mod(cell.x, cols), cell.y);
  float h = hash12(key + seed * 13.7);
  float extra = clamp(m.gust * 0.8 + m.charge * 0.6 + min(m.sun, 1.0) * 0.6, 0.0, 1.2);
  float show = step(h, 0.38 + 0.28 * extra);
  vec2 jitter = vec2(0.14 + 0.72 * hash12(key + 2.7), 0.12 + 0.76 * hash12(key + 6.9));
  vec2 f = fract(g) - jitter;
  vec2 gs = f * vec2(2.6, 5.2);
  float speck = exp(-dot(gs, gs) * 4.2);
  float z = pl.y / max(rho, 0.1);
  // Foreground grains stay near the outer lower rim, never straying up over the center letter.
  float rimSafe = mix(smoothstep(0.76, 0.98, lr), 1.0, clear);
  float seen = mix(clear, rimSafe, smoothstep(-0.15, 0.2, z)) * (0.42 + 0.58 * (0.5 + 0.5 * z));
  float twinkle = 0.45 + 0.55 * sin(m.wind * (4.5 + 5.5 * h) + h * 41.0);
  return speck * show * inBand * seen * twinkle;
}

// The Horn of the Vastiri: 3D perspective-tilted golden sonic shockwave +
// diagonal Vastiri sun-shafts slanting from upper-left through the parted storm.
vec3 mk_horn(vec2 u, MkParams m, float clear, float seed) {
  vec3 col = vec3(0.0);
  float lr = length(u);

  // 1. Diagonal Vastiri sunbeams slanting from the upper-left sun (tightly framed, zero 2D sunburst).
  if (m.sun > 0.005) {
    float beyond = max(lr - 1.0, 0.0);
    float sunSide = 0.55 + 0.45 * clamp(dot(u / max(lr, 0.1), MK_SUN.xy), -1.0, 1.0);
    col += mix(MK_GOLD, MK_SUNHOT, 0.5) * (exp(-beyond / 0.17) * 1.05 + exp(-beyond / 0.52) * 0.16) * sunSide * m.sun * 0.60 * clear;

    vec2 sunDir = normalize(vec2(0.58, 0.81));
    vec2 sunPerp = vec2(-sunDir.y, sunDir.x);
    float along = dot(u, sunDir);
    float across = dot(u, sunPerp);
    float b1 = vnoise(vec2(across * 3.4 + m.flow * 0.18 + seed * 3.0, along * 0.25));
    float b2 = vnoise(vec2(across * 7.8 - m.flow * 0.24 + seed * 7.0, along * 0.45 + 2.1));
    float shaft = smoothstep(0.34, 0.80, b1) * (0.45 + 0.75 * smoothstep(0.36, 0.82, b2));
    float envS = smoothstep(-2.05, -0.55, along) * (1.0 - smoothstep(0.50, 2.0, along)) * exp(-across * across / 1.45);
    col += mix(MK_GOLD, MK_SUNHOT, 0.45 + 0.4 * b2) * shaft * envS * m.sun * 0.62 * clear;
  }

  // 2. Bold 3D perspective-tilted golden sonic shockwave rings (1 to 3 nested arcs, zero loops).
  if (m.hornOn > 0.5) {
    vec2 v = rot2(u, 0.14 - 0.07 * m.sway);
    vec2 ep = vec2(v.x, v.y / 0.52);
    float er = length(ep);
    float z = ep.y / max(er, 0.05);
    float near = 0.5 + 0.5 * z;
    float seen = mix(clear, mix(0.45, 1.0, clear), smoothstep(-0.18, 0.18, z)) * (0.38 + 0.62 * near);

    float dur = 0.80 + 0.14 * m.hornLev;
    float nRings = 1.0 + min(m.hornLev, 2.0);
    float p = clamp(m.hornAge / dur, 0.0, 1.0);
    float easeP = 1.0 - pow(1.0 - p, 2.5);
    float maxR = 2.42 + 0.30 * m.hornLev;
    float leadR = 0.94 + (maxR - 0.94) * easeP;

    float bandW = 0.36 + 0.22 * (nRings - 1.0);
    float bx = (leadR - er) / max(bandW, 0.05);
    float inBand = smoothstep(0.0, 0.08, bx) * (1.0 - smoothstep(0.92, 1.0, bx));
    float fx = clamp(bx, 0.0, 0.999) * nRings;
    float fi = floor(fx);
    float fl = fx - fi;

    float ringFade = (1.0 - smoothstep(0.32, 1.0, p)) * smoothstep(0.0, 0.05, p) * (1.0 - 0.22 * fi);
    // Perspective-aware minimum screen thickness so the tilted arc stays silk-smooth everywhere.
    float cellW = bandW / nRings;
    float minFl = max(2.2 * m.px / max(cellW * 0.52, 0.02), 0.08);
    float lw = max(mix(0.105, 0.078, m.big), minFl);
    float core = exp(-pow((fl - 0.22) / lw, 2.0));
    float wake = exp(-max(fl - 0.22, 0.0) * 3.4) * smoothstep(0.06, 0.22, fl) * 0.48 * (0.65 + 0.35 * vnoise(vec2(atan(ep.y, ep.x) * 8.0 + fi * 3.0, er * 4.0 - m.hornAge * 6.0)));
    float crescent = 0.55 + 0.45 * near + 0.25 * (ep.x * ep.x / max(er * er, 0.05));
    vec3 wCol = mix(MK_GOLD, MK_SUNHOT, exp(-p * 2.8) * 0.70 + core * 0.50);
    col += wCol * (core * 2.15 + wake) * crescent * ringFade * inBand * seen;

    float shearR = 0.96 + (1.72 + 0.24 * m.hornLev) * easeP;
    float shearD = abs(er - shearR * 0.84);
    float shearW = max(0.095, 2.4 * m.px / 0.52);
    float shearFlank = smoothstep(0.15, 0.85, abs(ep.x / max(er, 0.05)));
    float shear = exp(-shearD * shearD / (shearW * shearW)) * shearFlank * (1.0 - smoothstep(0.28, 0.88, p)) * smoothstep(0.02, 0.12, p);
    col += MK_SUNHOT * shear * 1.05 * seen;

    float snap = exp(-m.hornAge * 9.0) * exp(-pow((lr - 1.01) / 0.08, 2.0));
    col += MK_SUNHOT * snap * (1.30 + 0.35 * m.hornLev);
  }

  return col;
}

vec3 aura_maraketh(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  MkParams m = mk_params(q, r, s);
  vec2 u = p / m.tok;
  float lr = length(u);
  float clear = smoothstep(1.0 - 0.75 * m.px, 1.0 + 0.75 * m.px, lr);

  // 1. Evaluate the sculpted 3D sandstorm first (in uniform control flow for dFdx/dFdy).
  vec4 sand = mk_sand(u, m, seed, clear);
  float sDens = sand.x;
  float sSlope = sand.y;
  float sFil = sand.z;
  float shadowTrough = smoothstep(0.10, -0.48, sSlope) * smoothstep(0.08, 0.45, sDens);
  float T_sand = exp(-2.5 * shadowTrough);

  // Tight warm desert rim light seeping closely from behind the token.
  float beyond = max(lr - 1.0, 0.0);
  float sunBias = 0.65 + 0.35 * clamp(dot(u / max(lr, 0.1), MK_SUN.xy), -1.0, 1.0);
  float breathe = 0.90 + 0.10 * sin(time * 0.8 + seed * 6.0);
  float rimGlow = (exp(-beyond / 0.11) * 0.34 + exp(-beyond / 0.34) * 0.045) * sunBias * breathe * (1.0 + 0.45 * m.charge) * clear;
  vec3 col = mix(MK_OCHRE, MK_GOLD, 0.55) * rimGlow * T_sand;

  // 2. Horn of the Vastiri (diagonal sun-shafts & 3D tilted golden sonic shockwave).
  col += mk_horn(u, m, clear, seed) * mix(0.45, 1.0, T_sand);

  // 3. Sunlit sand-ridge crests & razor wind-combed golden filaments ONLY (dark troughs stay dark!).
  float crest = smoothstep(0.05, 0.72, sSlope);
  float razor = pow(smoothstep(0.24, 0.88, sSlope), 1.9) * smoothstep(0.10, 0.48, sDens);
  float filGlint = smoothstep(0.14, 0.54, sFil) * (0.22 + 0.78 * crest) * smoothstep(0.06, 0.40, sDens);
  vec3 sandLight = MK_OCHRE * (0.08 + 0.42 * crest) * smoothstep(0.08, 0.50, sDens) * (1.0 - 0.70 * shadowTrough);
  sandLight += MK_GOLD * (0.50 * razor + 0.44 * filGlint);
  sandLight += MK_SUNHOT * (0.36 * razor * (0.20 + 0.55 * m.charge + 0.55 * min(m.sun, 1.2)));
  sandLight *= mix(0.50, 1.0, clear);
  col += sandLight * (1.0 + 0.22 * m.gust);

  // 4. Chaotic 3D wind-streaked quartz sand grains catching the sun.
  float grains = mk_grains(u, m, seed, clear, lr);
  col += mix(MK_GOLD, MK_SUNHOT, 0.65) * grains * (1.15 + 0.80 * m.gust + 0.65 * m.charge);

  // 5. Vote / Touch directional golden wind-lash streaking past one side.
  if (m.lashSide > 0.5) {
    float dirS = m.lashSide > 1.5 ? 1.0 : -1.0;
    vec2 lv = rot2(u, -0.16 * dirS);
    float head = mix(-0.7, 2.25, 1.0 - pow(1.0 - m.lashAge, 2.2));
    float along = (lv.x * dirS - (head - 1.25)) / 1.25;
    float inL = smoothstep(0.0, 0.22, along) * (1.0 - smoothstep(0.75, 1.0, along));
    float arcY = lv.y - dirS * (0.46 - 0.14 * along * along);
    float wL = max(0.028, 1.0 * m.px);
    float streakL = exp(-arcY * arcY / (wL * wL)) + 0.28 * exp(-abs(arcY) / (wL * 3.4));
    float fadeL = (1.0 - smoothstep(0.35, 1.0, m.lashAge)) * smoothstep(0.0, 0.08, m.lashAge);
    col += mix(MK_GOLD, MK_SUNHOT, 0.65) * streakL * inL * fadeL * 1.55 * clear;
  }

  // 6. Twin 3D Maraketh crimson-and-gold silk pennants.
  MkPennant p1, p2;
  mk_bothPennants(u, m, seed, p1, p2);

  float waveFlash1 = 0.0;
  float waveFlash2 = 0.0;
  if (m.lashSide > 0.5) {
    waveFlash1 = exp(-pow((p1.s - m.lashAge * 1.2) / 0.15, 2.0)) * (1.0 - m.lashAge);
    waveFlash2 = waveFlash1 * 0.7;
  }
  if (m.hornOn > 0.5) {
    float hp = clamp(m.hornAge / 0.65, 0.0, 1.0);
    float hf = exp(-pow((p1.s - hp * 1.25) / 0.18, 2.0)) * (1.0 - hp);
    waveFlash1 = max(waveFlash1, hf * 1.35);
    waveFlash2 = max(waveFlash2, exp(-pow((p2.s - hp * 1.25) / 0.18, 2.0)) * (1.0 - hp) * 1.2);
  }
  float chargeGlow = 0.30 * m.charge + 0.48 * min(m.sun, 1.2);

  // Back pennant (upper-left, catching the sun along its upper gold hem).
  float cov2 = p2.cov * mix(clear, 1.0, p2.front);
  if (cov2 > 0.002) {
    float lit2 = pow(p2.diff, 1.65);
    vec3 silk2 = MK_CRIMSON * (0.30 * lit2 + 0.46 * p2.trans) * (1.0 - 0.72 * p2.trim);
    vec3 gold2 = mix(MK_GOLD, MK_SUNHOT, clamp(p2.spec * 0.50, 0.0, 1.0)) * (0.20 + 1.25 * p2.spec + 0.58 * (chargeGlow + waveFlash2)) * p2.trim;
    vec3 rim2 = mix(MK_CRIMSON, MK_GOLD, 0.60) * p2.rim * (0.20 + 0.60 * lit2);
    col *= 1.0 - 0.78 * cov2;
    col += (silk2 + gold2 + rim2) * cov2 * 0.96;
  }

  // Primary foreground pennant (deep velvet folds + blazing sunlit gold embroidery).
  float cov1 = p1.cov * mix(clear, 1.0, p1.front);
  if (cov1 > 0.002) {
    float lit1 = pow(p1.diff, 1.75);
    vec3 silk1 = MK_CRIMSON * (0.36 * lit1 + 0.34 * p1.trans) * (1.0 - 0.76 * p1.trim);
    float embLit = 0.12 + 0.42 * lit1 + 1.45 * p1.spec + 0.72 * (chargeGlow + waveFlash1);
    vec3 gold1 = mix(MK_GOLD, MK_SUNHOT, clamp(p1.spec * 0.55 + waveFlash1 * 0.35, 0.0, 1.0)) * embLit * p1.trim;
    vec3 silkSpec = mix(MK_CRIMSON, MK_GOLD, 0.35) * p1.spec * 0.36 * (1.0 - p1.trim);
    vec3 rim1 = mix(MK_GOLD, MK_SUNHOT, 0.35) * p1.rim * (0.14 + 0.65 * lit1);
    col *= 1.0 - 0.88 * cov1;
    col += (silk1 + gold1 + silkSpec + rim1) * cov1;
  }

  // 7. Sculpted 3D hammered-bronze crescent clasp & carnelian Sekhema boss.
  vec4 clasp = mk_clasp(u, m);
  if (clasp.x > 0.002) {
    float cCov = clasp.x;
    float cDiff = clasp.y;
    float cSpec = clasp.z;
    float boss = clasp.w;
    vec3 metal = MK_BRONZE * (0.06 + 0.52 * pow(cDiff, 1.6)) + mix(MK_GOLD, MK_SUNHOT, 0.62) * cSpec * (0.85 + 0.50 * chargeGlow);
    vec3 jewel = vec3(1.55, 0.24, 0.07) * (0.32 + 0.78 * cDiff) + MK_SUNHOT * pow(max(cSpec - 0.35, 0.0), 1.4) * 1.15;
    col *= 1.0 - 0.92 * cCov;
    col += mix(metal, jewel, boss) * cCov;
  }

  // Miss: parched heat haze drains the gold toward dusty muted terracotta-ash.
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  col = mix(col, vec3(lum) * vec3(0.92, 0.78, 0.64), 0.72 * m.dull) * (1.0 - 0.36 * m.dull);
  return col;
}
`;

const DARK = `
vec4 shade_maraketh(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  MkParams m = mk_params(q, r, s);
  vec2 u = p / m.tok;
  float lr = length(u);
  float clear = smoothstep(1.0 - 0.75 * m.px, 1.0 + 0.75 * m.px, lr);
  float over = 1.0 - clear;

  // Evaluate sand in uniform control flow for clean dFdx/dFdy before envelope mask.
  vec4 sand = mk_sand(u, m, seed, clear);
  float env = length(u / vec2(2.38, 1.62));
  if (env >= 1.0) return vec4(0.0);

  vec3 rgb = vec3(0.0);
  float a = 0.0;

  // 1. Dense Vastiri sandstorm dark body (burnt-umber shadow troughs & shadowed ochre dunes).
  float sDens = sand.x;
  float sSlope = sand.y;
  float shadowSide = smoothstep(0.24, -0.48, sSlope);
  float sAlpha = smoothstep(0.05, 0.46, sDens) * (0.54 + 0.42 * shadowSide);
  float faceSafe = mix(smoothstep(0.66, 0.94, lr), 1.0, clear);
  sAlpha *= faceSafe * (1.0 - 0.22 * m.dull);
  vec3 sandDark = mix(vec3(0.10, 0.052, 0.020), vec3(0.020, 0.010, 0.005), shadowSide);
  float veilShad = sand.w * 0.44 * over * faceSafe;
  rgb = sandDark * sAlpha;
  a = max(sAlpha, veilShad);

  // 2. Twin 3D Maraketh crimson-and-gold silk pennants.
  MkPennant p1, p2;
  mk_bothPennants(u, m, seed, p1, p2);

  float cov2 = p2.cov * mix(clear, 1.0, p2.front);
  if (cov2 > 0.002) {
    float a2 = cov2 * 0.88;
    vec3 c2 = mix(vec3(0.045, 0.006, 0.006), vec3(0.32, 0.042, 0.020), p2.fold);
    c2 = mix(c2, vec3(0.26, 0.15, 0.042) * (0.28 + 0.72 * p2.fold), p2.trim * 0.82);
    rgb = c2 * a2 + rgb * (1.0 - a2);
    a = a2 + a * (1.0 - a2);
  }

  // Crisp 3D cast shadow thrown by the foreground pennant & bronze clasp onto the token's rim and lower face.
  if (over > 0.002) {
    float pShad = mk_pennantShadow(u, m) * 0.64;
    float cShad = mk_clasp(u + vec2(-0.045, -0.055), m).x * 0.68;
    float sh = max(pShad, cShad) * over * smoothstep(0.54, 0.88, lr);
    rgb = rgb * (1.0 - sh);
    a = sh + a * (1.0 - sh);
  }

  float cov1 = p1.cov * mix(clear, 1.0, p1.front);
  if (cov1 > 0.002) {
    float a1 = cov1 * 0.96;
    vec3 c1 = mix(vec3(0.048, 0.006, 0.006), vec3(0.42, 0.050, 0.024), p1.fold);
    c1 = mix(c1, vec3(0.30, 0.18, 0.05) * (0.25 + 0.75 * p1.fold), p1.trim * 0.86);
    c1 = mix(c1, vec3(0.15, 0.09, 0.065), 0.45 * m.dull);
    rgb = c1 * a1 + rgb * (1.0 - a1);
    a = a1 + a * (1.0 - a1);
  }

  // 3. Sculpted 3D hammered-bronze crescent clasp (deep dark patinated bronze + dark carnelian boss).
  vec4 clasp = mk_clasp(u, m);
  if (clasp.x > 0.002) {
    float ac = clasp.x * 0.98;
    vec3 bronzeBody = mix(vec3(0.032, 0.018, 0.009), vec3(0.24, 0.14, 0.055), clasp.y);
    vec3 jewelBody = mix(vec3(0.08, 0.010, 0.006), vec3(0.38, 0.052, 0.016), clasp.y);
    vec3 cc = mix(bronzeBody, jewelBody, clasp.w);
    rgb = cc * ac + rgb * (1.0 - ac);
    a = ac + a * (1.0 - ac);
  }

  float envFade = 1.0 - smoothstep(0.80, 1.0, env);
  return vec4(rgb * envFade, a * envFade);
}
`;

export const GLSL = SHARED + LIGHT;
export const SHADE = SHARED + DARK;
