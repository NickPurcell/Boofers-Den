// Human base: the teeth and the dark of the mouth, our own. Two arches of rounded teeth (incisors broad at the front,
// narrowing to the canines, then the premolars and molars running back), a gum line over each, and a dark cavity behind
// them, so a mouth that opens shows teeth and shadow rather than the inside of the head. Placed on every update from the
// mouth's corners and the front of the lips after the morphs, in the head's own frame; the lower arch drops and tips with
// the jaw as far as the expression's units carry the chin (face.js). Behind closed lips none of it shows.
import * as THREE from 'three';
import { faceUnits } from './face.js';

// a box with rounded edges and corners: a fine box whose every point is pulled in to an inner box and pushed back out by r
function roundedBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5), P = g.attributes.position, hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).multiply(new THREE.Vector3(w, h, d));
    const c = new THREE.Vector3(Math.max(-hw, Math.min(hw, v.x)), Math.max(-hh, Math.min(hh, v.y)), Math.max(-hd, Math.min(hd, v.z)));
    const o = v.clone().sub(c); if (o.lengthSq() > 1e-12) o.setLength(r); P.setXYZ(i, c.x + o.x, c.y + o.y, c.z + o.z);
  }
  g.computeVertexNormals(); return g;
}
// geometries into one
function merge(list) {
  let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3).fill(1), idx = new Uint32Array(m); let o = 0, q = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.color) col.set(g.attributes.color.array, o * 3); for (let k = 0; k < g.index.count; k++) idx[q++] = g.index.array[k] + o; o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
