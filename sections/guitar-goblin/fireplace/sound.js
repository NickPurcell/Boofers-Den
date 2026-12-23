/* A crackling fire made entirely from arithmetic: seeded random numbers, filters and small ringing splinters. No recordings.
 *
 * Two loops of different length play together: the breath of the fire (19 s) and its crackle (37 s), so the pair only comes
 * round again after 703 s. Each is written on a circle: whatever runs off the end is added back at the start, and
 * every filter is warmed up on the end of the loop before it begins, so there is no edge to hear.
 *
 * FireSound.start(ctx, out) plays it into any audio node. FireSound.pop(ctx, out) is one log cracking, for the moments in the pictures. */
(function (root) {
  'use strict';
  var BREATH = 19, CRACKLE = 37, TAU = Math.PI * 2;

  function dice(seed) {                                    // mulberry32
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* A slow swell that fits the loop exactly: whole numbers of waves only. */
  function swell(r, waves, from, to) {
    var k = [], i;
    for (i = 0; i < waves; i++) k.push([from + Math.floor(r() * (to - from)), r() * TAU, 0.6 + 0.4 * r()]);
    return function (x) { var s = 0; for (i = 0; i < waves; i++) s += k[i][2] * Math.sin(TAU * k[i][0] * x + k[i][1]); return s / waves; };
  }

  /* Two-pole filter run round the circle: once over the last half second to settle, then over the whole loop. */
  function filter(x, rate, type, f, q) {
    var w = TAU * f / rate, a = Math.sin(w) / (2 * q), c = Math.cos(w), n = x.length, a0 = 1 + a, b0, b1, b2;
    if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'high') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else { b0 = a; b1 = 0; b2 = -a; }
    var a1 = -2 * c / a0, a2 = (1 - a) / a0, x1 = 0, x2 = 0, y1 = 0, y2 = 0, y = new Float32Array(n), i, v, o;
    b0 /= a0; b1 /= a0; b2 /= a0;
    for (i = -Math.floor(rate / 2); i < n; i++) {
      v = x[i < 0 ? n + i : i]; o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = o; if (i >= 0) y[i] = o;
    }
    return y;
  }

  function noise(r, n) { var x = new Float32Array(n), i; for (i = 0; i < n; i++) x[i] = r() * 2 - 1; return x; }

  /* One splinter: a click, then noise ringing at a pitch and dying away. Added to both ears, wrapped round the loop. */
  function splinter(L, R, r, rate, at, pitch, ring, loud, pan) {
    var n = L.length, len = Math.min(n, Math.floor(ring * 7 * rate)), w = TAU * pitch / rate, k = Math.exp(-1 / (ring * rate)), c = 2 * Math.cos(w) * k, d = k * k;
    var y1 = 0, y2 = 0, push = 1, kp = Math.exp(-1 / (ring * 0.35 * rate)), gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4), lag = Math.round(Math.abs(pan) * 0.0005 * rate), s = Math.floor(at * rate), g = loud * Math.sqrt(1 - k), i, y, j;
    for (i = 0; i < len; i++) {
      y = (r() * 2 - 1) * push + c * y1 - d * y2; y2 = y1; y1 = y; push *= kp; y *= g;
      j = (s + i + (pan > 0 ? lag : 0)) % n; L[j] += y * gl;
      j = (s + i + (pan < 0 ? lag : 0)) % n; R[j] += y * gr;
    }
  }

  /* A log cracking: a woody knock, a sharp edge, and a scatter of splinters after it. */
  function crack(L, R, r, rate, at, loud, pan) {
    var i, m = 5 + Math.floor(r() * 9);
    splinter(L, R, r, rate, at, 170 + 190 * r(), 0.020 + 0.018 * r(), loud * 0.95, pan);
    splinter(L, R, r, rate, at, 520 + 700 * r(), 0.007 + 0.006 * r(), loud, pan);
    splinter(L, R, r, rate, at, 2400 + 2600 * r(), 0.0016, loud * 1.2, pan);
    for (i = 0; i < m; i++) splinter(L, R, r, rate, at + 0.02 + 0.42 * r() * r(), 1300 * Math.pow(4.5, r()), 0.0008 + 0.0022 * r(), loud * (0.12 + 0.3 * r() * r()), Math.max(-0.9, Math.min(0.9, pan + r() - 0.5)));
  }

  /* The hearth and the room behind it: a few early echoes, each duller than the last. */
  function room(x, rate, taps) {
    var n = x.length, dull = filter(x, rate, 'low', 2600, 0.6), y = new Float32Array(n), i, t, d, g;
    for (i = 0; i < n; i++) y[i] = x[i];
    for (t = 0; t < taps.length; t++) { d = Math.round(taps[t][0] * rate); g = taps[t][1]; for (i = 0; i < n; i++) y[i] += g * dull[i < d ? n + i - d : i - d]; }
    return y;
  }

  /* The work, in slices: a generator, so a page can spread it out and never miss a frame of the picture. */
  function* breath(rate) {
    var r = dice(11), n = Math.round(BREATH * rate), out = [], ear, i, a, b, c, x;
    var slow = swell(r, 4, 2, 9), lap = swell(r, 6, 24, 90), hiss = swell(r, 5, 4, 26);
    for (ear = 0; ear < 2; ear++) {
      a = filter(filter(noise(r, n), rate, 'low', 95, 0.6), rate, 'high', 32, 0.7); yield;
      b = filter(noise(r, n), rate, 'band', 260, 0.45); yield;
      c = filter(filter(noise(r, n), rate, 'high', 2100, 0.6), rate, 'low', 6500, 0.6); yield;
      x = new Float32Array(n);
      for (i = 0; i < n; i++) {
        var p = i / n, s = 0.72 + 0.42 * slow(p), l = Math.max(0, 0.55 + 0.75 * lap(p)), h = Math.max(0, 0.35 + 0.8 * hiss(p));
        x[i] = 1.15 * a[i] * s * (0.55 + 0.6 * l) + 0.15 * b[i] * s * l + 0.017 * c[i] * h * h;
      }
      out.push(x); yield;
    }
    return out;
  }

  function* crackle(rate) {
    var r = dice(27), n = Math.round(CRACKLE * rate), L = new Float32Array(n), R = new Float32Array(n), busy = swell(r, 5, 2, 12), t = 0, m, i;
    while (t < CRACKLE) {                                  // little ones, in flurries; most are faint and a few are not
      var rate_ = 12.5 * Math.pow(2.6, busy(t / CRACKLE) * 1.6); t += -Math.log(1 - r()) / rate_;
      if (t >= CRACKLE) break;
      var loud = Math.min(0.34, 0.052 * Math.pow(1 - r(), -0.5)), pan = (r() + r() - 1) * 0.8; m = r() < 0.22 ? 2 + Math.floor(r() * 5) : 1;
      for (i = 0; i < m; i++) splinter(L, R, r, rate, t + i * (0.004 + 0.02 * r()), 950 * Math.pow(6.2, r()), 0.0006 + 0.0034 * r() * r(), loud * (i ? 0.35 + 0.5 * r() : 1), pan);
    }
    yield;
    for (t = 1.5; t < CRACKLE - 1; t += 2.6 + 6.2 * r()) crack(L, R, r, rate, t, 0.07 + 0.15 * r() * r(), (r() - 0.5) * 0.9);
    yield;
    L = room(L, rate, [[0.0071, 0.30], [0.0137, 0.22], [0.0229, 0.17], [0.0353, 0.11], [0.0491, 0.07]]); yield;
    R = room(R, rate, [[0.0083, 0.30], [0.0151, 0.21], [0.0211, 0.17], [0.0379, 0.11], [0.0523, 0.07]]);
    return level([L, R], 0.5, 0.17);
  }

  function popSound(rate, seed) {
    var r = dice(seed), n = Math.round(1.1 * rate), L = new Float32Array(n), R = new Float32Array(n);
    crack(L, R, r, rate, 0, 0.62, -0.1); crack(L, R, r, rate, 0.05 + 0.05 * r(), 0.3, 0.2);
    return level([room(L, rate, [[0.0071, 0.3], [0.0229, 0.2], [0.0491, 0.1]]), room(R, rate, [[0.0083, 0.3], [0.0211, 0.2], [0.0523, 0.1]])], 0.4, 0.22);
  }

  /* Bring to level, and round off the tallest peaks well before TOP. This plays at night, in headphones: nothing may jump out. */
  function level(ears, gain, top) { var knee = top * 0.45, over = top - knee; ears.forEach(function (x) { for (var i = 0; i < x.length; i++) { var v = x[i] * gain, a = Math.abs(v); x[i] = a < knee ? v : (v < 0 ? -1 : 1) * (knee + over * Math.tanh((a - knee) / over)); } }); return ears; }

  /* The last thing before the speakers: whatever happens to land together, it bends over and never passes -10 dB. */
  function ceiling(v) { var a = Math.abs(v); return a < 0.2 ? v : (v < 0 ? -1 : 1) * (0.2 + 0.116 * Math.tanh((a - 0.2) / 0.116)); }
  function soft(ctx) { var s = ctx.createWaveShaper(), c = new Float32Array(4097), i; for (i = 0; i < 4097; i++) c[i] = ceiling(i / 2048 - 1); s.curve = c; return s; }

  function all(gen) { var s; do { s = gen.next(); } while (!s.done); return s.value; }
  function spread(gen) { return new Promise(function (ok, no) { (function step() { try { var s = gen.next(); if (s.done) ok(s.value); else setTimeout(step, 0); } catch (e) { no(e); } })(); }); }
  function pour(ctx, ears) { var b = ctx.createBuffer(2, ears[0].length, ctx.sampleRate); b.getChannelData(0).set(ears[0]); b.getChannelData(1).set(ears[1]); return b; }
  function play(ctx, out, ears) { var s = ctx.createBufferSource(); s.buffer = pour(ctx, ears); s.loop = true; s.connect(out); s.start(); return s; }

  root.FireSound = {
    BREATH: BREATH, CRACKLE: CRACKLE, ceiling: ceiling, soft: soft,
    render: function (rate) { return { breath: all(breath(rate)), crackle: all(crackle(rate)), pop: popSound(rate, 5), popSound: popSound }; },
    start: function (ctx, out) {
      var both, first = spread(breath(ctx.sampleRate)).then(function (ears) { play(ctx, out, ears); });       // the breath first: it is ready sooner, and the crackle can join it
      both = first.then(function () { return spread(crackle(ctx.sampleRate)); }).then(function (ears) { play(ctx, out, ears); });
      return { first: first, both: both };
    },
    pop: function (ctx, out) { var s = ctx.createBufferSource(); s.buffer = pour(ctx, popSound(ctx.sampleRate, (ctx.currentTime * 1000) | 0)); s.connect(out); s.start(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
