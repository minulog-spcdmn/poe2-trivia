// The Ezomyte aura in the effects' shaders (shaders.ts): its light,
// `aura_ezomyte`, added over the page, and its shade, `shade_ezomyte`, laid
// over the page under that light (lib/fx/shade.ts). Both receive the same
// pixel place (CSS px from the token's centre, +y down), shape age (s),
// seed and parameters (q: f.q[0..3], r: f.q[4..7], s: f.q[9..11]), and
// share the same 3D spirit wolf geometry and Ogham mist field so the wolf's
// dark winter body and its moonlit silver rim register to the pixel.
//
// Inspired by Ezomyr and Count Geonor (the Mad Wolf of Ogham) in Path of
// Exile 2: a 3D sculpted spirit direwolf prowling in a tilted 3D orbit round
// the wearer, its head, angular direwolf muzzle, brow, short triangular wolf
// ears, snarling jaws, swept-back Ezomyte mane and lean shoulders raymarched
// in true 3D and dissolving seamlessly into a continuous curved 3D ribbon of
// freezing Ogham mist, wind-combed silver fur-wisps and drifting frost motes.
//
// Parameters:
//   q: R (face radius, px); orbit angle (rad); gait/flow clock (rad);
//      packed(jaw 0..1, pitch 0..1).
//   r: a lunge's time in 2000ths (0 out of one) + (its turn + 10) / 20
//      (ez_lunge); packed(orbitR 0..1,
//      lift 0..1); packed(frenzy 0..1, crimson 0..1); packed(vigor 0..1,
//      torn 0..1).
//   s: Lunar Assault slash (idx * 64 + lev * 8 + age; 0 = none);
//      howlRing in 1000ths + 0.99 * come + 1001 * the wake's reach in 64ths;
//      packed(leapDir / TAU, leapFrom / TAU): the lunge's way across (the
//      side it lands on) and the orbit angle it left from.

