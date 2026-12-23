/* A fire that never goes out.
 *
 * A <video loop> has to seek back to the start each time round, and browsers can drop frames doing it. So where the
 * browser allows it (Media Source Extensions) the file is downloaded once, cut into its two-second pieces, and handed over again and
 * again on one endless timeline: the player only ever sees a video that keeps going. Anywhere else it falls back to a plain loop.
 *
 * For testing: ?loop=plain forces the fallback, ?codec=h264 or ?codec=av1 forces a file. Written without the newest syntax, for old TVs. */
(function () {
  'use strict';
  var PLACES = window.FIREPLACES, $ = function (id) { return document.getElementById(id); };
  var video = $('fire'), still = $('still'), stage = $('stage'), frame = $('frame'), controls = $('controls'), light = $('light'), word = $('word'), group = $('styles'), soundBtn = $('sound'), fullBtn = $('full');
  var ask = {}; location.search.slice(1).split('&').forEach(function (p) { p = p.split('='); ask[p[0]] = p[1]; });
  var Source = window.MediaSource || window.ManagedMediaSource, place = null, fire = null, turn = 0;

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

  function endless(p, file, trouble) {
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

  function plain(p, file) { video.loop = true; video.src = file.src; return { kind: 'plain', wake: function () {}, end: function () {} }; }

  /* ---------- lighting it ---------- */
  function play() {
    var go = video.play();
    if (go && go.then) go.then(function () { light.hidden = true; awake(); }, function (e) { if (e.name === 'NotAllowedError') { light.hidden = false; say(''); show(); } });
  }
  function kindle(p, mine) {
    var lit = false, slow = setTimeout(function () { if (mine === turn) say('Lighting the fire\u2026'); }, 2500);
    function burning() { if (mine !== turn) return; lit = true; clearTimeout(slow); say(''); still.classList.add('gone'); }
    function first() { video.removeEventListener('playing', first); if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(burning); else setTimeout(burning, 120); }
    choose(p).then(function (file) {
      if (mine !== turn) return;
      var safe = p.video[p.video.length - 1];                       // whatever goes wrong, try again with the file everything can play
      function simple() { if (mine !== turn) return; if (fire) fire.end(); file = ask.codec ? file : safe; fire = plain(p, file); note(file); play(); }
      video.addEventListener('playing', first);
      function trouble() { if (mine !== turn) return; if (fire && (fire.kind === 'endless' || file !== safe && !ask.codec)) simple(); else { clearTimeout(slow); say('This fire won\u2019t light here. Try another one.'); show(); } }
      video.onerror = trouble;
      /* Some decoders fail without a word: plenty loaded, and still nothing to see. */
      var fed = 0, watch = setInterval(function () {
        if (mine !== turn || lit) { clearInterval(watch); return; }
        var b = video.buffered; if (!b.length || b.end(b.length - 1) - video.currentTime < 4 || !light.hidden || document.hidden) { fed = 0; return; }
        if (++fed > 6) { clearInterval(watch); trouble(); }
      }, 1000);
      if (ask.loop !== 'plain' && Source && window.fetch && Source.isTypeSupported(file.type)) { fire = endless(p, file, simple); note(file); play(); } else simple();
    });
  }
  function note(file) { stage.setAttribute('data-loop', fire.kind); stage.setAttribute('data-file', file.src); }

  function pick(p, chosen) {                                          // only a fire somebody chose is remembered: the first in the list stays the default for everyone else
    if (p === place) return;
    var mine = ++turn, had = place, img = new Image(); place = p;
    Array.prototype.forEach.call(group.children, function (b) { b.setAttribute('aria-pressed', b.value === p.id ? 'true' : 'false'); });
    if (chosen) try { localStorage.setItem('fireplace-choice', p.id); history.replaceState(null, '', '#' + p.id); } catch (e) { /* private window: it just won't remember */ }
    say(''); light.hidden = true; if (had) frame.classList.add('dark');
    var ready = new Promise(function (ok) { img.onload = img.onerror = ok; img.src = p.poster; });
    Promise.all([ready, new Promise(function (ok) { setTimeout(ok, had ? 360 : 0); })]).then(function () {
      if (mine !== turn) return;
      if (fire) { fire.end(); fire = null; }
      still.classList.remove('gone'); still.src = p.poster; frame.style.setProperty('--focus', p.focus + '%'); frame.classList.remove('dark'); kindle(p, mine);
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
  stage.addEventListener('dblclick', function () { if (Date.now() - touched > 1000 && !fullBtn.hidden) full(); });
  controls.addEventListener('click', function () { over = false; show(); awake(); });

  function row() { return Array.prototype.filter.call(document.querySelectorAll('.back, .styles button, .bar > .btn'), function (b) { return !b.hidden; }); }
  document.addEventListener('keydown', function (e) {
    var k = e.key, step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[k];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'Escape') { clearTimeout(away); over = false; hide(); return; }
    if (k === 'f' && !fullBtn.hidden) { full(); return; }
    if (k === 's' || k === 'm') { sound(!sounding); show(); return; }
    if (k >= '1' && k <= '9' && PLACES[k - 1]) { pick(PLACES[k - 1], true); show(); return; }
    if (step || k === 'Tab' || k === 'Enter' || k === ' ') {             // a television remote is only arrows and OK
      var b = row(), i = b.indexOf(document.activeElement), was_ = hidden(); show(6000);
      if (!light.hidden && i < 0) { light.focus(); if (step) e.preventDefault(); return; }
      if (was_ || i < 0) { e.preventDefault(); (group.querySelector('[aria-pressed="true"]') || b[0]).focus(); } else if (step) { e.preventDefault(); b[(i + step + b.length) % b.length].focus(); }
    }
  });

  /* ---------- begin ---------- */
  controls.classList.toggle('many', PLACES.length > 3);
  PLACES.forEach(function (p) { var b = document.createElement('button'); b.type = 'button'; b.value = p.id; b.textContent = p.name; b.addEventListener('click', function () { pick(p, true); }); group.appendChild(b); });
  soundBtn.addEventListener('click', function () { sound(!sounding); }); fullBtn.addEventListener('click', full); light.addEventListener('click', play);
  var want = location.hash.slice(1); if (!want) try { want = localStorage.getItem('fireplace-choice'); } catch (e) { /* no memory, no matter */ }
  pick(PLACES.filter(function (p) { return p.id === want; })[0] || PLACES[0]); show(5000);
  window.addEventListener('hashchange', function () { var p = PLACES.filter(function (q) { return q.id === location.hash.slice(1); })[0]; if (p) pick(p, true); });
})();
