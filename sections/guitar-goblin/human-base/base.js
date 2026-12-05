// Human base: a sculpted human figure for the creator pages, shaped by numbers.
//
// The mesh and its morph targets are MakeHuman's public-domain (CC0) assets, converted to compact files in data/ (see
// data/NOTICE.md). Everything here is our own: the loader, the way the morphs are blended, the one-level Catmull-Clark
// subdivision, the landmarks, and the hooks the skin, the eyes and the species features use.
//
//   import { loadBase } from '../human-base/base.js';
//   const base = await loadBase();
//   const fig = base.figure();                 // a THREE.Group: the body and the eyes
//   fig.set({ gender: 1, weight: 0.9 }).update();
//   fig.addEventListener('shaped', () => ...); // after every update(): re-place anything attached
//   fig.landmark('jawL')                       // { p, n, up, s } in metres, after the morphs
//   fig.region('scalp'), fig.surface           // vertex numbers on the live mesh; the live mesh itself
//   fig.set({ face: 'grin', gaze: { L: [0.3, -0.1], R: [0.3, -0.1] } })   // an expression and where each eye looks (face.js)
//
// Frame: metres, y up, the figure faces +z, its left is +x, feet on y = 0, centred on x = 0. The base pose has the
// arms out at about 45 degrees.
import * as THREE from 'three';
import { skinMaterial } from './skin.js';
import { decode, deriveAll, unpack, fingerprint, quadNormals } from './derive.js';
import { makeEyes } from './eyes.js';
import { faceUnits, gazeOf } from './face.js';
import { makeTeeth } from './teeth.js';

const DATA = new URL('./data/', import.meta.url);
const ARM_DEG = 9, ELBOW_DEG = 10, CURL = 1.15;   // the arms-down pose: the upper arm this far out from the side, the elbow bent this much, the fingers curled this far (radians at the tips)

/* ---------------- what can be set ---------------- */
// Each slider: [key, label, min, max, default, low target, high target]. Macro sliders (no targets) are blended below.
export const SLIDERS = {
  body: [
    ['gender', 'Gender', 0, 1, 0.5], ['age', 'Age', 0, 1, 0], ['muscle', 'Muscle', 0, 1, 0.5], ['weight', 'Weight', 0, 1, 0.5], ['height', 'Height', -1, 1, 0],
    ['shoulders', 'Shoulders', -1, 1, 0, 'vshape-decr', 'vshape-incr'], ['chest', 'Chest depth', -1, 1, 0, 'chestdepth-decr', 'chestdepth-incr'],
    ['pecs', 'Chest muscle', -1, 1, 0, 'pecs-decr', 'pecs-incr'], ['lats', 'Back muscle', -1, 1, 0, 'lats-decr', 'lats-incr'],
    ['belly', 'Belly', -1, 1, 0, 'belly-decr', 'belly-incr'], ['heavyset', 'Heavyset', 0, 1, 0, null, 'heavyset'],
    ['arms', 'Arm bulk', -1, 1, 0, 'armfat-decr', 'armfat-incr'], ['armMuscle', 'Arm muscle', -1, 1, 0, 'armmuscle-decr', 'armmuscle-incr'],
    ['neck', 'Neck width', -1, 1, 0, 'neck-decr', 'neck-incr'], ['neckDepth', 'Neck depth', -1, 1, 0, 'neckdepth-decr', 'neckdepth-incr'],
    ['doubleChin', 'Under the chin', -1, 1, 0, 'doublechin-decr', 'doublechin-incr'],
    ['armsDown', 'Arms down', 0, 1, 1],
  ],
  face: [
    ['browh', 'Brow height', -1, 1, 0, 'brow-down', 'brow-up'], ['browr', 'Brow ridge', -1, 1, 0, 'brow-back', 'brow-forward'], ['browa', 'Brow angle', -1, 1, 0, 'browangle-down', 'browangle-up'],
    ['forehead', 'Forehead', -1, 1, 0, 'forehead-back', 'forehead-forward'], ['eyesize', 'Eye size', -1, 1, 0, 'eyesize-decr', 'eyesize-incr'], ['eyespace', 'Eye spacing', -1, 1, 0, 'eyespace-in', 'eyespace-out'],
    ['eyebags', 'Under the eyes', -1, 1, 0, 'eyebag-decr', 'eyebag-incr'], ['lids', 'Eye opening', -1, 1, 0, 'lids-decr', 'lids-incr'], ['nosew', 'Nose width', -1, 1, 0, 'nosewidth-decr', 'nosewidth-incr'], ['nosel', 'Nose length', -1, 1, 0, 'noselength-decr', 'noselength-incr'],
    ['nosehump', 'Nose bridge', -1, 1, 0, 'nosehump-decr', 'nosehump-incr'], ['nostrils', 'Nostrils', -1, 1, 0, 'noseflare-decr', 'noseflare-incr'], ['mouthw', 'Mouth width', -1, 1, 0, 'mouthwidth-decr', 'mouthwidth-incr'],
    ['lips', 'Lips', -1, 1, 0, 'lips-decr', 'lips-incr'], ['corners', 'Mouth corners', -1, 1, 0, 'mouthcorners-down', 'mouthcorners-up'], ['cheekbones', 'Cheekbones', -1, 1, 0, 'cheekbones-decr', 'cheekbones-incr'],
    ['cheeks', 'Cheeks', -1, 1, 0, 'cheeks-decr', 'cheeks-incr'], ['chinw', 'Chin width', -1, 1, 0, 'chinwidth-decr', 'chinwidth-incr'], ['chinjut', 'Chin forward', -1, 1, 0, 'chinjut-decr', 'chinjut-incr'],
    ['chinh', 'Chin height', -1, 1, 0, 'chinheight-decr', 'chinheight-incr'], ['jaw', 'Jaw', -1, 1, 0, 'jaw-decr', 'jaw-incr'],
    ['earsize', 'Ear size', -1, 1, 0, 'earsize-decr', 'earsize-incr'], ['earflap', 'Ears out', -1, 1, 0, 'earflap-decr', 'earflap-incr'], ['earlobe', 'Ear lobes', -1, 1, 0, 'earlobe-decr', 'earlobe-incr'], ['earpoint', 'Pointed ears', 0, 1, 0, null, 'earpoint'],
  ],
  head: [
    ['headfat', 'Head fullness', -1, 1, 0, 'headfat-decr', 'headfat-incr'], ['headage', 'Head age', -1, 1, 0, 'headage-decr', 'headage-incr'],
    ['square', 'Square', 0, 1, 0, null, 'head-square'], ['oval', 'Oval', 0, 1, 0, null, 'head-oval'], ['round', 'Round', 0, 1, 0, null, 'head-round'],
  ],
};
const ALL = [...SLIDERS.body, ...SLIDERS.face, ...SLIDERS.head];
const FACE_KEYS = new Set([...SLIDERS.face, ...SLIDERS.head].map((x) => x[0]).concat(['face', 'faceK', 'gaze', 'eyesWide']));
export const DEFAULTS = Object.fromEntries(ALL.map((s) => [s[0], s[4]]));

