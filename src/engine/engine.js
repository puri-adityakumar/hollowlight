/* Hollowlight runner — canvas sizing, clock, input, audio bridge, layer orchestration.
 * Classic IIFE; extends window.HL only. No imports, no network, no external state. */
(function () {
  'use strict';

  var W = 1280, H = 720, STEP = 1 / 60, MAX_STEPS = 5, FADE_SECONDS = 0.85;
  var MAX_BACK_W = 3840, MIN_BACK_W = 1280, MAX_BACK_PIXELS = 1920 * 1080;
  var SLOW_FRAME_SEC = 0.04, PERF_MIN_FRAMES = 4, PERF_MIN_SEC = 0.35;
  var HL = (window.HL = window.HL || {});
  if (!Array.isArray(HL.ready)) HL.ready = [];

  var CSS = [
    'html,body{margin:0;height:100%;background:#05060b;overflow:hidden;overscroll-behavior:none}',
    '#hl-app{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#05060b;overflow:hidden}',
    '#hl-canvas{display:block;background:#05060b;outline:none;touch-action:none;cursor:default;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'image-rendering:auto;box-shadow:0 0 0 1px rgba(206,172,112,.12)}',
    '@media (prefers-reduced-motion: reduce){#hl-canvas{box-shadow:none}}'
  ].join('');

  var GAME_CODES = {
    KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1,
    KeyJ: 1, Space: 1, KeyE: 1, KeyQ: 1, Escape: 1, KeyM: 1, Enter: 1, NumpadEnter: 1, KeyR: 1, KeyP: 1
  };
  var KEY_FALLBACK = {
    w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD', j: 'KeyJ', e: 'KeyE', q: 'KeyQ', m: 'KeyM', r: 'KeyR', p: 'KeyP',
    ' ': 'Space', Spacebar: 'Space', Escape: 'Escape', Esc: 'Escape', Enter: 'Enter',
    ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight'
  };

  var doc = window.document;
  var dom = null;            // { host, canvas, ctx }
  var view = null;           // { cw, ch, bw, bh, dpr, sx, sy }
  var s = null;              // the one game state owned by loop.js
  var booted = false, ready = false, running = false, loadDone = 0, loadTotal = 0, loading = false;

  var keys = Object.create(null);
  var attackPointers = Object.create(null);
  var attackPointerCount = 0;
  var edge = { dash: false, interact: false, swap: false };
  var pad = { x: 0, y: 0, attack: false, prev: { dash: false, interact: false, swap: false, start: false } };

  var audioStarted = false, audioDead = false;
  var mutedPref = false, reducedPref = false;
  var mqReduce = null;
  var rafId = 0, lastTs = 0, acc = 0, lastScene = null, fade = 0;
  var backRetreated = false, perfFrames = 0, perfElapsed = 0;
  var reported = Object.create(null);

  /* ---------- small helpers ---------- */

  function nowMs() {
    return (window.performance && typeof window.performance.now === 'function') ? window.performance.now() : Date.now();
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function warn(key, err) {
    if (reported[key]) return;
    reported[key] = true;
    try { if (window.console && console.warn) console.warn('[Hollowlight runner] ' + key + ':', err); } catch (ignore) {}
  }

  /* ---------- DOM / sizing ---------- */

  function ensureDom() {
    if (dom) return dom;
    if (!doc || !doc.body || !doc.createElement) return null;
    var host = doc.getElementById('hl-app');
    if (!host) {
      host = doc.createElement('div');
      host.id = 'hl-app';
      doc.body.appendChild(host);
    }
    if (!doc.getElementById('hl-style')) {
      var style = doc.createElement('style');
      style.id = 'hl-style';
      style.textContent = CSS;
      (doc.head || doc.documentElement).appendChild(style);
    }
    var canvas = doc.getElementById('hl-canvas');
    if (!canvas) {
      canvas = doc.createElement('canvas');
      canvas.id = 'hl-canvas';
      canvas.width = W; canvas.height = H;
      host.appendChild(canvas);
    }
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Hollowlight: a knight carries the last light through the night');
    var ctx = null;
    try { ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d'); } catch (err) { ctx = null; }
    dom = { host: host, canvas: canvas, ctx: ctx };
    return dom;
  }

  function layout() {
    if (!dom) return;
    var vw = window.innerWidth || doc.documentElement.clientWidth || W;
    var vh = window.innerHeight || doc.documentElement.clientHeight || H;
    var fit = Math.min(vw / W, vh / H);
    if (!(fit > 0)) fit = 1;
    var cw = Math.floor(W * fit);
    var ch = Math.round(cw * H / W);
    if (ch > vh) { ch = Math.floor(vh); cw = Math.round(ch * W / H); }
    if (cw > vw) { cw = Math.floor(vw); ch = Math.round(cw * H / W); }
    cw = Math.max(cw, 160); ch = Math.max(90, Math.round(cw * H / W));

    var dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
    var bw, bh;
    if (backRetreated) {
      bw = W; bh = H;
    } else {
      bw = Math.round(cw * dpr);
      bh = Math.round(bw * H / W);
      if (bw > MAX_BACK_W) { bw = MAX_BACK_W; bh = Math.round(bw * H / W); }
      if (bw * bh > MAX_BACK_PIXELS) {
        var budgetScale = Math.sqrt(MAX_BACK_PIXELS / (bw * bh));
        bw = Math.floor(bw * budgetScale);
        bh = Math.round(bw * H / W);
        while (bw * bh > MAX_BACK_PIXELS && bw > 1) { bw--; bh = Math.round(bw * H / W); }
      }
      if (bw < MIN_BACK_W) { bw = MIN_BACK_W; bh = H; }       // never below logical 1280x720; compositor downsamples
    }

    var canvas = dom.canvas;
    if (canvas.style.width !== cw + 'px') canvas.style.width = cw + 'px';
    if (canvas.style.height !== ch + 'px') canvas.style.height = ch + 'px';
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    view = { cw: cw, ch: ch, bw: bw, bh: bh, dpr: dpr, sx: bw / W, sy: bh / H };
    if (loading && !s) drawLoading();
  }

  function noteFrame(dt) {
    if (backRetreated || document.hidden) { perfFrames = 0; perfElapsed = 0; return; }
    if (!(dt > 0) || dt > 2) { perfFrames = 0; perfElapsed = 0; return; }
    perfFrames++;
    perfElapsed += dt;
    if (perfFrames >= PERF_MIN_FRAMES && perfElapsed >= PERF_MIN_SEC) {
      var avg = perfElapsed / perfFrames;
      perfFrames = 0; perfElapsed = 0;
      if (avg > SLOW_FRAME_SEC) {
        backRetreated = true;
        layout();
      }
    }
  }

  function toLogical(e) {
    var r = dom.canvas.getBoundingClientRect();
    var rw = r.width || (view ? view.cw : W), rh = r.height || (view ? view.ch : H);
    return { x: (e.clientX - r.left) * (W / rw), y: (e.clientY - r.top) * (H / rh) };
  }

  /* ---------- audio bridge (gated on user gesture; one fault disables it gracefully) ---------- */

  function audioObj() {
    return (HL.audio && typeof HL.audio === 'object') ? HL.audio : null;
  }

  function unlockAudio() {
    if (audioStarted || audioDead) return;
    var a = audioObj();
    if (!a) return;
    try {
      if (typeof a.start === 'function') a.start();
      audioStarted = true;
      if (s) syncAudio();
    } catch (err) {
      audioDead = true; audioStarted = false;
      warn('audio', err);
    }
  }

  function syncAudio() {
    if (!audioStarted || audioDead || !s) return;
    var a = audioObj();
    if (!a) return;
    try { if (typeof a.sync === 'function') a.sync(s); }
    catch (err) { audioDead = true; warn('audio', err); }
  }

  function cueAudio(name) {
    if (!audioStarted || audioDead || !s) return;
    var a = audioObj();
    if (!a) return;
    try { if (typeof a.cue === 'function') a.cue(name, s); }
    catch (err) { audioDead = true; warn('audio', err); }
  }

  function audioHook(name, arg) {
    if (!audioStarted || audioDead) return false;
    var a = audioObj();
    if (!a || typeof a[name] !== 'function') return false;
    try { a[name](arg); return true; }
    catch (err) { audioDead = true; warn('audio', err); return false; }
  }

  /* ---------- state lifecycle ---------- */

  function freshState() {
    var ns = null;
    try { ns = (typeof HL.create === 'function') ? HL.create() : null; }
    catch (err) { warn('create', err); ns = null; }
    if (!ns || typeof ns !== 'object') return null;
    ns.menu = true; ns.paused = false; ns.muted = !!mutedPref; ns.reduced = !!reducedPref;
    if (!Array.isArray(ns.events)) ns.events = [];
    return ns;
  }

  function clearEdges() { edge.dash = false; edge.interact = false; edge.swap = false; }

  function clearPointers() {
    attackPointers = Object.create(null);
    attackPointerCount = 0;
  }

  function beginState(ns, menu) {
    s = ns;
    clearEdges(); clearPointers(); keys = Object.create(null);
    acc = 0; lastTs = 0; fade = 0;
    lastScene = s ? s.scene : null;
    if (s) { s.menu = !!menu; s.paused = false; }
  }

  function startPlay() {
    if (!s || !s.menu) return;
    s.menu = false; s.paused = false;
    acc = 0; lastTs = 0; clearEdges();
    if (Array.isArray(s.events)) s.events.length = 0;
    syncAudio();
  }

  function canPause() {
    return !!s && !s.menu && !s.paused && s.phase !== 'victory' && s.phase !== 'defeat';
  }

  function pausePlay() {
    if (!canPause()) return;
    s.paused = true; acc = 0; lastTs = 0; clearEdges();
    syncAudio();
  }

  function resumePlay() {
    if (!s || !s.paused) return;
    s.paused = false; acc = 0; lastTs = 0; clearEdges();
    syncAudio();
  }

  function doRetry() {
    if (!s) return;
    var keepMuted = !!s.muted, keepReduced = !!s.reduced;
    var ns = null;
    try {
      if (typeof HL.retry === 'function') {
        var r = HL.retry(s);
        if (r && typeof r === 'object' && r !== s) ns = r;
        else if (r === s || r === undefined || r === null) ns = s;
      }
    } catch (err) { warn('retry', err); ns = null; }
    if (!ns) ns = freshState();
    if (!ns) return;
    if (!Array.isArray(ns.events)) ns.events = [];
    ns.events.length = 0;
    ns.muted = keepMuted; ns.reduced = keepReduced;
    beginState(ns, false);
    syncAudio();
  }

  function doReplay() {
    var ns = freshState();
    if (!ns) return;
    ns.events.length = 0;
    beginState(ns, false);
    syncAudio();
  }

  function toggleMute() {
    if (!s) return;
    s.muted = !s.muted;
    mutedPref = !!s.muted;
    syncAudio();
  }

  function handleAction(action) {
    if (!action || !s) return false;
    switch (action) {
      case 'start': startPlay(); return true;
      case 'resume': resumePlay(); return true;
      case 'pause': pausePlay(); return true;
      case 'retry': doRetry(); return true;
      case 'replay': doReplay(); return true;
      case 'mute': toggleMute(); return true;
      default: return false;
    }
  }

  function confirmKey() {
    if (!s) return;
    if (s.menu) startPlay();
    else if (s.phase === 'defeat') doRetry();
    else if (s.phase === 'victory') doReplay();
    else if (s.paused) resumePlay();
  }

  function resetKey() {
    if (!s || s.menu) return;
    if (s.phase === 'victory') doReplay();
    else doRetry();
  }

  function togglePause() {
    if (!s) return;
    if (s.paused) { if (s.phase !== 'victory' && s.phase !== 'defeat') resumePlay(); }
    else if (canPause()) pausePlay();
  }

  /* ---------- events from simulation ---------- */

  function drainEvents() {
    if (!s || !Array.isArray(s.events)) return;
    while (s.events.length) {
      var name = s.events.shift();
      if (typeof name === 'string' && name) cueAudio(name);
    }
  }

  function checkScene() {
    if (!s) return;
    if (!lastScene) { lastScene = s.scene; return; }
    if (s.scene && s.scene !== lastScene) {
      fade = reducedPref ? 0 : 1;
      lastScene = s.scene;
    }
  }

  /* ---------- input ---------- */

  function keyCode(e) {
    if (e.code) return e.code;
    if (e.key && KEY_FALLBACK[e.key]) return KEY_FALLBACK[e.key];
    if (e.key && e.key.length === 1) return 'Key' + e.key.toUpperCase();
    return e.key || '';
  }

  function onKeyDown(e) {
    var code = keyCode(e);
    if (GAME_CODES[code] && e.preventDefault) e.preventDefault();
    unlockAudio();
    if (e.repeat) return;
    keys[code] = true;
    if (!s) return;

    if (code === 'KeyM') { toggleMute(); return; }
    if (code === 'Escape' || code === 'KeyP') { togglePause(); return; }
    if (code === 'KeyR') { resetKey(); return; }
    if (code === 'Enter' || code === 'NumpadEnter') { confirmKey(); return; }
    if (code === 'KeyE') {
      if (s.menu) startPlay();
      else if (s.phase === 'defeat') doRetry();
      else if (!s.paused && s.phase !== 'victory') edge.interact = true;
      return;
    }
    if (code === 'Space') {
      if (s.menu) startPlay();
      else if (!s.paused && s.phase !== 'victory' && s.phase !== 'defeat') edge.dash = true;
      return;
    }
    if (code === 'KeyQ') {
      if (!s.paused && !s.menu && s.phase !== 'victory' && s.phase !== 'defeat') edge.swap = true;
      return;
    }
  }

  function onKeyUp(e) {
    var code = keyCode(e);
    delete keys[code];
    if (GAME_CODES[code] && e.preventDefault) e.preventDefault();
  }

  function pointerCaptureOff(pointerId) {
    if (attackPointers[pointerId] !== undefined) {
      delete attackPointers[pointerId];
      attackPointerCount = Math.max(0, attackPointerCount - 1);
    }
  }

  function onPointerDown(e) {
    if (!s || !dom) return;
    if (e.pointerType === 'mouse' && typeof e.button === 'number' && e.button !== 0) return;
    unlockAudio();
    try { dom.canvas.focus({ preventScroll: true }); } catch (off) {}
    var p = toLogical(e);
    var action = null;
    if (typeof HL.uiAction === 'function') {
      try { action = HL.uiAction(s, p.x, p.y); } catch (err) { warn('uiAction', err); action = null; }
    }
    if (action) {
      if (e.preventDefault) e.preventDefault();
      handleAction(action);
      return;
    }
    if (s.menu || s.paused || s.phase === 'victory' || s.phase === 'defeat') return;
    if (e.preventDefault) e.preventDefault();
    if (!attackPointers[e.pointerId]) { attackPointers[e.pointerId] = true; attackPointerCount++; }
    try { dom.canvas.setPointerCapture(e.pointerId); } catch (off) {}
  }

  function onPointerUp(e) {
    pointerCaptureOff(e.pointerId);
    try { if (dom && dom.canvas.hasPointerCapture && dom.canvas.hasPointerCapture(e.pointerId)) dom.canvas.releasePointerCapture(e.pointerId); } catch (off) {}
  }

  function onPointerMove(e) {
    if (!s || !dom || e.pointerType === 'touch') return;
    var p = toLogical(e);
    var action = null;
    if (typeof HL.uiAction === 'function') {
      try { action = HL.uiAction(s, p.x, p.y); } catch (err) { action = null; }
    }
    var want = action ? 'pointer' : 'default';
    if (dom.canvas.style.cursor !== want) dom.canvas.style.cursor = want;
  }

  function pollPad() {
    var gp = null;
    try {
      var pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (var i = 0; i < pads.length; i++) { if (pads[i] && pads[i].connected) { gp = pads[i]; break; } }
    } catch (err) { gp = null; }
    var prev = pad.prev;
    var x = 0, y = 0, attack = false, dashB = false, intB = false, swapB = false, startB = false;
    if (gp) {
      var ax = gp.axes && gp.axes[0] || 0, ay = gp.axes && gp.axes[1] || 0;
      if (Math.abs(ax) > 0.28) x += ax;
      if (Math.abs(ay) > 0.28) y += ay;
      var b = gp.buttons || [];
      var down = function (idx) { return !!(b[idx] && b[idx].pressed); };
      var val = function (idx) { return b[idx] && typeof b[idx].value === 'number' ? b[idx].value : 0; };
      if (down(14)) x -= 1; if (down(15)) x += 1; if (down(12)) y -= 1; if (down(13)) y += 1;
      attack = down(2) || val(7) > 0.4;
      dashB = down(1) || down(5);
      intB = down(0);
      swapB = down(3) || down(4);
      startB = down(9);
    }
    pad.x = clamp(x, -1, 1); pad.y = clamp(y, -1, 1); pad.attack = attack;
    if (gp) {
      if (intB && !prev.interact) {
        unlockAudio();
        if (s) {
          if (s.menu) startPlay();
          else if (s.phase === 'defeat') doRetry();
          else if (s.phase === 'victory') doReplay();
          else if (s.paused) resumePlay();
          else edge.interact = true;
        }
      }
      if (startB && !prev.start) {
        unlockAudio();
        if (s) {
          if (s.menu) startPlay();
          else if (s.paused) togglePause();
          else if (canPause()) pausePlay();
        }
      }
      if (s && !s.menu && !s.paused && s.phase !== 'victory' && s.phase !== 'defeat') {
        if (dashB && !prev.dash) edge.dash = true;
        if (swapB && !prev.swap) edge.swap = true;
      }
    }
    pad.prev = { dash: dashB, interact: intB, swap: swapB, start: startB };
  }

  function buildInput() {
    var ix = pad.x, iy = pad.y;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (keys.KeyW || keys.ArrowUp) iy -= 1;
    if (keys.KeyS || keys.ArrowDown) iy += 1;
    ix = clamp(ix, -1, 1); iy = clamp(iy, -1, 1);
    var len = Math.sqrt(ix * ix + iy * iy);
    if (len > 1) { ix /= len; iy /= len; }
    return {
      x: ix, y: iy,
      attack: !!keys.KeyJ || attackPointerCount > 0 || pad.attack,
      dash: edge.dash, interact: edge.interact, swap: edge.swap
    };
  }

  /* ---------- visibility / focus / resize ---------- */

  function onVisibility() {
    if (document.hidden) {
      clearEdges(); acc = 0; lastTs = 0;
      clearPointers(); keys = Object.create(null);
      if (canPause()) pausePlay();
      if (audioStarted && !audioDead) {
        if (!audioHook('pause')) syncAudio();
      }
    } else {
      lastTs = 0; acc = 0;
      if (audioStarted && !audioDead) {
        audioHook('resume');
        syncAudio();
      }
    }
  }

  function onBlur() {
    keys = Object.create(null);
    clearPointers();
    pad.prev = { dash: false, interact: false, swap: false, start: false };
    pad.attack = false; pad.x = 0; pad.y = 0;
    if (canPause()) pausePlay();
  }

  function bindEvents() {
    var c = dom.canvas;
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp, { passive: false });
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerUp, true);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', layout);
    if (window.visualViewport && window.visualViewport.addEventListener) window.visualViewport.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVisibility);
    c.addEventListener('pointerdown', onPointerDown, { passive: false });
    c.addEventListener('pointermove', onPointerMove, { passive: true });
    c.addEventListener('pointercancel', onPointerUp);
    c.addEventListener('lostpointercapture', function (e) { pointerCaptureOff(e.pointerId); });
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    c.addEventListener('dragstart', function (e) { e.preventDefault(); });
    if (typeof window.ResizeObserver === 'function') {
      try { new window.ResizeObserver(layout).observe(dom.host); } catch (err) {}
    }
    reducedPref = !!(mqReduce && mqReduce.matches);
    if (mqReduce) {
      var onChange = function () { reducedPref = !!mqReduce.matches; if (s) s.reduced = reducedPref; };
      if (typeof mqReduce.addEventListener === 'function') mqReduce.addEventListener('change', onChange);
      else if (typeof mqReduce.addListener === 'function') mqReduce.addListener(onChange);
    }
  }

  /* ---------- frame loop ---------- */

  function frame(ts) {
    rafId = window.requestAnimationFrame(frame);
    if (!running || !s || !dom) return;
    var now = (typeof ts === 'number' ? ts : nowMs()) / 1000;
    if (!lastTs) lastTs = now;
    var rawDt = now - lastTs;
    var dt = clamp(rawDt, 0, 0.1);
    lastTs = now;
    noteFrame(rawDt);

    pollPad();

    if (!document.hidden) {
      if (s.menu) {
        s.time = (+s.time || 0) + dt;
        acc = 0;
      } else if (s.paused) {
        clearEdges(); acc = 0;
      } else {
        acc = Math.min(acc + dt, STEP * (MAX_STEPS + 1));
        var steps = 0;
        while (acc >= STEP && steps < MAX_STEPS) {
          var input = buildInput();
          var t0 = +s.time || 0;
          try { HL.step(s, input, STEP); }
          catch (err) { warn('step', err); acc = 0; clearEdges(); break; }
          if (!(+s.time > t0)) s.time = t0 + STEP;
          clearEdges();
          drainEvents();
          checkScene();
          acc -= STEP; steps++;
          if (s.menu || s.paused) { acc = 0; break; }
        }
        if (acc > STEP * MAX_STEPS) acc = 0;
      }
      fade = fade > 0 ? Math.max(0, fade - dt / FADE_SECONDS) : 0;
    } else {
      acc = 0; clearEdges();
    }

    syncAudio();
    render();
  }

  /* ---------- rendering ---------- */

  function layer(fn, a, b, key) {
    if (typeof fn !== 'function') return;
    var ctx = dom.ctx;
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(view.sx, 0, 0, view.sy, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    try { fn(ctx, a, b); }
    catch (err) { warn(key, err); }
    ctx.restore();
  }

  function drawActors() {
    var items = [];
    var i, n = 0;
    if (s.beacon && isFinite(s.beacon.y)) items.push({ y: +s.beacon.y, k: 0, i: n++, key: 'beacon', fn: HL.beacon, arg: s });
    if (Array.isArray(s.sockets)) {
      for (i = 0; i < s.sockets.length; i++) {
        var so = s.sockets[i];
        if (so && so.kind && so.level > 0 && isFinite(so.y)) {
          items.push({ y: +so.y, k: 1, i: n++, key: 'tower', fn: HL.tower, arg: s, arg2: so });
        }
      }
    }
    if (Array.isArray(s.enemies)) {
      for (i = 0; i < s.enemies.length; i++) {
        var en = s.enemies[i];
        if (en && isFinite(en.y)) items.push({ y: +en.y, k: 2, i: n++, key: 'enemy', fn: HL.enemy, arg: s, arg2: en });
      }
    }
    if (s.player && isFinite(s.player.y)) items.push({ y: +s.player.y, k: 3, i: n++, key: 'knight', fn: HL.knight, arg: s });
    items.sort(function (a, b) { return (a.y - b.y) || (a.k - b.k) || (a.i - b.i); });
    for (var j = 0; j < items.length; j++) layer(items[j].fn, items[j].arg, items[j].arg2, items[j].key);
  }

  function drawFade() {
    if (fade <= 0.001) return;
    var ctx = dom.ctx;
    if (!ctx) return;
    var a = fade * fade * 0.62;
    ctx.save();
    ctx.setTransform(view.sx, 0, 0, view.sy, 0, 0);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(7,9,20,' + a.toFixed(4) + ')');
    g.addColorStop(0.55, 'rgba(13,16,32,' + (a * 0.86).toFixed(4) + ')');
    g.addColorStop(1, 'rgba(5,6,12,' + (a * 0.95).toFixed(4) + ')');
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function render() {
    if (!dom || !dom.ctx || !view) return;
    var ctx = dom.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#05060b';
    ctx.fillRect(0, 0, view.bw, view.bh);
    ctx.restore();
    if (!s) return;

    layer(s.scene === 'hollow' ? HL.hollow : HL.valley, s, undefined, s.scene === 'hollow' ? 'hollow' : 'valley');
    layer(HL.air, s, undefined, 'air');
    layer(HL.ground, s, undefined, 'ground');
    drawActors();
    layer(HL.effects, s, undefined, 'effects');
    drawFade();
    layer(HL.hud, s, undefined, 'hud');
  }

  /* ---------- loading / error screens (runner chrome, drawn before HUD exists) ---------- */

  var SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif';

  function drawLoading() {
    if (!dom || !dom.ctx || !view) return;
    var ctx = dom.ctx, bw = view.bw, bh = view.bh;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    var g = ctx.createRadialGradient(bw * 0.5, bh * 0.44, 0, bw * 0.5, bh * 0.44, Math.max(bw, bh) * 0.72);
    g.addColorStop(0, '#151c30');
    g.addColorStop(0.5, '#0a0e1a');
    g.addColorStop(1, '#04050a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, bw, bh);
    ctx.setTransform(view.sx, 0, 0, view.sy, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    var rg = ctx.createRadialGradient(640, 312, 0, 640, 312, 110);
    rg.addColorStop(0, 'rgba(255,196,120,0.30)');
    rg.addColorStop(0.4, 'rgba(240,150,80,0.10)');
    rg.addColorStop(1, 'rgba(240,150,80,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(510, 190, 260, 244);
    ctx.beginPath();
    ctx.arc(640, 312, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd9a0';
    ctx.fill();

    ctx.fillStyle = 'rgba(245,233,212,0.94)';
    ctx.font = '500 46px ' + SERIF;
    ctx.fillText('Hollowlight', 640, 282);

    ctx.strokeStyle = 'rgba(206,172,112,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(600, 330.5); ctx.lineTo(680, 330.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(640, 330.5, 2.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(206,172,112,0.8)'; ctx.fill();

    var label = 'Kindling the light';
    if (loadTotal > 0) label = loadDone >= loadTotal ? 'The lantern is lit' : 'Kindling the light';
    ctx.font = 'italic 400 17px ' + SERIF;
    ctx.fillStyle = 'rgba(226,210,184,0.66)';
    ctx.fillText(label, 640, 362);

    if (loadTotal > 0) {
      var bwid = 148, done = Math.min(loadDone, loadTotal) / loadTotal;
      ctx.fillStyle = 'rgba(226,210,184,0.14)';
      ctx.fillRect(640 - bwid / 2, 392, bwid, 1.5);
      ctx.fillStyle = 'rgba(240,180,104,0.82)';
      ctx.fillRect(640 - bwid / 2, 392, bwid * done, 1.5);
    }
    ctx.restore();
  }

  function drawFailure() {
    if (!dom || !dom.ctx || !view) return;
    var ctx = dom.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05060b';
    ctx.fillRect(0, 0, view.bw, view.bh);
    ctx.setTransform(view.sx, 0, 0, view.sy, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(245,233,212,0.92)';
    ctx.font = '500 34px ' + SERIF;
    ctx.fillText('Hollowlight could not start', 640, 340);
    ctx.font = 'italic 400 17px ' + SERIF;
    ctx.fillStyle = 'rgba(226,210,184,0.62)';
    ctx.fillText('The game scripts did not finish loading. Rebuild the page and try again.', 640, 382);
    ctx.restore();
  }

  /* ---------- boot & hooks ---------- */

  function boot() {
    if (booted) return;
    if (!ensureDom()) return;
    if (!dom.ctx) { warn('canvas', '2D context unavailable'); return; }
    booted = true;
    bindEvents();
    layout();
    loading = true;
    drawLoading();

    var pending = HL.ready.slice();
    loadTotal = pending.length; loadDone = 0;
    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      loading = false;
      ready = true;
      s = freshState();
      if (s) beginState(s, true);
      acc = 0; lastTs = 0;
      running = true;
      if (!rafId) rafId = window.requestAnimationFrame(frame);
      syncAudio();
    }
    if (!loadTotal) { finish(); return; }
    var settle = function () {
      loadDone++;
      if (!s) drawLoading();
      if (loadDone >= loadTotal) finish();
    };
    for (var i = 0; i < pending.length; i++) {
      if (pending[i] && typeof pending[i].then === 'function') pending[i].then(settle, settle);
      else settle();
    }
    window.setTimeout(function () { if (!finished) { warn('ready', 'asset preload timed out; starting without it'); finish(); } }, 25000);
  }

  HL.__boot = boot;
  HL.getState = function () { return s; };
  HL.getView = function () {
    return {
      booted: booted, ready: ready, running: running, loading: loading, loadDone: loadDone, loadTotal: loadTotal,
      canvas: (dom && dom.canvas) ? { cssW: parseFloat(dom.canvas.style.width) || 0, cssH: parseFloat(dom.canvas.style.height) || 0, backW: dom.canvas.width, backH: dom.canvas.height, dpr: view ? view.dpr : 0, backScale: view ? view.sx : 0, pixelBudget: MAX_BACK_PIXELS, retreated: backRetreated } : null,
      viewport: { w: window.innerWidth || 0, h: window.innerHeight || 0 },
      fade: fade,
      hidden: !!document.hidden,
      audio: { started: audioStarted, dead: audioDead, available: !!audioObj() },
      flags: s ? { menu: !!s.menu, paused: !!s.paused, muted: !!s.muted, reduced: !!s.reduced, phase: s.phase, scene: s.scene, time: s.time } : null
    };
  };

  mqReduce = (typeof window.matchMedia === 'function') ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  reducedPref = !!(mqReduce && mqReduce.matches);

  if (doc && doc.body) ensureDom();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { window.setTimeout(boot, 0); });
  } else {
    window.setTimeout(boot, 0);
  }
})();
