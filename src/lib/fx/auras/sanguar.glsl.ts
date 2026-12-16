// The Sanguar aura in the effects' shaders (shaders.ts): its light,
// `aura_sanguar`, added over the page, and its shade, `shade_sanguar`, laid
// over the page under that light (lib/fx/shade.ts). Both are given the
// pixel's place (CSS px from the token's centre, +y down), the shape's age
// (s) and seed, and its parameters (q: f.q[0..3], r: f.q[4..7], s:
// f.q[9..11]), the same numbers in the same frame, and share one 3D field
// of orbiting liquid blood streams, levitating ruby droplets, and swirling
// obsidian sanguine mist.
//
// Why light and shade work together here:
// - Living vampire blood is optically dense: near-black clotted venous mass
//   in its thick core (drawn opaque on `shade_sanguar`), glowing deep
//   arterial ruby only where thin or backlit, with fluid wet specular glints
//   catching cold blood-moon silver light on `aura_sanguar`.
// - The streams orbit on tilted, gently precessing 3D planes around the
//   spherical token: their far arcs (z < 0) are occluded behind the token
//   disc, while their near arcs (z > 0) sweep glossy in front of the outer
//   bevel/rim and cast a real offset shadow onto the token face in
//   `shade_sanguar`.
// - Behind the token, a razor-tight eclipsed blood-moon crescent (cold lunar
//   silver on the upper-left arc, deep arterial ruby around the rim) and
//   swirling crimson filaments shine through gaps in dark obsidian mist.
//
// Parameter layout:
//   q.x: R (token face radius, CSS px). tok = R + 3 * sqrt(R / 16).
//   q.y: flow (orbit & mist clock, s).
//   q.z: pack(pulse, swell) - heartbeat/surge arterial pulse (0..1) and
//        orbital liquid fullness/expansion (0..1).
//   q.w: pack(roll0, roll1) - precessing 3D roll angles of ribbons 0 & 1.
//   r.x: pack(siphon, vigor) - inward blood-leech threads (0..1) and
//        vitality left after hurt (0..1).
//   r.y: pack(torn, beat) - coagulated/torn state on miss/hurt (0..1) and
//        dark eclipse contraction beat before feast (0..1).
//   r.z: pack(crown, scatter) - 3rd ascendant streak/win ribbon (0..1) and
//        outward 3D droplet spray impulse (0..1).
//   r.w: lash - whole part: 1 arrive burst, 2 touch ripple, 3 vote lash left,
//        4 vote lash right; fraction: 0..0.999 progress. 0 = none.
//   s.x: eclipse - blood-moon corona strength (0.35 rest -> 1.35 score/win).
//   s.y: feastFlow - clock for siphon streams and corona rays.
//   s.z: slash - score/win crimson crescent (idx*64 + lev*8 + age; 0 = none).

