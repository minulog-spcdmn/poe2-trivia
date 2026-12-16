// The Lich aura in the effects' shaders (shaders.ts): its light, `aura_lich`,
// added over the page, and its shade, `shade_lich`, laid over the page under
// that light (lib/fx/shade.ts). Both receive the pixel's offset (CSS px from
// the token's centre, +y down), the shape's age (s) and seed, and the same
// frame's parameters (q: f.q[0..3], r: f.q[4..7], s: f.q[9..11]).
//
// A 12-facet dark obsidian Crystalline Phylactery bound by a blackened-iron
// reliquary waist-band (analytically ray-intersected with crisp flat facets,
// gleaming beveled ridges, and a refracted spectral cyan soul-heart trapped
// inside) orbits on a tilted 3D path whose upper arc peers over the top rim
// and whose near arc glides across the lower rim without covering the letter,
// accompanied by tumbling obsidian shards. Embracing one flank from behind
// fans an asymmetric gothic cradle of weathered dark bone-iron ribs, lit in
// real time by the orbiting Phylactery as it passes them, all set in living
// black-violet Unholy Might smoke with a braided siphoned soul tether.
//
//   q: token radius with rim (px); hero Phylactery orbit angle (rad);
//      crystal self-spin (rad); necrotic smoke flow clock (s).
//   r: reliquary spine spread (0 shut, 1 rest, >1 flared); Unholy Might charge
//      (0 rest, up to 1.4 on streak/win); packed(ash 0..1, crack 0..1);
//      packed(sag 0..1, wobble 0..1 mapped to -1..1).
//   s: Rupture the Soul burst (level * 10 + age s; 0 none);
//      packed(vote pulse 0..1, touch arc 0..1); flare intensity (0..2.5).

