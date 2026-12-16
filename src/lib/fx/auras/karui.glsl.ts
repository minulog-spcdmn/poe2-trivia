// The karui aura in the effects' shaders (shaders.ts): its light,
// `aura_karui`, added over the page, and its shade, `shade_karui`, laid
// over the page under that light (lib/fx/shade.ts). Both evaluate one
// shared 3D tidal field (kr_field):
//
// 1. A tilted 3D swirling ocean maelstrom round the token, with dual-life
//    advected swells, true 3D surface normals, deep abyssal troughs
//    (shade_karui), luminous teal subsurface light, crisp wet
//    specular glints, and lacy webbed seafoam riding the steep crests.
// 2. Submerged Karui koru-scroll ancestral currents (flowing spiral hooks
//    and concentric carved tide-lines) projected in 3D perspective on the
//    sea plane, refracted by the wave heightfield and partly eclipsed by
//    the dark water troughs passing over them.
// 3. Two (three on a streak/score/win) sculpted 3D helical breaking wave
//    crests coiling round the token in depth: one climbing high round the
//    upper flank behind the token and curling over, lit through by the
//    aura's light, with lacy seafoam, the other sweeping boldly across the
//    lower-front rim with a cast wet shadow on the face. Front-over-back
//    depth compositing keeps crossings sculpted rather than blown out.
// 4. The aura's light (blue at rest, jade in a moment) catching only the steep wet inner undersides
//    of the swells, and the carved jade Karui koru scrolls glowing up
//    from the depths (clean jewel contrast, no muddy wash).
// 5. Crisp sparkling salt-spray flecks flung tightly along the swirl.
//
// Nothing in it jumps: the moments' numbers come eased (karui.ts), the
// sea's two lives cross-fade on smooth weights about a steady mean, every
// texture is keyed to what moves it, and two breakers can run at once.
//
// Parameters:
//   q: R (face radius px); flow (tide clock s); packed (surge, coil);
//      packed (tilt, roll).
//   r: packed (vigor as 0.55..1 over 0.5..1, spirit light 0..1); breaker B;
//      packed (churn, scorch); breaker A (each: whole kind 0..6, fract
//      progress 0..1).
//   s: ribbonSpin (rad); crestLift (-0.4..1); streak (0..1).

