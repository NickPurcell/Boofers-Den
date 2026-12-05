// Human base: the skin. One material for the body (and anything grown from it, such as tendrils), our own:
// - colour with broad mottling and fine pores, lips tinted from where the lip morph moves;
// - light and shade from the surface itself: creases and hollows darken (fine and broad cavity, recomputed after every
//   morph in base.js), proud forms catch a little light;
// - light that goes into skin comes out a little way off and redder: the diffuse term wraps past the shadow line;
// - brows painted on, placed in the base mesh's own coordinates so they ride every morph;
// - an optional plain undersuit from the waist to mid-thigh (or, for a baby, a nappy; with trim, a little uniform).
//   suitCover: { torso, arms, legs, nappy }: the nappy alone covers the hips, round the legs high; suitTrim: '#hex' (or
//   null) paints a belt, a collar and a row of buttons in that colour (our own: no insignia).
// Set the look with material.userData.set({ tone, lips, brow, browAmount, suit, suitOn, cavity }).
import * as THREE from 'three';

export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4), h = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const vn = (u, v, p, s) => { const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, w = (a) => ((a % p) + p) % p, a = h(w(i), w(j), s), b = h(w(i + 1), w(j), s), c = h(w(i), w(j + 1), s), d = h(w(i + 1), w(j + 1), s), su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv); return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv; };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, o = (x + y * size) * 4;
    data[o] = 255 * vn(u * 64, v * 64, 64, 1);                                         // pores
    data[o + 1] = 255 * (0.6 * vn(u * 8, v * 8, 8, 2) + 0.4 * vn(u * 16, v * 16, 16, 3));   // mottling
    data[o + 2] = 255 * vn(u * 128, v * 128, 128, 4);                                  // finest grain
    data[o + 3] = 255 * vn(u * 256, v * 8, 256, 5);                                    // streaks, for hairs
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
let shared = null;