const FIELD = `
const float LI_TAU = 6.2831853;
const vec3 LI_DEEP = vec3(0.2, 0.025, 0.54);
const vec3 LI_VIOLET = vec3(0.78, 0.15, 1.58);
const vec3 LI_MAGENTA = vec3(1.45, 0.32, 1.82);
const vec3 LI_SOUL = vec3(0.3, 1.52, 1.72);
const vec3 LI_SOUL_HOT = vec3(1.52, 2.12, 2.25);
const vec3 LI_BONE = vec3(0.56, 0.52, 0.62);

// Six slab planes (xyz: unit normal, w: half-distance) defining a sleek
// 12-facet double-terminated gothic obsidian Phylactery crystal: 2 square
// waist slabs + 4 pyramid cap slabs twisted 45 deg for bold diamond facets.
const vec4 LI_SLAB[6] = vec4[6](
  vec4(1.0, 0.0, 0.0, 0.62),
  vec4(0.0, 0.0, 1.0, 0.62),
  vec4(0.669, 0.324, 0.669, 0.72),
  vec4(-0.669, 0.324, 0.669, 0.72),
  vec4(0.669, 0.324, -0.669, 0.72),
  vec4(-0.669, 0.324, -0.669, 0.72)
);

// Asymmetric 3/4 gothic bone-iron reliquary cradle: 3 cleanly fanned,
// non-crossing ribs on the primary flank + 1 counter-clasping lower talon
// on the opposite flank leaving the upper-opposite quadrant open.
// x: arc centre x, y: arc centre y, z: arc radius, w: root half-thickness.
const vec4 LI_RIB_G[4] = vec4[4](
  vec4(-0.56, -0.58, 0.72, 0.114),
  vec4(-0.78, 0.04, 0.78, 0.106),
  vec4(-0.54, 0.44, 0.64, 0.094),
  vec4(0.58, 0.42, 0.58, 0.090)
);
// x: arc start angle (root behind token), y: arc end angle (curved talon tip),
// z: root depth (behind token), w: tip depth (>0 clasps in front of rim).
const vec4 LI_RIB_A[4] = vec4[4](
  vec4(1.48, 4.46, -0.68, -0.06),
  vec4(1.38, 3.66, -0.60, 0.18),
  vec4(-1.82, -4.58, -0.52, 0.58),
  vec4(4.86, 7.62, -0.52, 0.54)
);

vec2 li_pair(float v) {
  float a = floor(v);
  return vec2(a / 1000.0, v - a);
}

float li_wrap(float a) {
  return atan(sin(a), cos(a));
}

float li_sq(float x) {
  return x * x;
}

float li_side(float seed) {
  return hash12(vec2(seed, 17.3)) < 0.5 ? -1.0 : 1.0;
}

mat3 li_rot(float yaw, float pitch, float roll) {
  float cy = cos(yaw), sy = sin(yaw);
  float cx = cos(pitch), sx = sin(pitch);
  float cz = cos(roll), sz = sin(roll);
  mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx);
  mat3 rz = mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0);
  return rz * rx * ry;
}

// 3D position of crystal i (0: Hero Phylactery, 1..4: orbiting obsidian shards),
// in token radii (+y down, +z toward viewer). The hero orbit's back arc rises
// high enough that its upper faceted spire always peers over the top rim, and
// its front arc sweeps across the lower rim without covering the letter.
vec3 li_orbPos(int idx, float orbit, float seed, float open, float sag, float charge, float pulse, float big) {
  float fi = float(idx);
  float sd = li_side(seed);
  float fit = mix(0.81, 1.0, big);
  float tiltRoll = -0.22 * sd + (hash12(vec2(seed, 3.1)) - 0.5) * 0.1;
  if (idx == 0) {
    float rx = (1.42 + 0.1 * clamp(charge, 0.0, 1.2)) * (0.88 + 0.12 * open) * (1.0 - 0.1 * pulse) * fit;
    float ry = (0.86 + 0.06 * sag) * mix(0.82, 1.0, big);
    vec2 rp = rot2(vec2(cos(orbit) * rx, sin(orbit) * ry), tiltRoll);
    float bob = 0.035 * sin(orbit * 2.0 + seed * 6.0) + 0.12 * sag;
    return vec3(rp.x + 0.08 * sd * fit, rp.y + 0.08 * fit + bob, sin(orbit) * 1.15);
  }
  float dir = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0;
  float spd = 0.68 + 0.18 * fi;
  float ph = fi * 1.68 + hash12(vec2(fi, seed * 11.3)) * 2.1;
  float a = orbit * spd * dir + ph;
  float rx = (1.46 + 0.14 * mod(fi, 2.0)) * (0.86 + 0.14 * open) * fit;
  float ry = (0.68 + 0.08 * sin(fi * 2.3)) * mix(0.82, 1.0, big);
  float rRoll = tiltRoll + (fi - 2.2) * 0.28;
  vec2 rp = rot2(vec2(cos(a) * rx, sin(a) * ry), rRoll);
  return vec3(rp.x, rp.y + (0.1 * sin(fi * 1.7) + 0.1 * sag) * fit, sin(a) * 1.05);
}

struct LiCrystal {
  float cov;
  float thick;
  float bevel;
  vec3 N;
  vec3 mid;
};

// Analytical 3D ray intersection against the 12-facet gothic obsidian crystal.
LiCrystal li_crystal(vec2 lp, float scale, mat3 rot, float px) {
  LiCrystal outC;
  outC.cov = 0.0;
  outC.thick = 0.0;
  outC.bevel = 0.0;
  outC.N = vec3(0.0, 0.0, 1.0);
  outC.mid = vec3(0.0);

  vec3 roW = vec3(lp / scale, 4.5);
  vec3 rdW = normalize(vec3(lp / scale * 0.1, -1.0));
  mat3 invR = transpose(rot);
  vec3 ro = invR * roW;
  vec3 rd = invR * rdW;

  float tNear = -1e5;
  float tNear2 = -1e5;
  float tFar = 1e5;
  vec3 nFront = vec3(0.0, 0.0, 1.0);

  for (int k = 0; k < 6; k++) {
    vec3 n = LI_SLAB[k].xyz;
    float d = LI_SLAB[k].w;
    float dn = dot(rd, n);
    float on = dot(ro, n);
    float inv = 1.0 / (abs(dn) < 1e-5 ? 1e-5 : dn);
    float t1 = (-d - on) * inv;
    float t2 = (d - on) * inv;
    float tn = min(t1, t2);
    tFar = min(tFar, max(t1, t2));
    if (tn > tNear) {
      tNear2 = tNear;
      tNear = tn;
      nFront = dn > 0.0 ? -n : n;
    } else {
      tNear2 = max(tNear2, tn);
    }
  }

  float thick = tFar - tNear;
  if (thick > 0.0) {
    float aa = max(2.1 * px / scale, 0.04);
    outC.cov = smoothstep(0.0, aa, thick);
    outC.thick = clamp(thick * 0.72, 0.0, 1.0);
    float edgeGap = max(tNear - tNear2, 0.0);
    float bevelW = max(0.072, 1.25 * px / scale);
    outC.bevel = exp(-li_sq(edgeGap / bevelW));
    outC.N = normalize(rot * nFront);
    outC.mid = ro + rd * (0.5 * (tNear + tFar));
  }
  return outC;
}

struct LiRib {
  float cov;
  float z;
  float t;
  float nx;
  vec3 N;
  vec3 pos;
};

// Asymmetric 3/4 dark gothic bone-iron reliquary spines (mirrored per token by seed).
LiRib li_ribs(vec2 u, float open, float flow, float seed, float sag, float wobble, float big, float px) {
  LiRib best;
  best.cov = 0.0;
  best.z = -10.0;
  best.t = 0.0;
  best.nx = 0.0;
  best.N = vec3(0.0, 0.0, 1.0);
  best.pos = vec3(u, -1.0);

  if (dot(u, u) > 3.8) return best;

  float hand = li_side(seed);
  vec2 um = vec2(u.x * hand, u.y);
  float fit = mix(0.84, 1.0, big);
  float girth = mix(1.2, 1.0, big);
  float aa = max(0.85 * px, 0.012);
  float spread = (0.76 + 0.24 * open) * fit;

  int nRibs = open > -1.0 ? 4 : 0;
  for (int i = 0; i < nRibs; i++) {
    vec4 g = LI_RIB_G[i];
    vec4 a = LI_RIB_A[i];
    float fi = float(i);
    float h = hash12(vec2(fi, seed * 19.7));
    float breathe = 0.025 * sin(flow * (0.72 + 0.16 * fi) + fi * 2.1 + seed * 7.0);
    float droop = sag * 0.14;
    float sgn = g.x < 0.0 ? -1.0 : 1.0;

    vec2 c = vec2(g.x * (spread + breathe) + wobble * 0.04 * sgn, (g.y + 0.04 * (h - 0.5)) * fit + droop);
    float rad = g.z * fit * (0.86 + 0.14 * open + 0.05 * (h - 0.5) + breathe);
    float a0 = a.x;
    float a1 = a.y + sgn * (0.16 * (open - 1.0) - 0.18 * sag + 0.09 * (h - 0.5));
    float span = a1 - a0;
    float amid = 0.5 * (a0 + a1);
    float ahalf = 0.5 * abs(span);
    float dir = span >= 0.0 ? 1.0 : -1.0;

    vec2 rel = um - c;
    float da = li_wrap(atan(rel.y, rel.x) - amid);
    float t = clamp(0.5 + (da * dir) / max(2.0 * ahalf, 1e-3), 0.0, 1.0);
    float ac = a0 + span * t;
    vec2 radDir = vec2(cos(ac), sin(ac));
    vec2 pt = c + rad * radDir;
    vec2 diff = um - pt;
    float signedAcross = dot(diff, radDir);
    float dist = length(diff);

    // Jagged gothic bone shaft: sharp dorsal spine spur at mid-curve + needle tip.
    float spur = 0.4 * exp(-li_sq((t - 0.42) / 0.075)) * smoothstep(-0.02, 0.05, signedAcross);
    float knuckle = 1.0 + 0.16 * exp(-li_sq((t - 0.66) / 0.08)) + spur;
    float st = smoothstep(0.32, 1.0, t);
    float tipTaper = 1.0 - 0.94 * st * sqrt(max(st, 1e-4));
    float th = g.w * girth * fit * knuckle * tipTaper;

    float z = mix(a.z, a.w, t * sqrt(max(t, 1e-4)));
    float d = dist - th;
    float cov = 1.0 - smoothstep(-aa, aa, d);
    if (cov > 0.005 && z > best.z - 0.05) {
      float nx = clamp(signedAcross / max(th, 1e-4), -1.0, 1.0);
      float flute = 0.22 * sin(nx * 4.5) * (1.0 - 0.5 * t);
      vec2 nXY = radDir * clamp(nx + flute, -0.98, 0.98);
      vec2 tang = vec2(-radDir.y, radDir.x) * dir;
      vec3 N = normalize(vec3(nXY.x * hand, nXY.y, sqrt(max(1.0 - dot(nXY, nXY), 0.04))) + vec3(tang.x * hand * 0.14, tang.y * 0.14, 0.16 * t));
      if (cov >= best.cov || z > best.z) {
        best.cov = max(best.cov, cov);
        best.z = z;
        best.t = t;
        best.nx = nx;
        best.N = N;
        best.pos = vec3(pt.x * hand, pt.y, z);
      }
    }
  }
  return best;
}

// Living Unholy Might necrotic ink & wispy chaos filaments.
// Returns vec3(darkInk, backlitFilaments, outerFade).
vec3 li_smoke(vec2 u, float flow, float seed, float open, float charge, float big) {
  float fit = mix(0.82, 1.0, big);
  vec2 uf = u / fit;
  float lr = length(uf);
  vec2 dir = uf / max(lr, 1e-3);
  float openBias = li_side(seed) * uf.x * 0.12;
  vec2 w = vec2(
    vnoise(uf * 1.5 + vec2(seed * 7.1, flow * 0.34)) - 0.5,
    vnoise(uf * 1.5 + vec2(-flow * 0.28, seed * 13.3)) - 0.5
  );
  vec2 uw = uf * vec2(0.82, 1.24) + w * 0.64;
  vec2 drift = vec2(-dir.x * 0.38 * flow, 0.44 * flow);
  float n1 = vnoise(uw * 1.7 + drift * 0.65 + seed * 3.7);
  float n2 = vnoise(uw * 4.1 + drift * 1.1 - w * 0.85 + seed * 11.1);
  float ridge = 1.0 - abs(2.0 * n2 - 1.0);
  float env = length(uf / vec2(2.02 + 0.18 * charge, 1.46 + 0.12 * charge));
  float fall = (1.0 - smoothstep(0.32, 0.98, env)) * smoothstep(0.72, 1.05, lr);
  float raw = n1 * 0.64 + n2 * 0.36 + openBias - 0.4 * env;
  float ink = smoothstep(0.2, 0.54, raw) * fall * (0.75 + 0.25 * open);
  float fil = pow(ridge, 3.8) * smoothstep(0.22, 0.72, n1) * fall;
  return vec3(ink, fil, fall);
}
`;