// muscle and weight each run min .. average .. max; a value between two gives each its share
const thirds = (v) => (v < 0.5 ? [['min', 1 - v * 2], ['average', v * 2]] : [['average', 2 - v * 2], ['max', v * 2 - 1]]);
// age: 0 a young adult, up to 0.9 old; below 0 younger: -0.5 a child of about eleven, -1 a baby of about one (-0.9 about three).
// Each age is MakeHuman's own shape for it, blended with its neighbours; the adult muscle, weight and height shapes
// fade out toward the baby (a baby's build is its own).
function weights(s, extra) {
  const W = new Map(), add = (n, w) => { if (n && Math.abs(w) > 1e-4) W.set(n, (W.get(n) || 0) + w); };
  const age = Math.max(-1, Math.min(0.9, Number.isFinite(s.age) ? s.age : 0)), young = Math.max(0, -age), adult = 1 - young;
  for (const [g, gw] of [['female', 1 - s.gender], ['male', s.gender]]) {
    if (age >= 0) { add(`${g}-young`, gw * (1 - age)); add(`${g}-old`, gw * age); }
    else if (young <= 0.5) { add(`${g}-young`, gw * (1 - young / 0.5)); add(`${g}-child`, gw * (young / 0.5)); }
    else { add(`${g}-child`, gw * (1 - (young - 0.5) / 0.5)); add(`${g}-baby`, gw * ((young - 0.5) / 0.5)); }
    for (const [m, mw] of thirds(s.muscle)) for (const [w, ww] of thirds(s.weight)) if (!(m === 'average' && w === 'average')) add(`${g}-${m}muscle-${w}weight`, gw * mw * ww * adult);
    add(`${g}-${s.height < 0 ? 'min' : 'max'}height`, gw * Math.abs(s.height) * 0.5 * adult);
  }
  for (const [k, , , , , lo, hi] of ALL) if (hi) { const v = s[k] ?? 0; add(v < 0 ? lo : hi, Math.abs(v)); }
  for (const [k] of extra) add(k, s[k] ?? 0);
  const cheeks = faceUnits(s).cheeks || 0; if (cheeks > 0) add('cheeks-incr', cheeks);   // a baby's smiling cheeks (face.js)
  return W;
}

/* ---------------- subdivision: one level of Catmull-Clark on the quads ---------------- */
// The new mesh keeps the old vertices first (moved to their smoothed places), then one new vertex per edge, then one
// per face, so a vertex number from the base is the same vertex after subdivision.
function topology(N, quads) {
  const F = quads.length / 4, key = new Map(), ev = [], ef = [], fe = new Uint32Array(F * 4);
  for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) {
    const a = quads[f * 4 + k], b = quads[f * 4 + ((k + 1) & 3)], lo = Math.min(a, b), hi = Math.max(a, b), id0 = key.get(lo * 65536 + hi);
    if (id0 === undefined) { const id = ev.length / 2; key.set(lo * 65536 + hi, id); ev.push(lo, hi); ef.push(f, -1); fe[f * 4 + k] = id; }
    else { ef[id0 * 2 + 1] = f; fe[f * 4 + k] = id0; }
  }
  const E = ev.length / 2, EV = Uint32Array.from(ev), EF = Int32Array.from(ef);
  const csr = (count, fill) => { const off = new Uint32Array(N + 1); count(off); for (let i = 0; i < N; i++) off[i + 1] += off[i]; const at = off.slice(0, N), out = new Uint32Array(off[N]); fill((v, x) => { out[at[v]++] = x; }); return [off, out]; };
  const [vfo, vf] = csr((o) => { for (let i = 0; i < F * 4; i++) o[quads[i] + 1]++; }, (put) => { for (let f = 0; f < F; f++) for (let k = 0; k < 4; k++) put(quads[f * 4 + k], f); });
  const [veo, ve] = csr((o) => { for (let e = 0; e < E; e++) { o[EV[e * 2] + 1]++; o[EV[e * 2 + 1] + 1]++; } }, (put) => { for (let e = 0; e < E; e++) { put(EV[e * 2], e); put(EV[e * 2 + 1], e); } });
  // each boundary vertex's two neighbours along the boundary (-2 where it is not a simple boundary)
  const bnd = new Int32Array(N * 2).fill(-1), onB = new Uint8Array(N);
  for (let e = 0; e < E; e++) if (EF[e * 2 + 1] < 0) {
    const a = EV[e * 2], b = EV[e * 2 + 1];
    for (const [v, u] of [[a, b], [b, a]]) { onB[v] = 1; if (bnd[v * 2] === -1) bnd[v * 2] = u; else if (bnd[v * 2 + 1] === -1) bnd[v * 2 + 1] = u; else bnd[v * 2] = -2; }
  }
  const M = N + E + F, index = new Uint32Array(F * 24);
  for (let f = 0; f < F; f++) {
    const c = [quads[f * 4], quads[f * 4 + 1], quads[f * 4 + 2], quads[f * 4 + 3]], e = [N + fe[f * 4], N + fe[f * 4 + 1], N + fe[f * 4 + 2], N + fe[f * 4 + 3]], fp = N + E + f;
    const q = [[c[0], e[0], fp, e[3]], [c[1], e[1], fp, e[0]], [c[2], e[2], fp, e[1]], [c[3], e[3], fp, e[2]]];
    for (let k = 0; k < 4; k++) { const [a, b, cc, d] = q[k], o = f * 24 + k * 6; index[o] = a; index[o + 1] = b; index[o + 2] = cc; index[o + 3] = a; index[o + 4] = cc; index[o + 5] = d; }
  }
  return { N, E, F, M, quads, EV, EF, vfo, vf, veo, ve, bnd, onB, index };
}
// src: N values of `dim` numbers; out: M values
function subdivide(T, src, dim, out = new Float32Array(T.M * dim)) {
  const { N, E, F, quads, EV, EF, vfo, vf, veo, ve, bnd, onB } = T, FP = (N + E) * dim;
  for (let f = 0; f < F; f++) for (let c = 0; c < dim; c++) out[FP + f * dim + c] = 0.25 * (src[quads[f * 4] * dim + c] + src[quads[f * 4 + 1] * dim + c] + src[quads[f * 4 + 2] * dim + c] + src[quads[f * 4 + 3] * dim + c]);
  for (let e = 0; e < E; e++) {
    const a = EV[e * 2], b = EV[e * 2 + 1], f1 = EF[e * 2], f2 = EF[e * 2 + 1], o = (N + e) * dim;
    for (let c = 0; c < dim; c++) out[o + c] = f2 < 0 ? 0.5 * (src[a * dim + c] + src[b * dim + c]) : 0.25 * (src[a * dim + c] + src[b * dim + c] + out[FP + f1 * dim + c] + out[FP + f2 * dim + c]);
  }
  for (let v = 0; v < N; v++) {
    const o = v * dim, nE = veo[v + 1] - veo[v];
    if (nE === 0 || (onB[v] && (bnd[v * 2] < 0 || bnd[v * 2 + 1] < 0))) { for (let c = 0; c < dim; c++) out[o + c] = src[o + c]; continue; }
    if (onB[v]) { const a = bnd[v * 2] * dim, b = bnd[v * 2 + 1] * dim; for (let c = 0; c < dim; c++) out[o + c] = 0.125 * (src[a + c] + src[b + c]) + 0.75 * src[o + c]; continue; }
    const nF = vfo[v + 1] - vfo[v];
    for (let c = 0; c < dim; c++) {
      let Q = 0, R = 0;
      for (let k = vfo[v]; k < vfo[v + 1]; k++) Q += out[FP + vf[k] * dim + c];
      for (let k = veo[v]; k < veo[v + 1]; k++) { const e = ve[k], u = EV[e * 2] === v ? EV[e * 2 + 1] : EV[e * 2]; R += 0.5 * (src[o + c] + src[u * dim + c]); }
      Q /= nF; R /= nE;
      out[o + c] = (Q + 2 * R + (nE - 3) * src[o + c]) / nE;
    }
  }
  return out;
}

