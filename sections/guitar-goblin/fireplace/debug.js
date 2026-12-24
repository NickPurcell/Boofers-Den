/* ?debug: what the video is doing, in a small box that fits in one photo. Loaded only when asked for. */
(function () {
  'use strict';
  var box = document.createElement('pre'), log = [], known = null, last = -1, at = 0, rate = 0, start = Date.now();
  box.id = 'debug'; box.style.cssText = 'position:absolute;top:0;right:0;width:44%;max-width:62rem;margin:0;padding:.6rem .8rem;background:#000;color:#ffd9a8;font:600 .82rem/1.35 monospace;white-space:pre-wrap;word-break:break-word;pointer-events:none';
  document.body.appendChild(box);
  function note(t) { log.push(((Date.now() - start) / 1000).toFixed(1) + ' ' + t); if (log.length > 7) log.shift(); }
  window.addEventListener('error', function (e) { if (e.message) note('SCRIPT ' + e.message + ' line ' + e.lineno); });
  function can(t) { var v = document.createElement('video'), M = window.MediaSource; return (v.canPlayType(t) || 'no') + ', in pieces ' + (M ? M.isTypeSupported(t) ? 'yes' : 'no' : 'none'); }
  var h264 = can('video/mp4; codecs="avc1.640029"'), chrome = (/(Chrome|Firefox|Version)\/[\d.]+/.exec(navigator.userAgent) || ['?'])[0];
  function ranges(r) { var o = [], i; for (i = 0; i < r.length; i++) o.push(r.start(i).toFixed(1) + '-' + r.end(i).toFixed(1)); return o.join(' ') || 'nothing'; }
  setInterval(function () {
    var s = window.FIRE(), v = s.video, q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null, b = v.getBoundingClientRect(), now = Date.now(), c = getComputedStyle(v), over = [], n;
    if (v !== known) { known = v; note('new video'); ['loadedmetadata', 'canplay', 'playing', 'waiting', 'stalled', 'ended', 'error', 'emptied', 'seeked', 'pause'].forEach(function (e) { v.addEventListener(e, function () { note(e + (e === 'error' && v.error ? ' ' + v.error.code : '')); }); }); }
    if (at) rate = (v.currentTime - last) / (now - at) * 1000; last = v.currentTime; at = now;
    if (document.elementsFromPoint) for (n = 0; n < 9; n++) document.elementsFromPoint(b.left + b.width * (n % 3 * 0.45 + 0.05), b.top + b.height * (Math.floor(n / 3) * 0.45 + 0.05)).some(function (e) { if (e === v) return true; var k = e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''); if (over.indexOf(k) < 0) over.push(k); return false; });
    box.textContent = [
      chrome + '   page: ' + (s.tv ? 'TV (' + s.tv + ')' : 'ordinary') + ', ' + s.kind + (s.yule ? ', Yule log, next in ' + Math.round((s.due - now) / 1000) + ' s' : ''),
      (s.file || 'no file') + '   h264: ' + h264,
      'time ' + v.currentTime.toFixed(2) + ' of ' + (v.duration || 0).toFixed(2) + '   speed ' + rate.toFixed(2) + (v.paused ? '   PAUSED' : ''),
      'error ' + (v.error ? v.error.code + ' ' + (v.error.message || '') : 'none') + '   ready ' + v.readyState + '   network ' + v.networkState + '   loaded ' + ranges(v.buffered),
      'video ' + v.videoWidth + 'x' + v.videoHeight + ' at ' + [b.left, b.top, b.width, b.height].map(Math.round).join(' ') + '   opacity ' + c.opacity + '   frames ' + (q ? q.totalVideoFrames + ', dropped ' + q.droppedVideoFrames : '?'),
      'window ' + innerWidth + 'x' + innerHeight + ' x' + (window.devicePixelRatio || 1) + '   screen ' + screen.width + 'x' + screen.height + '   videos ' + document.querySelectorAll('video').length + '   sound ' + (s.sound || 'off'),
      'in front: ' + (over.join(' ') || 'nothing'), log.join(' | '), navigator.userAgent
    ].join('\n');
  }, 500);
})();