const CORE = `
const float EZ_TAU = 6.2831853;
const vec3 EZ_DEEP = vec3(0.05, 0.13, 0.28);
const vec3 EZ_STEEL = vec3(0.36, 0.60, 0.92);
const vec3 EZ_MOON = vec3(0.92, 1.14, 1.46);
const vec3 EZ_HOT = vec3(1.45, 1.65, 1.98);
const vec3 EZ_BLOOD = vec3(1.65, 0.15, 0.20);

// Anti-unroll zero (as in abyss.glsl.ts): keeps raymarch and normal loops
// from unrolling in ANGLE/D3D so shader compile stays fast.
int ez_zero;

float ez_sq(float x) {
  return x * x;
}

float ez_wrap(float a) {
  return atan(sin(a), cos(a));
}

// Unpack two 0..1 numbers packed by ezomyte.ts.
vec2 ez_pair(float v) {
  float a = floor(v);
  return vec2(a / 1000.0, v - a);
}

float ez_smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float ez_smax(float a, float b, float k) {
  return -ez_smin(-a, -b, k);
}

float ez_ell(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}

// Fast tapered capsule between a (radius ra) and b (radius rb).
float ez_cap(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 pa = p - a;
  vec3 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h) - mix(ra, rb, h);
}

// The wolf's 3D orbit position in world space (+X right, +Y up, +Z toward eye,
// in token radii) at orbit angle th, radius rOrb, vertical lift and gait phase.
// Far side (z < 0) crests cleanly above the token's upper rim; near side
// (z > 0) sweeps low across the bottom rim so the avatar letter stays clear.
vec3 ez_orbitPos(float th, float rOrb, float lift, float gait) {
  float rx = rOrb * 1.12;
  float rz = rOrb * 0.88;
  float x = rx * cos(th);
  float z = rz * sin(th);
  float y = -0.56 * z + 0.12 + lift + 0.03 * sin(gait * 2.1);
  return vec3(x, y, z);
}

// The lunge across the token (score, win): a curve from the orbit point it
// left (angle from) over the chest to the end of the chord toward dir, the
// side it lands on: a quadratic Bezier from S over C to E. Its place at
// leap phase t is u * u * S + 2 * t * u * C + t * t * E (u = 1 - t), its
// tangent 2 * u * (C - S) + 2 * t * (E - C).
void ez_leap(float dir, float from, float rOrb, float lift, float gait, out vec3 S, out vec3 C, out vec3 E) {
  vec2 ld = vec2(cos(dir), sin(dir));
  S = ez_orbitPos(from, rOrb, lift, gait);
  E = vec3(1.52 * ld.x, 0.517 * ld.y - 0.10, 0.34);
  // Crosses the chest where a straight chord from the far side did.
  C = vec3(0.05 * ld.x, 0.017 * ld.y + 0.46, 2.14);
}

// A lunge, from its number (ezomyte.ts): lunge, how much the wolf's place is
// the leap's (lungeWeight there); u, its time 0..1 (0 out of one); turn, how
// far (rad) its heading turns round from its orbit's now (leapTurn).
void ez_lunge(float v, out float lunge, out float u, out float turn) {
  float iu = floor(v);
  u = iu / 2000.0;
  turn = (v - iu) * 20.0 - 10.0;
  lunge = step(0.5, iu) * smoothstep(0.06, 0.38, u) * (1.0 - smoothstep(0.68, 1.0, u));
}

// World 3D position, smooth upright tangent basis (fwd, up, right) and scale;
// leapP, leapT: ez_leap's place and tangent now.
void ez_wolfPose(vec4 q, vec4 r, float big, vec3 leapP, vec3 leapT, out vec3 pos, out mat3 basis, out float wScale) {
  float th = q.y;
  float gait = q.z;
  float lunge, u, turn;
  ez_lunge(r.x, lunge, u, turn);
  float leap = u * u * (3.0 - 2.0 * u);
  vec2 rl = ez_pair(r.y);
  float rOrb = mix(1.08, 1.88, rl.x);
  float lift = mix(-0.45, 0.95, rl.y);
  vec3 orbP = ez_orbitPos(th, rOrb, lift, gait);
  float rx = rOrb * 1.12;
  float rz = rOrb * 0.88;
  // The wolf heads along the orbit's tangent, flattened in depth and height
  // the same way all round the loop, so it turns the same way (with its path)
  // on both sides: toward the viewer on the right, away up the left flank.
  vec2 oT = vec2(-rx * sin(th), rz * cos(th));
  vec3 oF = normalize(vec3(oT.x, -0.56 * 0.68 * oT.y, 0.62 * oT.y));

  // Lunge across the token (ez_leap): sweeps boldly across the chest in a
  // curved arc, from where it left its orbit. Its heading comes in a little
  // ahead of its place, so the wolf turns into the leap before it goes, and
  // turns round (yaw) as a wolf turns, never through pointing up: by turn
  // (leapTurn in ezomyte.ts) from its orbit's, its slope the leap's, never
  // steeper than the orbit's own (about 31 degrees).
  float arc = sin(PI * leap);
  float hw = smoothstep(0.0, 0.26, u) * (1.0 - smoothstep(0.68, 1.0, u));
  float lfy = normalize(vec3(leapT.x, 0.45 * leapT.y, 0.2 * leapT.z)).y;
  float sy = clamp(mix(oF.y, lfy, hw), -0.573, 0.573);
  vec2 h = normalize(oF.xz);
  h = vec2(h.x * cos(turn) - h.y * sin(turn), h.x * sin(turn) + h.y * cos(turn));

  pos = mix(orbP, leapP, lunge);
  vec3 fwd = vec3(h.x * sqrt(1.0 - sy * sy), sy, h.y * sqrt(1.0 - sy * sy));

  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
  vec3 up = normalize(cross(fwd, right));
  basis = mat3(fwd, up, right);

  float persp = 1.0 + 0.11 * clamp(pos.z / 1.5, -1.0, 1.0);
  wScale = mix(0.95, 1.00, big) * persp * (1.0 + 0.13 * lunge * arc);
}

// Sculpted 3D Direwolf of Ezomyr SDF in local space:
// +x forward toward nose tip (~+0.74), +y up toward ear tips (~+0.36),
// +-z symmetric left/right. Compact, branch-free predator anatomy.
float ez_wolfMap(vec3 p, float jaw, float pitch, float gait, float lunge) {
  float curve = 0.10 * (1.0 - 0.65 * lunge);
  p.z += curve * p.x * p.x * smoothstep(-0.14, -0.71, p.x);

  // Head frame pivoted at the atlas joint (-0.16, 0.11, 0.0).
  vec3 hp = p - vec3(-0.16, 0.11, 0.0);
  hp.xy = rot2(hp.xy, -pitch);
  vec3 hq = vec3(hp.x, hp.y, abs(hp.z));

  // Predatory cranium + heavy angled brow ridges + swept cheek ruff.
  float head = ez_ell(hp - vec3(0.02, 0.04, 0.0), vec3(0.28, 0.18, 0.19));
  head = ez_smin(head, ez_cap(hq, vec3(0.24, 0.12, 0.046), vec3(0.02, 0.15, 0.17), 0.054, 0.042), 0.038);
  head = ez_smin(head, ez_cap(hq, vec3(0.06, -0.02, 0.135), vec3(-0.26, -0.07, 0.25), 0.088, 0.030), 0.045);

  // Strong, tapered direwolf muzzle with distinct forehead stop & sharp nose tip.
  head = ez_smin(head, ez_cap(hp, vec3(0.18, 0.038, 0.0), vec3(0.72, -0.010, 0.0), 0.132, 0.048), 0.035);

  // Articulated lower jaw pivoting downward (subtle snarl at rest, wide howl/bite on moments).
  vec3 jp = hp - vec3(0.14, -0.040, 0.0);
  jp.xy = rot2(jp.xy, jaw * 0.62);
  head = ez_smin(head, ez_cap(jp, vec3(0.0, -0.014, 0.0), vec3(0.50, -0.014, 0.0), 0.076, 0.030), 0.034);

  // Carved deep almond eye sockets tucked beneath the brow ridges.
  head = ez_smax(head, -ez_ell(hq - vec3(0.23, 0.075, 0.136), vec3(0.088, 0.042, 0.064)), 0.018);

  // Short, broad-based, razor-pointed triangular wolf ears (swept slightly back).
  float earPin = 0.12 * lunge + 0.06 * jaw;
  vec3 earTip = vec3(-0.21 - earPin, 0.36 - 0.05 * earPin, 0.148);
  float ear = ez_cap(hq, vec3(0.00, 0.14, 0.108), earTip, 0.082, 0.009);
  ear = ez_smax(ear, -ez_cap(hq, vec3(0.05, 0.16, 0.112), earTip + vec3(0.055, -0.025, -0.01), 0.052, 0.006), 0.014);
  head = ez_smin(head, ear, 0.036);

  // Lean arched neck & dramatic swept-back Ezomyte mane hackles (Crest of Ezomyr).
  float bob = 0.028 * sin(gait * 2.2);
  vec3 pq = vec3(p.x, p.y, abs(p.z));
  float body = ez_cap(p, vec3(-0.14, 0.06, 0.0), vec3(-0.56, -0.05 + bob, 0.0), 0.17, 0.20);
  body = ez_smin(body, ez_cap(p, vec3(-0.12, 0.18, 0.0), vec3(-0.78, 0.11 + bob, 0.0), 0.108, 0.022), 0.055);
  body = ez_smin(body, ez_cap(pq, vec3(-0.18, 0.00, 0.135), vec3(-0.76, -0.04 + bob, 0.22), 0.098, 0.020), 0.055);
  body = ez_smin(body, ez_cap(p, vec3(-0.43, -0.07 + bob, 0.0), vec3(-0.87, -0.04 - bob * 0.3, 0.0), 0.185, 0.065), 0.065);

  float d = ez_smin(head, body, 0.055);

  // Wind-swept fur lock relief along the mane and shoulders.
  float furMask = smoothstep(0.10, -0.26, p.x);
  float furWave = sin(p.y * 24.0 + p.z * 18.0 - p.x * 8.0 - gait * 2.4) * sin(p.y * 13.0 - p.z * 22.0 + 1.4);
  d -= 0.018 * furWave * furMask;

  // Sharp upper canines when jaws open.
  float fang = ez_cap(hq, vec3(0.56, -0.024, 0.044), vec3(0.575, -0.105, 0.040), 0.013, 0.003) + (1.0 - smoothstep(0.16, 0.26, jaw)) * 0.5;
  return min(d, fang);
}

// Raymarch the 3D wolf at pixel world-xy w (in tok radii, +y up).
void ez_wolfTrace(vec2 w, vec3 pos, mat3 basis, float wScale, float jaw, float pitch, float gait, float lunge, float px, out float cover, out vec3 lpHit, out float zW, out float minD) {
  cover = 0.0;
  lpHit = vec3(0.0);
  zW = -1e3;
  minD = 1e3;

  vec3 bcW = pos + basis * (vec3(-0.22, 0.02, 0.0) * wScale);
  float boundR = 1.08 * wScale;
  vec2 dxy = w - bcW.xy;
  float r2 = dot(dxy, dxy);
  if (r2 >= boundR * boundR) return;

  mat3 invB = transpose(basis);
  float span = sqrt(boundR * boundR - r2);
  vec3 roW = vec3(w, 4.0);
  vec3 rdW = vec3(0.0, 0.0, -1.0);
  vec3 ro = invB * ((roW - pos) / wScale);
  vec3 rd = invB * rdW / wScale;
  float t = 4.0 - bcW.z - span;
  float tEnd = 4.0 - bcW.z + span;

  bool hit = false;
  vec3 nearP = ro + rd * t;
  float eps = 0.42 * px / wScale;
  for (int i = ez_zero; i < 24; i++) {
    vec3 lp = ro + rd * t;
    float d = ez_wolfMap(lp, jaw, pitch, gait, lunge);
    if (d < minD) {
      minD = d;
      nearP = lp;
    }
    if (d < eps) {
      hit = true;
      lpHit = lp;
      break;
    }
    t += d * 0.96 * wScale;
    if (t > tEnd) break;
  }

  float edgePx = 1.35 * px / wScale;
  cover = hit ? 1.0 : 1.0 - smoothstep(0.0, edgePx, minD);
  if (!hit) lpHit = nearP;
  vec3 hitW = pos + basis * (lpHit * wScale);
  zW = hitW.z;
}

float ez_occ(float clear, float zW) {
  return mix(clear, 1.0, smoothstep(-0.18, 0.16, zW));
}

// Continuous curved 3D Ogham mist ribbon trailing seamlessly along the wolf's
// tilted elliptical orbit (zero loops, zero crisscrossing straight segments!).
// Returns vec3(darkDensity, litWisp, frostMote).
vec3 ez_mistWake(vec2 w, float th, float rOrb, float lift, float gait, float lunge, float reach, float frenzy, float torn, float seed, float clear, float big) {
  float rx = rOrb * 1.12;
  float rz = rOrb * 0.88;
  float ry = 0.56 * rz;
  float yc = 0.12 + lift;

  vec2 ep = vec2(w.x / rx, -(w.y - yc) / ry);
  float rho = length(ep);
  float phi = atan(ep.y, ep.x);
  vec2 grad = vec2(ep.x / rx, ep.y / ry) / max(rho, 1e-3);
  float dRib = (rho - 1.0) / max(length(grad), 1e-3);

  float lag = mod(th - phi, EZ_TAU);
  float span = 4.0 + 1.3 * frenzy;
  float u = lag / span;
  // Only as far back as the wolf has run on its orbit (reach: none just
  // after it lands, all of it once it has run on round).
  float reachTo = reach * 4.5 + 3.0 * smoothstep(0.85, 1.0, reach);
  float onArc = smoothstep(0.06, 0.34, lag) * (1.0 - smoothstep(0.55, 1.0, u)) * (1.0 - smoothstep(reachTo - 0.5, reachTo, lag));

  float wid = mix(0.36, 0.14, clamp(u, 0.0, 1.0)) * (1.0 + 0.25 * frenzy);
  float wave = 0.08 * sin(phi * 3.0 - gait * 0.55 + seed * 5.0) + 0.04 * sin(phi * 7.0 + gait * 0.9);
  float dW = dRib - wave;
  float env = exp(-ez_sq(dW / wid)) * onArc;

  float flow = lag * 2.2 + gait * 0.55;
  float warp = vnoise(vec2(flow * 0.75 + seed * 7.0, dW * 3.2 + seed * 3.0)) - 0.5;
  float n1 = vnoise(vec2(flow + warp * 1.4 + seed * 11.0, dW * 5.5 + warp * 1.8));
  float n2 = vnoise(vec2(flow * 1.8 - warp * 1.1 + seed * 3.7, dW * 12.5 + warp * 2.4));
  float billow = smoothstep(0.18 + 0.30 * torn, 0.78, 0.62 * n1 + 0.38 * n2);
  float streak = smoothstep(0.42, 0.88, n2) * smoothstep(0.24, 0.76, n1);

  float zOrb = rz * sin(phi);
  float occ = ez_occ(clear, zOrb);
  float midKeep = mix(0.18 + 0.82 * smoothstep(0.38, 0.92, length(w)), 1.0, clear);
  float k = env * occ * midKeep * (1.0 - 0.75 * lunge);

  float dens = k * billow * 1.05;
  float wisp = k * (0.28 * billow + 1.25 * streak) * (0.64 + 0.36 * smoothstep(-0.9, 0.9, zOrb));

  float mote = 0.0;
  if (big > 0.12 && env > 0.04) {
    vec2 mg = vec2((phi / EZ_TAU + 0.5) * 28.0, dW * 8.0 - gait * 0.25);
    vec2 mc = floor(mg);
    float mh = hash12(vec2(mod(mc.x, 28.0), mc.y + seed * 13.0));
    vec2 mf = fract(mg) - 0.5 - 0.32 * (vec2(hash12(mc + 3.1), hash12(mc + 7.7)) - 0.5);
    float tw = 0.3 + 0.7 * ez_sq(0.5 + 0.5 * sin(gait * (2.4 + 3.0 * mh) + mh * 40.0));
    mote = step(0.74, mh) * exp(-dot(mf, mf) / 0.016) * env * occ * midKeep * tw * big;
  }

  return vec3(min(dens, 1.4), min(wisp, 1.65), min(mote, 1.4));
}
`;

