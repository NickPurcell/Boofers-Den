// Human base: the face's expressions. Our own code over MakeHuman's CC0 expression units (data/NOTICE.md): one morph
// target per muscle action, named as MakeHuman names them ('mouth-corner-puller', 'eyebrows-left-down', ...), stored in
// the data as 'xp-' + that name. An expression is a set of those units with a strength each; the figure blends them
// into its shape on every update, on top of the body and face sliders, so it works on any build and species.
//
//   fig.set({ face: 'grin' }).update();                          // a named expression (EXPRESSIONS), at full strength
//   fig.set({ face: 'glare', faceK: 0.6 }).update();             // or part of it (up to 1.5: further than made)
//   fig.set({ face: { 'mouth-corner-puller': 0.8, 'eye-left-slit': 0.4 } }).update();   // or units directly
//   fig.set({ face: 'maniac', eyesWide: 1 }).update();          // the eyes kept wide open, the cheeks bunched below (base.js)
//   fig.set({ gaze: { L: [yaw, pitch], R: [yaw, pitch] } }).update();   // each eye's aim, radians: yaw + to the
//                                                                      // figure's left, pitch + up; the lids follow
// Left and right are the figure's own (its left is +x).

export const UNITS = ['eye-left-closure', 'eye-left-opened-up', 'eye-left-slit', 'eye-right-closure', 'eye-right-opened-up', 'eye-right-slit',
  'eyebrows-left-down', 'eyebrows-left-extern-up', 'eyebrows-left-inner-up', 'eyebrows-left-up',
  'eyebrows-right-down', 'eyebrows-right-extern-up', 'eyebrows-right-inner-up', 'eyebrows-right-up',
  'mouth-compression', 'mouth-corner-puller', 'mouth-depression-retraction', 'mouth-depression', 'mouth-elevation',
  'mouth-eversion', 'mouth-open', 'mouth-parling', 'mouth-part-later', 'mouth-protusion', 'mouth-pursing',
  'mouth-retraction', 'mouth-upward-retraction', 'neck-platysma', 'nose-compression', 'nose-depression',
  'nose-left-dilatation', 'nose-left-elevation', 'nose-right-dilatation', 'nose-right-elevation'];
const KNOWN = new Set(UNITS);
const both = (u, k) => ({ [u.replace('*', 'left')]: k, [u.replace('*', 'right')]: k });