const FIELD = `
const float SG_TAU = 6.2831853;
const float SG_LIFE = 2.6;

// Palette: deep venous garnet, rich arterial ruby, seared crimson edge,
// rose sheen, and cold blood-moon lunar silver speculars.
const vec3 SG_VENOUS  = vec3(0.20, 0.004, 0.014);
const vec3 SG_RUBY    = vec3(0.95, 0.020, 0.046);
const vec3 SG_CRIMSON = vec3(1.48, 0.095, 0.135);
const vec3 SG_ROSE    = vec3(1.30, 0.48, 0.58);
const vec3 SG_MOON    = vec3(1.75, 1.52, 1.60);

// Key light matching Avatar.svelte (upper-left, slightly toward the eye).
const vec3 SG_L1 = vec3(-0.46, -0.66, 0.59);
// Secondary arterial bounce from the blood-moon behind/lower-right.
const vec3 SG_L2 = vec3(0.55, 0.44, 0.38);

float sg_sq(float x) {
  return x * x;
}

float sg_wrap(float a) {
  return atan(sin(a), cos(a));
}

vec2 sg_pair(float v) {
  float a = floor(v);
  return vec2(a / 1000.0, v - a);
}

// Asymmetric living blood stream profile along orbital angle a:
// heavy rounded liquid heads trailing into scalloped, whipping tails.
float sg_stream(float a, float lobes, float floorK, float ph) {
  float x = fract(a * lobes / SG_TAU);
  float head = smoothstep(1.0, 0.74, x);
  float tail = smoothstep(0.08, 0.72, x);
  float body = pow(max(head * tail, 0.0), 0.68);
  float bead = 0.80 + 0.25 * sin(a * 5.0 - ph * 2.9) + 0.15 * cos(a * 9.0 + ph * 2.1);
  return max(body * bead, floorK);
}

// Evaluate a 3D point on a tilted, wavy orbital blood stream at angle th.
// Returns (screen_x, screen_y, z_depth) in tok radii (+y down, +z toward eye).
vec3 sg_curve(float th, float rad, float cosP, float sinP, float roll, float ph, float waveAmp) {
  float r = rad * (1.0 + waveAmp * (0.076 * sin(2.0 * th - ph * 1.5) + 0.036 * cos(3.0 * th + ph * 2.2)));
  float h = waveAmp * (0.086 * sin(2.0 * th + ph * 1.15) + 0.042 * cos(3.0 * th - ph * 1.8));
  float xo = r * cos(th);
  float yo = r * sin(th);
  float yp = yo * cosP - h * sinP;
  float zp = yo * sinP + h * cosP;
  float persp = 1.0 / (1.0 - 0.15 * zp);
  vec2 scr = rot2(vec2(xo, yp) * persp, roll);
  return vec3(scr, zp);
}

struct SgHit {
  float a;      // anti-aliased liquid coverage (0..1)
  float core;   // thick optical density (0..1)
  float z;      // 3D depth (+ toward eye)
  float u;      // signed cross-section (-1..1 across tube)
  float body;   // liquid fullness at this angle (0..1)
  float pulse;  // arterial pulse highlight along tube (0..1)
  vec2 n2d;     // 2D unit normal perpendicular to curve
  vec2 t2d;     // 2D unit tangent along curve
  float slope;  // turbulent liquid surface ripple slope
  float clot;   // internal dark venous clot variation (0..1)
};

SgHit sg_none() {
  return SgHit(0.0, 0.0, -9.0, 0.0, 0.0, 0.0, vec2(0.0, 1.0), vec2(1.0, 0.0), 0.0, 0.0);
}

// Analytical 3D tilted liquid blood ribbon evaluator: O(1), zero loops, no
// inlined texture/noise calls (keeps ANGLE/D3D11 compile time fast!).
SgHit sg_ribbon(
  vec2 P,
  float clear,
  float aa,
  float rad,
  float cosP,
  float sinP,
  float roll,
  float orbitPh,
  float wavePh,
  float lobes,
  float baseW,
  float floorK,
  float waveAmp,
  float pulseWave,
  float torn,
  float strength,
  float seed
) {
  SgHit hit = sg_none();
  if (strength <= 0.005) return hit;

  vec2 lp = rot2(P, -roll);
  float safeCos = max(abs(cosP), 0.22);
  float th = atan((lp.y / safeCos) * (cosP < 0.0 ? -1.0 : 1.0), lp.x);

  // Analytical tangent-projection refinement (3 curve evals total, reusing tangent).
  vec3 c0 = sg_curve(th, rad, cosP, sinP, roll, wavePh, waveAmp);
  vec3 cp = sg_curve(th + 0.035, rad, cosP, sinP, roll, wavePh, waveAmp);
  vec2 tv = cp.xy - c0.xy;
  float t2 = max(dot(tv, tv), 1e-6);
  float dt = clamp(dot(P - c0.xy, tv) / t2 * 0.035, -0.32, 0.32);
  th += dt;

  vec3 c1 = sg_curve(th, rad, cosP, sinP, roll, wavePh, waveAmp);
  vec2 t2d = tv * inversesqrt(t2);
  vec2 n2d = vec2(-t2d.y, t2d.x);

  float persp = 1.0 / (1.0 - 0.15 * c1.z);
  float ang = th - orbitPh;
  float stream = sg_stream(ang, lobes, floorK, wavePh);
  float frag = 1.0 - torn * 0.74 * smoothstep(0.26, 0.78, sin(ang * 7.0 + wavePh * 2.0) * 0.5 + 0.5);
  float body = clamp(stream * frag, 0.0, 1.35);

  // Smooth harmonic fluid ripples & internal dark clots (no bilinear noise facets,
  // faster compile, silky liquid reflections).
  float fWave = 0.5 + 0.28 * sin(ang * 4.0 - wavePh * 1.6 + seed) + 0.22 * cos(ang * 9.0 + wavePh * 2.3 - seed * 1.7);
  float fFine = 0.5 + 0.32 * sin(ang * 13.0 + wavePh * 3.1 + seed * 2.3) + 0.18 * cos(ang * 19.0 - wavePh * 2.4);

  float pWave = pow(0.5 + 0.5 * cos(ang - pulseWave * SG_TAU), 5.0);
  float rawW = baseW * persp * (0.12 + 0.88 * body) * (0.86 + 0.28 * fWave) * (1.0 + 0.20 * pWave) * strength;
  // Minimum AA width prevents sub-pixel dotted aliasing on fine tails.
  float w = max(rawW, aa * 1.45);
  float tipFade = smoothstep(aa * 0.55, aa * 1.9, rawW);

  vec2 dvec = P - c1.xy;
  float sd = dot(dvec, n2d) + (fWave - 0.5) * 0.22 * rawW;
  float dist = abs(sd);
  float u = clamp(sd / max(w, 1e-4), -1.0, 1.0);

  float vis = mix(clear, 1.0, smoothstep(-0.08, 0.08, c1.z));
  float a = (1.0 - smoothstep(w - aa, w + aa, dist)) * vis * tipFade * smoothstep(0.06, 0.22, body) * strength;
  float dome = sqrt(max(0.0, 1.0 - u * u));
  float core = clamp(dome * (0.48 + 0.65 * body), 0.0, 1.0);
  float slope = 0.26 * cos(ang * 5.0 - wavePh * 2.9) + 0.32 * (fFine - 0.5) + 0.20 * (fWave - 0.5) * u;
  float clot = smoothstep(0.24, 0.78, fWave * 0.62 + fFine * 0.38);

  hit.a = a;
  hit.core = core;
  hit.z = c1.z;
  hit.u = u;
  hit.body = clamp(body, 0.0, 1.0);
  hit.pulse = pWave;
  hit.n2d = n2d;
  hit.t2d = t2d;
  hit.slope = slope;
  hit.clot = clot;
  return hit;
}

// Dual-phase advected swirling obsidian-velvet mist flowing tangentially off the flanks.
// Returns (val: density above 0 = dark mist, mass: soft body, streak: directional wisp grain).
vec3 sg_mist(vec2 P, float t, float seed, float swell, float torn, float beat, float big) {
  float rx = mix(1.40, 1.96, big) * (1.0 + 0.14 * swell) * (1.0 - 0.16 * beat);
  float ry = mix(1.12, 1.38, big) * (1.0 + 0.09 * swell) * (1.0 - 0.12 * beat);
  float l = max(length(P), 1e-3);
  vec2 dir = P / l;
  float edge = 1.0 / length(vec2(dir.x / rx, dir.y / ry));
  float far = clamp((l - 0.96) / max(edge - 0.96, 0.08), 0.0, 2.5);

  vec2 w1 = vec2(vnoise(P * 1.45 + vec2(seed, t * 0.24)), vnoise(P * 1.45 + vec2(-t * 0.19, seed + 19.3))) - 0.5;
  vec2 uw = P + w1 * vec2(0.42, 0.30);
  float ph = 0.65 * vnoise(P * 0.9 + seed + 7.1);

  float accM = 0.0;
  float accG = 0.0;
  float w2 = 0.0;
  for (int i = 0; i < 2; i++) {
    float c = t / SG_LIFE + 0.5 * float(i) + ph;
    float cyc = floor(c);
    float a = c - cyc;
    float wgt = 1.0 - abs(2.0 * a - 1.0);
    float age = a * SG_LIFE;
    // Swirl tangentially with the blood orbits as vapor expands outward.
    vec2 o = rot2(uw * exp(-0.24 * age), -0.24 * age);
    vec2 off = vec2(cyc * 6.73 + float(i) * 11.4, cyc * 4.19 + seed);
    float n1 = vnoise(o * vec2(1.5, 2.2) + off) - 0.45;
    float streak = vnoise(vec2(o.x * 2.2 - age * 0.45, o.y * 7.8) + off.yx) - 0.48;
    accM += wgt * n1;
    accG += wgt * streak;
    w2 += wgt * wgt;
  }
  float invW = inversesqrt(max(w2, 1e-4));
  float mNoise = accM * invW;
  float gNoise = accG * invW;

  float mass = 1.95 * mNoise + 0.42 + 0.24 * swell + 0.34 * beat - 1.25 * far;
  float val = mass + (0.95 + 0.45 * smoothstep(0.12, 0.85, far)) * gNoise;
  val -= torn * (0.52 + 1.35 * vnoise(P * 2.7 + seed + 33.0));
  return vec3(val, mass, gNoise);
}

// 5 levitating 3D glossy ruby blood droplets orbiting and flinging off crests.
// Returns vec4(alpha, z_depth, specLight, rubySubsurface).
vec4 sg_beads(vec2 P, float clear, float aa, float flow, float seed, float roll0, float roll1, float swell, float scatter, float big) {
  float bestZ = -9.0;
  float outA = 0.0;
  float outSpec = 0.0;
  float outSub = 0.0;
  vec3 L1 = normalize(SG_L1);
  vec3 H1 = normalize(L1 + vec3(0.0, 0.0, 1.0));
  vec3 L2 = normalize(SG_L2);
  float flatK = mix(0.82, 1.0, big);

  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float h1 = hash12(vec2(fi + 1.1, seed * 7.3));
    float h2 = hash12(vec2(fi + 3.7, seed * 13.1));
    float onR1 = step(2.5, fi);
    float dir = mix(1.0, -1.0, onR1);
    float spd = (0.76 + 0.36 * h1) * dir;
    float th = flow * spd + h2 * SG_TAU + fi * 1.26;
    float baseRad = mix(1.28, mix(1.66, 1.50, onR1), big) + (h1 - 0.35) * 0.22 + scatter * (0.45 + 0.55 * h2);
    float cosP = mix(0.44, -0.54, onR1) * flatK;
    float sinP = sqrt(1.0 - cosP * cosP);
    float roll = mix(roll0, roll1, onR1);
    float hOff = (h2 - 0.5) * 0.24 + 0.07 * sin(th * 2.0 + flow);

    float xo = baseRad * cos(th);
    float yo = baseRad * sin(th);
    float yp = yo * cosP - hOff * sinP;
    float zp = yo * sinP + hOff * cosP;
    float persp = 1.0 / (1.0 - 0.15 * zp);
    vec2 bPos = rot2(vec2(xo, yp) * persp, roll);

    float br = mix(0.048, 0.082, h1 * h2) * persp * mix(1.10, 1.0, big) * (0.82 + 0.28 * swell + 0.24 * scatter);
    vec2 d = P - bPos;
    float dist = length(d);
    float vis = mix(clear, 1.0, smoothstep(-0.08, 0.08, zp));
    float a = (1.0 - smoothstep(br - aa, br + aa, dist)) * vis;
    float take = step(0.01, a) * step(bestZ, zp);
    vec2 nu = d / max(br, 1e-4);
    float nz = sqrt(max(0.02, 1.0 - min(dot(nu, nu), 0.98)));
    vec3 N = normalize(vec3(nu, nz));
    float sp = pow(max(dot(N, H1), 0.0), 85.0) * 2.25 + pow(max(dot(N, H1), 0.0), 18.0) * 0.38;
    float sub = pow(1.0 - nz, 1.8) * 0.85 + max(dot(N, L2), 0.0) * 0.42;
    bestZ = mix(bestZ, zp, take);
    outA = max(outA, a);
    outSpec = mix(outSpec, sp * a, take);
    outSub = mix(outSub, sub * a, take);
  }
  return vec4(outA, bestZ, outSpec, outSub);
}

// Score/win sweeping Blood-Moon Crescent: pressurized arc of dark living blood
// edged in blazing cold lunar silver, shearing into torn crimson clots.
vec4 sg_crescent(vec2 P, float age, float th0, float lev, float sweep, float way, float tokpx, float seed) {
  float rr = length(P);
  float ang = atan(P.y, P.x);
  float al0 = (way * sg_wrap(ang - th0) + sweep) / (2.0 * sweep);
  float al = clamp(al0, 0.0, 1.0);
  float tp = pow(sin(PI * al), 0.72);
  float alive = step(0.0, age) * step(age, 1.35);
  float on = alive * step(0.0, al0) * step(al0, 1.0);
  float ag = max(age, 0.0);
  float at = ag / (1.0 + 0.16 * lev);

  // Ignition star centered on the leading horn: unclipped by al0.
  float ha = th0 - way * sweep;
  vec2 hd = P - 1.15 * vec2(cos(ha), sin(ha));
  float hr = length(hd);
  float starEnv = sg_sq(1.0 - min(ag / 0.18, 1.0)) * alive;
  float crossStar = exp(-abs(hd.x) * 16.0) * exp(-hr * 3.8) + exp(-abs(hd.y) * 16.0) * exp(-hr * 3.8);
  vec3 light = SG_MOON * starEnv * (2.6 * exp(-hr / 0.055) + 0.36 * exp(-hr / 0.22) + 1.1 * crossStar);

  float outR = (1.88 + 0.14 * lev) * (1.0 + 0.10 * smoothstep(0.06, 0.55, ag));
  float ro = 1.06 + (outR - 1.06) * tp;
  float wd = (0.48 + 0.08 * min(lev, 2.0)) * tp;
  float x = (ro - rr) / max(wd, 1e-3);

  float head = 1.0 - sg_sq(1.0 - clamp(ag / 0.11, 0.0, 1.0));
  float lead = 1.0 - smoothstep(head - 0.05, head, al) * step(head, 0.999);
  float tip = step(ag, 0.12) * exp(-(head - al) * 2.0 * sweep / 0.28);

  float dl = x * wd * tokpx;
  float rimline = (exp(-dl * dl / 1.3) + 0.26 * exp(-abs(dl) / 3.0)) * step(x, 1.0) * tp;
  float dl2 = (x - 0.42) * wd * tokpx;
  float rim2 = step(0.5, lev) * exp(-dl2 * dl2 / 1.8) * step(0.0, x) * step(x, 1.0) * tp * 0.58;

  float ribs = vnoise(vec2(al * sweep * 26.0 + seed * 7.0, x * 2.6 - 2.2 * at));
  float kept = smoothstep(-0.14, 0.12, ribs - 1.05 * smoothstep(0.20, 0.65, at));
  float hot = exp(-at / 0.10);
  float body = pow(clamp(1.0 - x, 0.0, 1.0), 0.58) * step(0.0, x) * (1.0 - smoothstep(0.88, 1.0, x)) * (0.42 + 0.88 * ribs * ribs);

  vec3 colBody = mix(mix(SG_VENOUS * 1.4, SG_RUBY, exp(-at / 0.26)), SG_CRIMSON, hot);
  vec3 colEdge = mix(SG_ROSE, SG_MOON, hot);
  light += (colBody * (2.2 * hot + 1.8 * exp(-at / 0.28) + 0.42) * body + colEdge * (3.8 * exp(-at / 0.11) + 0.58 * exp(-at / 0.24)) * (rimline + rim2)) * kept * lead * (1.0 + 1.5 * tip) * on;

  float darkK = smoothstep(0.03, 0.16, at) * (1.0 - smoothstep(0.45, 0.88, at));
  float fan = step(0.0, x) * (1.0 - smoothstep(0.82, 1.08, x)) * smoothstep(0.0, 0.15, tp);
  float ink = darkK * fan * kept * lead * on;
  return vec4(light, ink);
}

// Vote lash: a sleek horizontal liquid-blood whip snapping out to one flank.
vec3 sg_lash(vec2 P, float bk, float ba, float big, float seed) {
  if (bk < 2.5) return vec3(0.0);
  float side = bk > 3.5 ? 1.0 : -1.0;
  vec2 dd = normalize(vec2(side, (hash12(vec2(seed, 4.3)) - 0.5) * 0.26));
  float al = dot(P, dd);
  float ac = dot(P, vec2(-dd.y, dd.x));
  float reach = (2.15 + 0.45 * big) * smoothstep(0.0, 0.14, ba);
  float x = (al - 0.72) / max(reach - 0.72, 0.05);
  if (al <= 0.65 || x > 1.1) return vec3(0.0);
  float curve = 0.11 * sin(x * 5.2 - ba * 8.0) * smoothstep(0.0, 0.6, x);
  float dy = ac - curve;
  float wd = 0.23 * (1.0 - 0.78 * smoothstep(0.0, 1.0, x)) * (1.0 - 0.3 * ba);
  float env = smoothstep(-0.05, 0.15, x) * (1.0 - smoothstep(0.75, 1.05, x)) * (1.0 - smoothstep(0.25, 1.0, ba));
  float dark = (1.0 - smoothstep(wd * 0.35, wd, abs(dy))) * env;
  float ruby = exp(-sg_sq(dy / max(wd * 0.82, 0.02))) * env * (1.0 - ba);
  float edge = exp(-sg_sq((dy + wd * 0.45) / max(wd * 0.20, 0.014))) * env * sg_sq(1.0 - ba);
  return vec3(dark, ruby, edge);
}

struct SgScene {
  float R;
  float tok;
  float big;
  float lr;
  float clear;
  float over;
  float aa;
  float flow;
  float pulse;
  float swell;
  float roll0;
  float roll1;
  float siphon;
  float vigor;
  float torn;
  float beat;
  float crown;
  float scatter;
  float bk;
  float ba;
  vec3 mist;
  SgHit front;
  SgHit back;
  vec4 beads;
  vec4 slash;
  vec3 lash;
};

SgScene sg_eval(vec2 p, float seed, vec4 q, vec4 r, vec3 s) {
  SgScene sc;
  sc.R = q.x;
  sc.tok = sc.R + 3.0 * sqrt(sc.R / 16.0);
  sc.big = smoothstep(16.0, 32.0, sc.R);
  float len = length(p);
  vec2 P = p / sc.tok;
  sc.lr = len / sc.tok;
  sc.clear = smoothstep(sc.tok - 0.8, sc.tok + 0.8, len);
  sc.over = 1.0 - sc.clear;
  sc.aa = max(1.1 / sc.tok, 0.015);

  sc.flow = q.y;
  vec2 ps = sg_pair(q.z);
  sc.pulse = ps.x;
  sc.swell = ps.y;
  vec2 rl = sg_pair(q.w);
  sc.roll0 = mix(-0.38, 0.20, rl.x);
  sc.roll1 = mix(0.28, 0.82, rl.y);
  vec2 sv = sg_pair(r.x);
  sc.siphon = sv.x;
  sc.vigor = max(sv.y, 0.35);
  vec2 tb = sg_pair(r.y);
  sc.torn = tb.x;
  sc.beat = tb.y;
  vec2 cs = sg_pair(r.z);
  sc.crown = cs.x;
  sc.scatter = cs.y;
  sc.bk = floor(r.w);
  sc.ba = r.w - sc.bk;

  float smallFlat = mix(0.82, 1.0, sc.big);
  float thickScale = mix(1.06, 1.0, sc.big) * (0.68 + 0.32 * sc.vigor) * (0.86 + 0.24 * sc.swell);
  float expK = 1.0 + 0.13 * sc.swell - 0.11 * sc.beat;
  float touchWave = (sc.bk > 1.5 && sc.bk < 2.5) ? sin(sc.ba * 14.0) * (1.0 - sc.ba) * 0.45 : 0.0;
  float waveAmp = 1.0 + 0.32 * sc.swell + 0.42 * sc.torn + abs(touchWave);

  // Evaluate 2 ribbons at rest (and 3rd ascendant crown on streak >= 2 / win)
  // in one compact loop so ANGLE/D3D11 only compiles one copy of sg_ribbon!
  sc.front = sg_none();
  sc.back = sg_none();
  for (int i = 0; i < 3; i++) {
    if (i == 2 && sc.crown <= 0.01) break;
    float rad, cosP, roll, oPh, wPh, lobes, baseW, flr, pOff, str, sd;
    if (i == 0) {
      rad = mix(1.26, 1.54, sc.big) * expK;
      cosP = 0.44 * smallFlat;
      roll = sc.roll0;
      oPh = sc.flow * 0.84 + seed * 0.11;
      wPh = sc.flow * 1.12 + seed * 0.37;
      lobes = 2.0;
      baseW = 0.152 * thickScale;
      flr = 0.08 + 0.12 * sc.swell;
      pOff = 0.0;
      str = 1.0;
      sd = seed;
    } else if (i == 1) {
      rad = mix(1.19, 1.44, sc.big) * expK;
      cosP = -0.55 * smallFlat;
      roll = sc.roll1;
      oPh = -sc.flow * 0.66 + seed * 0.73 + 2.1;
      wPh = sc.flow * 0.90 + seed * 1.13;
      lobes = 2.0;
      baseW = 0.118 * thickScale;
      flr = 0.05 + 0.10 * sc.swell;
      pOff = 0.35;
      str = 0.94;
      sd = seed + 5.7;
    } else {
      rad = mix(1.44, 1.80, sc.big) * (0.94 + 0.14 * sc.crown);
      cosP = 0.38 * smallFlat;
      roll = -sc.roll1 * 0.82 - 0.18;
      oPh = sc.flow * 1.10 + seed * 0.51 + 4.2;
      wPh = sc.flow * 1.42 + seed * 0.29;
      lobes = 3.0;
      baseW = 0.108 * thickScale;
      flr = 0.06;
      pOff = 0.65;
      str = sc.crown;
      sd = seed + 11.3;
    }
    SgHit h = sg_ribbon(
      P, sc.clear, sc.aa,
      rad, cosP, sqrt(1.0 - cosP * cosP), roll,
      oPh, wPh, lobes, baseW, flr, waveAmp,
      sc.pulse + pOff, sc.torn, str, sd
    );
    if (h.a > 0.01) {
      if (sc.front.a <= 0.01 || h.z >= sc.front.z) {
        sc.back = sc.front;
        sc.front = h;
      } else if (sc.back.a <= 0.01 || h.z >= sc.back.z) {
        sc.back = h;
      }
    }
  }

  sc.beads = sg_beads(P, sc.clear, sc.aa, sc.flow, seed, sc.roll0, sc.roll1, sc.swell, sc.scatter, sc.big);
  sc.mist = sg_mist(P, sc.flow * 0.85, seed, sc.swell, sc.torn, sc.beat, sc.big);

  if (sc.bk > 0.5 && sc.bk < 1.5) {
    float bReach = 1.0 + 1.05 * smoothstep(0.0, 0.22, sc.ba);
    float burstMask = (1.0 - smoothstep(bReach - 0.45, bReach, sc.lr)) * (1.0 - smoothstep(0.25, 1.0, sc.ba));
    sc.mist.x += 1.5 * burstMask;
  }

  sc.lash = sg_lash(P, sc.bk, sc.ba, sc.big, seed);

  sc.slash = vec4(0.0);
  if (s.z > 0.001) {
    float si = floor(s.z / 64.0);
    float rem = s.z - si * 64.0;
    float lev = floor(rem / 8.0);
    float sa = rem - lev * 8.0;
    float th0 = (si < 32.0 ? 0.0 : PI) + (mod(si, 32.0) / 31.0 - 0.5) * 1.1;
    float way = mod(si, 2.0) < 0.5 ? 1.0 : -1.0;
    float sweep = 1.08 + 0.16 * min(lev, 1.0);
    if (lev > 1.5) {
      sweep = 1.16;
      float th2 = th0 + PI;
      if (dot(P, vec2(cos(th0) - cos(th2), sin(th0) - sin(th2))) < 0.0) {
        th0 = th2;
        way = -way;
        sa -= 0.28;
        lev -= 1.0;
        si += 9.0;
      }
    }
    sc.slash = sg_crescent(P, sa, th0, lev, sweep, way, sc.tok, seed + si);
  }

  return sc;
}
`;