const FIELD = `
const float KR_TAU = 6.2831853;
const float KR_LIFE = 2.6;
const vec2 KR_MEAN = vec2(0.425, 0.5);

// Palette: three families, each on what it colours in GGG's art.
// The sea is water, as on the 1.0 trailer's "Karui, Island Stronghold"
// card: dark slate in the deep (about 195 degrees), teal in the lit
// shallows (about 170-185), foam near white with a cold grey in it. Pounamu
// jade (from the Warlord of the Karui pack) is carved stone: the warm jade
// of the carved koru scrolls under the water. The aura's light (the glow
// behind the token, the light on the wet undersides, the sparks) is the
// spirits' blue at rest and turns to a cooler jade (KR_GLOW) through a
// moment, back to blue as it ends (jadeK in aura_karui). The compositor's tone map saturates each
// channel on its own, so the jades keep red above blue (blue above red
// lands at mint) and the cold lights keep green well under blue (green near blue
// lands at cyan); where one family falls on another it is laid over it
// (kr_over) rather than added.
const vec3 KR_ABYSS = vec3(0.002, 0.006, 0.016);
const vec3 KR_DEEP = vec3(0.04, 0.13, 0.30);
const vec3 KR_RIM = vec3(0.14, 0.50, 1.00);
const vec3 KR_DEEP_JADE = vec3(0.06, 0.20, 0.07);
const vec3 KR_RIM_JADE = vec3(0.40, 1.00, 0.30);
const vec3 KR_DEPTHS = vec3(0.03, 0.15, 0.19);
const vec3 KR_SEA = vec3(0.07, 0.56, 0.56);
const vec3 KR_SHALLOW = vec3(0.18, 1.12, 0.98);
const vec3 KR_FOAM = vec3(1.30, 1.58, 1.72);
const vec3 KR_JADE = vec3(0.60, 1.15, 0.20);
const vec3 KR_JADE_HI = vec3(0.95, 2.10, 0.36);
const vec3 KR_GLOW = vec3(0.32, 0.90, 0.22);
const vec3 KR_GLOW_HI = vec3(0.80, 1.95, 0.50);
const vec3 KR_SPEC = vec3(1.25, 1.55, 1.95);
const vec3 KR_SPIRIT = vec3(0.16, 0.62, 1.60);
const vec3 KR_SPIRIT_HI = vec3(0.62, 1.12, 2.60);
const vec3 KR_ASH = vec3(1.48, 0.22, 0.10);

// Light c laid over light b: b gives way as much as c is bright, so a blue
// over jade reads blue, not the teal their sum would make.
vec3 kr_over(vec3 b, vec3 c) {
  return b * (1.0 - clamp(max(max(c.r, c.g), c.b), 0.0, 1.0)) + c;
}

float kr_sq(float x) {
  return x * x;
}

vec2 kr_pair(float v) {
  float a = floor(v);
  return vec2(a / 1000.0, v - a);
}

// Fast single-tap swell ripple for smooth C1 finite-difference 3D normals
// (avoids 2x2 quad blockiness from dFdx/dFdy while adding minimal compile cost).
float kr_seaTap(float rho, float phi, float t, float seed, float coil) {
  float lr = log(max(rho, 0.38));
  float uAng = (phi + (2.55 + 0.9 * coil) * lr) / KR_TAU;
  return pnoise(vec2((uAng - t * 0.15) * 8.0 + seed * 3.1, lr * 6.0 + t * 0.36 + 4.3), 8.0);
}

// Dual-life advected spiral ocean heightfield (x) and flow-warped foam phase (y).
// The two lives cross-fade on (a(1 - a))² weights (flat where a life is
// reborn, so no kink), and only their deviation from the noise's mean (KR_MEAN) is
// rescaled, so neither the sea's mean height nor its contrast pulses as they
// hand over. (Its mean is the one the plain blend averaged over a life.)
vec2 kr_seaNoise(float rho, float phi, float t, float seed, float coil) {
  float lr = log(max(rho, 0.38));
  float uAng = (phi + (2.55 + 0.9 * coil) * lr) / KR_TAU;
  vec2 acc = vec2(0.0);
  float w2 = 0.0;
  for (int i = 0; i < 2; i++) {
    float c = t / KR_LIFE + 0.5 * float(i);
    float cyc = floor(c);
    float a = c - cyc;
    float w = kr_sq(a - a * a);
    float shA = uAng - a * 0.34 + cyc * 0.173;
    float shR = lr * 2.5 + a * 0.95 + cyc * 3.17 + seed;
    float n1 = pnoise(vec2(shA * 3.0 + seed * 1.7, shR * 1.25), 3.0);
    float n2 = pnoise(vec2(shA * 8.0 - a * 0.5 + seed * 3.1, shR * 2.4 + 4.3), 8.0);
    float h = 0.62 * n1 * sqrt(n1) + 0.38 * n2;
    acc += w * (vec2(h, n2) - KR_MEAN);
    w2 += w * w;
  }
  return KR_MEAN * 1.2465 + acc * inversesqrt(max(w2, 1e-4));
}

// Submerged Karui ancestral koru-scroll current on the tilted 3D sea plane:
// crisp perspective-foreshortened tide-rings with curling koru wave-hooks,
// refracted by wave height so they shimmer genuinely beneath the swells.
float kr_koru(float rho, float phi, float h, float t, float seed, float tok) {
  float rr = rho + 0.075 * (h - 0.45);
  float px = max(1.0 / tok, 0.015);
  float lw = 0.015 + 0.72 * px;
  float ringIn = exp(-kr_sq((rr - 1.18) / lw));
  float ringOut = exp(-kr_sq((rr - 1.56) / (lw * 0.85))) * 0.72;
  float band = smoothstep(1.16, 1.23, rr) * (1.0 - smoothstep(1.50, 1.58, rr));
  float uBand = clamp((rr - 1.18) / 0.38, 0.0, 1.0);
  float a = phi - t * 0.24 + seed * 2.1;
  float x = (a / KR_TAU + 0.5) * 8.0;
  float f = fract(x) - 0.5;
  float stem = 0.30 * sin(uBand * PI * 1.35 - 0.4) - 0.14 * (uBand - 0.5);
  float scroll = exp(-kr_sq((f - stem) / (0.040 + 0.85 * px)));
  vec2 budD = vec2((f - 0.14) * 1.4, (uBand - 0.62) * 1.1);
  float bud = exp(-kr_sq((length(budD) - 0.14) / (0.034 + 0.65 * px))) * smoothstep(-0.3, 0.4, budD.x + budD.y);
  float notch = exp(-kr_sq((fract(x * 2.0) - 0.5) / 0.08)) * exp(-kr_sq((rr - 1.21) / 0.032)) * 0.55;
  float wake = 0.48 + 0.52 * sin(a * 2.0 - t * 0.55 + seed * 5.0);
  float glint = 0.68 + 0.32 * sin(t * 1.4 + a * 3.0 + seed * 6.0);
  return (ringIn * 0.68 + ringOut * 0.55 + (scroll * 0.98 + bud * 0.88) * band + notch) * wake * glint;
}

struct KrField {
  float seaBody;
  float seaH;
  float seaFoam;
  vec3 seaN;
  float seaFront;
  float rho;
  float phi;
  float ribDark;
  float ribTrans;
  float ribFoam;
  float ribFront;
  float ribSpec;
  float ribSpirit;
  float dark;
  float frontDark;
  float clear;
  float over;
  float tok;
  float big;
  float lr;
  float koru;
};

KrField kr_field(vec2 p, float seed, vec4 q, vec4 r, vec3 s) {
  KrField fd;
  float R = max(q.x, 4.0);
  float tok = R + 3.0 * sqrt(R / 16.0);
  float len = length(p);
  float lr = len / tok;
  float big = smoothstep(16.0, 32.0, R);
  float clear = smoothstep(tok - 0.75, tok + 0.75, len);
  float over = 1.0 - clear;

  float t = q.y;
  vec2 sc = kr_pair(q.z);
  float surge = sc.x;
  float coil = sc.y;
  vec2 tr = kr_pair(q.w);
  float tilt = 0.26 + 0.36 * tr.x;
  float roll = -0.36 + 0.72 * tr.y;
  float vigor = 0.5 + 0.5 * kr_pair(r.x).x;
  float churn = kr_pair(r.z).x;
  float spin = s.x;
  float lift = s.y;
  float streak = s.z;

  // --- 1. Tilted 3D ocean maelstrom plane ---
  vec2 c0 = vec2(0.0, 0.16 * R);
  vec2 lp = rot2(p - c0, -roll);
  vec2 pl = vec2(lp.x, lp.y / max(tilt, 0.18));
  float rho = length(pl) / tok;
  float phi = atan(pl.y, abs(pl.x) + abs(pl.y) > 1e-4 ? pl.x : 1.0);
  float depth = sin(phi);
  float nearK = smoothstep(-0.14, 0.20, depth);

  float pull = 1.0 - 0.13 * coil + 0.08 * surge;
  float rhoEff = rho / pull;
  vec2 sn0 = kr_seaNoise(rhoEff, phi, t, seed, coil);
  float h0 = sn0.x;
  // Crisp webbed seafoam lace using 1 periodic high-freq tap warped by swell chop.
  float lrr = log(max(rhoEff, 0.38));
  float uAng = (phi + (2.55 + 0.9 * coil) * lrr) / KR_TAU;
  float fWeb = pnoise(vec2((uAng - t * 0.13) * 24.0 + sn0.y * 0.85 + seed * 5.3, lrr * 11.0 + t * 0.42 + 9.1), 24.0);
  float rWeb = 1.0 - abs(2.0 * fWeb - 1.0);
  float web = rWeb * rWeb * (0.45 + 0.75 * sn0.y);

  // Smooth C1 3D surface normal via lightweight 2-tap finite difference (zero 2x2 blockiness).
  float hc = kr_seaTap(rhoEff, phi, t, seed, coil);
  float dhA = (kr_seaTap(rhoEff, phi + 0.045, t, seed, coil) - hc) * 18.0;
  float dhR = (kr_seaTap(rhoEff + 0.035, phi, t, seed, coil) - hc) * 16.0;
  vec2 radDir = vec2(cos(phi), sin(phi));
  vec2 tanDir = vec2(-radDir.y, radDir.x);
  vec2 grad2 = radDir * dhR + tanDir * dhA;
  vec3 seaN = normalize(vec3(grad2.x, -grad2.y * tilt + 0.30, 0.90));
  float steep = clamp(length(grad2) * 0.42 + max(dhA, 0.0) * 0.24, 0.0, 1.0);

  // Organic torn outer boundary (analytic harmonics, 0 extra noise calls).
  float edgeWave = 0.5 + 0.28 * sin(phi * 3.0 - t * 0.65 + seed * 7.0) + 0.22 * sin(phi * 5.0 + t * 0.42 + seed * 11.0);
  float outerR = (1.92 + 0.22 * surge + 0.12 * vigor) * (0.80 + 0.36 * edgeWave);
  float innerR = mix(0.86, 0.94, nearK) - 0.08 * coil;
  float inEnv = smoothstep(innerR - 0.12, innerR + 0.14, rho);
  float outEnv = 1.0 - smoothstep(outerR * 0.54, outerR, rho);
  float sideBias = 0.74 + 0.26 * kr_sq(cos(phi));
  float seaEnv = inEnv * outEnv * sideBias;

  float bowl = smoothstep(outerR, innerR + 0.14, rho);
  float seaBody = clamp(seaEnv * smoothstep(0.08, 0.48, h0 + 0.36 * bowl + 0.18 * surge - 0.20 * churn), 0.0, 1.0);

  float foamMask = smoothstep(0.46, 0.80, h0 * 0.68 + steep * 0.48 + 0.16 * surge);
  float seaFoam = seaEnv * foamMask * smoothstep(0.20, 0.68, web + 0.16 * steep) * (1.0 - 0.35 * churn);

  float frontReach = smoothstep(0.62, 0.95, lr) * smoothstep(0.08, 0.54, p.y / tok);
  float seaVis = mix(clear, mix(frontReach * 0.88, 1.0, clear), nearK);

  // --- 2. Three sculpted 3D helical breaking wave-crests ---
  // Lean 1-noise-per-ribbon design: fast compile + rich 3D curled liquid shading!
  float ribDark = 0.0;
  float ribTrans = 0.0;
  float ribFoam = 0.0;
  float ribFront = 0.0;
  float ribSpec = 0.0;
  float ribSpirit = 0.0;
  float ribBestZ = -2.0;

  vec3 Hsky = normalize(normalize(vec3(-0.38, -0.76, 0.52)) + vec3(0.0, 0.0, 1.0));
  vec2 toCore = -normalize(p + 1e-4);

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float show = i < 2 ? 1.0 : smoothstep(0.20, 0.66, streak + 0.55 * surge);
    float rRoll = roll + (i == 0 ? -0.44 : i == 1 ? 0.32 : 0.12 * sin(t * 0.45 + seed * 5.0));
    float rTilt = clamp(tilt * (i == 0 ? 1.38 : i == 1 ? 0.90 : 1.42), 0.30, 0.72);
    vec2 rOff = vec2(0.0, (i == 0 ? -0.06 : i == 1 ? 0.22 : -0.18) * R);
    vec2 rp = rot2(p - rOff, -rRoll);
    vec2 rpl = vec2(rp.x, rp.y / rTilt);
    float rRho = length(rpl) / tok;
    float rPhi = atan(rpl.y, abs(rpl.x) + abs(rpl.y) > 1e-4 ? rpl.x : 1.0);
    float rDepth = sin(rPhi);
    float rNear = smoothstep(-0.12, 0.18, rDepth);

    float head = spin * (i == 0 ? 1.0 : i == 1 ? 0.93 : 1.12) + (i == 0 ? 0.0 : i == 1 ? 3.14 : 1.57) + seed * KR_TAU;
    float lag = mod(head - rPhi + 0.28, KR_TAU) - 0.28;
    float arcLen = (i == 2 ? 2.15 : 2.50) + 0.35 * surge;
    float uAlong = lag / arcLen;
    float inArc = step(-0.06, uAlong) * step(uAlong, 1.06);
    float uc = clamp(uAlong, 0.0, 1.0);
    float ut = clamp(lag, 0.0, arcLen) / (i == 2 ? 2.15 : 2.50);
    float taper = pow(sin(PI * uc), 0.56) * (1.0 - 0.36 * uc) * smoothstep(-0.05, 0.05, uAlong) * (1.0 - smoothstep(0.90, 1.05, uAlong));

    // Smooth wave-like undulation along the crest (harmonic sum, 0 noise cost).
    float wob = 0.075 * sin(ut * 8.5 + fi * 2.4 + t * 1.1 + seed * 7.0) + 0.035 * sin(ut * 16.0 - t * 1.4 + fi * 4.1);
    float centerR = (i == 0 ? 1.24 : i == 1 ? 1.34 : 1.42) + 0.15 * uc + 0.13 * max(lift, 0.0) - 0.10 * coil + wob;
    float halfW = (0.22 + 0.05 * surge + 0.03 * (1.0 - big)) * (0.46 + 0.64 * taper) * (0.80 + 0.20 * vigor);

    float u = (rRho - centerR) / max(halfW, 0.03);
    // 1 single flow-combed vnoise per ribbon + analytic fibrous lace ridge!
    float grain = vnoise(vec2(ut * 17.0 - t * 2.5 + fi * 5.0 + seed * 9.0, u * 2.8 + fi * 2.1));
    float laceWave = 0.5 + 0.5 * sin(ut * 34.0 - t * 4.2 + grain * 6.5 + u * 5.5);
    float lr1 = 1.0 - abs(2.0 * (0.55 * grain + 0.45 * laceWave) - 1.0);
    float lace = lr1 * lr1;

    float uDist = u + (grain - 0.5) * 0.46;
    float body = smoothstep(-1.16, -0.50, uDist) * (1.0 - smoothstep(0.58, 1.14, uDist)) * taper * show * inArc;

    float rFace = smoothstep(0.60, 0.92, lr);
    float rVis = mix(clear, mix(rFace * 0.88, 1.0, clear), rNear);
    float b = body * rVis * (1.0 - 0.45 * churn * smoothstep(0.3, 0.8, grain));

    // True 3D curled-wave normal (outward from the ribbon's centre: rp turned back, no extra trig).
    float nx = clamp(uDist * 0.92, -0.97, 0.97);
    float nz = sqrt(max(1.0 - nx * nx, 0.04));
    vec2 outv = normalize(p - rOff + 1e-4);
    vec2 tang = vec2(-outv.y, outv.x);
    vec3 N = normalize(vec3(outv * nx + tang * ((laceWave - 0.5) * 0.48), nz));

    float sDot = max(dot(N, Hsky), 0.0);
    float s2 = sDot * sDot;
    float s4 = s2 * s2;
    float s8 = s4 * s4;
    float spec = s8 * s8 * s4 * (0.50 + 0.50 * rNear);
    float inward = max(dot(N.xy, toCore), 0.0);
    float spiritBounce = kr_sq(inward) * smoothstep(0.18, -0.68, uDist) * exp(-max(lr - 1.0, 0.0) * 1.8);

    float belly = smoothstep(0.42, -0.28, uDist) * smoothstep(-1.14, -0.45, uDist) * b;
    float shoulder = smoothstep(0.02, 0.50, uDist) * (1.0 - smoothstep(0.66, 1.06, uDist)) * b * (0.52 + 0.82 * grain);
    float headBoost = smoothstep(0.88, 0.04, uc);
    float lip = smoothstep(0.40, 0.82, uDist) * (1.0 - smoothstep(0.86, 1.15, uDist)) * smoothstep(0.16, 0.66, lace * 0.72 + grain * 0.38 + 0.24 * headBoost) * b;
    float veins = smoothstep(-0.22, 0.65, uDist) * (1.0 - smoothstep(0.66, 1.05, uDist)) * smoothstep(0.54, 0.90, lace) * b * 0.58;
    float foamHere = (lip * (0.88 + 0.58 * headBoost) + veins) * (0.68 + 0.32 * rNear);

    float closer = smoothstep(-0.25, 0.25, rDepth - ribBestZ);
    float occl = 1.0 - belly * 0.88 * closer;
    ribDark = max(ribDark, belly * (0.88 + 0.12 * rNear));
    ribTrans = ribTrans * occl + shoulder * (0.76 + 0.28 * rNear);
    ribFoam = max(ribFoam * occl, foamHere);
    ribFront = max(ribFront, b * rNear);
    ribSpec = max(ribSpec * occl, spec * b * (0.80 + 0.65 * lace));
    ribSpirit = max(ribSpirit * occl, spiritBounce * b);
    ribBestZ = mix(ribBestZ, rDepth, smoothstep(0.08, 0.22, b) * closer);
  }

  float koru = kr_koru(rhoEff, phi, h0, t, seed, tok) * seaEnv * seaVis;

  float troughDark = seaBody * smoothstep(0.74, 0.16, h0) * seaVis;
  float seaDark = seaBody * 0.62 * seaVis + troughDark * 0.56;
  float dark = clamp(max(seaDark, ribDark), 0.0, 1.0);
  float frontDark = clamp(max(seaBody * nearK * frontReach * 0.76, ribDark * ribFront), 0.0, 1.0);

  fd.seaBody = seaBody * seaVis;
  fd.seaH = h0;
  fd.seaFoam = seaFoam * seaVis;
  fd.seaN = seaN;
  fd.seaFront = nearK;
  fd.rho = rho;
  fd.phi = phi;
  fd.ribDark = ribDark;
  fd.ribTrans = ribTrans;
  fd.ribFoam = ribFoam;
  fd.ribFront = ribFront;
  fd.ribSpec = ribSpec;
  fd.ribSpirit = ribSpirit;
  fd.dark = dark;
  fd.frontDark = frontDark;
  fd.clear = clear;
  fd.over = over;
  fd.tok = tok;
  fd.big = big;
  fd.lr = lr;
  fd.koru = koru;
  return fd;
}
`;