// The expressions the edit asks for (tuned by eye on the long lens, front, three-quarter and profile)
export const EXPRESSIONS = {
  // a huge toothy grin: the corners pulled up and out hard, the lips drawn back off the teeth, the cheeks bunched up
  // under eyes held wide
  grin: { 'mouth-corner-puller': 1.5, 'mouth-upward-retraction': 0.85, 'mouth-depression-retraction': 0.6, 'mouth-elevation': 0.2, ...both('eye-*-opened-up', 0.6), ...both('eyebrows-*-up', 0.3), ...both('nose-*-elevation', 0.45) },
  // the grin pushed as far as it goes: the mouth near ear to ear, the cheeks bunched up under eyes held wide open
  maniac: { 'mouth-corner-puller': 1.5, 'mouth-upward-retraction': 1.2, 'mouth-depression-retraction': 1, 'mouth-elevation': 0.45, 'mouth-retraction': 0.5, ...both('eye-*-opened-up', 1.1), ...both('eyebrows-*-up', 0.55), ...both('nose-*-elevation', 0.8), ...both('nose-*-dilatation', 0.5) },
  // a glare: brows driven down and in, lids narrowed, a faint one-sided smirk (head down and eyes up are the pose's)
  glare: { ...both('eyebrows-*-down', 1), 'nose-compression': 0.4, ...both('eye-*-slit', 0.45), 'mouth-compression': 0.35, 'mouth-corner-puller': 0.25 },
  // sly: half-lidded, a closed-mouth smile a little higher on one side
  sly: { ...both('eye-*-closure', 0.42), 'mouth-corner-puller': 0.45, 'mouth-compression': 0.3, 'eyebrows-left-extern-up': 0.35 },
  // stern: heavy lids, brows level and low, the mouth pressed flat
  stern: { ...both('eye-*-closure', 0.32), ...both('eyebrows-*-down', 0.45), 'mouth-compression': 0.55, 'mouth-depression': 0.2 },
};

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// The units and their strengths for a state: the expression (a name or units), scaled by faceK, and the lids following
// the gaze (looking down lowers the upper lid, looking up lifts it), each clamped to 0..1. Names not known are ignored
// (own keys only: a face can come from a look someone else wrote).
export function faceUnits(state) {
  // (a unit pulls one way; past 1 it is pushed further than MakeHuman made it, up to half again)
  const out = new Map(), add = (u, w) => { if (KNOWN.has(u) && Number.isFinite(w) && w > 0) out.set(u, clamp((out.get(u) || 0) + w, 0, 1.5)); };
  const f = state.face, k = Number.isFinite(state.faceK) ? clamp(state.faceK, 0, 1.5) : 1;   // (past 1: further than made, to half again)
  const units = typeof f === 'string' ? (Object.prototype.hasOwnProperty.call(EXPRESSIONS, f) ? EXPRESSIONS[f] : null) : f && typeof f === 'object' ? f : null;
  if (units) for (const u of Object.keys(units)) if (Object.prototype.hasOwnProperty.call(units, u)) add(u, Number(units[u]) * k);
  // A baby's smile is not a grown one made small. The cheeks round up into balls under the eyes and push the eyes into
  // crescents, the skin stays smooth and the mouth opens wide and soft, the lips full (gums, not teeth). The units that
  // draw the lips back or pull the corners hard fold a baby's full little face into pleats, so for the young (age -0.6
  // to -0.9 and below) a smile is made again: the corners pulled gently, the mouth open, the lower lids up; the cheeks'
  // volume comes from the face's own cheek shape (out.cheeks, base.js weights)
  const young = Math.max(0, -(Number.isFinite(state.age) ? state.age : 0)), b = young <= 0.6 ? 0 : young >= 0.9 ? 1 : ((young - 0.6) / 0.3) ** 2 * (3 - 2 * (young - 0.6) / 0.3);
  out.cheeks = 0;
  if (b > 0) {
    // (a smirk is not a smile: below a corner pull of 0.4 nothing changes)
    const cp = out.get('mouth-corner-puller') || 0, smile = cp <= 0.4 ? 0 : cp >= 1.2 ? 1 : ((cp - 0.4) / 0.8) ** 2 * (3 - 2 * (cp - 0.4) / 0.8);
    for (const u of ['mouth-upward-retraction', 'mouth-depression-retraction', 'mouth-part-later', 'mouth-elevation', 'nose-left-elevation', 'nose-right-elevation']) if (out.has(u)) { const v = out.get(u) * (1 - b); if (v > 0) out.set(u, v); else out.delete(u); }
    if (smile > 0) out.set('mouth-corner-puller', cp * (1 - 0.6 * b * smile));
    if (smile > 0) { add('mouth-open', 0.5 * b * smile); add('mouth-parling', 0.4 * b * smile); add('eye-left-slit', 0.55 * b * smile); add('eye-right-slit', 0.55 * b * smile); out.cheeks = 0.5 * b * smile; }
  }
  const g = gazeOf(state);
  for (const [s, side] of [['L', 'left'], ['R', 'right']]) {
    const pitch = g[s][1];
    if (pitch < 0) add(`eye-${side}-closure`, Math.min(0.3, -pitch * 0.55));   // (the lid follows, the iris stays in sight)
    else if (pitch > 0) add(`eye-${side}-opened-up`, Math.min(0.6, pitch * 1.2));
  }
  return out;
}
// each eye's aim, [yaw, pitch] in radians, read strictly (anything else is straight ahead), within what an eye turns
export function gazeOf(state) {
  const g = state.gaze, read = (v) => (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? [clamp(v[0], -0.7, 0.7), clamp(v[1], -0.5, 0.45)] : [0, 0]);
  return g && typeof g === 'object' ? { L: read(g.L), R: read(g.R) } : { L: [0, 0], R: [0, 0] };
}