const LIGHT = `
// Tetrahedron normal + curvature AO in ONE 4-tap loop (only 1 call site of
// ez_wolfMap outside raymarching, keeping ANGLE compile fast!).
void ez_normalAo(vec3 p, float jaw, float pitch, float gait, float lunge, out vec3 n, out float ao) {
  n = vec3(0.0);
  float dSum = 0.0;
  const float H = 0.016;
  for (int i = ez_zero; i < 4; i++) {
    vec3 e = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
    float di = ez_wolfMap(p + e * H, jaw, pitch, gait, lunge);
    n += e * di;
    dSum += di;
  }
  n = normalize(n);
  ao = clamp(0.62 + dSum * 20.0, 0.18, 1.0);
}

// Count Geonor's Lunar Assault: a razor-sharp crescent of cold silver moonlight
// swept along the wolf's lunge path, dissolving into silky curved lunar
// ribbons. High streaks (lev >= 2) ignite a Blood Moon crimson inner rim.
vec3 ez_lunarSlash(vec2 p, float tok, float slashVal, float seed) {
  if (slashVal <= 0.001) return vec3(0.0);
  float si = floor(slashVal / 64.0);
  float rem = slashVal - si * 64.0;
  float lev = floor(rem / 8.0);
  float age = rem - lev * 8.0;
  if (age <= 0.0 || age > 1.35) return vec3(0.0);

  vec2 P = vec2(p.x, -p.y) / tok;
  float rr = length(P);
  float ang = atan(P.y, P.x);
  float th0 = (mod(si, 32.0) / 31.0) * EZ_TAU;
  float way = si >= 32.0 ? -1.0 : 1.0;
  float sweep = 1.42 + 0.24 * min(lev, 2.0);
  float al0 = (way * ez_wrap(ang - th0) + sweep) / (2.0 * sweep);
  float al = clamp(al0, 0.0, 1.0);
  float onArc = step(0.0, al0) * step(al0, 1.0);
  float tp = pow(max(sin(PI * al), 1e-4), 0.68);

  float at = age / (1.0 + 0.14 * lev);
  float ro = (1.14 + (0.76 + 0.14 * lev) * tp) * (1.0 + 0.12 * smoothstep(0.05, 0.65, at));
  float wd = (0.46 + 0.10 * min(lev, 2.0)) * tp;
  float x = (ro - rr) / max(wd, 1e-3);

  float head = 1.0 - ez_sq(1.0 - clamp(age / 0.12, 0.0, 1.0));
  float lead = (1.0 - smoothstep(head - 0.05, head, al) * step(head, 0.999)) * onArc;
  float tip = step(age, 0.14) * exp(-max(head - al, 0.0) * 2.0 * sweep / 0.28);

  float dEdge = (ro - rr) * tok;
  float edgeLine = (exp(-dEdge * dEdge / 1.7) + 0.35 * exp(-abs(dEdge) / 4.0)) * tp;

  float ribs = vnoise(vec2(al * sweep * 7.5 - 1.2 * at + seed * 11.0 + si * 3.0, x * 13.5 - 2.6 * at + 0.5 * sin(al * 12.0)));
  float kept = smoothstep(-0.22, 0.28, ribs + 0.22 * (1.0 - x) - 1.05 * smoothstep(0.22, 0.78, at));
  float body = pow(max(1.0 - clamp(x, 0.0, 1.0), 1e-4), 0.72) * step(0.0, x) * (1.0 - smoothstep(0.88, 1.0, x)) * (0.35 + 0.95 * ribs * ribs);

  float hot = exp(-at / 0.10);
  float cool = exp(-at / 0.28);
  vec3 c = mix(mix(EZ_STEEL * 1.15, EZ_MOON, cool), EZ_HOT, hot);
  float bloodRim = smoothstep(1.5, 2.5, lev) * smoothstep(0.45, 0.92, x) * exp(-at / 0.42);
  c = mix(c, EZ_BLOOD * 1.35, bloodRim * 0.72);

  float lit = (2.15 * hot + 1.45 * cool + 0.35) * body + (2.8 * exp(-at / 0.11) + 0.48 * cool) * edgeLine;
  float ha = th0 - way * sweep;
  vec2 hd = P - 1.18 * vec2(cos(ha), sin(ha));
  float hr = length(hd);
  float star = ez_sq(1.0 - min(age / 0.16, 1.0)) * (1.8 * exp(-hr / 0.07) + 0.32 * exp(-hr / 0.28));

  float clear = smoothstep(0.75, 1.05, rr);
  float overKeep = mix(0.42, 1.0, clear);
  return (c * lit * kept * lead * (1.0 + 1.35 * tip) + EZ_HOT * star) * overKeep * smoothstep(1.35, 0.95, age);
}

vec3 aura_ezomyte(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  ez_zero = int(min(time, 0.0));
  float R = max(q.x, 4.0);
  float tok = R + 3.0 * sqrt(R / 16.0);
  float big = smoothstep(16.0, 36.0, R);
  float px = 1.0 / tok;

  float th = q.y;
  float gait = q.z;
  vec2 jp = ez_pair(q.w);
  float jaw = jp.x;
  float pitch = mix(-0.28, 0.88, jp.y);
  float lunge, lu, lTurn;
  ez_lunge(r.x, lunge, lu, lTurn);
  vec2 rl = ez_pair(r.y);
  float rOrb = mix(1.08, 1.88, rl.x);
  float lift = mix(-0.45, 0.95, rl.y);
  vec2 fc = ez_pair(r.z);
  float frenzy = fc.x;
  float crimson = fc.y;
  vec2 vt = ez_pair(r.w);
  float vigor = mix(0.45, 1.0, vt.x);
  float torn = vt.y;
  float reachN = floor(s.y / 1001.0);
  vec2 hc = ez_pair(s.y - 1001.0 * reachN);
  hc.y = min(1.0, hc.y / 0.99);
  float reach = reachN / 63.0;
  float howlRing = hc.x;
  float come = hc.y;
  vec2 lf = ez_pair(s.z);
  vec3 lS, lC, lE;
  ez_leap(lf.x * EZ_TAU, lf.y * EZ_TAU, rOrb, lift, gait, lS, lC, lE);
  float lt = lu * lu * (3.0 - 2.0 * lu);
  vec3 leapP = (1.0 - lt) * (1.0 - lt) * lS + 2.0 * lt * (1.0 - lt) * lC + lt * lt * lE;
  vec3 leapT = 2.0 * (1.0 - lt) * (lC - lS) + 2.0 * lt * (lE - lC);

  vec2 w = vec2(p.x, -p.y) / tok;
  float rr = length(w);
  float clear = smoothstep(1.0 - 0.75 * px, 1.0 + 0.75 * px, rr);
  vec3 col = vec3(0.0);

  // 1. Cold Ogham moonlight seeping from behind the token.
  {
    vec2 we = vec2(w.x * 0.82, w.y * 1.24);
    float beyond = max(length(we) - 0.88, 0.0);
    float breath = 0.86 + 0.14 * sin(time * 0.65 + seed * 6.0);
    float ang = atan(w.y, w.x) / EZ_TAU + 0.5;
    float rays = 0.50 + 0.72 * pnoise(vec2(ang * 11.0 + time * 0.05 + seed * 7.0, rr * 1.6 - time * 0.12), 11.0);
    float nearG = exp(-beyond / 0.17);
    float wideG = exp(-beyond / 0.34);
    vec3 moonCol = mix(EZ_DEEP * 1.45, EZ_STEEL * 1.12, nearG * 0.74 + 0.25 * frenzy);
    moonCol = mix(moonCol, EZ_BLOOD * 0.62, crimson * 0.40 * nearG);
    col += moonCol * (nearG * 0.50 + wideG * 0.065) * rays * breath * (0.90 + 0.45 * frenzy) * vigor * clear;

    float topRim = exp(-ez_sq((rr - 1.0) / (0.04 + 0.8 * px))) * smoothstep(-0.25, 0.85, w.y);
    col += EZ_MOON * topRim * (0.26 + 0.28 * frenzy) * vigor * clear;
  }

  // 2. Continuous curved 3D Ogham mist wake + bounded frost motes trailing behind the wolf.
  vec3 wake = ez_mistWake(w, th, rOrb, lift, gait, lunge, reach, frenzy, torn, seed, clear, big);
  {
    float mistDark = clamp(wake.x * 0.60 * vigor, 0.0, 0.76);
    col *= 1.0 - mistDark * clear;
    vec3 mistCol = mix(EZ_STEEL * 0.92, EZ_MOON * 1.15, clamp(wake.y * 0.65, 0.0, 1.0));
    mistCol = mix(mistCol, EZ_BLOOD * 0.85, crimson * 0.44);
    float wispK = wake.y * (0.78 + 0.48 * frenzy) * vigor * (1.0 - 0.45 * torn);
    col += mistCol * wispK * mix(0.65, 1.0, clear);
    col += EZ_HOT * wake.z * (1.05 + 0.55 * frenzy) * vigor;
  }

  // 3. The 3D Raymarched Spirit Direwolf!
  vec3 wolfPos;
  mat3 basis;
  float wScale;
  ez_wolfPose(q, r, big, leapP, leapT, wolfPos, basis, wScale);

  float cover, zW, minD;
  vec3 lp;
  ez_wolfTrace(w, wolfPos, basis, wScale, jaw, pitch, gait, lunge, px, cover, lp, zW, minD);

  float dissolveNoise = vnoise(lp.xy * 5.0 + vec2(gait * 0.9, lp.z * 4.0 + seed * 7.0));
  float tailFade = smoothstep(-0.87, -0.41, lp.x + 0.17 * (dissolveNoise - 0.5) - 0.25 * torn);
  float wolfVis = cover * tailFade * ez_occ(clear, zW);
  float faceKeep = mix(0.66 + 0.34 * smoothstep(0.28, 0.84, rr), 1.0, clear);

  if (wolfVis > 0.002) {
    vec3 n;
    float ao;
    ez_normalAo(lp, jaw, pitch, gait, lunge, n, ao);

    float furZone = smoothstep(0.12, -0.26, lp.x) * big;
    float fn = vnoise(vec2(lp.x * 9.0 + gait * 0.7, lp.y * 24.0 + lp.z * 19.0 + seed * 5.0)) - 0.5;
    n = normalize(n + vec3(0.0, fn * 0.26 * furZone, fn * 0.16 * furZone));
    vec3 nw = normalize(basis * n);

    vec3 hp = lp - vec3(-0.16, 0.11, 0.0);
    hp.xy = rot2(hp.xy, -pitch);
    vec3 hq = vec3(hp.x, hp.y, abs(hp.z));
    float isNose = smoothstep(0.66, 0.72, hp.x);
    float isFang = step(0.16, jaw) * smoothstep(0.046, 0.018, length(hq - vec3(0.568, -0.065, 0.042)));

    vec3 Lmoon = normalize(vec3(0.22, 0.84, 0.50));
    vec3 Ltok = normalize(-wolfPos + vec3(0.0, 0.22, 0.28));
    float diff = pow(max(dot(nw, Lmoon), 1e-4), 1.30);
    float spec = pow(max(dot(nw, normalize(Lmoon + vec3(0.0, 0.0, 1.0))), 1e-4), mix(15.0, 28.0, isNose));
    float fresnel = pow(max(1.0 - max(nw.z, 0.0), 1e-4), 2.15);
    float tokRim = fresnel * (0.52 + 0.48 * max(dot(nw, Ltok), 0.0));

    vec3 furBase = mix(EZ_DEEP * 0.74, EZ_STEEL * 1.08, 0.30 + 0.70 * diff) * mix(1.0, 0.25, isNose);
    vec3 wCol = furBase * (0.28 + 0.72 * diff) * ao
              + EZ_MOON * spec * (0.52 + 0.45 * frenzy) * ao
              + mix(EZ_STEEL, EZ_MOON, 0.78) * tokRim * (1.20 + 0.55 * frenzy) * mix(1.38, 1.0, big);

    float maneGlow = smoothstep(-0.02, 0.32, lp.y) * smoothstep(0.32, -0.39, lp.x) * (0.35 + 0.65 * fresnel);
    wCol += EZ_MOON * maneGlow * (0.46 + 0.35 * frenzy);
    wCol = mix(wCol, EZ_HOT * (1.55 + 0.45 * frenzy), isFang);
    wCol += EZ_BLOOD * fresnel * crimson * 0.68;

    float depthLit = 0.82 + 0.18 * smoothstep(-1.1, 0.9, zW);
    float dissolveRim = smoothstep(0.0, 0.45, tailFade) * (1.0 - smoothstep(0.45, 0.92, tailFade));
    wCol += EZ_STEEL * dissolveRim * 0.62 * (0.85 + 0.5 * frenzy);

    col = col * (1.0 - 0.90 * wolfVis * faceKeep) + wCol * wolfVis * depthLit * vigor * faceKeep;
  } else if (minD < 0.16) {
    float halo = exp(-minD / 0.045) * smoothstep(-0.81, -0.29, lp.x) * ez_occ(clear, zW);
    col += EZ_STEEL * halo * (0.18 + 0.22 * frenzy) * vigor * faceKeep;
  }

  // 4. Piercing slanted predator wolf eyes strictly inside the wolf's head.
  if (wolfVis > 0.05) {
    for (int k = ez_zero; k < 2; k++) {
      float side = k == 0 ? -1.0 : 1.0;
      float cheekVis = smoothstep(-0.12, 0.22, basis[2].z * side);
      vec3 eLocal = vec3(0.235, 0.078, side * 0.150);
      eLocal.xy = rot2(eLocal.xy, pitch) + vec3(-0.16, 0.11, 0.0).xy;
      vec3 eWorld = wolfPos + basis * (eLocal * wScale);
      float eyeFront = 1.0 - smoothstep(eWorld.z + 0.05 * wScale, eWorld.z + 0.14 * wScale, zW);
      float eyeSeen = cheekVis * eyeFront * wolfVis * (1.0 - 0.5 * torn);
      vec2 de = (w - eWorld.xy) / wScale;
      vec2 fwd2 = normalize(basis[0].xy + vec2(1e-4, 0.0));
      vec2 up2 = vec2(-fwd2.y, fwd2.x);
      vec2 ea = vec2(dot(de, fwd2), dot(de, up2));
      ea = rot2(ea, -0.32 * side);
      float er = length(vec2(ea.x / 0.046, ea.y / 0.017));
      float core = exp(-er * er * 1.75);
      float glint = exp(-dot(de, de) / max(0.0026, ez_sq(0.85 * px / wScale)));
      vec3 eyeCol = mix(EZ_HOT, mix(vec3(1.65, 0.90, 0.42), EZ_BLOOD * 1.55, 0.72), crimson * 0.85);
      col += (eyeCol * core * 1.95 + mix(EZ_MOON, EZ_BLOOD, crimson * 0.7) * glint * 0.72) * eyeSeen * (1.0 + 0.65 * frenzy) * vigor;
    }
  }

  // 5. Moonlit howl wave (arrive, win): wind-torn lunar frost pulse radiating
  // forward from the wolf's lifted muzzle (organic, never a plain geometric circle).
  if (howlRing > 0.002 && howlRing < 0.995) {
    vec3 mLocal = vec3(0.72, 0.02, 0.0);
    mLocal.xy = rot2(mLocal.xy, pitch) + vec3(-0.16, 0.11, 0.0).xy;
    vec3 mWorld = wolfPos + basis * (mLocal * wScale);
    vec2 dm = w - mWorld.xy;
    float dM = length(dm);
    float ha = atan(dm.y, dm.x);
    float wispN = 0.45 + 0.75 * vnoise(vec2(ha * 4.5 + seed * 7.0, dM * 5.0 - howlRing * 4.0));
    float rad = 0.14 + 1.45 * howlRing;
    float rw = 0.045 + 0.09 * howlRing;
    float wave = exp(-ez_sq((dM - rad) / rw)) * wispN * (1.0 - howlRing) * smoothstep(0.0, 0.12, howlRing);
    // Soft inner second echo ripple trailing behind the leading wave.
    float echo = exp(-ez_sq((dM - rad * 0.65) / (rw * 0.85))) * wispN * 0.48 * (1.0 - howlRing) * smoothstep(0.08, 0.25, howlRing);
    vec3 hCol = mix(mix(EZ_STEEL, EZ_MOON, 1.0 - howlRing), EZ_BLOOD, crimson * 0.25);
    col += hCol * (wave + echo) * 0.85 * mix(0.45, 1.0, clear);
  }

  // 6. Lunar Assault crescent slash (score, streak, win).
  col += ez_lunarSlash(p, tok, s.x, seed);

  // Torn (miss/hurt): drain light toward cold ash-slate.
  if (torn > 0.005) {
    float l = dot(col, vec3(0.3, 0.5, 0.2));
    col = mix(col, vec3(l) * vec3(0.72, 0.80, 0.92), 0.65 * torn) * (1.0 - 0.35 * torn);
  }
  return col * come;
}
`;