/* ---------------- load ---------------- */
let loading = null;
export function loadBase() { return (loading ||= load()); }
async function load() {
  const t0 = performance.now();
  const get = (f, as) => fetch(new URL(f, DATA)).then((r) => { if (!r.ok) throw new Error(`human-base: ${f} ${r.status}`); return r[as](); });
  const [info, meshBuf, tBuf, skinBuf, derived, bonesBuf] = await Promise.all([get('mesh.json', 'json'), get('mesh.bin', 'arrayBuffer'), get('targets.bin', 'arrayBuffer'), get('skin.bin', 'arrayBuffer'), get('derived.json', 'json').catch(() => null), get('bones.bin', 'arrayBuffer').catch(() => null)]);
  const tm = {}; let tl = performance.now(); const lap = (k) => { const t = performance.now(); tm[k] = Math.round(t - tl); tl = t; }; tm.fetch = Math.round(tl - t0);   // where the load's time goes, after the data arrives
  const B = decode(info, meshBuf, tBuf, skinBuf, bonesBuf); lap('decode');
  B.T = topology(B.N, B.quads); lap('topology');
  // the landmarks, regions and the rest come with the data (derive.js, baked by tests/human-base/bake.mjs); worked out here
  // only if they are missing or were made from another mesh
  let D = derived ? unpack(derived) : null;
  if (!D || D.fingerprint !== fingerprint(B)) { if (derived) console.warn('human-base: derived.json does not match the mesh; deriving it here'); D = deriveAll(B); tm.derivedLive = true; }
  lap('derived');
  B.marks = { ...D.marks, J: info.joints }; B.regions = D.regions; B.derived = D;
  B.loadMs = Math.round(performance.now() - t0); B.timing = tm;
  B.figure = (o) => new Figure(B, o);
  return B;
}