const LIGHT = `
// Crisp salt-spray flecks and tiny spirit sparks hugging the tidal swirl,
// each fading in or out as the surge lets more or fewer of them show.
vec3 kr_spray(float rho, float phi, float seaFront, float tok, float t, float seed, float surge, float spirit, float big, vec3 glow, vec3 glowHi) {
  float inBand = step(1.04, rho) * step(rho, 2.12 + 0.32 * surge);
  float nAng = mix(22.0, 36.0, big);
  float nRad = 6.0;
  float lr = log(max(rho, 0.5));
  vec2 g = vec2((phi / KR_TAU + 0.5) * nAng - t * 0.95 - lr * 1.9, lr * nRad - t * 0.65);
  vec2 cell = floor(g);
  vec2 key = vec2(mod(cell.x, nAng), cell.y);
  float h = hash12(key + seed * 11.3);
  float thresh = 0.22 + 0.22 * surge;
  float on = inBand * smoothstep(h - 0.025, h + 0.025, thresh);
  float h2 = hash12(key + vec2(3.7, 9.1) + seed);
  float h3 = hash12(key + vec2(7.3, 2.9) + seed);
  vec2 f = fract(g) - vec2(0.25 + 0.5 * h2, 0.25 + 0.5 * h3);
  vec2 dpx = vec2(f.x / nAng * KR_TAU * rho * tok, f.y / nRad * rho * tok * 0.55);
  float sz = (0.38 + 0.012 * tok) * (0.65 + 0.60 * h3);
  float speck = exp(-(kr_sq(dpx.x) / (sz * sz * 3.0) + kr_sq(dpx.y) / (sz * sz)));
  float env = smoothstep(1.04, 1.24, rho) * (1.0 - smoothstep(1.68 + 0.35 * surge, 2.08 + 0.35 * surge, rho));
  float tw = 0.45 + 0.55 * sin(t * (5.5 + 6.5 * h2) + h * 50.0);
  float isSpark = smoothstep(h - 0.01, h + 0.01, thresh * (0.18 + 0.14 * spirit)) * (1.0 - smoothstep(1.50, 1.62, rho));
  vec3 c = mix(mix(KR_SHALLOW, KR_FOAM, 0.55 + 0.45 * h2), mix(glow, glowHi, 0.35 + 0.45 * h2) * (1.2 + 0.8 * spirit), isSpark);
  return c * speck * env * tw * (0.68 + 0.32 * seaFront) * (0.95 + 0.80 * surge) * on;
}

vec3 aura_karui(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  KrField fd = kr_field(p, seed, q, r, s);
  float tok = fd.tok;
  float lr = fd.lr;
  float clear = fd.clear;
  float over = fd.over;
  float big = fd.big;
  float t = q.y;
  vec2 sc = kr_pair(q.z);
  float surge = sc.x;
  float coil = sc.y;
  vec2 vs = kr_pair(r.x);
  float vigor = 0.5 + 0.5 * vs.x;
  float spirit = vs.y;
  vec2 cs = kr_pair(r.z);
  float churn = cs.x;
  float scorch = cs.y;
  float streak = s.z;

  // The light is the spirits' blue at rest and jade through a moment: jadeK
  // is how far the surge stands above its rest (0.25 of the streak), and the
  // surge follows a spring (karui.ts), so the colour turns without a snap.
  float jadeK = smoothstep(0.0, 0.40, surge - 0.25 * streak);
  vec3 glow = mix(KR_SPIRIT, KR_GLOW, jadeK);
  vec3 glowHi = mix(KR_SPIRIT_HI, KR_GLOW_HI, jadeK);
  vec3 glowDeep = mix(KR_DEEP, KR_DEEP_JADE, jadeK);
  vec3 glowRim = mix(KR_RIM, KR_RIM_JADE, jadeK);

  float beyond = max(lr - 1.0, 0.0);
  float breathe = 0.88 + 0.12 * sin(time * 0.95 + seed * 6.28);

  // --- 1. Crisp ocean rimlight & the ancestral spirits' glow behind the token ---
  float T = exp(-10.5 * max(fd.dark - 0.12, 0.0));
  float nearRim = exp(-beyond / (0.14 + 0.05 * surge)) * (1.0 - smoothstep(0.36, 0.68, beyond));
  float sideRim = exp(-beyond / (0.28 + 0.08 * surge)) * (1.0 - smoothstep(0.45, 0.86, beyond));
  float lower = smoothstep(-0.30, 0.85, p.y / tok);
  float smallBoost = mix(1.45, 1.0, big);
  float rimTex = 0.72 + 0.48 * (0.5 + 0.5 * sin(fd.phi * 5.0 - t * 0.9 + seed * 6.0) * cos(beyond * 6.0 + t * 0.6));

  vec3 behind = (mix(glowDeep, glowRim, nearRim) * nearRim * 0.85 + glowDeep * sideRim * 0.35) * rimTex * breathe * (0.78 + 0.22 * vigor + 0.45 * surge) * smallBoost;
  float spiritFlick = 0.85 + 0.15 * sin(time * 4.3 + seed * 9.0 + p.x / tok * 2.4);
  float spiritTight = exp(-beyond / (0.11 + 0.07 * coil + 0.05 * surge)) * (1.0 - smoothstep(0.28, 0.56, beyond));
  behind += mix(glow, glowHi, nearRim * (0.50 + 0.40 * coil)) * spiritTight * (0.30 + 0.70 * lower) * spirit * spiritFlick * (0.55 + 1.25 * coil + 0.50 * surge);

  // --- 2. 3D lit ocean maelstrom surface ---
  vec3 Lsky = normalize(vec3(-0.38, -0.76, 0.52));
  vec3 Hsky = normalize(Lsky + vec3(0.0, 0.0, 1.0));
  vec2 out2 = normalize(p + 1e-4);
  vec3 Hcore = normalize(normalize(vec3(-out2 * 0.84, 0.54)) + vec3(0.0, 0.0, 1.0));

  float diffSky = max(dot(fd.seaN, Lsky), 0.0);
  float spS = max(dot(fd.seaN, Hsky), 0.0);
  float spS4 = kr_sq(kr_sq(spS));
  float specSky = kr_sq(kr_sq(spS4)) * spS4;
  float spC = max(dot(fd.seaN, Hcore), 0.0);
  float spC4 = kr_sq(kr_sq(spC));
  float specCore = kr_sq(kr_sq(spC4)) * exp(-beyond * 1.5);

  // The swells' water runs from the slate deep low on their flanks to the
  // teal of lit shallows at their crests.
  float sss = smoothstep(0.50, 0.88, fd.seaH) * fd.seaBody * (0.62 + 0.55 * exp(-beyond * 1.0));
  vec3 swellWater = mix(mix(KR_DEPTHS, KR_SEA, smoothstep(0.52, 0.68, fd.seaH)), KR_SHALLOW, smoothstep(0.66, 0.90, fd.seaH));
  vec3 seaCol = swellWater * sss * (0.64 + 0.42 * surge + 0.28 * diffSky);
  seaCol += KR_FOAM * fd.seaFoam * (1.28 + 0.58 * surge + 0.30 * big);
  seaCol = kr_over(seaCol, KR_SPEC * specSky * fd.seaBody * (1.15 + 0.55 * surge));
  seaCol = kr_over(seaCol, glowHi * specCore * fd.seaBody * spirit * (0.55 + 0.85 * surge + 0.75 * coil));

  // Submerged Karui koru scrolls, carved in pounamu: jade glowing up through
  // the troughs between the swells, hidden where a crest rides over them,
  // brighter as the spirits wake.
  float submerge = 0.30 + 0.70 * exp(-2.2 * fd.ribDark);
  float trough = 0.35 + 0.65 * smoothstep(0.72, 0.42, fd.seaH);
  vec3 koruCol = mix(KR_JADE, KR_JADE_HI, 0.52 + 0.42 * clamp(spirit + 0.45 * coil, 0.0, 1.0)) * fd.koru * submerge * (0.55 + 0.45 * trough) * (1.6 + 1.05 * streak + 1.2 * surge + 1.25 * coil);
  seaCol = kr_over(seaCol, koruCol);

  // --- 3. Sculpted 3D helical curling wave-crests ---
  // Keep the near crest glossy and sculpted over the lower rim without over-brightening the avatar face.
  // The crests' water: teal where thick and lit across the front, slate
  // where thin, darker where they climb behind the token, lit through by
  // the aura's light.
  float faceCalm = mix(0.50, 1.0, clear);
  vec3 ribLit = mix(KR_SEA, mix(KR_SEA, KR_SHALLOW, 0.75), smoothstep(0.12, 0.85, fd.ribTrans));
  vec3 ribWater = mix(mix(KR_DEPTHS, KR_SEA, 0.70), ribLit, smoothstep(0.10, 0.55, fd.ribFront));
  vec3 ribCol = ribWater * fd.ribTrans * (1.06 + 0.46 * surge) * smallBoost * faceCalm;
  ribCol += KR_FOAM * fd.ribFoam * (1.54 + 0.52 * surge) * faceCalm;
  ribCol = kr_over(ribCol, KR_SPEC * fd.ribSpec * (1.38 + 0.55 * surge) * faceCalm);
  ribCol = kr_over(ribCol, glowHi * fd.ribSpirit * spirit * (0.88 + 0.95 * surge + 0.95 * coil) * faceCalm);

  // --- 4. Crisp water caustics kissing the lower-front token rim ---
  float faceEdge = over * smoothstep(0.64, 0.98, lr);
  float cN = 1.0 - abs(2.0 * vnoise(p / tok * 7.2 + vec2(t * 1.15 + seed * 3.0, -t * 0.8)) - 1.0);
  float caustic = kr_sq(kr_sq(cN));
  vec3 faceCol = mix(KR_SHALLOW, KR_FOAM, 0.40) * caustic * faceEdge * smoothstep(-0.05, 0.78, p.y / tok) * (0.26 + 0.24 * surge);
  faceCol += glowHi * faceEdge * smoothstep(0.36, 0.96, p.y / tok) * spirit * (0.08 + 0.18 * coil);

  // --- 5. Breakers (touch=1, vote=2, arrive=3, score=4/5, win=6): two can run at once ---
  // Each (r.w, r.y: whole kind, fract progress) runs a foaming front out from
  // the rim with its web and spray, and flares the koru's jade
  // and the aura's light round the rim. Their parts are summed, each by its own fade (gone at
  // the end of its run, so a slot can take a new one: karui.ts), and what they
  // share (web, lobes, the spirit light's places) is applied once.
  vec3 evCol = vec3(0.0);
  vec3 evGlow = vec3(0.0);
  vec3 evKoru = vec3(0.0);
  if (max(r.w, r.y) > 0.5) {
    float angU = fd.phi / KR_TAU + 0.5;
    float wLobe = 0.72 + 0.34 * sin(fd.phi * 3.0 - t * 0.8 + seed * 5.0) + 0.22 * sin(fd.phi * 5.0 + t * 0.5);
    float wNoise = pnoise(vec2(angU * 26.0 - t * 0.8 + seed * 7.0, fd.rho * 3.2), 26.0);
    float wR = 1.0 - abs(2.0 * wNoise - 1.0);
    float wWeb = wR * wR;
    float visW = mix(clear, mix(0.28 * smoothstep(0.66, 0.96, lr), 1.0, clear), fd.seaFront);
    float jag = (wLobe - 0.72) * 0.18 + (wNoise - 0.5) * 0.11;
    float lipSum = 0.0;
    float wakeSum = 0.0;
    float wakeBig = 0.0;
    float spraySum = 0.0;
    float koruSum = 0.0;
    float rimSum = 0.0;
    for (int i = 0; i < 2; i++) {
      float wv = i == 0 ? r.w : r.y;
      float wk = floor(wv);
      float wa = wv - wk;
      float isBig = step(3.5, wk);
      float isMid = step(1.5, wk) * (1.0 - isBig);
      float powK = wk > 5.5 ? 1.38 : wk > 4.5 ? 1.18 : isBig > 0.5 ? 1.0 : wk > 2.5 ? 1.05 : 0.85;
      float k = smoothstep(0.0, 0.08, wa) * (1.0 - smoothstep(0.45, 1.0, wa)) * powK * step(0.5, wk);
      float rJagged = mix(1.00, 1.98 + 0.30 * isBig + 0.12 * isMid + 0.18 * max(powK - 1.0, 0.0), 1.0 - kr_sq(1.0 - wa)) + jag * (0.45 + 0.55 * isBig);
      float dist = fd.rho - rJagged;
      float wake = k * smoothstep(-0.46, 0.0, dist) * (1.0 - smoothstep(0.03, 0.07, dist)) * exp(dist * 4.2);
      lipSum += k * exp(-kr_sq(dist) / mix(0.005, 0.0045, isBig));
      wakeSum += wake * (0.35 + 0.65 * isBig);
      wakeBig += wake * isBig;
      spraySum += k * isBig * smoothstep(rJagged - 0.18, rJagged + 0.02, fd.rho) * (1.0 - smoothstep(rJagged + 0.04, rJagged + 0.46, fd.rho));
      koruSum += k * exp(-wa * 2.8) * (1.8 * isBig + 1.4 * isMid);
      rimSum += k * exp(-wa * 4.5) * (isBig + 0.7 * step(2.5, wk) * (1.0 - isBig));
    }
    float webK = 0.22 + 1.08 * wWeb;
    float frontLip = lipSum * (0.28 + 1.12 * wWeb) * wLobe;
    float sprayRays = spraySum * wNoise * wNoise * wNoise * wLobe;
    float tightRim = rimSum * exp(-beyond / 0.14) * (1.0 - smoothstep(0.28, 0.54, beyond)) * rimTex;
    evCol = (KR_FOAM * (frontLip + sprayRays) * 1.55
           + KR_SHALLOW * (wakeSum * webK * 1.15 + frontLip * 0.55)) * visW;
    evGlow = mix(glow, glowHi, 0.50) * (tightRim * 1.65 + wakeBig * webK * 0.42) * visW;
    evKoru = KR_JADE_HI * koruSum * fd.koru * 1.6 * visW;
  }

  // --- 6. Hurt: boiling crimson-ash steam ---
  float ashBand = exp(-beyond / 0.34) * (1.0 - smoothstep(0.42, 0.82, beyond)) * smoothstep(0.28, 0.78, fd.seaH + 0.25 * sin(fd.phi * 7.0 + time * 5.0));
  vec3 hurtCol = KR_ASH * ashBand * scorch * 1.35 * clear;

  // --- 7. Crisp salt-spray flecks & spirit sparks ---
  vec3 spray = kr_spray(fd.rho, fd.phi, fd.seaFront, tok, t, seed, surge + 0.35 * streak, spirit, big, glow, glowHi) * clear * (1.0 - 0.5 * churn);

  // Front over back: the sea over the glow behind the token, the
  // crests over the sea, a breaker's water over both, its glow over
  // that and the koru's jade flare on top, each laid over (kr_over) so water,
  // the glow and the jade carvings stay themselves.
  vec3 col = kr_over(behind * T * clear, seaCol);
  col = kr_over(col, ribCol);
  col = kr_over(col, evCol);
  col = kr_over(col, evGlow);
  col = kr_over(col, evKoru);
  col += faceCol + hurtCol + spray;

  // Miss / hurt churn drains the sea's colours toward stormy slate-grey.
  float lum = dot(col, vec3(0.26, 0.56, 0.18));
  vec3 dead = vec3(lum) * vec3(0.68, 0.80, 0.86);
  col = mix(col, dead, 0.68 * churn) * (1.0 - 0.32 * churn);
  return col;
}
`;