// The face's front, seen from straight ahead in the base pose: over the marks' box, the depth (z, decimetres) of the
// nearest surface at each point. Marks are laid on from the front, so without this they would also land on skin that is
// folded away behind the front surface (the upper lid's skin tucked under the brow's crease, the inside of the lips);
// a lid that closes, or lips that part, would then bring that paint into view as ragged edges. Once per base.
export function markDepth(B, box, W = 256, H = 320) {
  const key = box.join(',');
  if (B._markDepth && B._markDepth.key === key) return B._markDepth;
  const [x0, y0, bw, bh] = box, R = B.rest, Q = B.quads, D = new Float32Array(W * H).fill(-Infinity);
  const tri = (a, b, c) => {
    const P = [a, b, c].map((i) => [((R[i * 3] - x0) / bw) * W, ((R[i * 3 + 1] - y0) / bh) * H, R[i * 3 + 2]]);
    const lx = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), hx = Math.min(W - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
    const ly = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), hy = Math.min(H - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
    if (lx > hx || ly > hy) return;
    const det = (P[1][1] - P[2][1]) * (P[0][0] - P[2][0]) + (P[2][0] - P[1][0]) * (P[0][1] - P[2][1]); if (Math.abs(det) < 1e-9) return;
    for (let y = ly; y <= hy; y++) for (let x = lx; x <= hx; x++) {
      const px = x + 0.5, py = y + 0.5, l0 = ((P[1][1] - P[2][1]) * (px - P[2][0]) + (P[2][0] - P[1][0]) * (py - P[2][1])) / det, l1 = ((P[2][1] - P[0][1]) * (px - P[2][0]) + (P[0][0] - P[2][0]) * (py - P[2][1])) / det, l2 = 1 - l0 - l1;
      if (l0 < -0.02 || l1 < -0.02 || l2 < -0.02) continue;
      const z = l0 * P[0][2] + l1 * P[1][2] + l2 * P[2][2], k = y * W + x; if (z > D[k]) D[k] = z;
    }
  };
  for (let f = 0; f < Q.length; f += 4) { tri(Q[f], Q[f + 1], Q[f + 2]); tri(Q[f], Q[f + 2], Q[f + 3]); }
  // where nothing was found, nothing is hidden
  for (let k = 0; k < D.length; k++) if (D[k] === -Infinity) D[k] = -1e3;
  return (B._markDepth = { key, W, H, data: D, at: (u, v) => D[Math.min(H - 1, Math.max(0, Math.floor(v * H))) * W + Math.min(W - 1, Math.max(0, Math.floor(u * W)))] });
}
// The lids' edges as the face shows them from the front: round each eye, the line where the skin ends and the eye
// opening begins (seen from ahead, the opening is where the nearest surface lies far back, behind the eyeball's front).
// Rings of points in the marks' frame (metres from the point between the eyes, x to the figure's left, y up), with each
// eye's centre: { c: [x, y], pts: [[x, y], ...] }, as the liner and the surround draw along them.
export function lidRings(B, md, box, ec) {
  const R = B.rest, [x0, y0, bw, bh] = box, N = 72;
  return ['l', 'r'].map((k) => {
    const list = B.info.eyes[k], c = [0, 0, 0]; for (const i of list) for (let q = 0; q < 3; q++) c[q] += R[i * 3 + q] / list.length;
    let r = 0; for (const i of list) r += Math.hypot(R[i * 3] - c[0], R[i * 3 + 1] - c[1], R[i * 3 + 2] - c[2]) / list.length;
    const open = (x, y) => md.at((x - x0) / bw, (y - y0) / bh) < c[2] + 0.3 * r, rad = [];
    for (let a = 0; a < N; a++) {
      const ang = (a / N) * Math.PI * 2, dx = Math.cos(ang), dy = Math.sin(ang); let e = 0;
      if (open(c[0], c[1])) { for (let t = 0.02; t < 2.2; t += 0.01) { if (!open(c[0] + dx * t * r, c[1] + dy * t * r)) { e = t * r; break; } } }
      rad.push(e || 0.5 * r);
    }
    for (let it = 0; it < 3; it++) { const r0 = rad.slice(); for (let a = 0; a < N; a++) rad[a] = 0.25 * r0[(a + N - 1) % N] + 0.5 * r0[a] + 0.25 * r0[(a + 1) % N]; }
    const cx = (c[0] - ec[0]) / 10, cy = (c[1] - ec[1]) / 10;
    return { c: [cx, cy], pts: rad.map((e, a) => [cx + (Math.cos((a / N) * Math.PI * 2) * e) / 10, cy + (Math.sin((a / N) * Math.PI * 2) * e) / 10]) };
  });
}
// how much of a mark a point keeps: all of it on the front surface, none on skin a few millimetres behind it
export const MARK_HIDE = [0.03, 0.012];   // decimetres behind the front: gone at the first, whole at the second
export function skinMaterial(B, o = {}) {
  shared ||= noiseTexture();
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, specularIntensity: 0.42, sheen: 0.2, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffe6dc) });
  // where the brows go, in the base mesh's frame (decimetres, the +x side; the other is its mirror)
  const L = B.marks.L, R = B.rest, at = (i) => new THREE.Vector3(Math.abs(R[i * 3]), R[i * 3 + 1], R[i * 3 + 2]), { ey, d } = B.marks;
  const bi = at(L.browInnerL), bo = at(L.browOuterL);
  const u = {
    uSkin: { value: new THREE.Color(0xb98e72) }, uLip: { value: new THREE.Color(0x9a6a5a) }, uNoise: { value: shared },
    uWrap: { value: 0.32 }, uScatter: { value: new THREE.Vector3(0.55, 0.24, 0.15) },
    // a look's own shading: the tint in creases, the tint the painted light lifts toward, how the painted dark darkens each channel
    uCrease: { value: new THREE.Vector3(1.04, 0.9, 0.87) }, uHiTint: { value: new THREE.Vector3(1, 1, 1) }, uShadeDark: { value: new THREE.Vector3(1, 1, 1) },
    uSuit: { value: new THREE.Color(0x2b3038) }, uSuitOn: { value: 1 }, uCav: { value: 1 },
    // how much the undersuit covers: a top to the collarbones (0/1), sleeves (0 none, 0.5 to the elbow, 1 to the wrist),
    // and where the legs end (0 mid-thigh, 1 the ankle); the joints' places in the base frame say where those are
    uSuitTop: { value: 0 }, uSuitArms: { value: 0 }, uSuitLegs: { value: 0 }, uNappy: { value: 0 }, uSuit2: { value: new THREE.Color(0x1d1f24) }, uTrim: { value: 0 },
    uJoints: { value: (() => { const J = (n) => { const l = B.info.joints[n], c = [0, 0, 0]; for (const i of l) for (let k = 0; k < 3; k++) c[k] += R[i * 3 + k] / l.length; return c; }; return new THREE.Vector4(Math.abs(J('l-elbow')[0]), Math.abs(J('l-hand')[0]), J('l-ankle')[1] + 0.25, J('neck')[1] - 0.55); })() },
    uBrow: { value: new THREE.Color(0x231a16) }, uBrowAmt: { value: 0.85 },
    uYouth: { value: 0 },   // 0 grown, 1 a baby (base.js sets it from the age): a baby's brows are a faint down
    uBrowX: { value: new THREE.Vector2(bi.x, bo.x) }, uBrowY: { value: new THREE.Vector3(ey + 0.25 * d, ey + 0.33 * d, ey + 0.24 * d) }, uBrowT: { value: new THREE.Vector2(0.075 * d, 0.032 * d) },
    uFaceZ: { value: B.marks.ez - 0.75 * d },
    // the face, for painted light and shade: one eye's centre (|x|, y, z) and the eye spacing, in the base's frame
    uEyeC: { value: (() => { const c = [0, 0, 0], l = B.info.eyes.l; for (const i of l) for (let k = 0; k < 3; k++) c[k] += R[i * 3 + k] / l.length; return new THREE.Vector3(Math.abs(c[0]), c[1], c[2]); })() },
    uD: { value: d }, uPaint: { value: 1 }, uSocket: { value: 0.4 }, uBone: { value: 0 },
    // painted marks (liner, freckles, stubble, tattoos, anything a page draws): a canvas laid on the face from the front,
    // in the base pose's frame, so the marks ride every morph. uMarkBox: x0, y0, width, height in decimetres
    uMarkTex: { value: null }, uMarkBox: { value: new THREE.Vector4() }, uMarkZ: { value: 0 }, uMarkDepth: { value: null },
  };
  m.userData.u = u; m.userData.cover = { on: true, torso: false, arms: 0, legs: 0 };
  m.userData.set = (s = {}) => {
    if (s.tone) { u.uSkin.value.set(s.tone); const lip = new THREE.Color(s.tone), hsl = {}; lip.getHSL(hsl); lip.setHSL(hsl.h * 0.96, Math.min(1, hsl.s * 1.1 + 0.05), hsl.l * 0.8); u.uLip.value.copy(lip); }
    if (s.lips) u.uLip.value.set(s.lips);
    if (s.brow) u.uBrow.value.set(s.brow);
    if (s.browThick !== undefined) u.uBrowT.value.set(0.075 * d * s.browThick, 0.032 * d * s.browThick);
    if (s.browAmount !== undefined) u.uBrowAmt.value = s.browAmount;
    if (s.suit) u.uSuit.value.set(s.suit);
    if (s.suitOn !== undefined) u.uSuitOn.value = s.suitOn ? 1 : 0;
    if (s.suitOn !== undefined || s.suitCover) m.userData.cover = { on: u.uSuitOn.value > 0.5, torso: u.uSuitTop.value > 0.5, arms: u.uSuitArms.value, legs: u.uSuitLegs.value, ...(s.suitCover || {}), ...(s.suitOn !== undefined ? { on: !!s.suitOn } : {}) };
    if (s.suitCover) { const c = s.suitCover; if (c.torso !== undefined) u.uSuitTop.value = c.torso ? 1 : 0; if (c.arms !== undefined) u.uSuitArms.value = c.arms; if (c.legs !== undefined) u.uSuitLegs.value = c.legs; if (c.nappy !== undefined) u.uNappy.value = c.nappy ? 1 : 0; }
    if (s.suitTrim !== undefined) { u.uTrim.value = s.suitTrim ? 1 : 0; if (s.suitTrim) u.uSuit2.value.set(s.suitTrim); }
    if (s.cavity !== undefined) u.uCav.value = s.cavity;
    if (s.scatter) u.uScatter.value.set(...s.scatter);
    if (s.crease) u.uCrease.value.set(...s.crease);
    if (s.hiTint) u.uHiTint.value.set(...s.hiTint);
    if (s.shadeDark) u.uShadeDark.value.set(...s.shadeDark);
    if (s.sheenColor) m.sheenColor.set(s.sheenColor);
    if (s.sheen !== undefined) m.sheen = s.sheen;
    if (s.paint !== undefined) u.uPaint.value = s.paint;
    if (s.sockets !== undefined) u.uSocket.value = s.sockets;
    if (s.bone !== undefined) u.uBone.value = s.bone;
    if (s.marks) m.userData.paint(s.marks);   // a list of functions (ctx) => draw on ctx.g
  };
  // the paint canvas: 1024 x 1280 px over 2.4 x 3 dm round the point between the eyes (rest pose)
  const ec = (() => { const c = [0, 0, 0]; for (const k of ['l', 'r']) for (const i of B.info.eyes[k]) for (let q = 0; q < 3; q++) c[q] += R[i * 3 + q] / (B.info.eyes[k].length * 2); return c; })();
  const MW = 2.4, MH = 3.0, canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 1280;
  const g = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  u.uMarkTex.value = tex; u.uMarkBox.value.set(ec[0] - MW / 2, ec[1] - MH * 0.62, MW, MH); u.uMarkZ.value = ec[2] - 0.9;
  const box = [ec[0] - MW / 2, ec[1] - MH * 0.62, MW, MH], md = markDepth(B, box), rings = lidRings(B, md, box, ec);
  { const dt = new THREE.DataTexture(md.data, md.W, md.H, THREE.RedFormat, THREE.FloatType); dt.needsUpdate = true; u.uMarkDepth.value = dt; }
  // ctx.at(x, y): a point in the head frame (metres from the point between the eyes, x to the figure's left, y up) to
  // canvas pixels; ctx.mm(v): millimetres to pixels; ctx.eye: the eye centres' x and y in that frame
  const eyeX = Math.abs(B.marks.d / 2) / 10, ctx = {
    g, canvas, at: (x, y) => [((x * 10 + MW / 2) / MW) * canvas.width, (1 - (y * 10 + MH * 0.62) / MH) * canvas.height], mm: (v) => (v / 1000) * 10 / MW * canvas.width,
    eye: [eyeX, 0], d: B.marks.d / 10,
    // the base's landmarks in the same frame (metres), for placing marks on real features: lm.noseTip, lm.chin, lm.mouthL ...
    lm: Object.fromEntries(Object.entries(B.marks.L).map(([k, i]) => [k, [(R[i * 3] - ec[0]) / 10, (R[i * 3 + 1] - ec[1]) / 10]])),
    // each eye opening's edge (the mesh's hole round the eye), in the same frame, ordered round it: [[x, y], ...]
    holes: rings,   // the lids' edges as rings of points, as the face shows them from the front (lidRings)
  };
  m.userData.marks = ctx;
  let painters = [];
  m.userData.paint = (list = painters) => { painters = list; g.clearRect(0, 0, canvas.width, canvas.height); for (const f of painters) if (f) { g.save(); f(ctx); g.restore(); } tex.needsUpdate = true; };
  m.userData.paint([]);
  m.userData.set(o);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', 'attribute float aLip; attribute vec3 aRest; attribute vec2 aCav; attribute vec2 aMark; attribute vec2 aArm; varying float vLip; varying vec3 vOP; varying vec3 vON; varying vec3 vRest; varying vec2 vCav; varying vec2 vMark; varying vec2 vArm;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLip = aLip; vOP = position; vON = normal; vRest = aRest; vCav = aCav; vMark = aMark; vArm = aArm;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `uniform vec3 uSkin; uniform vec3 uLip; uniform sampler2D uNoise; uniform float uWrap; uniform vec3 uScatter; uniform vec3 uCrease; uniform vec3 uHiTint; uniform vec3 uShadeDark; uniform vec3 uSuit; uniform float uSuitOn; uniform float uCav;
uniform vec3 uBrow; uniform float uBrowAmt; uniform float uYouth; uniform float uNappy; uniform vec3 uSuit2; uniform float uTrim; uniform vec2 uBrowX; uniform vec3 uBrowY; uniform vec2 uBrowT; uniform float uFaceZ; uniform vec3 uEyeC; uniform float uD; uniform float uPaint; uniform float uSocket; uniform float uBone; varying vec2 vMark; uniform float uSuitTop; uniform float uSuitArms; uniform float uSuitLegs; uniform vec4 uJoints; varying vec2 vArm; uniform sampler2D uMarkTex; uniform sampler2D uMarkDepth; uniform vec4 uMarkBox; uniform float uMarkZ;
varying float vLip; varying vec3 vOP; varying vec3 vON; varying vec3 vRest; varying vec2 vCav; float sHeight; float sSuit; float sAo; float sKeep;   // sKeep: how much is paint or lip, kept from the lifts and the sheen
vec4 tri(vec3 p, vec3 bw, float s) { return texture2D(uNoise, p.zy * s) * bw.x + texture2D(uNoise, p.xz * s) * bw.y + texture2D(uNoise, p.xy * s) * bw.z; }
#include <common>`)
      .replace('#include <color_fragment>', `
  vec3 bw = pow(abs(normalize(vON)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
  vec4 nF = tri(vOP, bw, 3.2), nB = tri(vOP, bw, 0.9);
  float poreK = 1.0 - smoothstep(0.00025, 0.0007, length(fwidth(vOP)));   // pores only where a pixel can hold them
  nF = mix(vec4(0.5), nF, poreK);
  vec3 col = uSkin * mix(0.95, 1.03, nB.g) * mix(0.985, 1.01, nF.b);
  float lipK = smoothstep(0.15, 0.7, vLip); sKeep = lipK;
  col = mix(col, uLip, lipK * 0.75);
  // the face is never one colour: lighter on the forehead, the bridge of the nose and the top of the cheek; darker in the
  // sockets, under the cheekbones, beside the nose and under the lower lip; warmer on the cheeks and nose
  { float fx = (abs(vRest.x) - uEyeC.x) / uD, fy = (vRest.y - uEyeC.y) / uD, cx = abs(vRest.x) / uD, front = smoothstep(uFaceZ, uFaceZ + 0.6 * uD, vRest.z) * step(uEyeC.y - 2.6 * uD, vRest.y);
    float socket = exp(-(fx * fx * 1.7 + (fy - 0.06) * (fy - 0.06) * 3.2) / 0.32);
    float hollow = exp(-((cx - 1.25) * (cx - 1.25) / 0.1 + (fy + 0.9) * (fy + 0.9) / 0.09));
    float beside = exp(-((cx - 0.42) * (cx - 0.42) / 0.03 + (fy + 0.75) * (fy + 0.75) / 0.12)), underLip = exp(-(cx * cx / 0.25 + (fy + 1.45) * (fy + 1.45) / 0.02));
    float light = 0.07 * smoothstep(0.45, 0.9, fy) * (1.0 - smoothstep(0.6, 1.1, cx)) * (1.0 - smoothstep(1.8, 2.4, fy)) + 0.09 * exp(-(cx * cx / 0.03 + (fy + 0.35) * (fy + 0.35) / 0.25)) + 0.06 * exp(-((cx - 1.15) * (cx - 1.15) / 0.06 + (fy + 0.45) * (fy + 0.45) / 0.03));
    float dark = uSocket * socket + 0.16 * hollow + 0.1 * beside + 0.12 * underLip;
    col *= vec3(1.0) + uPaint * front * (light * uHiTint * (1.0 - lipK) - dark * uShadeDark);
    float warm = exp(-((cx - 0.95) * (cx - 0.95) / 0.12 + (fy + 0.75) * (fy + 0.75) / 0.12)) + exp(-(cx * cx / 0.04 + (fy + 0.75) * (fy + 0.75) / 0.06));
    col = mix(col, col * vec3(1.06, 0.93, 0.92), uPaint * front * 0.6 * clamp(warm, 0.0, 1.0)); }
  // painted marks, from the front: faded out where the surface turns away to the side
  { vec2 muv = (vRest.xy - uMarkBox.xy) / uMarkBox.zw;
    if (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0 && vRest.z > uMarkZ) { vec4 mk = texture2D(uMarkTex, muv); float ma = mk.a * smoothstep(-0.05, 0.3, normalize(vON).z) * smoothstep(texture2D(uMarkDepth, muv).r - 0.03, texture2D(uMarkDepth, muv).r - 0.012, vRest.z); col = mix(col, mk.rgb, ma); sKeep = max(sKeep, ma); } }
  // a bone crest a species has raised: lit along its top
  col *= (1.0 + uBone * 0.32 * smoothstep(0.25, 0.95, vMark.x)) * (1.0 - uBone * 0.3 * vMark.y);
  // the brows: a band along a gentle arch from the inner end to the outer, thick at the head and thin at the tail,
  // broken into hairs that run outward
  { float ax = abs(vRest.x), t = (ax - uBrowX.x) / (uBrowX.y - uBrowX.x);
    float yc = mix(mix(uBrowY.x, uBrowY.y, clamp(t * 1.6, 0.0, 1.0)), uBrowY.z, smoothstep(0.62, 1.0, t)), th = mix(uBrowT.x, uBrowT.y, clamp(t, 0.0, 1.0));
    float band = (1.0 - smoothstep(th * 0.55, th, abs(vRest.y - yc))) * smoothstep(-0.06, 0.04, t) * (1.0 - smoothstep(0.94, 1.04, t)) * step(uFaceZ, vRest.z);
    float hairs = texture2D(uNoise, vec2(ax * 7.0 + (vRest.y - yc) * mix(2.5, 0.6, t) * 7.0, (vRest.y - yc) * 1.2)).a;
    col = mix(col, uBrow * mix(0.8, 1.2, nF.r), band * smoothstep(0.25, 0.65, hairs + 0.25 * (1.0 - t)) * uBrowAmt * (1.0 - 0.8 * smoothstep(0.5, 1.0, uYouth))); }
  // light and shade from the form: creases and hollows darken (a touch warmer, where blood shows), proud forms lift
  float cf = vCav.x * 9.0, cb = vCav.y * 16.0;
  float cavK = uCav * (1.0 - 0.55 * smoothstep(0.5, 1.0, uYouth));   // (a baby's skin is smooth: its creases shade less)
  sAo = 1.0 - cavK * (0.14 * smoothstep(0.2, 1.6, cb) + 0.28 * smoothstep(0.1, 1.0, cf));
  col *= vec3(1.0) - (1.0 - sAo) * uShadeDark; col = mix(col, col * uCrease, cavK * 0.35 * smoothstep(0.2, 1.2, cf + cb));   // the shade, per channel
  col *= vec3(1.0) + (1.0 - sKeep) * uHiTint * uCav * (0.06 * smoothstep(0.0, 0.8, -cb) + 0.08 * smoothstep(0.05, 0.6, -cf));
  // the undersuit, in the base mesh's frame (decimetres); the arms hang out past |x| = 2.6 in the base pose, bare
  float waist = mix(1.05 - 0.12 * smoothstep(0.0, 1.2, abs(vRest.x)), uJoints.w, uSuitTop), hem = mix(-2.35 + 0.18 * smoothstep(0.4, 1.6, abs(vRest.x)), uJoints.z, uSuitLegs);
  float armK = smoothstep(0.25, 0.6, vArm.x);   // how much of this point is arm
  // the shorts stop where the arm begins; the top is cut square at the armpit, in the base pose's own frame where the
  // arms stand well clear of the chest
  float shortsTop = 1.05 - 0.12 * smoothstep(0.0, 1.2, abs(vRest.x));
  float shorts = smoothstep(hem - 0.02, hem + 0.02, vRest.y) * (1.0 - smoothstep(shortsTop - 0.02, shortsTop + 0.02, vRest.y)) * (1.0 - armK);
  float top = uSuitTop * step(shortsTop - 0.03, vRest.y) * (1.0 - smoothstep(waist - 0.02, waist + 0.02, vRest.y)) * mix(1.0, 1.0 - smoothstep(1.66, 1.72, abs(vRest.x)), smoothstep(shortsTop + 0.6, shortsTop + 0.9, vRest.y)) * (1.0 - smoothstep(0.55, 0.7, vArm.x));
  float body = max(shorts, top);
  // a nappy instead: over the hips from below the navel, round the legs high (the leg holes rising to the hip's side)
  float nHem = -0.95 + 0.6 * smoothstep(0.4, 1.6, abs(vRest.x)), nTop = 0.86 - 0.1 * smoothstep(0.0, 1.2, abs(vRest.x));
  float nappy = smoothstep(nHem - 0.03, nHem + 0.03, vRest.y) * (1.0 - smoothstep(nTop - 0.03, nTop + 0.03, vRest.y)) * (1.0 - armK);
  body = mix(body, nappy, uNappy);
  float sleeveEnd = mix(uJoints.x + 0.2, uJoints.y - 0.25, step(0.75, uSuitArms)), sleeve = step(0.01, uSuitArms) * armK * (uSuitArms >= 0.75 ? 1.0 - smoothstep(0.35, 0.65, vArm.y) : 1.0 - smoothstep(sleeveEnd - 0.02, sleeveEnd + 0.02, abs(vRest.x)));   // to the wrist: everything but the hand
  sSuit = uSuitOn * max(body, sleeve);
  float rib = (smoothstep(waist - 0.16, waist - 0.12, vRest.y) + (1.0 - smoothstep(hem + 0.1, hem + 0.14, vRest.y))) * (1.0 - armK);
  // the trim (a little uniform's): a belt at the waist, a band round the collar, a row of buttons down the front
  float belt = smoothstep(0.84, 0.88, vRest.y) * (1.0 - smoothstep(1.14, 1.18, vRest.y)) * (1.0 - armK);
  float collar = uSuitTop * smoothstep(waist - 0.2, waist - 0.16, vRest.y) * (1.0 - armK);
  float bt = step(0.0, vRest.z) * step(1.3, vRest.y) * (1.0 - step(waist - 0.3, vRest.y)), by = mod(vRest.y - 1.3, 0.48) - 0.24;
  float button = uSuitTop * bt * (1.0 - smoothstep(0.05, 0.07, length(vec2(vRest.x, by))));
  float trim = uTrim * (1.0 - uNappy) * max(max(belt, collar), button) * sSuit;
  col = mix(col, uSuit * mix(0.92, 1.05, nF.b) * (1.0 - 0.18 * rib * (1.0 - uNappy)) * mix(1.0, sAo, 0.6), sSuit);
  col = mix(col, uSuit2 * mix(0.9, 1.1, nF.b) * mix(1.0, sAo, 0.6), trim);
  sKeep = max(sKeep, sSuit);   // no skin sheen on the cloth
  diffuseColor.rgb = col;
  // the pores only where a pixel is small enough to hold them; further off they would only sparkle
  sHeight = (nF.r * 0.7 + nF.b * 0.3) * 0.00012 * (1.0 - sSuit) * poreK;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * mix(0.9, 1.12, nF.r) * mix(1.0, 0.82, lipK) * mix(1.08, 0.94, smoothstep(-0.5, 0.5, -vCav.y * 16.0)), 0.86, sSuit);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 sp = -vViewPosition, dpx = dFdx(sp), dpy = dFdy(sp); float hx = dFdx(sHeight), hy = dFdy(sHeight);
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2)); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_SHEEN\nmaterial.sheenColor *= 1.0 - sKeep;\n#endif')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(1.0, sAo, 0.7); reflectedLight.indirectSpecular *= sAo;')
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
        `{ float wr = saturate( ( dot( geometryNormal, directLight.direction ) + uWrap ) / ( 1.0 + uWrap ) );
           vec3 lit = mix( vec3( dotNL ), vec3( wr * wr ), uScatter );
           reflectedLight.directDiffuse += lit * directLight.color * BRDF_Lambert( material.diffuseColor ); }`));
  };
  m.customProgramCacheKey = () => 'human-skin-9';
  return m;
}