// The light layer: dark-clotted 3D liquid blood optics, tight blood-moon
// lunar crescent + arterial rim, wispy backlit mist with deep dark pockets,
// inward blood-siphon threads, and sweeping crimson crescent.
const LIGHT = `
vec3 sg_shade_ribbon(SgHit h, float swell, float pulseAmp, float torn, float touchFlash) {
  if (h.a <= 0.004) return vec3(0.0);
  float nz = sqrt(max(0.04, 1.0 - h.u * h.u));
  vec3 N = normalize(vec3(h.n2d * h.u + h.t2d * h.slope, nz));
  vec3 L1 = normalize(SG_L1);
  vec3 H1 = normalize(L1 + vec3(0.0, 0.0, 1.0));
  vec3 L2 = normalize(SG_L2);

  float depthK = smoothstep(-1.4, 1.2, h.z) * 0.58 + 0.52;
  float fresnel = pow(1.0 - nz, 2.6);
  float ndl1 = max(dot(N, L1), 0.0);
  float ndl2 = max(dot(N, L2), 0.0);
  float specBroad = pow(max(dot(N, H1), 0.0), 28.0);
  float specSharp = pow(max(dot(N, H1), 0.0), 170.0);

  // Dark optical density: heavy clotted venous core, glowing arterial ruby
  // primarily along thin translucent edges & swells.
  float clotDark = 1.0 - 0.56 * h.clot * h.core;
  float edgeThin = (1.0 - 0.68 * h.core) * (0.35 + 0.65 * fresnel);
  vec3 col = SG_VENOUS * (0.44 + 0.56 * ndl1) * clotDark;
  col += SG_RUBY * (edgeThin * (0.95 + 0.55 * swell) + 0.42 * ndl2 * (1.0 - 0.55 * h.core));
  col += SG_CRIMSON * h.pulse * (0.28 + 0.85 * pulseAmp) * (0.30 + 0.70 * fresnel);

  float wet = 1.0 - 0.78 * torn;
  col += SG_ROSE * specBroad * (0.40 + 0.28 * swell) * wet;
  col += SG_MOON * specSharp * (1.85 + 0.75 * swell + 1.35 * touchFlash) * wet;
  col += SG_CRIMSON * fresnel * ndl2 * (0.64 + 0.36 * swell);

  return col * depthK * h.a;
}

vec3 sg_siphon_light(vec2 P, float lr, float siphon, float feastFlow, float seed, float tok) {
  if (siphon <= 0.01) return vec3(0.0);
  float th = atan(P.y, P.x);
  float ang = th + 0.42 / max(lr, 0.8);
  float n = floor(clamp(tok * 0.6, 16.0, 32.0));
  float x = (ang / SG_TAU + 0.5) * n;
  float cell = floor(x);
  float id = mod(cell, n);
  float h1 = hash12(vec2(id, seed * 11.3));
  float h2 = hash12(vec2(id + 0.43, seed * 5.7));
  float sideBias = smoothstep(0.14, 0.82, sg_sq(cos(th)));
  float tt = fract(feastFlow * (0.85 + 0.55 * h1) + h2 * 5.0);
  float rHead = mix(2.35, 0.96, tt);
  float along = (lr - rHead) / (0.36 + 0.32 * h2);
  float mask = smoothstep(-0.08, 0.12, along) * (1.0 - smoothstep(0.24, 1.0, along)) * smoothstep(0.0, 0.18, tt) * smoothstep(1.0, 0.85, tt);
  float dpx = (x - cell - 0.5 - (h2 - 0.5) * 0.55) / n * SG_TAU * lr * tok;
  float wpx = max(0.55, 0.017 * tok);
  float line = exp(-dpx * dpx / (wpx * wpx));
  vec3 c = mix(SG_RUBY, SG_MOON, smoothstep(1.55, 1.0, lr) * 0.55);
  return c * line * mask * sideBias * siphon * 2.1;
}

vec3 aura_sanguar(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  SgScene sc = sg_eval(p, seed, q, r, s);
  vec2 P = p / sc.tok;
  float eclipse = min(s.x, 1.25);
  float feastFlow = s.y;
  float touchFlash = (sc.bk > 1.5 && sc.bk < 2.5) ? sg_sq(1.0 - sc.ba) : 0.0;

  vec3 behind = vec3(0.0);
  if (sc.clear > 0.0) {
    float away = max(sc.lr - 1.0, 0.0);
    float sx = sg_sq(P.x / max(sc.lr, 1e-3));
    vec2 dir = P / max(sc.lr, 1e-3);

    // Blood-Moon Eclipse rim: diamond-thin cold lunar silver crescent on upper-left,
    // rich arterial ruby hugging the silhouette.
    float lunarArc = smoothstep(0.22, 0.94, dot(dir, normalize(vec2(-0.58, -0.78))));
    float rimRazor = exp(-away / 0.048) * smoothstep(0.96, 1.03, sc.lr);
    float rimArterial = exp(-away / mix(0.11, 0.15, sc.swell)) * smoothstep(0.96, 1.05, sc.lr);

    behind += SG_MOON * rimRazor * lunarArc * (1.25 + 0.65 * eclipse) * mix(1.15, 1.0, sc.big);
    behind += SG_RUBY * rimArterial * (0.78 + 0.50 * eclipse) * (0.62 + 0.38 * sx);

    // Wispy directional backlit filaments beside the dark mist masses (no uniform
    // blob-contour outlines; clean negative space outside envCut).
    float mistNear = smoothstep(-0.38, 0.08, sc.mist.y + 0.22 * (sc.mist.x - sc.mist.y));
    float wisp = smoothstep(0.06, 0.36, sc.mist.z);
    float thread = smoothstep(0.20, 0.44, sc.mist.z);
    float envCut = smoothstep(mix(1.52, 2.02, sc.big), 1.02, sc.lr);
    behind += (SG_RUBY * (0.35 + 1.25 * wisp) + SG_ROSE * 0.78 * thread) * mistNear * mistNear * envCut * (0.62 + 0.45 * eclipse) * mix(1.05, 0.95, sc.big);

    // Arrive burst: organic ragged mist-shatter & radial arterial filaments
    // (never a plain geometric circle).
    if (sc.bk > 0.5 && sc.bk < 1.5) {
      float angA = atan(P.y, P.x) / SG_TAU;
      float rag = pnoise(vec2(angA * 18.0 + seed * 5.0, sc.ba * 1.4), 18.0);
      float fineR = pnoise(vec2(angA * 38.0 + seed * 9.0, sc.lr * 0.7 - sc.ba * 1.8), 38.0);
      float ringR = 1.02 + (0.95 + 0.42 * rag) * smoothstep(0.0, 0.48, sc.ba) * (0.78 + 0.22 * sx);
      float wave = exp(-sg_sq((sc.lr - ringR) / (0.09 + 0.10 * rag))) * (0.35 + 0.95 * fineR) * sg_sq(1.0 - sc.ba);
      behind += mix(SG_CRIMSON, SG_MOON, 0.38 * fineR) * wave * 1.85;
    }

    // Touch flinch: quick crimson-silver rim flash.
    if (touchFlash > 0.01) {
      behind += mix(SG_CRIMSON, SG_MOON, 0.45) * exp(-away / 0.14) * smoothstep(0.95, 1.04, sc.lr) * touchFlash * 1.35;
    }

    behind += sg_siphon_light(P, sc.lr, sc.siphon, feastFlow, seed, sc.tok);

    // Hard dark-mist occlusion creates crisp pockets; subtle directional rim-catch
    // (only where streaked wisps face the light, never closed cartoon rings!).
    float T = exp(-16.0 * max(sc.mist.x, 0.0));
    float sideLit = 0.25 + 0.75 * smoothstep(-0.3, 0.7, dot(dir, normalize(SG_L1.xy)));
    vec3 mistEdge = mix(SG_RUBY, SG_ROSE, thread) * 0.20 * 4.0 * T * (1.0 - T) * wisp * sideLit * envCut * (0.75 + 0.45 * eclipse);
    behind = behind * T + mistEdge;
  }

  vec3 lashCol = (SG_RUBY * 1.35 * sc.lash.y + SG_MOON * 1.95 * sc.lash.z) * sc.clear;
  behind += 0.25 * sc.slash.rgb * sc.clear;
  vec3 slashFront = 0.75 * sc.slash.rgb * sc.clear;

  vec3 backRib = sg_shade_ribbon(sc.back, sc.swell, sc.pulse, sc.torn, touchFlash);
  vec3 frontRib = sg_shade_ribbon(sc.front, sc.swell, sc.pulse, sc.torn, touchFlash);

  float ribOccBack = sc.back.a * (0.74 + 0.24 * sc.back.core);
  float ribOccFront = sc.front.a * (0.80 + 0.18 * sc.front.core);
  vec3 col = behind * (1.0 - ribOccBack) + backRib;
  col = col * (1.0 - ribOccFront) + frontRib;

  if (sc.beads.x > 0.01) {
    float beadOver = step(sc.front.z, sc.beads.y) * sc.beads.x;
    vec3 beadCol = SG_RUBY * sc.beads.w * (0.85 + 0.45 * sc.swell) + SG_MOON * sc.beads.z * (1.0 - 0.72 * sc.torn);
    col = col * (1.0 - 0.88 * beadOver) + beadCol * (0.2 + 0.8 * beadOver);
  }

  col += lashCol + slashFront;

  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  col = mix(col, vec3(lum) * vec3(0.90, 0.72, 0.75), 0.70 * sc.torn) * (1.0 - 0.40 * sc.torn);
  return col;
}
`;