const LIGHT = `
vec3 li_shadeCrystal(LiCrystal c, vec3 pos, float time, float seed, float charge, float ash, float crack, float flare, float isHero) {
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L1 = normalize(vec3(-0.48, -0.66, 0.58));
  vec3 L2 = normalize(-pos + vec3(0.0, 0.0, 0.25));
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float diff1 = max(dot(c.N, L1), 0.0);
  float spec1 = pow(max(dot(c.N, H1), 0.0), 46.0);
  float spec2 = pow(max(dot(c.N, H2), 0.0), 22.0);
  float fres = pow(1.0 - max(dot(c.N, V), 0.0), 2.4);

  // Blackened-iron gothic reliquary band clasping the hero Phylactery's waist.
  float band = isHero * (1.0 - smoothstep(0.11, 0.16, abs(c.mid.y)));
  float bandEdge = isHero * exp(-li_sq((abs(c.mid.y) - 0.135) / 0.028));

  // Refracted trapped spectral soul-heart inside the obsidian crystal.
  vec3 refP = c.mid;
  refP.xy -= c.N.xy * 0.28;
  float heartR = length(refP * vec3(1.25, 0.52, 1.25));
  float beat = 0.8 + 0.2 * sin(time * 2.5 + seed * 11.0);
  float heart = exp(-heartR * heartR * 4.5) * beat * (isHero > 0.5 ? 1.0 : 0.64) * (1.0 - 0.82 * band);
  float core = exp(-heartR * heartR * 18.0) * beat * (1.0 - 0.9 * band);

  float vein = crack > 0.01 ? pow(1.0 - abs(sin(refP.x * 14.0 + refP.y * 9.0 + seed * 7.0)), 10.0) * crack * (0.65 + 0.35 * sin(time * 14.0 + seed * 5.0)) : 0.0;

  float boost = 1.0 + 0.44 * charge + 0.78 * flare;
  vec3 soulCol = mix(LI_SOUL, LI_SOUL_HOT, clamp(core + 0.35 * flare, 0.0, 1.0));
  vec3 col = LI_DEEP * (0.06 + 0.34 * (1.0 - c.thick) + 0.25 * diff1) * boost * (1.0 - 0.85 * band);
  col += LI_VIOLET * (0.2 * diff1 + 0.54 * fres) * boost * (1.0 - 0.75 * band);
  col += soulCol * (heart * 1.32 + core * 1.75) * (1.0 + 0.5 * charge + 0.9 * flare);
  col += mix(LI_MAGENTA, vec3(1.68, 1.88, 2.08), 0.75) * spec1 * (2.0 + 0.7 * flare);
  col += LI_MAGENTA * spec2 * 0.74 * boost * (1.0 - 0.6 * band);
  col += mix(LI_VIOLET, LI_SOUL_HOT, 0.45 + 0.38 * isHero) * c.bevel * (0.72 + 0.45 * fres) * boost * (1.0 - 0.6 * band);
  col += vec3(0.58, 0.5, 0.64) * (0.14 * diff1 * band + 0.8 * spec1 * band + 0.7 * bandEdge * (0.4 + 0.6 * diff1));
  col += LI_MAGENTA * vein * 1.95;

  float l = dot(col, vec3(0.3, 0.5, 0.2));
  col = mix(col, vec3(l) * vec3(0.75, 0.78, 0.92), 0.72 * ash) * (1.0 - 0.32 * ash);
  return col;
}

vec3 aura_lich(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  float tok = max(q.x, 1.0);
  float orbit = q.y;
  float spin = q.z;
  float flow = q.w;
  float open = r.x;
  float charge = r.y;
  vec2 ac = li_pair(r.z);
  float ash = ac.x;
  float crack = ac.y;
  vec2 sw = li_pair(r.w);
  float sag = sw.x;
  float wobble = (sw.y - 0.5) * 2.0;
  float rupLev = floor(s.x / 10.0);
  float rupAge = s.x - rupLev * 10.0;
  vec2 pt = li_pair(s.y);
  float voteP = pt.x;
  float touchP = pt.y;
  float flare = s.z;

  vec2 u = p / tok;
  float lr = length(u);
  float px = 1.0 / tok;
  float big = smoothstep(16.0, 34.0, tok);
  float clear = smoothstep(1.0 - 0.75 * px, 1.0 + 0.75 * px, lr);
  float beyond = max(lr - 1.0, 0.0);

  vec3 phPos = li_orbPos(0, orbit, seed, open, sag, charge, voteP, big);

  // 1. Dark Unholy Might smoke with crisp backlit violet-amethyst wisps.
  vec3 sm = li_smoke(u, flow, seed, open, charge, big);
  float trans = exp(-16.0 * sm.x);
  float breathe = 0.86 + 0.14 * sin(flow * 0.85 + seed * 5.0);
  float rimGlow = exp(-beyond / 0.15) * 0.56 * breathe * (0.85 + 0.45 * charge + 0.6 * flare);
  vec3 back = mix(LI_VIOLET, LI_DEEP, smoothstep(0.0, 0.35, beyond)) * rimGlow;
  back += mix(LI_VIOLET, LI_MAGENTA, sm.y) * sm.y * (1.2 + 0.75 * charge + 0.65 * flare) * exp(-beyond / 0.96);
  // Local spectral glow illuminating the dark smoke right next to the Phylactery.
  float phD2 = dot(u - phPos.xy, u - phPos.xy);
  back += mix(LI_VIOLET, LI_SOUL, 0.62) * exp(-phD2 / 0.28) * (0.32 + 0.65 * sm.y) * (0.72 + 0.28 * smoothstep(-1.0, 1.0, phPos.z)) * (1.0 + 0.45 * charge + 0.7 * flare);
  vec3 col = (back * trans + LI_VIOLET * 0.48 * trans * (1.0 - trans) * sm.z * (0.85 + 0.5 * charge)) * clear;

  // Moving spectral catch-light along the token rim from the orbiting Phylactery.
  float rimRing = exp(-li_sq((lr - 0.99) / (0.055 + 0.03 * (1.0 - big)))) * (1.0 - clear * 0.45);
  float nearPh = exp(-length(u - phPos.xy) / 0.6) * (0.4 + 0.6 * smoothstep(-0.6, 0.8, phPos.z));
  col += mix(LI_VIOLET, LI_SOUL, 0.62) * rimRing * (0.14 + 0.82 * nearPh) * (0.7 + 0.45 * charge + 0.75 * flare);

  // 2. Vote pulse: crisp tilted curse-arc sweeping outward.
  if (voteP > 0.002 && voteP < 0.995) {
    float tiltRoll = -0.22 * li_side(seed) + (hash12(vec2(seed, 3.1)) - 0.5) * 0.1;
    vec2 lp = rot2(u - vec2(0.0, 0.08), -tiltRoll);
    vec2 pl = vec2(lp.x, lp.y / 0.56);
    float rho = length(pl);
    float targetR = mix(1.02, 2.25, 1.0 - li_sq(1.0 - voteP));
    float ring = exp(-li_sq((rho - targetR) / (0.036 + 0.04 * voteP)));
    float zRing = pl.y / max(rho, 1e-3);
    float seenR = mix(clear, mix(0.45, 1.0, clear), smoothstep(-0.15, 0.15, zRing));
    col += mix(LI_MAGENTA, LI_SOUL_HOT, 0.52) * ring * (1.0 - voteP) * 1.5 * seenR;
  }

  // 3. Asymmetric 3/4 Dark Gothic Bone-Iron Reliquary Spines.
  LiRib rib = li_ribs(u, open, flow, seed, sag, wobble, big, px);
  if (rib.cov > 0.005) {
    float ribFront = smoothstep(0.06, 0.34, rib.z);
    float rCov = rib.cov * mix(clear, 1.0, ribFront);
    if (rCov > 0.005) {
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 LKey = normalize(vec3(-0.42, -0.78, 0.46));
      float diffKey = max(dot(rib.N, LKey), 0.0);
      float specKey = pow(max(dot(rib.N, normalize(LKey + V)), 0.0), 30.0);
      // Dynamic 3D point light from the orbiting Hero Phylactery!
      vec3 toPh = phPos - rib.pos;
      float dPh = length(toPh);
      vec3 LPh = toPh / max(dPh, 0.05);
      float attPh = 1.0 / (0.22 + dPh * dPh * 1.55);
      float diffPh = max(dot(rib.N, LPh), 0.0) * attPh;
      float specPh = pow(max(dot(rib.N, normalize(LPh + V)), 0.0), 34.0) * attPh;
      float innerEdge = pow(smoothstep(0.08, -0.96, rib.nx), 1.9) * (1.0 - 0.25 * rib.t);
      float fres = pow(1.0 - max(dot(rib.N, V), 0.0), 2.8);
      float grain = 0.78 + 0.22 * sin(rib.t * 29.0 + seed * 11.0) * cos(rib.nx * 5.0);
      // Distinct jagged fracture slashes across the bone when hurt (never periodic dots).
      float boneCrack = crack > 0.01 ? (exp(-li_sq((rib.t - 0.34 - 0.09 * rib.nx) / 0.022)) + exp(-li_sq((rib.t - 0.62 + 0.08 * rib.nx) / 0.02)) * step(0.5, crack)) * crack : 0.0;

      vec3 boneLit = vec3(0.012, 0.008, 0.022);
      boneLit += LI_BONE * (0.09 * diffKey + 0.48 * specKey) * grain;
      boneLit += mix(LI_VIOLET, LI_MAGENTA, innerEdge) * (0.72 * innerEdge + 0.16 * fres) * (0.85 + 0.55 * charge + 0.7 * flare);
      boneLit += mix(LI_VIOLET, LI_SOUL, 0.65) * (0.88 * diffPh + 1.65 * specPh) * (0.95 + 0.5 * charge + 0.8 * flare);
      boneLit += LI_MAGENTA * boneCrack * 1.45;

      col = col * (1.0 - rCov * 0.97) + boneLit * rCov;
    }
  }

  // 4. Braided Siphoned Soul Tether linking the token rim to the Phylactery.
  {
    vec2 dirPh = normalize(phPos.xy + vec2(1e-4));
    vec2 startP = dirPh * 0.96;
    vec2 seg = phPos.xy - startP;
    float segLen = length(seg);
    if (segLen > 0.08) {
      float ht = clamp(dot(u - startP, seg) / (segLen * segLen), 0.0, 1.0);
      vec2 tang = seg / segLen;
      vec2 perp = vec2(-tang.y, tang.x);
      float wave = sin(ht * PI) * (0.08 * sin(ht * 7.0 - flow * 5.4 + seed * 9.0) + 0.035 * cos(ht * 13.0 - flow * 7.5));
      vec2 onCurve = startP + seg * ht + perp * wave;
      float dT = length(u - onCurve);
      float zT = mix(0.0, phPos.z, ht);
      float seenT = mix(clear, 1.0, smoothstep(-0.08, 0.22, zT));
      float coreW = max(0.015, 0.72 * px) * (1.0 + 0.5 * touchP);
      float sheathW = max(0.055, 2.3 * px);
      float envT = smoothstep(0.0, 0.14, ht) * smoothstep(1.0, 0.84, ht);
      float pulseWave = 0.65 + 0.65 * sin(ht * 9.0 - flow * 6.5 + seed * 4.0);
      float touchBolt = touchP > 0.01 ? exp(-li_sq((ht - (1.0 - touchP)) / 0.16)) * 2.5 * touchP : 0.0;
      float sputter = 1.0 - ash * 0.78 * step(0.42, hash12(vec2(floor(time * 16.0), floor(ht * 8.0))));
      float kT = envT * seenT * sputter * (0.72 + 0.65 * charge + 0.75 * flare);
      col += (LI_SOUL_HOT * exp(-li_sq(dT / coreW)) * (0.74 * pulseWave + touchBolt) + LI_VIOLET * exp(-li_sq(dT / sheathW)) * 0.44) * kT;
    }
  }

  // 5. The 3D Crystalline Phylactery + Orbiting Obsidian Shards.
  // Non-constant loop bound keeps ANGLE/FXC from unrolling li_crystal 5x!
  int maxC = charge > 0.68 ? 5 : charge > 0.34 ? 4 : 3;
  for (int i = 0; i < maxC; i++) {
    vec3 cPos = i == 0 ? phPos : li_orbPos(i, orbit, seed, open, sag, charge, voteP, big);
    float fi = float(i);
    float scale = i == 0 ? (0.4 + 0.035 * clamp(charge, 0.0, 1.2)) * mix(0.76, 1.0, big) : (0.165 + 0.025 * mod(fi, 2.0)) * mix(0.82, 1.0, big);
    float wake = i < 3 ? 1.0 : smoothstep(i == 3 ? 0.34 : 0.68, i == 3 ? 0.56 : 0.92, charge);
    scale *= wake;
    if (scale < 0.02) continue;

    vec2 lp = u - cPos.xy;
    float bound = scale * 2.3;
    if (dot(lp, lp) > bound * bound) continue;

    float cVis = mix(clear, 1.0, smoothstep(-0.08, 0.14, cPos.z));
    if (cVis <= 0.005) continue;

    float yaw = i == 0 ? spin : spin * (1.35 + 0.3 * fi) * (mod(fi, 2.0) < 0.5 ? -1.0 : 1.0) + fi * 1.7;
    float pitch = i == 0 ? 0.24 + 0.1 * sin(orbit * 0.7) + 0.26 * wobble : 0.52 * sin(orbit + fi * 2.1);
    float roll = i == 0 ? -0.18 * li_side(seed) + 0.09 * cos(orbit) + 0.2 * wobble : fi * 0.85 + 0.35 * sin(spin * 0.5 + fi);
    mat3 cRot = li_rot(yaw, pitch, roll);

    LiCrystal c = li_crystal(lp, scale, cRot, px);
    if (c.cov > 0.005) {
      float cov = c.cov * cVis;
      float op = mix(0.76, 0.98, c.thick) * cov;
      vec3 cLit = li_shadeCrystal(c, cPos, time, seed + fi * 3.1, charge, ash, crack, flare, i == 0 ? 1.0 : 0.0);
      float depthK = 0.74 + 0.26 * smoothstep(-1.1, 1.1, cPos.z);
      col = col * (1.0 - op) + cLit * cov * depthK;
    }
  }

  // 6. Rupture the Soul (score / win): jagged irregular crystalline needle rays
  // and broken chaos fracture arcs tearing outward in 3D.
  if (rupLev > 0.5 && rupAge < 1.5) {
    float kLev = clamp(rupLev / 3.0, 0.35, 1.35);
    float prog = clamp(rupAge / (0.68 + 0.16 * kLev), 0.0, 1.0);
    float easeP = 1.0 - pow(1.0 - prog, 2.8);
    float offLetter = mix(0.28, 1.0, smoothstep(0.45, 0.95, lr));

    // A) Irregular crystalline shard-rays centred on the Phylactery (varied reach per ray).
    vec2 hd = u - phPos.xy;
    float hr = length(hd);
    float ha = atan(hd.y, hd.x);
    float rCell = floor((ha / LI_TAU + 0.5) * 14.0);
    float rFr = fract((ha / LI_TAU + 0.5) * 14.0) - 0.5;
    float rh1 = hash12(vec2(mod(rCell, 14.0), seed * 19.3));
    float rh2 = hash12(vec2(mod(rCell, 14.0) + 0.4, seed * 7.1));
    float rayW = 0.09 + 0.07 * rh2;
    float rayReach = (0.35 + 0.85 * rh1 * rh1) * (0.75 + 0.35 * kLev);
    float ray = exp(-li_sq((rFr - (rh2 - 0.5) * 0.45) / rayW)) * (1.0 - smoothstep(0.0, rayReach, hr));
    float starFade = smoothstep(0.0, 0.025, rupAge) * exp(-rupAge * 5.6);
    float corePt = exp(-hr / 0.085) * 1.9 + exp(-hr / 0.22) * 0.38;
    col += (LI_SOUL_HOT * (corePt + ray * 2.5) + LI_VIOLET * exp(-hr / 0.42) * 0.38) * starFade * (0.95 + 0.55 * kLev) * offLetter;

    // B) Broken jagged chaos fracture arcs tearing outward in the tilted 3D plane.
    float tiltRoll = -0.22 * li_side(seed) + (hash12(vec2(seed, 3.1)) - 0.5) * 0.1;
    vec2 lp = rot2(u - vec2(0.0, 0.08), -tiltRoll);
    vec2 pl = vec2(lp.x, lp.y / 0.56);
    float rho = length(pl);
    float phi = atan(pl.y, pl.x);
    float ringR = mix(0.96, 2.38 + 0.45 * kLev, easeP);
    float f1 = 0.5 + 0.3 * sin(phi * 5.0 + seed * 19.0) + 0.2 * cos(phi * 9.0 - prog * 3.0 + seed * 7.0);
    float f2 = 0.5 + 0.5 * sin(phi * 13.0 + seed * 31.0 - prog * 4.0);
    float dR = rho - (ringR + (f1 - 0.5) * 0.36);
    float razor = exp(-li_sq(dR / (0.02 + 0.016 * prog)));
    float wake = dR < 0.0 ? exp(dR / 0.15) * 0.42 : 0.0;
    float gaps = smoothstep(0.38, 0.7, f1 * 0.65 + f2 * 0.35);
    float fade = smoothstep(0.04, 0.12, rupAge) * (1.0 - smoothstep(0.32, 1.0, prog));
    float zR = pl.y / max(rho, 1e-3);
    float seenR = mix(clear, mix(0.35, 1.0, clear), smoothstep(-0.15, 0.15, zR));
    vec3 arcCol = mix(LI_VIOLET, LI_SOUL_HOT, razor * (1.0 - 0.55 * prog));
    col += arcCol * (razor * 1.7 + wake * f2) * gaps * fade * (1.0 + 0.65 * kLev) * seenR * offLetter;
  }

  if (ash > 0.01) {
    float l = dot(col, vec3(0.3, 0.5, 0.2));
    col = mix(col, vec3(l) * vec3(0.76, 0.78, 0.88), 0.55 * ash) * (1.0 - 0.25 * ash);
  }
  return col;
}
`;