/* ---------------- a figure ---------------- */
const _v = new THREE.Vector3();
class Figure extends THREE.Group {
  constructor(B, o = {}) {
    super();
    this.B = B; this.sub = o.subdivide !== false; this.state = { ...DEFAULTS }; this.extra = new Map(); this.height = 0;
    const T = B.T, M = this.sub ? T.M : B.N;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(M * 3), 3));
    geo.setIndex(new THREE.BufferAttribute(this.sub ? T.index : quadIndex(B.quads), 1));
    const up = (src, dim) => (this.sub ? subdivide(T, src, dim) : src.slice());
    geo.setAttribute('aRest', new THREE.BufferAttribute(up(B.rest, 3), 3));
    geo.setAttribute('aLip', new THREE.BufferAttribute(up(B.lip, 1), 1));
    geo.setAttribute('aCav', new THREE.BufferAttribute(new Float32Array(M * 2), 2));
    geo.setAttribute('aMark', new THREE.BufferAttribute(new Float32Array(M * 2), 2));   // painted marks a species sets: x, a lit bone crest
    // how much of each vertex is arm (x), and whether it is the hand (y, derive.js), so a sleeve can stop at the wrist
    { const aw = new Float32Array(B.N * 2), hand = B.derived.hand; for (let i = 0; i < B.N; i++) { aw[i * 2] = B.armW[i] / 255; aw[i * 2 + 1] = hand[i]; } geo.setAttribute('aArm', new THREE.BufferAttribute(up(aw, 2), 2)); }
    this.geometry = geo;
    this.skin = skinMaterial(B, o.skin);
    this.body = new THREE.Mesh(geo, this.skin); this.body.castShadow = this.body.receiveShadow = true; this.body.frustumCulled = false;
    this.eyes = makeEyes(o.eyes); this.add(this.body, this.eyes.l, this.eyes.r);
    this.teeth = makeTeeth(); this.add(this.teeth.group);   // behind the lips; they show when the mouth opens (teeth.js)
    this.work = new Float32Array(B.N * 3); this.p0 = new Float32Array(B.N * 3); this.n0 = new Float32Array(B.N * 3);
    this.cav0 = new Float32Array(B.N * 2); this.tmp = new Float32Array(B.N);
    this.update();
  }
  set(o) { Object.assign(this.state, o); return this; }
  // two numbers per base vertex for the skin to paint by (x: a bone crest to light); carried through the subdivision
  setMark(src) { this.mark0 = src; const a = this.geometry.attributes.aMark; if (this.sub) subdivide(this.B.T, src, 2, a.array); else a.array.set(src); a.needsUpdate = true; return this; }
  // the head's own frame after the morphs: origin between the eyes, x to the figure's left, y up, z forward (metres)
  headFrame() {
    const l = this.eyes.l.position, r = this.eyes.r.position, o = new THREE.Vector3().addVectors(l, r).multiplyScalar(0.5);
    const x = new THREE.Vector3().subVectors(l, r), scale = x.length(); x.normalize();
    const c = this.landmark('crown'), y = new THREE.Vector3(c.p[0] - o.x, c.p[1] - o.y, c.p[2] - o.z); y.addScaledVector(x, -y.dot(x)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    return { origin: o.toArray(), x: x.toArray(), y: y.toArray(), z: z.toArray(), scale };
  }
  // our own targets (species bone, for instance): offsets in decimetres in the base mesh's frame, weighted by state[key]
  addTarget(key, t) { this.extra.set(key, t); return this; }
  update() {
    const t0 = performance.now(), B = this.B, w = this.work, N = B.N, tm = (this.timing = {}), lap = (k) => { const t = performance.now(); tm[k] = Math.round((t - (lap.t ?? t0)) * 10) / 10; lap.t = t; };
    w.set(B.rest);
    { const yu = this.skin.userData.u.uYouth; if (yu) yu.value = Math.max(0, Math.min(1, -(Number.isFinite(this.state.age) ? this.state.age : 0))); }
    const morph = (tg, wt) => { const { d, idx } = tg; for (let k = 0; k < idx.length; k++) { const i = idx[k] * 3, j = k * 3; w[i] += wt * d[j]; w[i + 1] += wt * d[j + 1]; w[i + 2] += wt * d[j + 2]; } };
    for (const [name, wt] of weights(this.state, this.extra)) { const tg = B.targets.get(name) || this.extra.get(name); if (tg) morph(tg, wt); }
    // the expression's units (face.js), made on a grown face: on a young one (age below 0: a child's, a baby's) each
    // point moves by as much less as the face round it is smaller than at rest (the lengths of its own edges), so a small
    // mouth makes a small smile rather than tearing. A grown face, whatever its build, is moved in full, as it always was
    { const units = faceUnits(this.state);
      if (units.size) {
        const young = (Number.isFinite(this.state.age) ? this.state.age : 0) < 0, T = B.T, R = B.rest, sc = (this.faceLocal ||= new Float32Array(B.N)), touched = (B._xpIdx ||= (() => { const h = new Set(); for (const [n, t] of B.targets) if (n.startsWith('xp-')) for (const i of t.idx) h.add(i); return Uint32Array.from(h); })());
        for (const v of touched) {
          let now = 0, was = 0;
          for (let k = T.veo[v]; k < T.veo[v + 1]; k++) { const e = T.ve[k], a = T.EV[e * 2] * 3, b = T.EV[e * 2 + 1] * 3; now += Math.hypot(w[a] - w[b], w[a + 1] - w[b + 1], w[a + 2] - w[b + 2]); was += Math.hypot(R[a] - R[b], R[a + 1] - R[b + 1], R[a + 2] - R[b + 2]); }
          sc[v] = was > 0 && young ? Math.min(1, now / was / 0.9) : 1;
        }
        for (const [u, wt] of units) { const tg = B.targets.get('xp-' + u); if (!tg) continue; const { d, idx } = tg; for (let k = 0; k < idx.length; k++) { const i = idx[k] * 3, j = k * 3, f = wt * sc[idx[k]]; w[i] += f * d[j]; w[i + 1] += f * d[j + 1]; w[i + 2] += f * d[j + 2]; } }
      } }
    this.eyesWide(w); this.lidsClear(w);
    lap('morphs');
    // the cloth under the undersuit and the arms' pose depend only on the body: when only a face or head slider has
    // moved, the covered and posed vertices are where they were, so their last result is reused
    const cov = this.skin.userData.cover || {}, bodyKey = JSON.stringify([...Object.entries(this.state).filter(([k]) => !FACE_KEYS.has(k)), cov.on, cov.torso, cov.arms, cov.legs, cov.nappy]);
    const keep = (this._keep ||= { key: null, idx: null, pos: null });
    if (keep.key === bodyKey && keep.idx) { const { idx, pos } = keep; for (let j = 0; j < idx.length; j++) { const i = idx[j] * 3; w[i] = pos[j * 3]; w[i + 1] = pos[j * 3 + 1]; w[i + 2] = pos[j * 3 + 2]; } lap('cloth'); lap('pose'); }
    else {
      this.clothe(w); lap('cloth');
      if ((this.state.armsDown ?? 0) > 0) this.pose(w, this.state.armsDown); lap('pose');
      if (!keep.idx) { const hs = this._headSet(), ids = []; for (let i = 0; i < N; i++) if (!hs.has(i)) ids.push(i); keep.idx = Uint32Array.from(ids); keep.pos = new Float32Array(keep.idx.length * 3); }
      for (let j = 0; j < keep.idx.length; j++) { const i = keep.idx[j] * 3; keep.pos[j * 3] = w[i]; keep.pos[j * 3 + 1] = w[i + 1]; keep.pos[j * 3 + 2] = w[i + 2]; }
      keep.key = bodyKey;
    }
    // decimetres to metres, feet on the floor
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < N; i++) if (B.inBody[i]) { const y = w[i * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; }
    const p0 = this.p0; for (let i = 0; i < N * 3; i += 3) { p0[i] = w[i] * 0.1; p0[i + 1] = (w[i + 1] - lo) * 0.1; p0[i + 2] = w[i + 2] * 0.1; }
    this.height = (hi - lo) * 0.1;
    this.cavity(); lap('cavity');
    const g = this.geometry, pos = g.attributes.position.array;
    if (this.sub) { subdivide(B.T, p0, 3, pos); subdivide(B.T, this.cav0, 2, g.attributes.aCav.array); } else { pos.set(p0); g.attributes.aCav.array.set(this.cav0); }
    g.attributes.position.needsUpdate = true; g.attributes.aCav.needsUpdate = true;
    lap('subdivide');
    // normals: the base mesh's, carried through the same subdivision and renormalised (far cheaper than recomputing
    // them over the subdivided triangles, and just as smooth)
    if (this.sub) { const nb = quadNormals(p0, B.quads, N, this.n0), na = g.attributes.normal.array; subdivide(B.T, nb, 3, na); for (let i = 0; i < na.length; i += 3) { const l = Math.sqrt(na[i] * na[i] + na[i + 1] * na[i + 1] + na[i + 2] * na[i + 2]) || 1; na[i] /= l; na[i + 1] /= l; na[i + 2] /= l; } g.attributes.normal.needsUpdate = true; }
    else g.computeVertexNormals();
    g.computeBoundingSphere(); lap('normals');
    this.eyes.place(B.info.eyes, p0); // each eye's aim; with no gaze the eyes' own turn is left as it is (once a gaze is taken away, they come back to
    // straight ahead)
    if (this.state.gaze) { this.eyes.aim(gazeOf(this.state)); this._gazed = true; } else if (this._gazed) { this.eyes.aim(gazeOf({})); this._gazed = false; }
    this.teeth.place(this);
    this.ms = Math.round(performance.now() - t0);
    this.dispatchEvent({ type: 'shaped' }); lap('listeners');
    return this;
  }
  // how far apart the eyes' centres are, in positions w (decimetres)
  eyeSpan(w) {
    const c = ['l', 'r'].map((k) => { const l = this.B.info.eyes[k], p = [0, 0, 0]; for (const i of l) for (let q = 0; q < 3; q++) p[q] += w[i * 3 + q] / l.length; return p; });
    return Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1], c[0][2] - c[1][2]);
  }
  // Eyes held wide whatever the rest of the face does (state.eyesWide 0..1): a grin bunches the cheeks up into the lower
  // lids and narrows the eyes; this takes the mouth's and the nose's units back off the lower lids and the skin just
  // under them, so the cheeks stay bunched below while the eyes stay open.
  eyesWide(w) {
    const B = this.B, k = Math.min(1, Math.max(0, Number(this.state.eyesWide) || 0)); if (!k) return;
    const units = faceUnits(this.state), eyes = ['l', 'r'].map((e) => {
      const list = B.info.eyes[e], c = [0, 0, 0]; for (const i of list) for (let q = 0; q < 3; q++) c[q] += B.rest[i * 3 + q] / list.length;
      let r = 0; for (const i of list) r += Math.hypot(B.rest[i * 3] - c[0], B.rest[i * 3 + 1] - c[1], B.rest[i * 3 + 2] - c[2]) / list.length;
      return { c, r };
    });
    for (const [u, wt] of units) {
      if (!/^(mouth|nose)-/.test(u)) continue;
      const t = B.targets.get('xp-' + u); if (!t) continue;
      const { d, idx } = t;
      for (let j = 0; j < idx.length; j++) {
        const i = idx[j], x = B.rest[i * 3], y = B.rest[i * 3 + 1], z = B.rest[i * 3 + 2]; let f = 0;
        for (const { c, r } of eyes) { const dd = Math.hypot(x - c[0], y - c[1], z - c[2]) / r, below = y < c[1] + 0.3 * r ? 1 : 0; f = Math.max(f, below * Math.min(1, Math.max(0, (1.9 - dd) / 0.8))); }
        if (f > 0) { const a = k * f * wt * (this.faceLocal ? this.faceLocal[i] : 1); w[i * 3] -= a * d[j * 3]; w[i * 3 + 1] -= a * d[j * 3 + 1]; w[i * 3 + 2] -= a * d[j * 3 + 2]; }
      }
    }
    // and the lids drawn apart: the upper along its own opening unit, the lower pulled down a little round the eye
    for (const [e, side] of [[0, 'left'], [1, 'right']]) {
      const t = B.targets.get(`xp-eye-${side}-opened-up`); if (t) { const { d, idx } = t, a = 0.5 * k; for (let j = 0; j < idx.length; j++) { const i = idx[j] * 3; w[i] += a * d[j * 3]; w[i + 1] += a * d[j * 3 + 1]; w[i + 2] += a * d[j * 3 + 2]; } }
      const { c, r } = eyes[e];
      for (let i = 0; i < B.N; i++) {
        if (!B.inBody[i]) continue;
        const x = B.rest[i * 3] - c[0], y = B.rest[i * 3 + 1] - c[1], z = B.rest[i * 3 + 2] - c[2]; if (y > 0 || z < 0.2 * r) continue;
        const q = Math.hypot(x / 1.25, y) / r; if (q > 1.7) continue;
        const f = q < 0.55 ? q / 0.55 : Math.max(0, (1.7 - q) / 1.15);   // nothing inside the opening; most at the lid's edge
        w[i * 3 + 1] -= k * 0.14 * r * f * f;
      }
    }
  }
  // Eyes looking down stay open: with a gaze set below level, each upper lid's edge is kept at or above the top of that
  // eye's iris, however far the expression and the build's own droop would bring it down (the lid is lifted back along
  // its own closing unit, data's xp-eye-*-closure). w: positions in decimetres, after the morphs.
  lidsClear(w) {
    const B = this.B, st = this.state; if (!st.gaze) return;
    const g = gazeOf(st), lids = (B._lids ||= ['l', 'r'].map((k) => {
      const t = B.targets.get(`xp-eye-${k === 'l' ? 'left' : 'right'}-closure`); if (!t) return null;
      let apex = -1, dy = 0; for (let j = 0; j < t.idx.length; j++) if (t.d[j * 3 + 1] < dy) { dy = t.d[j * 3 + 1]; apex = j; }   // the lid's edge: what the unit lowers most
      return apex < 0 ? null : { t, v: t.idx[apex], dy };
    }));
    for (const [k, s, L] of [['l', 'L', lids[0]], ['r', 'R', lids[1]]]) {
      const pitch = g[s][1]; if (!L || pitch >= 0) continue;
      const list = B.info.eyes[k], c = [0, 0, 0]; for (const i of list) for (let q = 0; q < 3; q++) c[q] += w[i * 3 + q] / list.length;
      let r = 0; for (const i of list) r += Math.hypot(w[i * 3] - c[0], w[i * 3 + 1] - c[1], w[i * 3 + 2] - c[2]) / list.length;
      const irisTop = c[1] + 0.97 * r * Math.sin(pitch + 0.52) + 0.03 * r, y = w[L.v * 3 + 1];   // (eyes.js: the iris reaches 0.165 of the way round from the front)
      if (y >= irisTop) continue;
      const back = Math.min(1.5, (irisTop - y) / -L.dy), { d, idx } = L.t;   // lift the lid back along its closing unit
      for (let j = 0; j < idx.length; j++) { const i = idx[j] * 3; w[i] -= back * d[j * 3]; w[i + 1] -= back * d[j * 3 + 1]; w[i + 2] -= back * d[j * 3 + 2]; }
    }
  }
  // Under the undersuit the body reads as cloth, not paint: the covered skin is smoothed so small modelled detail does
  // not show through, and stands a hair proud of the body. The
  // covered region follows the skin's coverage (skin.set({ suitOn, suitCover })), with a soft edge.
  clothe(w) {
    const B = this.B, T = B.T, cov = this.skin.userData.cover || {}, N = B.N, R = B.rest, J = this.skin.userData.u.uJoints.value;
    if (!cov.on) return;
    const mask = (this._mask ||= new Float32Array(N)), key = `${cov.torso}|${cov.arms}|${cov.legs}|${cov.nappy}`;
    if (this._maskKey !== key) {
      this._maskKey = key;
      const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let i = 0; i < N; i++) {
        if (!B.inBody[i]) { mask[i] = 0; continue; }
        const x = Math.abs(R[i * 3]), y = R[i * 3 + 1], arm = B.armW[i] / 255;
        const top = 1.05 - 0.12 * ss(0, 1.2, x), hem = cov.legs >= 1 ? J.z : -2.35 + 0.18 * ss(0.4, 1.6, x);
        let m = ss(hem - 0.1, hem + 0.1, y) * (1 - ss(top - 0.1, top + 0.1, y)) * (1 - ss(0.25, 0.6, arm));
        if (cov.torso) m = Math.max(m, ss(top - 0.15, top, y) * (1 - ss(J.w - 0.1, J.w + 0.05, y)) * (1 - ss(1.6, 1.78, x)) * (1 - ss(0.5, 0.7, arm)));
        if (cov.arms > 0) { const end = cov.arms >= 0.75 ? J.y - 0.25 : J.x + 0.2; m = Math.max(m, ss(0.25, 0.6, arm) * (1 - ss(end - 0.1, end + 0.05, x))); }
        if (cov.nappy) { const nHem = -0.95 + 0.6 * ss(0.4, 1.6, x), nTop = 0.86 - 0.1 * ss(0, 1.2, x); m = ss(nHem - 0.03, nHem + 0.03, y) * (1 - ss(nTop - 0.03, nTop + 0.03, y)) * (1 - ss(0.25, 0.6, arm)); }   // (skin.js: the nappy)
        mask[i] = m;
      }
      // reach: only vertices with some cover are worked; collect them once
      const list = []; for (let i = 0; i < N; i++) if (mask[i] > 0.01) list.push(i); this._maskList = Uint32Array.from(list);
    }
    // Smooth over a fixed reach in the body's own units, not over mesh neighbours: an average of the surface round each
    // covered point, every point weighted by the area it stands for and by a Gaussian of its distance, applied along the
    // normal only. Mesh density then makes no difference (neighbour smoothing shrinks coarse areas faster than fine
    // ones, which leaves fine detail standing proud). Details a few centimetres across go; bigger forms stay.
    const list = this._maskList, sig = cov.torso ? 0.17 : 0.13, reach = sig * 2.2, cell = reach;   // decimetres
    for (let pass = 0; pass < (cov.torso ? 2 : 1); pass++) {
    const nrm = quadNormals(w, B.quads, N, this.n0), area = (this._area ||= new Float32Array(N));
    area.fill(0);
    for (let f = 0; f < B.quads.length; f += 4) { const a = B.quads[f] * 3, b2 = B.quads[f + 1] * 3, c = B.quads[f + 2] * 3, d2 = B.quads[f + 3] * 3; const ux = w[c] - w[a], uy = w[c + 1] - w[a + 1], uz = w[c + 2] - w[a + 2], vx = w[d2] - w[b2], vy = w[d2 + 1] - w[b2 + 1], vz = w[d2 + 2] - w[b2 + 2]; const cxx = uy * vz - uz * vy, cyy = uz * vx - ux * vz, czz = ux * vy - uy * vx, A = 0.125 * Math.sqrt(cxx * cxx + cyy * cyy + czz * czz); area[B.quads[f]] += A; area[B.quads[f + 1]] += A; area[B.quads[f + 2]] += A; area[B.quads[f + 3]] += A; }
    const grid = new Map(), K = (a, b, c) => ((a + 512) * 1024 + (b + 512)) * 1024 + (c + 512), keyOf = (x, y, z) => K(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell));
    for (let i = 0; i < N; i++) if (B.inBody[i] && B.armW[i] < 140) { const k = keyOf(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(i); }
    const out = (this._out ||= new Float32Array(N)), sn = (this._sn ||= new Float32Array(N * 3));
    for (const v of list) {
      const px = w[v * 3], py = w[v * 3 + 1], pz = w[v * 3 + 2], nx = nrm[v * 3], ny = nrm[v * 3 + 1], nz = nrm[v * 3 + 2], cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell);
      let sw = 0, qx = 0, qy = 0, qz = 0, mx = 0, my = 0, mz = 0;
      for (let a = -1; a <= 1; a++) for (let b3 = -1; b3 <= 1; b3++) for (let c = -1; c <= 1; c++) {
        const arr = grid.get(K(cx + a, cy + b3, cz + c)); if (!arr) continue;
        for (const u of arr) {
          const dx = w[u * 3] - px, dy = w[u * 3 + 1] - py, dz = w[u * 3 + 2] - pz, r2 = dx * dx + dy * dy + dz * dz; if (r2 > reach * reach) continue;
          if (nx * nrm[u * 3] + ny * nrm[u * 3 + 1] + nz * nrm[u * 3 + 2] < 0.2) continue;   // not the far side of a thin part
          const wt = area[u] * Math.exp(-r2 / (2 * sig * sig)); sw += wt; qx += wt * dx; qy += wt * dy; qz += wt * dz; mx += wt * nrm[u * 3]; my += wt * nrm[u * 3 + 1]; mz += wt * nrm[u * 3 + 2];
        }
      }
      // project onto the local plane: through the weighted centroid, square to the weighted normal (a tiny feature's
      // faces all land on one plane, so nothing folds)
      const ml = Math.sqrt(mx * mx + my * my + mz * mz) || 1; mx /= ml; my /= ml; mz /= ml;
      const dd = sw > 0 ? (qx * mx + qy * my + qz * mz) / sw : 0;
      out[v] = dd; sn[v * 3] = mx; sn[v * 3 + 1] = my; sn[v * 3 + 2] = mz;
    }
    for (const v of list) { const a = mask[v] * out[v]; w[v * 3] += sn[v * 3] * a; w[v * 3 + 1] += sn[v * 3 + 1] * a; w[v * 3 + 2] += sn[v * 3 + 2] * a; }
    }
    const n = quadNormals(w, B.quads, N, this.n0);
    const proud = cov.nappy ? 0.07 : 0.012;   // about 1 mm proud; a nappy, padded, well out
    for (const v of list) { const a = proud * mask[v]; w[v * 3] += n[v * 3] * a; w[v * 3 + 1] += n[v * 3 + 1] * a; w[v * 3 + 2] += n[v * 3 + 2] * a; }
  }
  // Lower the arms from the base's A-pose: our own skinning on the CC0 skeleton weights (data/skin.bin says how much of
  // each vertex follows the upper arm, the forearm, the fingers and the thumb). The upper arm swings down about the
  // shoulder to hang ARM_DEG from the side; the forearm hangs with the elbow soft (ELBOW_DEG forward) and turns so the
  // palm faces the thigh, the turn spread along the forearm; the fingers curl loosely toward the palm. k blends from
  // the A-pose (0) to that (1).
  pose(w, k) {
    const B = this.B, ctr = (n) => { const l = B.info.joints[n], c = new THREE.Vector3(); for (const i of l) c.x += w[i * 3] / l.length, c.y += w[i * 3 + 1] / l.length, c.z += w[i * 3 + 2] / l.length; return c; };
    const I = new THREE.Quaternion(), v = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), rad = Math.PI / 180;
    for (const [mh, sx] of [['l', B.marks.side], ['r', -B.marks.side]]) {
      const S = ctr(mh + '-shoulder'), E = ctr(mh + '-elbow'), Wr = ctr(mh + '-hand'), u = E.clone().sub(S).normalize();
      const t = new THREE.Vector3(sx * Math.sin(ARM_DEG * rad), -Math.cos(ARM_DEG * rad), 0.04).normalize();
      const q1 = new THREE.Quaternion().slerpQuaternions(I, new THREE.Quaternion().setFromUnitVectors(u, t), k);
      const E1 = E.clone().sub(S).applyQuaternion(q1).add(S), W1 = Wr.clone().sub(S).applyQuaternion(q1).add(S), f = W1.clone().sub(E1).normalize();
      const ft = new THREE.Vector3(sx * Math.sin(3 * rad), -Math.cos(ELBOW_DEG * rad), Math.sin(ELBOW_DEG * rad)).normalize();
      const q2 = new THREE.Quaternion().slerpQuaternions(I, new THREE.Quaternion().setFromUnitVectors(f, ft), k);
      const Lf = E.distanceTo(Wr), W2 = E1.clone().addScaledVector(ft.clone().lerp(f, 1 - k).normalize(), Lf);
      // the palm: the flat direction of the hand in the rest pose (palm down there), carried through the two turns
      // (measured on the current shape, before posing, so it holds for every build)
      const hp = (() => {
        const pts = []; for (let i = 0; i < B.N; i++) if (B.foreW[i] > 250 && B.rest[i * 3] * sx > 0) { const dx = w[i * 3] - Wr.x, dy = w[i * 3 + 1] - Wr.y, dz = w[i * 3 + 2] - Wr.z; if (dx * (Wr.x - E.x) + dy * (Wr.y - E.y) + dz * (Wr.z - E.z) > 0) pts.push([w[i * 3], w[i * 3 + 1], w[i * 3 + 2]]); }
        const c = [0, 0, 0]; for (const q of pts) for (let j = 0; j < 3; j++) c[j] += q[j] / pts.length;
        const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const q of pts) for (let a = 0; a < 3; a++) for (let b2 = 0; b2 < 3; b2++) C[a][b2] += (q[a] - c[a]) * (q[b2] - c[b2]);
        const tr = C[0][0] + C[1][1] + C[2][2]; let x = [0.3, 1, 0.2];   // the smallest axis: the largest of (tr - C)
        for (let it = 0; it < 60; it++) { const y = [0, 1, 2].map((a) => tr * x[a] - (C[a][0] * x[0] + C[a][1] * x[1] + C[a][2] * x[2])); const l = Math.hypot(...y); x = y.map((q) => q / l); }
        const n = new THREE.Vector3(...x); if (n.y > 0) n.negate(); return n;   // palm down in the rest pose
      })();
      const n1 = hp.clone().applyQuaternion(q1).applyQuaternion(q2), axisT = ft.clone().lerp(f, 1 - k).normalize();
      const want = new THREE.Vector3(-sx, 0, 0.15).normalize(), tw0 = this.state.twist ?? 1, proj = (a) => a.clone().addScaledVector(axisT, -a.dot(axisT)).normalize();
      const a0 = proj(n1), a1 = proj(want), twist = Math.atan2(new THREE.Vector3().crossVectors(a0, a1).dot(axisT), a0.dot(a1)) * k * tw0;
      const palmN = n1.clone().applyAxisAngle(axisT, twist); palmN.addScaledVector(axisT, -palmN.dot(axisT)).normalize();
      // the knuckle line: where the fingers begin along the hand
      // the knuckle line, measured on the current shape: a little way into the fingers' own vertices (their first tenth)
      const sf = []; for (let i = 0; i < B.N; i++) if (B.fingW[i] > 200 && B.rest[i * 3] * sx > 0) sf.push(((w[i * 3] - Wr.x) * (Wr.x - E.x) + (w[i * 3 + 1] - Wr.y) * (Wr.y - E.y) + (w[i * 3 + 2] - Wr.z) * (Wr.z - E.z)) / Lf);
      sf.sort((a, b2) => a - b2); const s0 = sf.length ? sf[Math.floor(sf.length * 0.1)] : 0.9;
      const K = W2.clone().addScaledVector(axisT, s0), kap = (CURL * (this.state.curl ?? 1)) / 0.75;   // curvature, per decimetre past the knuckles
      const tq = new THREE.Quaternion();
      for (let i = 0; i < B.N; i++) {
        const aw = B.armW[i]; if (!aw || B.rest[i * 3] * sx <= 0) continue;
        const A = aw / 255, F = B.foreW[i] / 255; v.set(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]);
        p1.copy(v).sub(S).applyQuaternion(q1).add(S); p2.copy(p1).sub(E1).applyQuaternion(q2).add(E1);
        let x = v.x * (1 - A) + p1.x * (A - F) + p2.x * F, y = v.y * (1 - A) + p1.y * (A - F) + p2.y * F, z = v.z * (1 - A) + p1.z * (A - F) + p2.z * F;
        if (F > 0) {   // the forearm's turn, growing from the elbow to the wrist
          const along = Math.min(1, Math.max(0, ((x - E1.x) * axisT.x + (y - E1.y) * axisT.y + (z - E1.z) * axisT.z) / Lf)), ang = twist * F * Math.min(1, along * 1.15);
          if (Math.abs(ang) > 1e-4) { tq.setFromAxisAngle(axisT, ang); p1.set(x - E1.x, y - E1.y, z - E1.z).applyQuaternion(tq); x = p1.x + E1.x; y = p1.y + E1.y; z = p1.z + E1.z; }
        }
        const cw = (B.fingW[i] + 0.35 * B.thumbW[i]) / 255;
        if (cw > 0 && k > 0) {   // the fingers bend toward the palm, more the further past the knuckles
          const dx = x - K.x, dy = y - K.y, dz = z - K.z, s = dx * axisT.x + dy * axisT.y + dz * axisT.z;
          if (s > 0) {
            const h = dx * palmN.x + dy * palmN.y + dz * palmN.z, th = kap * s * cw * k, ca = Math.cos(th), sa = Math.sin(th);
            const sAlong = (s - 0) * (th > 1e-5 ? sa / th : 1), sUp = th > 1e-5 ? (s * (1 - ca)) / th : 0;
            const rx = dx - s * axisT.x - h * palmN.x, ry = dy - s * axisT.y - h * palmN.y, rz = dz - s * axisT.z - h * palmN.z;   // across the hand: unchanged
            x = K.x + rx + axisT.x * (sAlong - h * sa) + palmN.x * (sUp + h * ca);
            y = K.y + ry + axisT.y * (sAlong - h * sa) + palmN.y * (sUp + h * ca);
            z = K.z + rz + axisT.z * (sAlong - h * sa) + palmN.z * (sUp + h * ca);
          }
        }
        w[i * 3] = x; w[i * 3 + 1] = y; w[i * 3 + 2] = z;
      }
    }
  }
  // the head's vertices (anything a face or head target moves), found once
  _headSet() { if (!this.__head) { const h = new Set(); for (const [, , , , , lo, hi] of [...SLIDERS.face, ...SLIDERS.head]) for (const n of [lo, hi]) { const t = n && this.B.targets.get(n); if (t) for (const i of t.idx) h.add(i); } for (const t of this.extra.values()) for (const i of t.idx) h.add(i); for (const [n, t] of this.B.targets) if (n.startsWith('xp-')) for (const i of t.idx) h.add(i); for (const i of this.B.regions.head) h.add(i); this.__head = h; } return this.__head; }
  // how hollow or proud the surface is round each vertex, fine and broad: creases and hollows shade, ridges catch light
  cavity() {
    const B = this.B, T = B.T, p = this.p0, n = quadNormals(p, B.quads, B.N, this.n0), c = this.cav0, N = B.N, tmp = this.tmp;
    for (let v = 0; v < N; v++) {
      let s = 0, k0 = T.veo[v], k1 = T.veo[v + 1];
      for (let k = k0; k < k1; k++) { const e = T.ve[k], u = T.EV[e * 2] === v ? T.EV[e * 2 + 1] : T.EV[e * 2]; const dx = p[u * 3] - p[v * 3], dy = p[u * 3 + 1] - p[v * 3 + 1], dz = p[u * 3 + 2] - p[v * 3 + 2]; s += (n[v * 3] * dx + n[v * 3 + 1] * dy + n[v * 3 + 2] * dz) / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1); }
      c[v * 2] = k1 > k0 ? s / (k1 - k0) : 0;
    }
    for (let v = 0; v < N; v++) tmp[v] = c[v * 2];
    for (let it = 0; it < 12; it++) {   // the broad one: the fine one, spread out
      for (let v = 0; v < N; v++) { let s = tmp[v], m = 1; for (let k = T.veo[v]; k < T.veo[v + 1]; k++) { const e = T.ve[k]; s += tmp[T.EV[e * 2] === v ? T.EV[e * 2 + 1] : T.EV[e * 2]]; m++; } c[v * 2 + 1] = s / m; }
      for (let v = 0; v < N; v++) tmp[v] = c[v * 2 + 1];
    }
  }
  // a named point after the morphs: position, outward normal, a tangent toward the crown, and a local scale (metres)
  landmark(name) {
    const B = this.B, i = B.marks.L[name]; if (i === undefined || i < 0) return null;
    const g = this.geometry, P = g.attributes.position.array, Nn = g.attributes.normal.array;
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n = [Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]];
    const c = B.marks.L.crown, toC = [P[c * 3] - p[0], P[c * 3 + 1] - p[1], P[c * 3 + 2] - p[2]], dn = toC[0] * n[0] + toC[1] * n[1] + toC[2] * n[2];
    _v.set(toC[0] - dn * n[0], toC[1] - dn * n[1], toC[2] - dn * n[2]); if (_v.lengthSq() < 1e-10) _v.set(0, 1, 0); _v.normalize();
    const tl = B.marks.L.templeL, tr = B.marks.L.templeR, s = Math.hypot(P[tl * 3] - P[tr * 3], P[tl * 3 + 1] - P[tr * 3 + 1], P[tl * 3 + 2] - P[tr * 3 + 2]);
    return { p, n, up: [_v.x, _v.y, _v.z], s, i };
  }
  joint(name) { const list = this.B.marks.J[name]; if (!list) return null; const c = [0, 0, 0]; for (const i of list) for (let k = 0; k < 3; k++) c[k] += this.p0[i * 3 + k] / list.length; return c; }
  get landmarks() { return Object.keys(this.B.marks.L); }
  get regions() { return Object.keys(this.B.regions); }
  // the vertex numbers of a region on the live mesh (subdivided: a new vertex belongs when all its parents do)
  region(name) {
    const base = this.B.regions[name]; if (!base) return null;
    if (!this.sub) return base;
    const T = this.B.T, inR = new Uint8Array(T.N); for (const i of base) inR[i] = 1;
    const out = [...base];
    for (let e = 0; e < T.E; e++) if (inR[T.EV[e * 2]] && inR[T.EV[e * 2 + 1]]) out.push(T.N + e);
    for (let f = 0; f < T.F; f++) if (inR[T.quads[f * 4]] && inR[T.quads[f * 4 + 1]] && inR[T.quads[f * 4 + 2]] && inR[T.quads[f * 4 + 3]]) out.push(T.N + T.E + f);
    return Uint32Array.from(out);
  }
  get surface() { const g = this.geometry; return { position: g.attributes.position.array, normal: g.attributes.normal.array, index: g.index.array, rest: g.attributes.aRest.array }; }
}
function quadIndex(q) { const out = new Uint32Array(q.length / 4 * 6); for (let f = 0, o = 0; f < q.length; f += 4, o += 6) { out[o] = q[f]; out[o + 1] = q[f + 1]; out[o + 2] = q[f + 2]; out[o + 3] = q[f]; out[o + 4] = q[f + 2]; out[o + 5] = q[f + 3]; } return out; }
