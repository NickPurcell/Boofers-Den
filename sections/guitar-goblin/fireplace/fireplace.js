/* A fire that never goes out.
 *
 * A <video loop> has to seek back to the start each time round, and browsers can drop frames doing it. So where the
 * browser allows it (Media Source Extensions) the file is downloaded once, cut into its two-second pieces, and handed over again and
 * again on one endless timeline: the player only ever sees a video that keeps going. Anywhere else it falls back to a plain loop.
 *
 * The Yule log mode wanders through all the fireplaces by itself, with a second video element to light the next one in; ?yule opens the page in it.
 *
 * For testing: ?loop=plain forces the fallback, ?codec=h264 or ?codec=av1 forces a file, ?yule=20 changes every 20 seconds. Written without the newest syntax, for old TVs. */
(function () {
  'use strict';
  var PLACES = window.FIREPLACES, $ = function (id) { return document.getElementById(id); };
  var video = $('fire'), still = $('still'), stage = $('stage'), frame = $('frame'), controls = $('controls'), light = $('light'), word = $('word'), group = $('styles'), soundBtn = $('sound'), fullBtn = $('full'), yuleBtn = $('yule'), spare = $('spare'), veil = $('veil'), glow = $('glow');
  var ask = {}; location.search.slice(1).split('&').forEach(function (p) { p = p.split('='); ask[p[0]] = p[1]; });
  var Source = window.MediaSource || window.ManagedMediaSource, place = null, fire = null, turn = 0;

  /* The still lies over the video until it burns. Then it goes altogether, by the clock: on an LG television a picture faded to nothing stayed half there, frozen over the moving fire. A television gets no fades here at all. */
  var hard = /web0s|webos|tizen|netcast|smart-?tv|hbbtv/i.test(navigator.userAgent), going = 0;
  function leave(now) { clearTimeout(going); still.classList.add('gone'); if (now || hard) still.style.display = 'none'; else going = setTimeout(function () { still.style.display = 'none'; }, 800); }
  function back(src) { clearTimeout(going); still.style.display = ''; still.classList.remove('gone'); still.src = src; }

  function say(text) { if (text) word.textContent = text; word.classList.toggle('shown', !!text); }

  /* ---------- which file ---------- */
  function choose(p) {
    var files = p.video.slice(), last = files[files.length - 1], best = files[0];
    if (ask.codec) return Promise.resolve(files.filter(function (f) { return f.src.indexOf('.' + ask.codec + '.') > 0; })[0] || last);
    var info = navigator.mediaCapabilities && navigator.mediaCapabilities.decodingInfo;
    if (best === last || !info || !Source || !Source.isTypeSupported(best.type)) return Promise.resolve(last);
    return navigator.mediaCapabilities.decodingInfo({ type: 'media-source', video: { contentType: best.type, width: 1920, height: 1080, bitrate: 2500000, framerate: 30 } })
      .then(function (i) { return i.supported && i.smooth && i.powerEfficient ? best : last; }, function () { return last; });       // only with a hardware decoder: this may run all evening on a battery
  }

  /* ---------- the endless timeline ---------- */
  function find(bytes, name, from) {
    var a = name.charCodeAt(0), b = name.charCodeAt(1), c = name.charCodeAt(2), d = name.charCodeAt(3), i, n = Math.min(bytes.length - 3, (from || 0) + 4096);
    for (i = from || 0; i < n; i++) if (bytes[i] === a && bytes[i + 1] === b && bytes[i + 2] === c && bytes[i + 3] === d) return i + 4;
    return -1;
  }
  function num(bytes, i) { return ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0; }
  function join(a, b) { if (!a.length) return b; var c = new Uint8Array(a.length + b.length); c.set(a); c.set(b, a.length); return c; }

  function endless(p, file, trouble, video) {
    var media = new Source(), url = URL.createObjectURL(media), buffer = null, head = null, begun = false, whole = false, over = false;
    var pieces = [], marks = [], next = 0, round = 0, ahead = 24, scale = 1, got = 0, tries = 0, rest = new Uint8Array(0), moof = null, stop = window.AbortController ? new AbortController() : null;

    /* Cut the download into its boxes as it arrives: the heading (ftyp + moov), then one moof + mdat for each piece. */
    function cut() {
      for (;;) {
        if (rest.length < 16) return;
        var size = num(rest, 0), type = String.fromCharCode(rest[4], rest[5], rest[6], rest[7]);
        if (size < 8) throw new Error('bad box'); if (rest.length < size) return;
        var box = rest.subarray(0, size); rest = rest.subarray(size);
        if (type === 'ftyp') head = box; else if (type === 'moov') { var m = find(box, 'mdhd'); scale = num(box, m + (box[m] ? 20 : 12)); head = join(head, box); }
        else if (type === 'moof') moof = box;
        else if (type === 'mdat' && moof) {
          var t = find(moof, 'tfdt'), at = (moof[t] ? num(moof, t + 4) * 4294967296 + num(moof, t + 8) : num(moof, t + 4)) / scale;
          pieces.push({ bytes: join(moof, box), at: at, key: p.keys.some(function (k) { return Math.abs(k - at) < 0.01; }) }); moof = null;
        }
      }
    }
    function download() {
      var skip = 0;
      fetch(file.src, { headers: got ? { Range: 'bytes=' + got + '-' } : {}, signal: stop ? stop.signal : undefined }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        skip = got && r.status !== 206 ? got : 0;                    // a server that ignored the range starts again from the top
        function take(b) { if (skip) { var s = Math.min(skip, b.length); skip -= s; b = b.subarray(s); } if (b.length) { got += b.length; tries = 0; rest = join(rest, b); cut(); pump(); } }
        if (!r.body || !r.body.getReader) return r.arrayBuffer().then(function (b) { take(new Uint8Array(b)); });
        var reader = r.body.getReader();
        return (function more() { return reader.read().then(function (x) { if (over) return; if (x.done) return; take(x.value); return more(); }); })();
      }).then(function () { if (!over) { whole = true; pump(); } }, function (e) {
        if (over) return;
        if (++tries > 6) trouble(e); else setTimeout(function () { if (!over) download(); }, 1000 * tries);
      });
    }

    function pump() {
      if (over || !buffer || !head || buffer.updating || media.readyState !== 'open') return;
      var now = video.currentTime, r = buffer.buffered, i, end = now, old = 0;
      try {
        if (!begun) { begun = true; buffer.appendBuffer(head); return; }
        for (i = 0; i < r.length; i++) if (r.start(i) <= now + 0.1 && r.end(i) > end) end = r.end(i);
        /* Forget what has burnt. Removing part of a run takes the whole run with it, so only ever cut at a keyframe. */
        for (i = 0; i < marks.length; i++) if (marks[i] <= now - 4) old = marks[i];
        if (r.length && old - 0.02 > r.start(0) + 0.5) { buffer.remove(0, old - 0.02); marks = marks.filter(function (m) { return m >= old; }); return; }
        if (next === pieces.length && whole) { next = 0; round++; }
        if (end - now < ahead && next < pieces.length) {
          var s = pieces[next], shift = round * p.seconds; if (buffer.timestampOffset !== shift) buffer.timestampOffset = shift;
          buffer.appendBuffer(s.bytes); if (s.key) marks.push(shift + s.at); next++;
        }
      } catch (e) {
        if (e.name === 'QuotaExceededError') ahead = Math.max(5, (end - now) * 0.8); else trouble(e);      // a small device: keep less in hand
      }
    }
    function opened() {
      if (over || buffer) return;
      try { buffer = media.addSourceBuffer(file.type); buffer.addEventListener('updateend', pump); buffer.addEventListener('error', function () { trouble(new Error('buffer')); }); pump(); } catch (e) { trouble(e); }
    }
    media.addEventListener('sourceopen', opened);
    video.addEventListener('timeupdate', pump); video.addEventListener('waiting', pump); var timer = setInterval(pump, 1000);
    video.loop = false; video.src = url; download();

    return {
      kind: 'endless',
      /* Back from a long sleep: the device has to decode from a keyframe anyway, so start at one instead of making it catch up. */
      wake: function () { var now = video.currentTime, m = marks.filter(function (k) { return k <= now; }).pop(); if (m !== undefined && now - m > 4) video.currentTime = m; pump(); },
      end: function () { over = true; clearInterval(timer); video.removeEventListener('timeupdate', pump); video.removeEventListener('waiting', pump); if (stop) stop.abort(); URL.revokeObjectURL(url); pieces = []; }
    };
  }

  function plain(p, file, video) { video.loop = true; video.src = file.src; return { kind: 'plain', wake: function () {}, end: function () {} }; }

  /* ---------- lighting it ---------- */
  function play() {
    var go = video.play();
    if (go && go.then) go.then(function () { light.hidden = true; awake(); }, function (e) { if (e.name === 'NotAllowedError') { light.hidden = false; say(''); show(); } });
  }
  function kindle(p, mine) {
    var lit = false, slow = setTimeout(function () { if (mine === turn) say('Lighting the fire\u2026'); }, 2500);
    function burning() { if (mine !== turn) return; lit = true; clearTimeout(slow); say(''); leave(); }
    function first() { video.removeEventListener('playing', first); if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(burning); else setTimeout(burning, 120); }
    choose(p).then(function (file) {
      if (mine !== turn) return;
      var safe = p.video[p.video.length - 1];                       // whatever goes wrong, try again with the file everything can play
      function simple() { if (mine !== turn) return; if (fire) fire.end(); file = ask.codec ? file : safe; fire = plain(p, file, video); note(file); play(); }
      video.addEventListener('playing', first);
      function trouble() { if (mine !== turn) return; if (fire && (fire.kind === 'endless' || file !== safe && !ask.codec)) simple(); else { clearTimeout(slow); say('This fire won\u2019t light here. Try another one.'); show(); } }
      video.onerror = trouble;
      /* Some decoders fail without a word: plenty loaded, and still nothing to see. */
      var fed = 0, watch = setInterval(function () {
        if (mine !== turn || lit) { clearInterval(watch); return; }
        var b = video.buffered; if (!b.length || b.end(b.length - 1) - video.currentTime < 4 || !light.hidden || document.hidden) { fed = 0; return; }
        if (++fed > 6) { clearInterval(watch); trouble(); }
      }, 1000);
      if (ask.loop !== 'plain' && Source && window.fetch && Source.isTypeSupported(file.type)) { fire = endless(p, file, simple, video); note(file); play(); } else simple();
    });
  }
  function mark(p) { Array.prototype.forEach.call(group.children, function (b) { b.setAttribute('aria-pressed', b.value === p.id ? 'true' : 'false'); }); }
  function note(file) { stage.setAttribute('data-loop', fire.kind); stage.setAttribute('data-file', file.src); }

  function pick(p, chosen) {                                          // only a fire somebody chose is remembered: the first in the list stays the default for everyone else
    if (chosen) drift(false); quench();
    if (p === place) return;
    var mine = ++turn, had = place, img = new Image(); place = p; mark(p);
    if (chosen) try { localStorage.setItem('fireplace-choice', p.id); history.replaceState(null, '', '#' + p.id); } catch (e) { /* private window: it just won't remember */ }
    say(''); light.hidden = true; if (had && !hard) frame.classList.add('dark');
    var ready = new Promise(function (ok) { img.onload = img.onerror = ok; img.src = p.poster; });
    Promise.all([ready, new Promise(function (ok) { setTimeout(ok, had && !hard ? 360 : 0); })]).then(function () {
      if (mine !== turn) return;
      if (fire) { fire.end(); fire = null; }
      back(p.poster); frame.style.setProperty('--focus', p.focus + '%'); frame.classList.remove('dark'); kindle(p, mine);
    });
  }

  /* ---------- sound ---------- */
  var ctx = null, tap = null, sounding = false, made = null, was = 0;
  function sound(on) {
    sounding = on; soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on && !ctx) {
      var Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) { soundBtn.hidden = true; return; }
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* only some Safaris have it: it lets the fire be heard with the ringer off */ }
      ctx = new Ctx(); tap = ctx.createGain(); tap.gain.value = 0; var top = window.FireSound.soft(ctx); tap.connect(top); top.connect(ctx.destination); made = window.FireSound.start(ctx, tap).first;
    }
    if (!ctx) return;
    if (on) { ctx.resume(); made.then(function () { if (sounding) ramp(1, 1.6); }); was = video.currentTime; requestAnimationFrame(listen); }
    else { ramp(0, 0.4); setTimeout(function () { if (!sounding) ctx.suspend(); }, 500); }
  }
  function ramp(to, time) { var g = tap.gain, t = ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + time); }
  function listen() {                                                 // when a log pops in the picture, let it be heard
    if (!sounding) return;
    var now = video.currentTime, D = place.seconds;
    if (now > was && now - was < 1) place.cracks.forEach(function (c) { var a = Math.floor((was - c) / D), b = Math.floor((now - c) / D); if (b > a) window.FireSound.pop(ctx, tap); });
    was = now; requestAnimationFrame(listen);
  }

  /* ---------- full screen, and staying awake ---------- */
  var root = document.documentElement, goFull = root.requestFullscreen || root.webkitRequestFullscreen, leaveFull = document.exitFullscreen || document.webkitExitFullscreen;
  function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function full() { var r = isFull() ? leaveFull.call(document) : goFull.call(root); if (r && r.catch) r.catch(function () {}); }
  if (!goFull || !(document.fullscreenEnabled || document.webkitFullscreenEnabled)) fullBtn.hidden = true;                            // iPhones: add it to the Home Screen instead
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (e) { document.addEventListener(e, function () { fullBtn.setAttribute('aria-pressed', isFull() ? 'true' : 'false'); }); });

  var lock = null, asking = false;
  function awake() {
    if (!navigator.wakeLock || lock || asking || document.hidden || video.paused) return;
    asking = true;
    navigator.wakeLock.request('screen').then(function (l) { asking = false; lock = l; l.addEventListener('release', function () { lock = null; }); }, function () { asking = false; });
  }
  var left = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { left = Date.now(); return; }
    if (fire && Date.now() - left > 15000) fire.wake();
    if (video.paused && light.hidden) play();
    if (sounding && ctx && ctx.state !== 'running') ctx.resume();
    awake();
  });

  /* ---------- the Yule log: wandering from hearth to hearth ----------
   * A stay is 3 to 5 minutes and never ends in the middle of a moment. Long before it is over the next fire is loaded into the spare video, out of sight.
   * Then the room sinks into the dark until only its embers glow, the glow drifts to where the next hearth will be, and the light walks out into the new room. */
  var yule = null, changing = null, welcome = false, calmly = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), FALL = 1900;
  /* How far the light reaches, so that the eye sees it walk at an even pace: measured for the film this mode is modelled on. */
  var EVEN = [0, 0.073, 0.113, 0.151, 0.193, 0.258, 0.335, 0.412, 0.491, 0.569, 0.648, 0.724, 0.797, 0.864, 0.922, 0.968, 1];
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function even(v) { var i = Math.min(15, Math.floor(v * 16)), f = v * 16 - i; return EVEN[i] * (1 - f) + EVEN[i + 1] * f; }
  function stay(p) { return ask.yule > 0 ? ask.yule * 1000 : (170 + 90 * Math.random() + (p.often ? 40 : 0)) * 1000; }

  /* Who is next: not this one, nor the one before it; whoever has been away longest is likeliest. */
  function follow() {
    var seen = yule.seen, all = 0, list = PLACES.filter(function (p) { return p !== place && (PLACES.length < 4 || p.id !== seen[seen.length - 2]); }).map(function (p) {
      var i = seen.lastIndexOf(p.id), w = (p.often || 1) * Math.min(6, i < 0 ? 6 : seen.length - i); all += w; return { p: p, w: w };
    }), at = Math.random() * all;
    while (list.length > 1 && (at -= list[0].w) > 0) list.shift();
    return list[0].p;
  }

  /* Get a fire ready in the spare video, without lighting it. */
  function lay(p) {
    var v = spare, safe = p.video[p.video.length - 1], h = { place: p, video: v, fire: null, file: null, bad: false, lit: false, over: false };
    function set(fire_, file) { h.fire = fire_; h.file = file; if (h.lit) { fire = fire_; note(file); play(); } }
    function simply() { if (h.over) return; if (h.fire) h.fire.end(); if (h.fire && h.fire.kind === 'plain') { h.bad = true; return; } set(plain(p, safe, v), safe); v.load(); }
    h.ok = function () {
      if (h.bad || !h.fire) return false; var b = v.buffered, held = b.length ? b.end(b.length - 1) - v.currentTime : 0;
      return h.fire.kind === 'plain' ? v.readyState >= 4 : v.readyState >= 3 && held > 12;
    };
    h.end = function () { if (h.over) return; h.over = true; v.onerror = null; if (h.fire) h.fire.end(); empty(v); };
    v.preload = 'auto'; v.muted = true;
    choose(p).then(function (file) {
      if (h.over) return; v.onerror = simply;
      if (ask.loop !== 'plain' && Source && window.fetch && Source.isTypeSupported(file.type)) set(endless(p, file, simply, v), file); else simply();
    });
    return h;
  }
  function empty(v) { v.pause(); v.removeAttribute('src'); v.load(); v.style.cssText = ''; }

  /* The middle of a fire on the screen, and how tall the picture is there: a tall phone shows only part of it. */
  function spot(p) {
    var W = frame.clientWidth, H = frame.clientHeight, cover = getComputedStyle(video).objectFit === 'cover', k = cover ? Math.max(W / 16, H / 9) : Math.min(W / 16, H / 9), w = 16 * k, h = 9 * k;
    return { x: (W - w) * (cover ? p.focus / 100 : 0.5) + p.fire[0] * w, y: (H - h) / 2 + p.fire[1] * h, h: h };
  }

  /* Both pictures are drawn once, with a little noise so that no rings show in the dark. */
  function paint() {
    if (veil.width === 1024) return;
    var n = 1024, c = veil.getContext('2d'), d, x, y, i = 0, r, g;
    veil.width = veil.height = n; d = c.createImageData(n, n);
    for (y = 0; y < n; y++) for (x = 0; x < n; x++, i += 4) { r = ((x - 511.5) * (x - 511.5) + (y - 511.5) * (y - 511.5)) / 900; d.data[i + 3] = 255 * (1 - Math.exp(-r)) + Math.random(); }
    c.putImageData(d, 0, 0);
    function cloud(cells, octaves) {                                  // soft random patches, 0 .. 1
      var o = [], a, k; for (k = 0, a = 1; k < octaves; k++, a *= 0.55) { var m = cells * Math.pow(2, k), t = new Float32Array((m + 2) * (m + 2)), j; for (j = 0; j < t.length; j++) t[j] = Math.random(); o.push([m, t, a]); }
      return function (u, v) { var s = 0, z = 0; for (var q = 0; q < o.length; q++) { var m = o[q][0], t = o[q][1], X = u * m, Y = v * m, a = Math.floor(X), b = Math.floor(Y), f = ease(X - a), e = ease(Y - b), w = m + 2; s += o[q][2] * ((t[b * w + a] * (1 - f) + t[b * w + a + 1] * f) * (1 - e) + (t[(b + 1) * w + a] * (1 - f) + t[(b + 1) * w + a + 1] * f) * e); z += o[q][2]; } return s / z; };
    }
    var W = 1250, H = 500, coal = cloud(116, 3), slow = cloud(18, 4); glow.width = W; glow.height = H; c = glow.getContext('2d'); d = c.createImageData(W, H); i = 0;       // 500 dots to a picture's height
    for (y = 0; y < H; y++) for (x = 0; x < W; x++, i += 4) {
      var gx = (x - W / 2) / 500 / 1.55, gy = (y - H / 2) / 500 * 1.9, q = gx * gx + gy * gy, bed = Math.exp(-q / 0.0046);
      g = 600 * Math.exp(-q / 0.10); if (bed > 0.0005) { r = Math.max(0, coal(x / W, y / W) * 1.5 - 0.25); g += 40000 * bed * (0.25 * slow(x / W, y / W) + 2.2 * r * r * r); }
      d.data[i] = 255; d.data[i + 1] = 102; d.data[i + 2] = 28; d.data[i + 3] = Math.min(255, Math.sqrt(g) * ease((1 - Math.abs(2 * x / W - 1)) * 5)) + Math.random();
    }
    c.putImageData(d, 0, 0);
  }

  function change(h) {
    var me = changing = { h: h, timers: [], moves: [], swapped: false }, v = h.video, before = video, a = spot(place), soft = calmly || !veil.animate, tries = 0;
    function later(ms, f) { me.timers.push(setTimeout(function () { if (changing === me) f(); }, ms)); }
    function move(el, frames, ms, wait) { me.moves.push(el.animate(frames, { duration: ms, delay: wait || 0, fill: 'both', easing: 'linear' })); }
    function fade(el, to, ms) { el.style.transition = 'opacity ' + ms + 'ms linear'; el.style.opacity = to; }
    function put(el, at, w, t) { el.style.left = at.x - w * at.h / 2 + 'px'; el.style.top = at.y + (el === glow ? 0.055 * at.h : 0) - t * at.h / 2 + 'px'; el.style.width = w * at.h + 'px'; el.style.height = t * at.h + 'px'; el.hidden = false; }
    function light_(el, at, up, ms, wait) {                           // up: the light walks out from the hearth; otherwise it draws back into it
      var dark = [], room = [], n = 32, i, k; put(veil, at, 4.096, 4.096);                 // a reach of 30 dots of the 1024 is 0.12 of the picture's height at scale 1
      for (i = 0; i <= n; i++) { k = even(up ? i / n : 1 - i / n); dark.push({ transform: 'scale(' + (0.12 + 1.75 * Math.pow(k, 1.35)) / 0.12 + ')', opacity: 1 - k * k * k }); room.push({ opacity: (0.3 + 0.7 * k) * ease(k / 0.22) }); }
      move(veil, dark, ms, wait); move(el, room, ms, wait);
    }
    function settle() {                                               // the new room is lit: nothing left over
      me.moves.forEach(function (m) { m.cancel(); }); veil.hidden = glow.hidden = true; video.style.transition = video.style.opacity = ''; frame.classList.remove('changing'); changing = null;
      if (yule) { yule.next = null; yule.due = Date.now() + stay(place); yule.seen.push(place.id); if (yule.seen.length > 40) yule.seen.shift(); }
    }
    function dark() {
      if (!(v.currentTime > 0.05 && v.readyState >= 3) && ++tries < 60) { later(100, dark); return; }      // the embers wait until the next fire really burns
      var good = tries < 60, p = good ? h.place : place, b = spot(p), rise = 1000 * (good && p.rise || 2.9);
      if (good) {
        me.swapped = true; h.lit = true; turn++; before.onerror = null; fire.end(); before.id = 'spare'; v.id = 'fire'; video = v; spare = before; fire = h.fire; place = p; was = v.currentTime;
        empty(before); frame.style.setProperty('--focus', p.focus + '%'); v.style.removeProperty('--focus'); mark(p); note(h.file); stage.setAttribute('data-changes', ++yules);
      } else h.end();
      if (soft) { video.style.opacity = 0; video.getBoundingClientRect(); fade(video, 1, rise * 0.7); later(rise * 0.7 + 60, settle); return; }
      me.moves.splice(0).forEach(function (m) { m.cancel(); }); video.style.opacity = ''; put(glow, a, 2.5, 1);
      move(glow, [{ transform: 'none' }, { transform: 'translate(' + (b.x - a.x) * 0.5 + 'px,' + (b.y - a.y) * 0.5 + 'px)' }, { transform: 'translate(' + (b.x - a.x) + 'px,' + (b.y - a.y) + 'px)' }].map(function (f, i) { f.easing = i ? 'ease-out' : 'ease-in'; return f; }), 800);
      move(glow, [{ opacity: 1 }, { opacity: 0 }], 1100, 500); light_(video, b, true, rise, 200); later(rise + 260, settle);
    }
    frame.classList.add('changing'); v.style.setProperty('--focus', h.place.focus + '%'); later(1100, function () { var go = v.play(); if (go && go.catch) go.catch(function () {}); });
    if (soft) fade(video, 0, 1500);
    else { light_(video, a, false, FALL); put(glow, a, 2.5, 1); move(glow, [{ opacity: 0 }, { opacity: 0.35 }, { opacity: 1 }], 900, FALL - 900); }
    later(FALL + 150, dark);
  }
  /* Somebody wants something else, now. */
  function quench() {
    var me = changing; if (me) {
      changing = null; me.timers.forEach(clearTimeout); me.moves.forEach(function (m) { m.cancel(); }); veil.hidden = glow.hidden = true; video.style.transition = video.style.opacity = ''; frame.classList.remove('changing'); if (!me.swapped) me.h.end();
    }
    if (yule && yule.next) { if (!yule.next.lit) yule.next.end(); yule.next = null; }
  }

  function tick() {
    if (!yule || changing || document.hidden || video.paused || !still.classList.contains('gone')) return;
    var now = Date.now(), at = video.currentTime % place.seconds;
    if (!yule.next && now > yule.due - 60000) { paint(); yule.next = lay(follow()); return; }
    if (yule.next && yule.next.bad) { yule.next.end(); yule.next = null; yule.due = now + Math.min(90000, stay(place)); return; }                    // that one won't light; try another before long
    if (yule.next && now > yule.due && yule.next.ok() && (ask.yule > 0 || place.quiet.some(function (q) { return at >= q[0] && at < q[1] - 2.5; }))) change(yule.next);
  }
  var yules = 0, telling = 0;
  function drift(on) {
    if (on === !!yule) return;
    yuleBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); clearTimeout(telling); say('');
    if (!on) { clearInterval(yule.timer); if (yule.next && !changing) yule.next.end(); yule = null; welcome = false; return; }
    yule = { due: Date.now() + stay(place), next: null, seen: [place.id], timer: setInterval(tick, 500) };
  }
  function tell(text, ms) { clearTimeout(telling); say(text); telling = setTimeout(function () { say(''); }, ms); }
  function wander(on) {                                               // the button
    drift(on); if (!on) { show(); return; }
    if (!isFull() && !fullBtn.hidden) full();
    tell('A new hearth every few minutes', 5000); setTimeout(function () { if (yule) { over = false; hide(); } }, 900);
  }
  function enter() { welcome = false; if (!isFull() && !fullBtn.hidden) full(); clearTimeout(telling); say(''); setTimeout(hide, 300); }
  function greet() { if (!still.classList.contains('gone')) { setTimeout(greet, 300); return; } if (welcome) tell((window.matchMedia && matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click') + ' anywhere for full screen', 8000); }

  /* ---------- controls that come when called and leave on their own ---------- */
  var away = 0, over = false;
  function show(ms) { controls.classList.remove('away'); stage.classList.remove('idle'); clearTimeout(away); away = setTimeout(hide, ms || 3500); }
  function hide() {
    if (over || !light.hidden) { away = setTimeout(hide, 1500); return; }
    if (controls.contains(document.activeElement)) document.activeElement.blur();
    controls.classList.add('away'); stage.classList.add('idle');
  }
  function hidden() { return controls.classList.contains('away'); }
  document.addEventListener('mousemove', function (e) { if (e.movementX || e.movementY) show(); });
  controls.addEventListener('mouseenter', function () { over = true; }); controls.addEventListener('mouseleave', function () { over = false; });
  var touched = 0;
  stage.addEventListener('touchend', function (e) { if (e.target === light) return; touched = Date.now(); if (hidden()) show(); else { over = false; clearTimeout(away); hide(); } });
  stage.addEventListener('click', function (e) { if (welcome) enter(); else if (yule && Date.now() - touched > 1000) show(); });
  stage.addEventListener('dblclick', function () { if (Date.now() - touched > 1000 && !fullBtn.hidden) full(); });
  controls.addEventListener('click', function () { over = false; show(); awake(); });

  function row() { return Array.prototype.filter.call(document.querySelectorAll('.back, .styles button, .bar > .btn'), function (b) { return !b.hidden; }); }
  document.addEventListener('keydown', function (e) {
    var k = e.key, step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[k];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Escape') { clearTimeout(away); over = false; hide(); return; }
    if (k === 'f' && !fullBtn.hidden) { full(); return; }
    if (welcome && (k === 'Enter' || k === ' ')) { e.preventDefault(); enter(); return; }
    if (k === 'y') { wander(!yule); return; }
    if (k === 's' || k === 'm') { sound(!sounding); show(); return; }
    if (k >= '1' && k <= '9' && PLACES[k - 1]) { pick(PLACES[k - 1], true); show(); return; }
    if (step || k === 'Tab' || k === 'Enter' || k === ' ') {             // a television remote is only arrows and OK
      var b = row(), i = b.indexOf(document.activeElement), was_ = hidden(); show(6000);
      if (!light.hidden && i < 0) { light.focus(); if (step) e.preventDefault(); return; }
      if (was_ || i < 0) { e.preventDefault(); (group.querySelector('[aria-pressed="true"]') || b[0]).focus(); } else if (step) { e.preventDefault(); b[(i + step + b.length) % b.length].focus(); }
    } else if (yule) show();
  });

  /* ---------- begin ---------- */
  controls.classList.toggle('many', PLACES.length > 3);
  PLACES.forEach(function (p) { var b = document.createElement('button'); b.type = 'button'; b.value = p.id; b.textContent = p.name; b.addEventListener('click', function () { pick(p, true); }); group.appendChild(b); });
  soundBtn.addEventListener('click', function () { sound(!sounding); }); fullBtn.addEventListener('click', full); yuleBtn.addEventListener('click', function () { wander(!yule); }); light.addEventListener('click', play);
  var want = location.hash.slice(1); if (!want) try { want = localStorage.getItem('fireplace-choice'); } catch (e) { /* no memory, no matter */ }
  pick(PLACES.filter(function (p) { return p.id === want; })[0] || PLACES[0]); show(5000);
  if ('yule' in ask && !calmly) { drift(true); welcome = !fullBtn.hidden; hide(); greet(); }                       // somebody who has asked their device for less motion gets the page, and the button
  window.addEventListener('hashchange', function () { var p = PLACES.filter(function (q) { return q.id === location.hash.slice(1); })[0]; if (p) pick(p, true); });
})();