// One arch in its own unit frame: x across, y up (the biting edge at y = 0, the gum toward +y for the upper, -y for the
// lower), z forward (the front teeth at z = 0, the arch curving back); sizes in the arch's half-width. Per side from the
// middle: central incisor, lateral, canine, two premolars, two molars, [width, height, depth], set edge to edge along the
// arch by its own length.
const TEETH = [[0.4, 0.62, 0.24], [0.32, 0.54, 0.24], [0.34, 0.6, 0.28], [0.3, 0.46, 0.34], [0.3, 0.44, 0.34], [0.4, 0.4, 0.38], [0.4, 0.38, 0.38]];
// the arch's line: a half-ellipse (1 across, 1.25 deep) running on straight back; points by length along it from the middle
function archLine() {
  const pts = [[0, 0]]; for (let k = 1; k <= 60; k++) { const t = (k / 60) * (Math.PI / 2); pts.push([Math.sin(t), -(1 - Math.cos(t)) * 1.25]); }
  for (let k = 1; k <= 10; k++) pts.push([1, -1.25 - k * 0.15]);
  const len = [0]; for (let k = 1; k < pts.length; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  return (s) => { let k = 1; while (k < pts.length - 1 && len[k] < s) k++; const f = (s - len[k - 1]) / (len[k] - len[k - 1]), x = pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * f, z = pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * f; return { x, z, ang: Math.atan2(-(pts[k][1] - pts[k - 1][1]), pts[k][0] - pts[k - 1][0]) }; };   // (ang: the tangent's turn from +x toward -z)
}
const LINE = archLine();
function arch(upper) {
  const parts = [], dir = upper ? 1 : -1;
  for (const s of [1, -1]) {
    let at = 0;
    for (const [wd, ht, dp] of TEETH) {
      const c = LINE(at + wd / 2), h = ht * (upper ? 1 : 0.86), w = wd * (upper ? 1 : 0.86);
      const g = roundedBox(w * 1.02, h, dp, Math.min(w, dp) * 0.42);   // (rounded fronts; a touch wide, so neighbours meet)
      // the enamel's colour: no two teeth quite alike, a little more ivory toward the gum and toward the back
      const P = g.attributes.position, col = new Float32Array(P.count * 3), tint = 0.93 + 0.07 * Math.abs(Math.sin(parts.length * 12.9898 + (upper ? 1.7 : 4.1)));
      for (let i = 0; i < P.count; i++) { const up = Math.min(1, Math.max(0, (P.getY(i) / h) + 0.5)), b = tint * (1 - 0.1 * up) * (1 - 0.06 * Math.min(1, at)); col.set([b, b * 0.965, b * 0.88], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.translate(0, (dir * h) / 2, 0); g.rotateY(s * c.ang); g.translate(s * c.x, 0, c.z); parts.push(g);
      at += wd;
    }
  }
  // the gum: a band along the arch over the roots
  const gum = []; for (let k = -20; k <= 20; k++) { const c = LINE(Math.abs(k) / 20 * 2.3); gum.push(new THREE.Vector3(Math.sign(k) * c.x, dir * 0.5, c.z - 0.04)); }
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gum), 64, 0.1, 8, false);
  return { teeth: merge(parts), gum: tube };
}

export function makeTeeth() {
  const group = new THREE.Group(); group.name = 'teeth';
  const enamel = new THREE.MeshPhysicalMaterial({ color: 0xe6dcc8, vertexColors: true, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const gumMat = new THREE.MeshStandardMaterial({ color: 0x8a3a3c, roughness: 0.55 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x140506 });
  const up = arch(true), lo = arch(false);
  const upper = new THREE.Group(), lower = new THREE.Group(), milk = new THREE.Group();
  upper.add(new THREE.Mesh(up.teeth, enamel), new THREE.Mesh(up.gum, gumMat)); lower.add(new THREE.Mesh(lo.teeth, enamel), new THREE.Mesh(lo.gum, gumMat));
  // a baby's: the gums bare but for two small front teeth (state.babyTeeth), set on the lower arch's frame where an open
  // little mouth shows them
  { const t = merge([-1, 1].map((s) => roundedBox(0.42, 0.42, 0.2, 0.08).translate(s * 0.22, 0.12, 0.08))); milk.add(new THREE.Mesh(t, enamel)); }
  lower.add(milk);
  // the dark of the mouth: an ellipsoid filling the cavity behind the front teeth
  const cave = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), dark);
  group.add(upper, lower, cave);
  for (const o of [upper, lower, cave, milk]) o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = true; } });
  let mid = null, seam = null;
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), O = new THREE.Vector3();
  return {
    group, upper, lower, cave,
    // after the figure's update: fig.landmark, fig.headFrame, fig.p0 (metres) and the expression's units
    place(fig) {
      const B = fig.B, L = B.marks.L, p = fig.p0;
      if (mid === null) {   // the front of the lips on the middle line, found once in the unmorphed mesh
        let best = -1, bz = -Infinity; for (let i = 0; i < B.N; i++) if (B.inBody[i] && B.lip[i] > 0.25 && Math.abs(B.rest[i * 3]) < 0.03 && B.rest[i * 3 + 2] > bz) { bz = B.rest[i * 3 + 2]; best = i; }
        mid = best;
        // the lips' seam on the middle line: the lowest point of the upper lip and the highest of the lower, at the front.
        // Which lip a point is on, the data says: opening the mouth (its own unit) carries the lower lip down, not the upper
        const fz = B.rest[best * 3 + 2], open = B.targets.get('xp-mouth-open'), drop = new Map();
        if (open) for (let j = 0; j < open.idx.length; j++) drop.set(open.idx[j], open.d[j * 3 + 1]);
        let up = -1, uy = Infinity, dn = -1, dy = -Infinity;
        for (let i = 0; i < B.N; i++) {
          if (!B.inBody[i] || B.lip[i] < 0.2 || Math.abs(B.rest[i * 3]) > 0.03 || B.rest[i * 3 + 2] < fz - 0.09) continue;
          const y = B.rest[i * 3 + 1], dd = drop.get(i) || 0;
          if (dd > -0.05 && y < uy) { uy = y; up = i; } else if (dd < -0.2 && y > dy) { dy = y; dn = i; }
        }
        seam = up >= 0 && dn >= 0 ? [up, dn] : null;
      }
      // a baby (base.js: age -0.75 and younger): no grown teeth; two milk teeth if asked for
      const baby = (fig.state.age ?? 0) < -0.75;
      for (const m of [...upper.children, ...lower.children]) if (m !== milk) m.visible = !baby; milk.visible = baby && !!fig.state.babyTeeth;
      const F = fig.headFrame(), at = (i) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      // the head's own axes: across from the eyes, and the figure's up and forward made square to it (the head frame's own
      // up points at the crown, which leans back)
      X.fromArray(F.x); Z.set(0, 0, 1).addScaledVector(X, -X.z).normalize(); Y.crossVectors(Z, X);
      const ml = at(L.mouthL), mr = at(L.mouthR), front = at(mid), k = F.scale / 0.0626;   // sized to the head by the eyes' spacing
      // the corners as the face had them before the expression (the arch is sized to the mouth, not to a grin's stretch)
      const units = faceUnits(fig.state), rest = (i) => { const v = at(i); for (const [u, w] of units) { const t = B.targets.get('xp-' + u); if (!t) continue; const j = t.idx.indexOf(i); if (j >= 0) v.addScaledVector(new THREE.Vector3(t.d[j * 3], t.d[j * 3 + 1], t.d[j * 3 + 2]), -w * 0.1 * (fig.faceLocal ? fig.faceLocal[i] : 1)); } return v; };
      const ml0 = rest(L.mouthL), mr0 = rest(L.mouthR), f0 = rest(mid), c0 = rest(L.chin), c1 = at(L.chin);
      // shown only once the lips part: at rest the base's lips stand a hair apart, and teeth there would read as a pale
      // line in the seam of a closed mouth
      if (seam) { const g0 = rest(seam[0]).y - rest(seam[1]).y, g = at(seam[0]).y - at(seam[1]).y; group.visible = g - g0 > 0.0012 * (F.scale / 0.0626); }
      O.copy(ml0).add(mr0).multiplyScalar(0.5);
      // the arch's half-width: sized to the mouth at rest, and spread a little as a grin stretches the mouth wide (so a
      // grin's teeth run on toward the corners rather than sit small in the middle)
      const a = Math.max(0.012 * k, ml0.distanceTo(mr0) * 0.42 + Math.max(0, ml.distanceTo(mr) - ml0.distanceTo(mr0)) * 0.3);
      const fz = f0.clone().sub(O).dot(Z) - 0.0105 * k;   // the front teeth this far ahead of the corners (behind the lip)
      const origin = O.clone().addScaledVector(Z, fz).addScaledVector(Y, -0.0012 * k);
      const basis = (s) => M.makeBasis(X.clone().multiplyScalar(a), Y.clone().multiplyScalar(s * a), Z.clone().multiplyScalar(a));
      basis(1).setPosition(origin); upper.matrix.copy(M); upper.matrixAutoUpdate = false; upper.matrixWorldNeedsUpdate = true;
      // the jaw: as far down and back as the expression has moved the chin, the lower teeth tipping open with it
      const drop = c1.clone().sub(c0), dy = drop.dot(Y), dz = drop.dot(Z), tip = Math.atan2(Math.max(0, -dy) * 0.9, 0.08 * k);
      // (closed, the lower front teeth sit just behind the upper and a little up behind them: a bite, no gap between)
      const lo0 = origin.clone().addScaledVector(Y, 0.0022 * k + dy * 0.8).addScaledVector(Z, -0.0024 * k + dz * 0.6);
      M.makeBasis(X.clone().multiplyScalar(a), Y.clone().applyAxisAngle(X, tip).multiplyScalar(a), Z.clone().applyAxisAngle(X, tip).multiplyScalar(a)).setPosition(lo0);
      lower.matrix.copy(M); lower.matrixAutoUpdate = false; lower.matrixWorldNeedsUpdate = true;
      // the cave: behind the front teeth, as wide as the arch, as tall as the mouth can open
      const cc = origin.clone().addScaledVector(Z, -a * 1.6 + dz * 0.6).addScaledVector(Y, dy * 0.45);   // (its front well behind the front teeth, upper and lower)
      cave.position.copy(cc); cave.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); cave.scale.set(a * 1.05, Math.max(0.006 * k, a * 0.42 - dy * 0.5), a * 1.0);
    },
  };
}