const DARK = `
vec4 shade_ezomyte(vec2 p, float time, float seed, vec4 q, vec4 r, vec3 s) {
  ez_zero = int(min(time, 0.0));
  float R = max(q.x, 4.0);
  float tok = R + 3.0 * sqrt(R / 16.0);
  float big = smoothstep(16.0, 36.0, R);
  float px = 1.0 / tok;

  vec2 w = vec2(p.x, -p.y) / tok;
  float env = length(w / vec2(2.45, 1.85));
  if (env >= 1.0) return vec4(0.0);

  float th = q.y;
  float gait = q.z;
  vec2 jp = ez_pair(q.w);
  float jaw = jp.x;
  float pitch = mix(-0.28, 0.88, jp.y);
  float lunge, lu, lTurn;
  ez_lunge(r.x, lunge, lu, lTurn);
  vec2 rl = ez_pair(r.y);
  float rOrb = mix(1.08, 1.88, rl.x);
  float lift = mix(-0.45, 0.95, rl.y);
  vec2 fc = ez_pair(r.z);
  float frenzy = fc.x;
  float crimson = fc.y;
  vec2 vt = ez_pair(r.w);
  float vigor = mix(0.45, 1.0, vt.x);
  float torn = vt.y;
  float reachN = floor(s.y / 1001.0);
  float come = min(1.0, ez_pair(s.y - 1001.0 * reachN).y / 0.99);
  float reach = reachN / 63.0;
  vec2 lf = ez_pair(s.z);
  vec3 lS, lC, lE;
  ez_leap(lf.x * EZ_TAU, lf.y * EZ_TAU, rOrb, lift, gait, lS, lC, lE);
  float lt = lu * lu * (3.0 - 2.0 * lu);
  vec3 leapP = (1.0 - lt) * (1.0 - lt) * lS + 2.0 * lt * (1.0 - lt) * lC + lt * lt * lE;
  vec3 leapT = 2.0 * (1.0 - lt) * (lC - lS) + 2.0 * lt * (lE - lC);

  float rr = length(w);
  float clear = smoothstep(1.0 - 0.75 * px, 1.0 + 0.75 * px, rr);
  float over = 1.0 - clear;

  // 1. Dark Ogham winter mist wake (continuous curved fog behind the wolf).
  vec3 wake = ez_mistWake(w, th, rOrb, lift, gait, lunge, reach, frenzy, torn, seed, clear, big);
  float mistA = clamp(wake.x * 0.72 * vigor * (1.0 - 0.45 * torn), 0.0, 0.82);
  float centerClear = mix(0.20 + 0.80 * smoothstep(0.36, 0.90, rr), 1.0, clear);
  mistA *= centerClear;

  // 2. The 3D wolf's solid dark volumetric core (exact pixel match with aura_ezomyte).
  vec3 wolfPos;
  mat3 basis;
  float wScale;
  ez_wolfPose(q, r, big, leapP, leapT, wolfPos, basis, wScale);

  float cover, zW, minD;
  vec3 lp;
  ez_wolfTrace(w, wolfPos, basis, wScale, jaw, pitch, gait, lunge, px, cover, lp, zW, minD);

  float dissolveNoise = vnoise(lp.xy * 5.0 + vec2(gait * 0.9, lp.z * 4.0 + seed * 7.0));
  float tailFade = smoothstep(-0.87, -0.41, lp.x + 0.17 * (dissolveNoise - 0.5) - 0.25 * torn);
  float wolfOcc = ez_occ(clear, zW);
  float wolfA = cover * tailFade * wolfOcc * (0.94 * vigor) * mix(0.55 + 0.45 * smoothstep(0.28, 0.85, rr), 1.0, clear);

  // Soft cast shadow onto the token face when the wolf sweeps across the front rim.
  float castShad = 0.0;
  if (over > 0.01 && wolfPos.z > -0.1) {
    vec2 shOff = (w - wolfPos.xy + vec2(-0.08, 0.12)) / (wScale * 0.85);
    float sRad = length(shOff * vec2(0.85, 1.25));
    castShad = 0.44 * exp(-sRad * sRad * 1.45) * smoothstep(-0.1, 0.45, wolfPos.z) * over * centerClear * vigor;
  }

  float a = max(max(wolfA, mistA), castShad);
  a *= (1.0 - smoothstep(0.78, 1.0, env)) * come;
  vec3 bodyCol = mix(vec3(0.014, 0.024, 0.044), vec3(0.06, 0.012, 0.018), crimson * 0.55);
  return vec4(bodyCol * a, a);
}
`;

export const GLSL = CORE + LIGHT;
export const SHADE = CORE + DARK;