const DARK = `
vec4 shade_lich(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  float tok = max(q.x, 1.0);
  vec2 u = p / tok;
  float big = smoothstep(16.0, 34.0, tok);
  float fit = mix(0.82, 1.0, big);
  float env = length(u / (vec2(2.15, 1.62) * fit));
  if (env >= 1.0) return vec4(0.0);

  float orbit = q.y;
  float spin = q.z;
  float flow = q.w;
  float open = r.x;
  float charge = r.y;
  vec2 sw = li_pair(r.w);
  float sag = sw.x;
  float wobble = (sw.y - 0.5) * 2.0;
  float voteP = li_pair(s.y).x;

  float lr = length(u);
  float px = 1.0 / tok;
  float clear = smoothstep(1.0 - 0.75 * px, 1.0 + 0.75 * px, lr);
  float over = 1.0 - clear;
  float keepCenter = smoothstep(0.48, 0.82, lr);

  vec4 outS = vec4(0.0);

  // 1. Living pitch-black necrotic ink pockets around the token & open flank.
  vec3 sm = li_smoke(u, flow, seed, open, charge, big);
  float smA = smoothstep(0.03, 0.48, sm.x) * 0.94 * clear;
  smA *= 1.0 - smoothstep(0.76, 1.0, env);
  float rimCreep = smoothstep(0.32, 0.76, sm.x) * over * keepCenter * 0.48;
  float darkA = max(smA, rimCreep);
  vec3 smCol = vec3(0.008, 0.003, 0.018);
  outS = vec4(smCol * darkA, darkA);

  // 2. Pitch-dark silhouette of the 4 Gothic Bone-Iron Reliquary Spines.
  LiRib rib = li_ribs(u, open, flow, seed, sag, wobble, big, px);
  if (rib.cov > 0.005) {
    float ribFront = smoothstep(0.06, 0.34, rib.z);
    float rCov = rib.cov * mix(clear, 1.0, ribFront);
    float rA = rCov * 0.97;
    vec3 rCol = vec3(0.014, 0.009, 0.026);
    outS = vec4(rCol * rA + outS.rgb * (1.0 - rA), rA + outS.a * (1.0 - rA));
  }

  // 3. Solid dark obsidian body of the Crystalline Phylactery + shards,
  // plus soft contact shadow cast onto the lower rim when orbiting in front.
  vec3 phPos = li_orbPos(0, orbit, seed, open, sag, charge, voteP, big);
  if (phPos.z > 0.05 && over > 0.0) {
    vec2 shD = (u - vec2(0.07, 0.09)) - phPos.xy;
    float shR = length(shD * vec2(1.0, 0.58));
    float phSh = exp(-li_sq(shR / 0.46)) * 0.58 * smoothstep(0.05, 0.42, phPos.z) * over * keepCenter;
    outS = vec4(outS.rgb * (1.0 - phSh), outS.a + (1.0 - outS.a) * phSh);
  }

  int maxC = charge > 0.68 ? 5 : charge > 0.34 ? 4 : 3;
  for (int i = 0; i < maxC; i++) {
    vec3 cPos = i == 0 ? phPos : li_orbPos(i, orbit, seed, open, sag, charge, voteP, big);
    float fi = float(i);
    float scale = i == 0 ? (0.4 + 0.035 * clamp(charge, 0.0, 1.2)) * mix(0.76, 1.0, big) : (0.165 + 0.025 * mod(fi, 2.0)) * mix(0.82, 1.0, big);
    float wake = i < 3 ? 1.0 : smoothstep(i == 3 ? 0.34 : 0.68, i == 3 ? 0.56 : 0.92, charge);
    scale *= wake;
    if (scale < 0.02) continue;

    vec2 lp = u - cPos.xy;
    float bound = scale * 2.3;
    if (dot(lp, lp) > bound * bound) continue;

    float cVis = mix(clear, 1.0, smoothstep(-0.08, 0.14, cPos.z));
    if (cVis <= 0.005) continue;

    float yaw = i == 0 ? spin : spin * (1.35 + 0.3 * fi) * (mod(fi, 2.0) < 0.5 ? -1.0 : 1.0) + fi * 1.7;
    float pitch = i == 0 ? 0.24 + 0.1 * sin(orbit * 0.7) + 0.26 * wobble : 0.52 * sin(orbit + fi * 2.1);
    float roll = i == 0 ? -0.18 * li_side(seed) + 0.09 * cos(orbit) + 0.2 * wobble : fi * 0.85 + 0.35 * sin(spin * 0.5 + fi);
    mat3 cRot = li_rot(yaw, pitch, roll);

    LiCrystal c = li_crystal(lp, scale, cRot, px);
    if (c.cov > 0.005) {
      float cov = c.cov * cVis;
      float cA = mix(0.72, 0.97, c.thick) * cov * mix(1.0, 0.45 + 0.55 * keepCenter, over);
      vec3 cCol = vec3(0.014, 0.004, 0.036);
      outS = vec4(cCol * cA + outS.rgb * (1.0 - cA), cA + outS.a * (1.0 - cA));
    }
  }

  return outS;
}
`;

export const GLSL = FIELD + LIGHT;
export const SHADE = FIELD + DARK;