// The shade layer: heavy near-black clotted blood volume, torn obsidian-velvet
// shadow pockets outside the token, and real offset 3D cast shadows onto the
// token face beneath front-passing blood ribbons.
const DARK = `
float sg_ribbon_shadow(vec2 P, float rad, float cosP, float sinP, float roll, float orbitPh, float wavePh, float lobes, float baseW, float floorK, float waveAmp, float torn, float strength) {
  vec2 lp = rot2(P, -roll);
  float safeCos = max(abs(cosP), 0.22);
  float th = atan((lp.y / safeCos) * (cosP < 0.0 ? -1.0 : 1.0), lp.x);
  vec3 c1 = sg_curve(th, rad, cosP, sinP, roll, wavePh, waveAmp);
  if (c1.z < 0.05) return 0.0;
  float persp = 1.0 / (1.0 - 0.15 * c1.z);
  float ang = th - orbitPh;
  float body = clamp(sg_stream(ang, lobes, floorK, wavePh) * (1.0 - torn * 0.6), 0.0, 1.2);
  float w = baseW * persp * (0.22 + 0.78 * body) * 1.48 * strength;
  float dist = length(P - c1.xy);
  return (1.0 - smoothstep(w * 0.2, w * 1.38, dist)) * smoothstep(0.06, 0.25, body) * smoothstep(0.05, 0.45, c1.z) * strength;
}

vec4 shade_sanguar(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  float R = q.x;
  float tok = R + 3.0 * sqrt(R / 16.0);
  vec2 P = p / tok;

  float env = length(P / vec2(2.15, 1.58));
  if (env >= 1.0) return vec4(0.0);
  float envFade = 1.0 - smoothstep(0.74, 1.0, env);

  SgScene sc = sg_eval(p, seed, q, r, s);

  float mistInk = max(sc.mist.x, 0.0);
  float mistA = (1.0 - exp(-8.0 * mistInk)) * 0.94 * sc.clear;
  float la = SG_TAU * (0.9 * vnoise(vec2(0.06 * sc.flow, seed * 2.7)) + hash12(vec2(seed, 3.3)));
  float sideRim = 0.5 + 0.5 * dot(P / max(sc.lr, 1e-3), vec2(cos(la), sin(la)));
  float bevelMist = sc.over * smoothstep(0.76, 1.0, sc.lr) * (0.24 + 0.44 * sideRim + 0.25 * sc.beat) * (1.0 - 0.5 * sc.torn);
  mistA = max(mistA, bevelMist * 0.65);

  float slashDark = sc.slash.a * 0.90 * sc.clear;
  float lashDark = sc.lash.x * 0.90 * sc.clear;
  float bgA = clamp(max(mistA, max(slashDark, lashDark)) * envFade, 0.0, 0.95);
  vec3 bgCol = vec3(0.010, 0.001, 0.004);

  // Real 3D cast shadow onto the token face beneath front-passing blood ribbons.
  float castSh = 0.0;
  if (sc.over > 0.01) {
    float smallFlat = mix(0.82, 1.0, sc.big);
    float thickScale = mix(1.06, 1.0, sc.big) * (0.68 + 0.32 * sc.vigor) * (0.86 + 0.24 * sc.swell);
    float expK = 1.0 + 0.13 * sc.swell - 0.11 * sc.beat;
    float waveAmp = 1.0 + 0.32 * sc.swell + 0.42 * sc.torn;
    vec2 Psh = P - vec2(0.10, 0.14);
    for (int i = 0; i < 2; i++) {
      float rad = mix(1.26, 1.54, sc.big) * expK;
      float cosP = 0.44 * smallFlat;
      float roll = sc.roll0;
      float oPh = sc.flow * 0.84 + seed * 0.11;
      float wPh = sc.flow * 1.12 + seed * 0.37;
      float bw = 0.152 * thickScale;
      float flr = 0.08 + 0.12 * sc.swell;
      float str = 1.0;
      if (i == 1) {
        rad = mix(1.19, 1.44, sc.big) * expK;
        cosP = -0.55 * smallFlat;
        roll = sc.roll1;
        oPh = -sc.flow * 0.66 + seed * 0.73 + 2.1;
        wPh = sc.flow * 0.90 + seed * 1.13;
        bw = 0.118 * thickScale;
        flr = 0.05 + 0.10 * sc.swell;
        str = 0.94;
      }
      castSh = max(castSh, sg_ribbon_shadow(Psh, rad, cosP, sqrt(1.0 - cosP * cosP), roll, oPh, wPh, 2.0, bw, flr, waveAmp, sc.torn, str));
    }
    float centerGuard = smoothstep(0.32, 0.62, sc.lr);
    castSh *= 0.66 * sc.over * centerGuard * (1.0 - 0.4 * sc.torn);
  }

  float ribA0 = sc.back.a * (0.68 + 0.30 * sc.back.core);
  float ribA1 = sc.front.a * (0.74 + 0.24 * sc.front.core);
  float ribA = clamp(max(ribA0, ribA1), 0.0, 0.97);
  float beadA = sc.beads.x * 0.95;
  float liquidA = max(ribA, beadA) * envFade;

  float thickCore = max(sc.front.core * sc.front.a, sc.back.core * sc.back.a);
  vec3 liquidCol = mix(vec3(0.068, 0.003, 0.008), vec3(0.012, 0.001, 0.003), thickCore);

  float underA = clamp(bgA + (1.0 - bgA) * castSh, 0.0, 0.95);
  vec3 underRgb = bgCol * bgA;
  float finalA = liquidA + (1.0 - liquidA) * underA;
  vec3 finalRgb = liquidCol * liquidA + (1.0 - liquidA) * underRgb;
  return vec4(finalRgb, finalA);
}
`;

export const GLSL = FIELD + LIGHT;
export const SHADE = FIELD + DARK;