const DARK = `
vec4 shade_karui(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  float R = max(q.x, 4.0);
  vec2 u = p / R;
  float env = length(u / vec2(2.30, 1.65));
  if (env >= 1.0) return vec4(0.0);

  KrField fd = kr_field(p, seed, q, r, s);
  float over = fd.over;
  float churn = kr_pair(r.z).x;
  float coil = kr_pair(q.z).y;

  float outA = clamp(fd.dark * (0.96 + 0.04 * coil), 0.0, 0.97);
  float keepCenter = smoothstep(0.58, 0.92, fd.lr);
  float inA = clamp(fd.frontDark * 0.88 * keepCenter, 0.0, 0.92);
  float a = mix(outA, inA, over);

  float shWave = smoothstep(0.08, 0.58, fd.frontDark) * smoothstep(0.46, 0.88, fd.lr) * smoothstep(-0.08, 0.62, p.y / fd.tok);
  float shadow = 0.42 * shWave * over * (1.0 - 0.4 * churn);

  float envFade = 1.0 - smoothstep(0.70, 1.0, env);
  a *= envFade;
  shadow *= envFade;

  vec3 col = mix(KR_ABYSS, vec3(0.006, 0.020, 0.050), clamp(fd.seaH * 0.50 + fd.ribTrans * 0.32, 0.0, 1.0));
  return vec4(col * a, a + (1.0 - a) * shadow);
}
`;

export const GLSL = FIELD + LIGHT;
export const SHADE = FIELD + DARK;
