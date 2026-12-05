// The human base's expressions (sections/guitar-goblin/human-base/face.js) over MakeHuman's CC0 expression units in the
// data: the named expressions use only units the data has; a face read from elsewhere keeps only known units, clamped,
// never touching Object.prototype; each eye's aim is read strictly; the units move only the head and neck.
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const HB = join(__dirname, "..", "sections", "guitar-goblin", "human-base");

test("every named expression uses only units the data carries", async () => {
  const F = await import(join(HB, "face.js")), info = JSON.parse(readFileSync(join(HB, "data", "mesh.json"), "utf8"));
  for (const u of F.UNITS) assert.ok(info.targets["xp-" + u], `the data has xp-${u}`);
  for (const n of ["grin", "maniac", "glare", "sly", "stern"]) {
    assert.ok(F.EXPRESSIONS[n], n);
    for (const [u, w] of Object.entries(F.EXPRESSIONS[n])) { assert.ok(F.UNITS.includes(u), `${n}: ${u}`); assert.ok(w > 0 && w <= 1.5, `${n}: ${u} ${w}`); }
  }
});

test("a face from elsewhere: known units only, clamped, scaled by faceK, no prototype names", async () => {
  const F = await import(join(HB, "face.js"));
  const grin = F.faceUnits({ face: "grin" }), half = F.faceUnits({ face: "grin", faceK: 0.5 });
  for (const [u, w] of grin) assert.ok(Math.abs(half.get(u) - w * 0.5) < 1e-9, u);
  for (const f of ["__proto__", "constructor", "toString", "nope", 7, null, [], () => 1]) assert.equal(F.faceUnits({ face: f }).size, 0, String(f));
  const m = F.faceUnits({ face: JSON.parse('{"__proto__": {"x": 1}, "constructor": 1, "mouth-open": 5, "mouth-pursing": -3, "eye-left-slit": "0.5", "nose-compression": NaN}'.replace("NaN", "null")) });
  assert.deepEqual([...m], [["mouth-open", 1.5], ["eye-left-slit", 0.5]]);
  assert.equal({}.x, undefined);
  assert.equal(F.faceUnits({ face: "grin", faceK: 9 }).get("mouth-corner-puller"), 1.5);
});

test("each eye's aim is read strictly and clamped; looking down lowers that lid, looking up lifts it", async () => {
  const F = await import(join(HB, "face.js"));
  assert.deepEqual(F.gazeOf({}), { L: [0, 0], R: [0, 0] });
  for (const g of [null, "left", { L: "x" }, { L: [1] }, { L: [NaN, 0] }, { L: [0, 0, 0] }]) assert.deepEqual(F.gazeOf({ gaze: g }).L, [0, 0], JSON.stringify(g));
  const g = F.gazeOf({ gaze: { L: [3, -3], R: [-0.2, 0.1] } });
  assert.deepEqual(g.L, [0.7, -0.5]); assert.deepEqual(g.R, [-0.2, 0.1]);
  const u = F.faceUnits({ gaze: { L: [0, -0.4], R: [0, 0.3] } });
  assert.ok(u.get("eye-left-closure") > 0.2 && !u.has("eye-right-closure") && u.get("eye-right-opened-up") > 0.2);
});

test("the expression units move only the head and the neck", async () => {
  const D = await import(join(HB, "derive.js"));
  const ab = (f) => { const b = readFileSync(join(HB, "data", f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const B = D.decode(JSON.parse(readFileSync(join(HB, "data", "mesh.json"), "utf8")), ab("mesh.bin"), ab("targets.bin"), ab("skin.bin"), ab("bones.bin"));
  const der = D.unpack(JSON.parse(readFileSync(join(HB, "data", "derived.json"), "utf8"))), chinY = B.rest[der.marks.L.chin * 3 + 1];
  for (const [n, t] of B.targets) {
    if (!n.startsWith("xp-")) continue;
    let low = Infinity; for (const i of t.idx) low = Math.min(low, B.rest[i * 3 + 1]);
    assert.ok(low > chinY - (n === "xp-neck-platysma" ? 2.6 : 0.9), `${n} reaches down to y ${low.toFixed(2)} dm (chin at ${chinY.toFixed(2)})`);
  }
  const notice = readFileSync(join(HB, "data", "NOTICE.md"), "utf8");
  assert.ok(notice.includes("targets/expression/units/"), "the NOTICE names the expression units");
});

test("the young: the data carries a baby and a child of each gender, the NOTICE names them, and a baby smiles with its mouth open", async () => {
  const F = await import(join(HB, "face.js")), info = JSON.parse(readFileSync(join(HB, "data", "mesh.json"), "utf8"));
  for (const g of ["female", "male"]) for (const a of ["baby", "child"]) assert.ok(info.targets[`${g}-${a}`], `${g}-${a}`);
  assert.ok(readFileSync(join(HB, "data", "NOTICE.md"), "utf8").includes("{baby,child}.target"));
  const grown = F.faceUnits({ face: "grin" }), baby = F.faceUnits({ face: "grin", age: -1 });
  assert.ok(grown.get("mouth-upward-retraction") > 0.5 && !(baby.get("mouth-upward-retraction") > 0.01), "a baby's lips are not drawn back");
  assert.ok(baby.get("mouth-open") > 0.2 && baby.get("mouth-corner-puller") < grown.get("mouth-corner-puller") && baby.get("eye-left-slit") > 0.3 && baby.cheeks > 0.3, "a baby's smile: the mouth open, the corners gentle, crescent eyes, cheeks up");
  assert.deepEqual([...F.faceUnits({ face: "glare", age: -1 })], [...F.faceUnits({ face: "glare" })], "a frown is the same at any age");
});

test("a grown face's expressions are moved in full, whatever its build; only a young face's are scaled (base.js)", () => {
  const src = readFileSync(join(HB, "base.js"), "utf8");
  assert.match(src, /sc\[v\] = was > 0 && young \?/, "the per-point scale applies only below age 0");
  assert.match(src, /const young = \(Number\.isFinite\(this\.state\.age\) \? this\.state\.age : 0\) < 0/);
});
