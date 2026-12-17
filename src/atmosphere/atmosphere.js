/* Hollowlight — atmosphere & environment unit
   HL.air, HL.ground, HL.beacon, HL.tower, HL.effects
   Painterly Canvas 2D, 1280x720 logical space. Deterministic, no assets, no network. */
(function () {
  'use strict';
  var HL = window.HL = window.HL || {};
  var PI = Math.PI, TAU = PI * 2;
  var W = 1280, H = 720;

  /* ---------- palette (tuned to the lighting handoff) ---------- */
  var C = {
    amber: [255, 153, 71], warm: [255, 181, 92], cream: [255, 242, 204], gold: [242, 215, 122],
    ember: [255, 118, 54], rose: [255, 170, 140], hot: [255, 228, 170],
    silver: [207, 224, 255], moon: [228, 235, 255], ice: [198, 220, 255], mist: [150, 175, 235],
    mint: [185, 245, 208], teal: [127, 182, 196], leaf: [78, 136, 144],
    danger: [255, 122, 107], red: [214, 74, 62], emberRed: [255, 150, 90],
    ink: [22, 20, 42], violet: [66, 48, 96], ash: [120, 120, 150],
    stoneD: [26, 32, 56], stone: [58, 70, 104], stoneL: [104, 104, 134],
    bronzeD: [68, 42, 28], bronze: [140, 90, 44], brass: [206, 146, 72], brassHi: [255, 226, 160],
    bone: [150, 142, 150], boneD: [70, 66, 88]
  };

  /* ---------- math helpers ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function fract(v) { return v - Math.floor(v); }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : Math.round(a * 1000) / 1000) + ')'; }
  function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function depthK(y) { return 0.8 + clamp((y - 422) / 232, -0.25, 1.25) * 0.34; }
  function qPoint(x0, y0, cx, cy, x1, y1, u) {
    var v = 1 - u;
    return [v * v * x0 + 2 * v * u * cx + u * u * x1, v * v * y0 + 2 * v * u * cy + u * u * y1];
  }

  /* ---------- state readers (never mutate state) ---------- */
  function getT(s) { return s && typeof s.time === 'number' && isFinite(s.time) ? s.time : 0; }
  function getNight(s) { return clamp(s && isFinite(s.night) ? s.night : 0, 0, 1); }
  function getDawn(s) { return clamp(s && isFinite(s.dawn) ? s.dawn : 0, 0, 1); }
  function getDim(s) { return s && s.menu ? 0.55 : 1; }
  function getMotion(s) { return s && s.reduced ? 0.25 : 1; }
  function getScene(s) { return s && s.scene === 'hollow' ? 'hollow' : 'valley'; }
  function getPhase(s) { return (s && s.phase) || 'setup'; }
  function list(v) { return Array.isArray(v) ? v : []; }

  var DEF_BEACON = { x: 640, y: 532 };
  var DEF_SOCKETS = [
    { x: 330, y: 475, kind: null, level: 0, flash: 0 },
    { x: 417, y: 604, kind: null, level: 0, flash: 0 },
    { x: 862, y: 604, kind: null, level: 0, flash: 0 },
    { x: 949, y: 475, kind: null, level: 0, flash: 0 }
  ];
  var EXIT = { x: 1190, y: 490 };
  function getBeacon(s) {
    var b = s && s.beacon;
    if (!b) return { x: DEF_BEACON.x, y: DEF_BEACON.y, hp: 10, maxHp: 10 };
    return {
      x: isFinite(b.x) ? b.x : DEF_BEACON.x,
      y: isFinite(b.y) ? b.y : DEF_BEACON.y,
      hp: isFinite(b.hp) ? b.hp : (isFinite(b.maxHp) ? b.maxHp : 10),
      maxHp: isFinite(b.maxHp) && b.maxHp > 0 ? b.maxHp : 10
    };
  }
  function getSockets(s) {
    var a = s && s.sockets;
    if (!Array.isArray(a) || !a.length) return DEF_SOCKETS;
    var out = [];
    for (var i = 0; i < a.length; i++) {
      var k = a[i] || {};
      out.push({
        x: isFinite(k.x) ? k.x : DEF_SOCKETS[i % 4].x,
        y: isFinite(k.y) ? k.y : DEF_SOCKETS[i % 4].y,
        kind: k.kind || null,
        level: +k.level || 0,
        flash: +k.flash || 0
      });
    }
    return out;
  }
  function kindColor(kind) { return kind === 'bell' ? C.silver : C.warm; }

  /* ---------- cached tabby light sprites (radial glow / soft shape) ---------- */
  var spriteCache = {};
  function spriteFor(c) {
    var key = (c[0] | 0) + '_' + (c[1] | 0) + '_' + (c[2] | 0);
    if (spriteCache[key]) return spriteCache[key];
    if (typeof document === 'undefined' || !document.createElement) return null;
    var cv = document.createElement('canvas');
    cv.width = 96; cv.height = 96;
    var g = cv.getContext('2d');
    if (!g) return null;
    var grd = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    grd.addColorStop(0, rgba(c, 1));
    grd.addColorStop(0.3, rgba(c, 0.56));
    grd.addColorStop(0.64, rgba(c, 0.16));
    grd.addColorStop(1, rgba(c, 0));
    g.fillStyle = grd;
    g.fillRect(0, 0, 96, 96);
    spriteCache[key] = cv;
    return cv;
  }
  function addGlow(ctx, x, y, rx, ry, c, a) {
    if (!(a > 0.004)) return;
    var sp = spriteFor(c);
    if (!sp) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.drawImage(sp, x - rx, y - ry, rx * 2, ry * 2);
    ctx.restore();
  }
  function softPuff(ctx, x, y, rx, ry, c, a) {
    if (!(a > 0.004)) return;
    var sp = spriteFor(c);
    if (!sp) return;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.drawImage(sp, x - rx, y - ry, rx * 2, ry * 2);
    ctx.restore();
  }
  var DARK = [5, 7, 18];
  function softShadow(ctx, x, y, rx, ry, a) { softPuff(ctx, x, y, rx, ry, DARK, a); }

  function star4(ctx, x, y, r, rot, a, col) {
    if (!(a > 0.004) || !(r > 0.1)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = rgba(col, 1);
    ctx.beginPath();
    var w = r * 0.22;
    for (var i = 0; i < 8; i++) {
      var ang = i * PI / 4, rr = i % 2 === 0 ? r : w;
      var px = Math.cos(ang) * rr, py = Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function diamond(ctx, x, y, rw, rh, col, a, strokeOnly, lw) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y - rh); ctx.lineTo(x + rw, y); ctx.lineTo(x, y + rh); ctx.lineTo(x - rw, y);
    ctx.closePath();
    if (strokeOnly) { ctx.strokeStyle = rgba(col, 1); ctx.lineWidth = lw || 1.2; ctx.globalAlpha = clamp(a, 0, 1); ctx.stroke(); }
    else { ctx.fillStyle = rgba(col, 1); ctx.globalAlpha = clamp(a, 0, 1); ctx.fill(); }
    ctx.restore();
  }
  function lineGlow(ctx, pts, col, a, width) {
    if (!(a > 0.004)) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(col, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = clamp(pass === 0 ? a * 0.22 : a, 0, 1);
      ctx.lineWidth = pass === 0 ? width * 4.2 : width;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
    ctx.restore();
  }
  function ellipseRing(ctx, x, y, rx, ry, col, a, lw, dash) {
    if (!(a > 0.004) || !(rx > 0.2)) return;
    ctx.save();
    ctx.strokeStyle = rgba(col, 1);
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.lineWidth = lw || 1.5;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.ellipse(x, y, rx, Math.max(0.2, ry), 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  function ellipseFill(ctx, x, y, rx, ry, style, a) {
    ctx.save();
    ctx.globalAlpha = clamp(a == null ? 1 : a, 0, 1);
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, Math.max(0.2, ry), 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  /* =====================================================================
     HL.air — atmosphere in front of the painted vista, behind actors
     ===================================================================== */
  var MOTES = [], SHAFT = [], BIRDS = [];
  (function () {
    var i;
    for (i = 0; i < 38; i++) {
      MOTES.push({
        x: hash(i * 3.13 + 1.7), y: hash(i * 5.71 + 2.3), sp: 0.45 + hash(i * 7.37 + 3.1) * 0.9,
        sz: 0.8 + hash(i * 11.1 + 4.9) * 1.9, ph: hash(i * 13.7 + 5.3) * TAU,
        amp: 5 + hash(i * 17.3 + 6.1) * 14, high: hash(i * 19.9 + 7.7)
      });
    }
    for (i = 0; i < 26; i++) {
      SHAFT.push({
        x: 0.24 + hash(i * 2.9 + 0.4) * 0.42, y: hash(i * 6.1 + 1.2), sp: 0.35 + hash(i * 8.3 + 2.8) * 0.9,
        sz: 0.7 + hash(i * 10.7 + 3.6) * 1.7, ph: hash(i * 12.9 + 4.2) * TAU, sway: 6 + hash(i * 14.3 + 5.5) * 16
      });
    }
    for (i = 0; i < 3; i++) BIRDS.push({ off: hash(i * 4.7 + 2.2), y: 128 + i * 31 + hash(i * 6.3 + 1) * 14, sp: 9 + i * 2.3, ph: hash(i * 8.1 + 3) * TAU });
  })();

  HL.air = function (ctx, s) {
    if (!ctx) return;
    s = s || {};
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    var t = getT(s), n = getNight(s), dw = getDawn(s), dim = getDim(s), mo = getMotion(s);
    var hollow = getScene(s) === 'hollow';
    var ph = getPhase(s);

    if (!hollow) {
      /* low valley mist, drifting across the horizon band */
      var mistCol = mixc(mixc([255, 208, 172], [142, 168, 232], n), [255, 212, 176], dw * 0.7);
      for (var m = 0; m < 3; m++) {
        var mx = ((t * (4 + m * 1.7) + m * 430 + 120) % 1740) - 230;
        var my = 380 + m * 20;
        var ma = (0.075 + 0.03 * Math.sin(t * 0.27 + m * 1.9)) * dim;
        addGlow(ctx, mx, my, 330 - m * 34, 26 + m * 5, mistCol, ma);
      }
      /* a second, slower counter-drifting wisp lower on the grass */
      addGlow(ctx, ((1240 - t * 3.2) % 1700 + 1700) % 1700 - 210, 438, 300, 22, mixc(mistCol, [206, 222, 255], 0.35), 0.06 * dim);

      /* far birds at dusk/day */
      if (n < 0.72) {
        var ba = (0.34 * (1 - n) + 0.06) * dim;
        for (var b = 0; b < BIRDS.length; b++) {
          var bd = BIRDS[b];
          var bx = ((t * bd.sp + bd.off * 1500) % 1500) - 90;
          if (bx < -40 || bx > W + 40) continue;
          var by = bd.y + Math.sin(t * 0.37 + bd.ph) * 8;
          var flap = 0.45 + 0.55 * Math.sin(t * 3.4 * (0.55 + 0.35 * mo) + bd.ph) * mo;
          var span = 5.2 + b * 1.1;
          ctx.save();
          ctx.strokeStyle = rgba([48, 42, 72], 1);
          ctx.globalAlpha = ba;
          ctx.lineWidth = 1.25;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(bx - span, by - span * 0.42 * flap);
          ctx.quadraticCurveTo(bx - span * 0.35, by - span * 0.1 - flap * 1.4, bx, by);
          ctx.quadraticCurveTo(bx + span * 0.35, by - span * 0.1 - flap * 1.4, bx + span, by - span * 0.42 * flap);
          ctx.stroke();
          ctx.restore();
        }
      }

      /* drifting pollen / seed fluff in front of the paintings (never dense, never near HUD) */
      var cDay = [255, 230, 196], cNight = [186, 206, 255], cDawn = [255, 216, 170];
      var mc = mixc(mixc(cDay, cNight, n), cDawn, dw * 0.8);
      var step = s.reduced ? 2 : 1;
      for (var i = 0; i < MOTES.length; i += step) {
        var p = MOTES[i];
        var px = ((p.x * 1360 + t * 13 * p.sp * (0.35 + 0.65 * mo)) % 1360) - 40;
        var pyBase = p.high < 0.66 ? 70 + p.y * 330 : 420 + (p.y - 0.66) * 440;
        var py = pyBase + Math.sin(t * 0.55 * (0.4 + 0.6 * mo) + p.ph) * p.amp;
        var tw = 0.55 + 0.45 * Math.sin(t * 1.2 + p.ph * 2.1);
        var pa = (p.high < 0.66 ? 0.32 : 0.2) * (0.55 + 0.45 * n) * tw * dim;
        addGlow(ctx, px, py, p.sz * 5.5, p.sz * 5.5, mc, pa * 0.8);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(pa * 1.5, 0, 1);
        ctx.fillStyle = rgba(mc, 1);
        ctx.beginPath();
        ctx.arc(px, py, p.sz, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (p.sz > 1.9) star4(ctx, px, py, p.sz * 3.4, p.ph, pa * 0.9, mixc(mc, [255, 255, 255], 0.4));
      }
    } else {
      /* hollow: cool floor mist + dust catching the god-shaft */
      var mistC = mixc([132, 176, 196], [172, 222, 228], 0.4);
      for (var h = 0; h < 3; h++) {
        var hx = ((t * (3 + h * 1.2) + h * 410 + 80) % 1660) - 190;
        addGlow(ctx, hx, 388 + h * 18, 310, 24 + h * 5, mistC, (0.07 + 0.025 * Math.sin(t * 0.3 + h * 2.1)) * dim);
      }
      var sc = mixc([206, 236, 224], [236, 244, 238], 0.35);
      var cw = mixc(sc, [255, 226, 180], dw * 0.7);
      var stepH = s.reduced ? 2 : 1;
      for (var j = 0; j < SHAFT.length; j += stepH) {
        var q = SHAFT[j];
        var sx = (q.x + Math.sin(t * 0.21 * mo + q.ph) * 0.014) * W;
        var sy = 34 + fract(q.y + t * 0.011 * q.sp * (0.3 + 0.7 * mo)) * 470;
        var swx = sx + Math.sin(t * 0.6 * mo + q.ph) * q.sway;
        var twk = 0.5 + 0.5 * Math.sin(t * 1.35 + q.ph * 1.7);
        var sa = (0.28 + 0.22 * twk) * (0.85 + 0.25 * n) * dim * smooth(30, 90, sy) * (1 - smooth(470, 510, sy));
        addGlow(ctx, swx, sy, q.sz * 6, q.sz * 6, cw, sa * 0.7);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(sa * 1.5, 0, 1);
        ctx.fillStyle = rgba(cw, 1);
        ctx.beginPath();
        ctx.arc(swx, sy, q.sz, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (q.sz > 1.85) star4(ctx, swx, sy, q.sz * 3.6, q.ph, sa * 0.85, [255, 248, 224]);
      }
      /* soft bokeh pockets in the shaft */
      for (var b2 = 0; b2 < 4; b2++) {
        var bxp = (0.3 + 0.09 * b2 + Math.sin(t * 0.14 + b2 * 1.7) * 0.03) * W;
        var byp = 150 + b2 * 68 + Math.sin(t * 0.3 + b2) * 14;
        addGlow(ctx, bxp, byp, 26 + b2 * 5, 26 + b2 * 5, [176, 226, 214], (0.1 + 0.04 * Math.sin(t * 0.6 + b2 * 2)) * dim);
      }
    }
    if (ph === 'crossing' && !hollow) {
      /* light shedding from the moon bridge, caught in the air near the right edge */
      var br = (0.1 + 0.04 * Math.sin(t * 1.1)) * dim;
      addGlow(ctx, 1210, 466, 120, 64, C.silver, br);
    }
    ctx.restore();
  };
  /* =====================================================================
     HL.ground — sockets, exit / moon bridge, pickups, ground threats, roots
     ===================================================================== */
  var ROOTS = [];
  (function () {
    for (var i = 0; i < 12; i++) {
      var sx = 640 + (hash(i * 3.7 + 1.2) - 0.5) * 130;
      var sy = 408 + hash(i * 5.3 + 2.1) * 12;
      var dir = i % 2 === 0 ? 1 : -1;
      var pts = [[sx, sy]];
      var ang = 0.22 + hash(i * 7.9 + 3.3) * 0.5;
      var x = sx, y = sy;
      for (var k = 0; k < 6; k++) {
        var seg = 36 + hash(i * 11.3 + k * 2.7) * 36;
        ang += (hash(i * 13.1 + k * 4.1 + 5) - 0.5) * 0.95;
        ang = clamp(ang, 0.06, 1.15);
        var dx = dir * Math.cos(ang) * seg;
        var dy = (0.5 + 0.35 * hash(i * 17.7 + k * 3.9)) * seg;
        x = clamp(x + dx, 54, 1226);
        y = clamp(y + dy, 414, 646);
        pts.push([x, y]);
      }
      ROOTS.push({ pts: pts, w: 2.4 + hash(i * 23.1 + 0.9) * 2.6, ph: hash(i * 29.3 + 1.4) * TAU });
    }
  })();

  function rootSeg(ctx, pts, j) {
    var n = pts.length;
    var p0 = pts[Math.max(0, j - 1)], p1 = pts[j], p2 = pts[j + 1], p3 = pts[Math.min(n - 1, j + 2)];
    ctx.moveTo(p1[0], p1[1]);
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1]);
  }

  function drawTrailGlaze(ctx, s, t) {
    var n = getNight(s), dw = getDawn(s), dim = getDim(s);
    var col = mixc(mixc([255, 202, 152], [168, 182, 226], n * 0.72), [255, 212, 170], dw * 0.6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var pass = 0; pass < 2; pass++) {
      for (var x = 70; x <= 1100; x += 36) {
        var wob = Math.sin(x * 0.011 + 0.6) * 18 + (hash(x * 0.37 + pass * 9.1) - 0.5) * 16;
        var y = 552 + wob + pass * 5;
        var rx = 24 + hash(x * 0.21 + pass) * 20;
        var ry = 5 + hash(x * 0.53 + pass * 2) * 3.4;
        ctx.globalAlpha = clamp((pass === 0 ? 0.05 : 0.03) * (0.65 + 0.5 * n) * dim, 0, 1);
        ctx.drawImage(spriteFor(col), x - rx, y - ry, rx * 2, ry * 2);
      }
    }
    ctx.restore();
  }

  function drawMoonBridge(ctx, s, t, fade) {
    var dim = fade * getDim(s);
    var n = getNight(s), dw = getDawn(s);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    var x0 = 1100, x1 = 1322;
    function cy(u) { return 499 - 30 * u - 9 * Math.sin(u * PI); }
    function hh(u) { return 25 + 3.5 * Math.sin(u * PI) - 11 * smooth(0.72, 1, u); }
    function fadeK(u) { return 1 - 0.86 * smooth(0.68, 1, u); }
    var warmK = 0.3 + 0.45 * dw;
    /* light pooling on the grass and a soft under-glow beneath the span */
    addGlow(ctx, 1206, 504, 150, 40, mixc(C.silver, [255, 226, 180], dw * 0.45), 0.16 * dim);
    addGlow(ctx, 1126, 506, 70, 26, C.ice, 0.12 * dim);
    /* shadowed underside so the deck sits in the air rather than flat on the grass */
    ctx.save();
    var shG = ctx.createLinearGradient(x0, 0, x1, 0);
    shG.addColorStop(0, rgba([8, 14, 32], 0));
    shG.addColorStop(0.16, rgba([8, 14, 32], 0.44 * dim));
    shG.addColorStop(0.72, rgba([8, 14, 32], 0.36 * dim));
    shG.addColorStop(1, rgba([8, 14, 32], 0));
    ctx.fillStyle = shG;
    ctx.beginPath();
    var sj;
    for (sj = 0; sj <= 20; sj++) {
      var sv = sj / 20, syv = cy(sv) + hh(sv) - 2;
      if (sj === 0) ctx.moveTo(lerp(x0, x1, sv), syv); else ctx.lineTo(lerp(x0, x1, sv), syv);
    }
    for (sj = 20; sj >= 0; sj--) {
      var sv2 = sj / 20;
      ctx.lineTo(lerp(x0, x1, sv2), cy(sv2) + hh(sv2) + 7 + 5 * Math.sin(sv2 * PI));
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    /* base deck glow ribbon */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var N = 44;
    for (var gi = 0; gi <= N; gi++) {
      var u = gi / N;
      var gy = cy(u) + Math.sin(u * 9 + t * 0.9) * 0.6;
      addGlow(ctx, lerp(x0, x1, u), gy, 24, hh(u) * 0.9, mixc(C.mist, C.cream, 0.3 + 0.2 * dw), 0.075 * dim * fadeK(u));
    }
    ctx.restore();

    /* planks — translucent moon-boards with a lit upper lip and a cool underside */
    var PN = 18;
    for (var i = 0; i < PN; i++) {
      var u0 = i / PN, u1 = (i + 0.82) / PN;
      var xa = lerp(x0, x1, u0), xb = lerp(x0, x1, u1);
      var ya = cy(u0), yb = cy(u1);
      var ha = hh(u0), hb = hh(u1);
      var fk = fadeK((u0 + u1) * 0.5);
      var alt = i % 2 === 0;
      var plankCol = alt ? [124, 150, 208] : [156, 180, 230];
      if (i % 5 === 2) plankCol = [255, 226, 176];
      var swell = 0.5 + 0.5 * Math.sin(t * 1.1 + i * 0.7);
      var g = ctx.createLinearGradient(0, Math.min(ya, yb) - ha, 0, Math.max(ya, yb) + hb);
      g.addColorStop(0, rgba(mixc(plankCol, [246, 244, 236], 0.3), (0.5 + 0.09 * swell) * dim * fk));
      g.addColorStop(0.42, rgba(plankCol, (0.36 + 0.07 * swell) * dim * fk));
      g.addColorStop(1, rgba(mixc(plankCol, [70, 98, 168], 0.62), (0.5 + 0.05 * swell) * dim * fk));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(xa, ya - ha + 1.5);
      ctx.lineTo(xb, yb - hb + 1.5);
      ctx.lineTo(xb, yb + hb - 2.5);
      ctx.lineTo(xa, ya + ha - 1.5);
      ctx.closePath();
      ctx.fill();
      /* thin moonlit top lip and a faint leading-edge glint */
      ctx.strokeStyle = rgba(mixc([255, 250, 236], plankCol, 0.3), 0.4 * dim * fk);
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(xa + 1, ya - ha + 2.4); ctx.lineTo(xb - 1, yb - hb + 2.4); ctx.stroke();
      ctx.strokeStyle = rgba([255, 252, 240], 0.2 * dim * fk);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xa + 0.8, ya - ha * 0.2); ctx.lineTo(xa + 0.8, ya + ha * 0.6); ctx.stroke();
    }
    /* lane seam down the middle */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var seamG = ctx.createLinearGradient(x0, 0, x1, 0);
    seamG.addColorStop(0, rgba(C.cream, 0));
    seamG.addColorStop(0.35, rgba(C.cream, 0.34 * dim));
    seamG.addColorStop(0.8, rgba(C.moon, 0.2 * dim));
    seamG.addColorStop(1, rgba(C.moon, 0));
    ctx.strokeStyle = seamG;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (var si = 0; si <= 24; si++) {
      var su = si / 24, sxp = lerp(x0, x1, su), syp = cy(su);
      if (si === 0) ctx.moveTo(sxp, syp); else ctx.lineTo(sxp, syp);
    }
    ctx.stroke();
    ctx.restore();

    /* rails — luminous hand-rope of starlight on both edges */
    function rail(offset, col, w, a) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (var pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = rgba(col, 1);
        ctx.globalAlpha = clamp(a * (pass === 0 ? 0.2 : 1) * dim, 0, 1);
        ctx.lineWidth = pass === 0 ? w * 4 : w;
        ctx.beginPath();
        var started = false;
        for (var k = 0; k <= 28; k++) {
          var uu = k / 28, rxp = lerp(x0, x1, uu), ryp = cy(uu) + offset * hh(uu) + Math.sin(t * 1.6 + uu * 8) * 0.7;
          if (uu > 0.98) break;
          if (!started) { ctx.moveTo(rxp, ryp); started = true; } else ctx.lineTo(rxp, ryp);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    rail(-1, mixc(C.silver, [255, 246, 220], 0.35 + 0.25 * dw), 2.2, 0.8);
    rail(1, mixc([255, 238, 196], C.silver, 0.3), 2.6, 0.76);
    rail(0, C.cream, 1, 0.26);

    /* baluster posts with star lanterns */
    var posts = [0.06, 0.3, 0.54, 0.76];
    for (var pi2 = 0; pi2 < posts.length; pi2++) {
      var pu = posts[pi2];
      var pxp = lerp(x0, x1, pu), pyp = cy(pu) + hh(pu) - 2;
      var phgt = 15 + 5 * Math.sin(pu * PI);
      var pk = fadeK(pu);
      ctx.save();
      ctx.strokeStyle = rgba([224, 234, 255], 0.7 * dim * pk);
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pxp, pyp); ctx.lineTo(pxp + 1.5, pyp - phgt); ctx.stroke();
      ctx.restore();
      addGlow(ctx, pxp + 1.5, pyp - phgt - 3, 12, 12, mixc(C.cream, C.gold, 0.4), (0.4 + 0.14 * Math.sin(t * 2 + pu * 9)) * dim * pk);
      star4(ctx, pxp + 1.5, pyp - phgt - 3, (3.8 + 0.8 * Math.sin(t * 2.2 + pu * 7)) * (0.7 + 0.3 * pk), t * 0.2, 0.9 * dim * pk, [255, 252, 235]);
    }

    /* moon-gate: two curved light spires + a hovering crescent at the entry */
    var gx = 1104, gy = cy(0.01);
    ctx.save();
    ctx.lineCap = 'round';
    for (var sg = -1; sg <= 1; sg += 2) {
      ctx.strokeStyle = rgba(mixc(C.silver, [255, 244, 214], 0.4), 0.7 * dim);
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(gx + sg * 20, gy + 2);
      ctx.bezierCurveTo(gx + sg * 34, gy - 22, gx + sg * 30, gy - 48, gx + sg * 13, gy - 58);
      ctx.stroke();
      ctx.strokeStyle = rgba([255, 252, 240], 0.46 * dim);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(gx + sg * 20, gy + 1);
      ctx.bezierCurveTo(gx + sg * 33, gy - 22, gx + sg * 29, gy - 46, gx + sg * 13, gy - 57);
      ctx.stroke();
    }
    ctx.restore();
    addGlow(ctx, gx, gy - 62, 34, 34, C.silver, 0.3 * dim);
    ctx.save();
    ctx.translate(gx, gy - 64 + Math.sin(t * 1.2) * 2.4);
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0.62, TAU - 0.62, false);
    ctx.arc(5.6, 0, 9.8, TAU - 0.95, 0.95, true);
    ctx.closePath();
    var mg = ctx.createLinearGradient(-10, -10, 8, 10);
    mg.addColorStop(0, rgba([255, 250, 232], 0.96 * dim));
    mg.addColorStop(1, rgba([196, 214, 255], 0.9 * dim));
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.restore();
    star4(ctx, gx + 3, gy - 66, 3.2, t * 0.3, 0.75 * dim, [255, 255, 245]);

    /* chevrons of light pointing right, a travelling pulse of guidance */
    for (var c = 0; c < 3; c++) {
      var cu = 0.2 + c * 0.21;
      var cx = lerp(x0, x1, cu), cyv = cy(cu);
      var pulse = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2 - c * 1.15));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(mixc(C.cream, [255, 255, 255], 0.25), (0.3 + 0.42 * pulse) * dim * fadeK(cu));
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 7, cyv - 7); ctx.lineTo(cx + 5, cyv); ctx.lineTo(cx - 7, cyv + 7);
      ctx.stroke();
      ctx.restore();
    }

    /* dust motes streaming along the deck to the right */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var d = 0; d < 14; d++) {
      var du = fract(hash(d * 4.3 + 2.1) + t * (0.05 + 0.035 * hash(d * 6.7 + 1.3)));
      var dx = lerp(x0, x1, du);
      var dyr = cy(du) + (hash(d * 9.1 + 3.7) - 0.5) * hh(du) * 1.7;
      var da = Math.sin(du * PI) * (0.5 + 0.4 * Math.sin(t * 3 + d * 2.3)) * dim * fadeK(du);
      addGlow(ctx, dx, dyr, 7, 7, [255, 246, 220], da * 0.45);
      ctx.globalAlpha = clamp(da * 0.85, 0, 1);
      ctx.fillStyle = rgba([255, 250, 236], 1);
      ctx.beginPath(); ctx.arc(dx, dyr, 1.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
    /* cool moonlit mist where the span leaves the frame */
    var veil = ctx.createLinearGradient(1140, 0, 1280, 0);
    veil.addColorStop(0, rgba(mixc(C.mist, [255, 240, 214], warmK * 0.5), 0));
    veil.addColorStop(0.55, rgba(mixc(C.mist, [255, 244, 224], warmK * 0.5), 0.16 * dim));
    veil.addColorStop(1, rgba(mixc([206, 220, 250], [250, 244, 232], warmK * 0.5), 0.52 * dim));
    ctx.fillStyle = veil;
    ctx.fillRect(1140, 430, 140, 122);
    ctx.restore();
  }

  function drawBridgeAndExit(ctx, s, t) {
    if (getScene(s) === 'hollow') return;
    var ph = getPhase(s), dw = getDawn(s), dim = getDim(s);
    var fade = 0;
    if (ph === 'crossing') fade = 1;
    else if (ph === 'victory' || dw > 0.3) fade = clamp(0.25 + 0.55 * dw + (ph === 'victory' ? 0.2 : 0), 0, 0.72);
    if (fade > 0.02) {
      drawMoonBridge(ctx, s, t, fade);
      return;
    }
    /* dormant exit at day: a weathered, half-hidden moon-stone with a carved crescent */
    var n = getNight(s);
    var ex = EXIT.x, ey = EXIT.y + 6;
    ctx.save();
    softShadow(ctx, ex, ey + 4, 26, 8, 0.4);
    for (var i = 0; i < 3; i++) {
      var ox = ex - 16 + i * 15, oy = ey - i * 4 + (i === 1 ? -5 : 0);
      var w = 12 - i * 1.5, h = 8 + (i === 1 ? 5 : 2);
      ctx.fillStyle = rgba([54, 60, 86], 0.92);
      ctx.beginPath();
      ctx.ellipse(ox, oy, w, h, -0.12 + i * 0.1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba([150, 166, 208], 0.26);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(ox - 1, oy - 1, w * 0.86, h * 0.82, -0.12 + i * 0.1, PI * 0.95, PI * 1.85);
      ctx.stroke();
    }
    /* crescent groove */
    var ca = (smooth(0.35, 0.95, n) * 0.55 + 0.1) * (0.8 + 0.2 * Math.sin(t * 1.4)) * dim;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(ca, 0, 1);
    ctx.strokeStyle = rgba(C.silver, 1);
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(ex + 14, ey - 14, 5.6, 0.5, TAU - 0.5);
    ctx.stroke();
    ctx.restore();
    addGlow(ctx, ex + 14, ey - 14, 15, 13, C.ice, ca * 0.5);
    /* grass tufts hugging the stones */
    ctx.strokeStyle = rgba(mixc([36, 54, 58], [26, 38, 60], n), 0.85);
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (var g = 0; g < 5; g++) {
      var gx = ex - 20 + g * 10;
      var sway = Math.sin(t * 1.4 + g) * 1.8 * getMotion(s);
      ctx.beginPath();
      ctx.moveTo(gx, ey + 6);
      ctx.quadraticCurveTo(gx + sway * 0.4, ey - 4, gx + (g - 2) * 1.7 + sway, ey - 12 - (g % 2) * 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHollowRoots(ctx, s, t) {
    if (getScene(s) !== 'hollow') return;
    var ph = getPhase(s), dw = getDawn(s), dim = getDim(s);
    var lp = 0, ritual = ph === 'ritual';
    if (ph === 'victory') lp = 1;
    else if (ritual) lp = clamp(0.42 + 0.26 * Math.sin(t * 1.15 - 1.2), 0.1, 0.85);
    else lp = clamp(dw * 1.25, 0, 0.85);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var segs;
    for (var i = 0; i < ROOTS.length; i++) {
      var r = ROOTS[i];
      var pts = r.pts;
      segs = pts.length - 1;
      /* soft contact shadow under the root */
      ctx.strokeStyle = rgba([8, 12, 24], 0.26 * dim);
      ctx.lineWidth = r.w * 1.7;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var k0 = 0; k0 < segs; k0++) rootSeg(ctx, pts, k0);
      ctx.stroke();
      /* woody root base — always faintly visible in the hollow */
      ctx.strokeStyle = rgba(mixc([128, 104, 102], [164, 152, 170], 0.4 + 0.3 * dw), 0.34 * dim);
      ctx.lineWidth = r.w;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var k = 0; k < segs; k++) rootSeg(ctx, pts, k);
      ctx.stroke();
      /* thin top-lit ridge along the root */
      ctx.strokeStyle = rgba([214, 206, 224], 0.16 * dim);
      ctx.lineWidth = Math.max(0.8, r.w * 0.32);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1] - r.w * 0.3);
      for (var k1 = 0; k1 < segs; k1++) rootSeg(ctx, pts, k1);
      ctx.stroke();
      if (lp <= 0.01) continue;
      /* warm light travelling root segment by segment */
      for (var j = 0; j < segs; j++) {
        var st = j / segs;
        var local = clamp((lp * 1.2 - st) / 0.24, 0, 1);
        if (local <= 0.01) continue;
        var a = local * (0.72 + 0.2 * Math.sin(t * 2.1 + i + j)) * dim;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(mixc(C.warm, [255, 224, 186], dw * 0.6), 1);
        ctx.globalAlpha = clamp(a * 0.16, 0, 1);
        ctx.lineWidth = r.w * 2.4;
        ctx.beginPath(); rootSeg(ctx, pts, j); ctx.stroke();
        ctx.globalAlpha = clamp(a * 0.9, 0, 1);
        ctx.lineWidth = Math.max(0.8, r.w * 0.38);
        ctx.beginPath(); rootSeg(ctx, pts, j); ctx.stroke();
        ctx.restore();
      }
      if (ritual || ph === 'victory') {
        var travel = fract(t * 0.18 + r.ph / TAU);
        var idx = Math.min(segs - 1, Math.floor(travel * segs));
        var frac = travel * segs - idx;
        var px2 = lerp(pts[idx][0], pts[idx + 1][0], frac);
        var py2 = lerp(pts[idx][1], pts[idx + 1][1], frac);
        addGlow(ctx, px2, py2, 11, 9, C.cream, 0.65 * dim);
        diamond(ctx, px2, py2, 2.2, 2.8, [255, 250, 232], 0.9 * dim);
      }
    }
    /* central knot where the roots meet the mound */
    addGlow(ctx, 640, 412, 46, 15, mixc([120, 96, 98], C.warm, 0.3 + 0.4 * lp), (0.24 + 0.2 * lp) * dim);
    ctx.restore();
  }

  function drawLinks(ctx, s, t) {
    var b = getBeacon(s), sks = getSockets(s);
    var ph = getPhase(s), dw = getDawn(s), dim = getDim(s), n = getNight(s);
    var fade = 1;
    if (ph === 'crossing') fade = 0.42;
    if (ph === 'victory') fade = clamp(0.6 - 0.35 * dw, 0.25, 0.6);
    var bx = b.x, by = b.y + 8;
    ctx.save();
    for (var i = 0; i < sks.length; i++) {
      var sk = sks[i];
      var k = depthK(sk.y);
      var sx = sk.x, sy = sk.y + 5 * k;
      var dir = sx < bx ? -1 : 1;
      var x0 = bx + dir * 24, y0 = by;
      var cx = lerp(x0, sx, 0.5) + dir * 10, cy = Math.max(y0, sy) + 26;
      var built = sk.kind === 'bow' || sk.kind === 'bell';
      var col = built ? kindColor(sk.kind) : [255, 206, 150];
      ctx.save();
      if (built) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        var pulse = 0.7 + 0.3 * Math.sin(t * 2.2 + i * 1.3);
        var steps = 20;
        for (var pass = 0; pass < 2; pass++) {
          ctx.strokeStyle = rgba(col, 1);
          ctx.globalAlpha = clamp((pass === 0 ? 0.11 : 0.4) * pulse * fade * dim * (0.75 + 0.35 * n), 0, 1);
          ctx.lineWidth = pass === 0 ? 4.6 : 1.25;
          ctx.beginPath();
          for (var k2 = 0; k2 <= steps; k2++) {
            var pt = qPoint(x0, y0, cx, cy, sx, sy, k2 / steps);
            if (k2 === 0) ctx.moveTo(pt[0], pt[1]); else ctx.lineTo(pt[0], pt[1]);
          }
          ctx.stroke();
        }
        var u = fract(t * 0.30 + i * 0.21);
        var bp = qPoint(x0, y0, cx, cy, sx, sy, u);
        addGlow(ctx, bp[0], bp[1], 13, 10, mixc(col, [255, 252, 235], 0.5), 0.72 * fade * dim);
        diamond(ctx, bp[0], bp[1], 2.4, 3.1, [255, 250, 232], 0.9 * fade * dim);
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.setLineDash([2, 8]);
        ctx.lineDashOffset = -t * 9;
        ctx.strokeStyle = rgba(col, 1);
        ctx.globalAlpha = clamp(0.24 * fade * dim, 0, 1);
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (var k3 = 0; k3 <= 16; k3++) {
          var pt2 = qPoint(x0, y0, cx, cy, sx, sy, k3 / 16);
          if (k3 === 0) ctx.moveTo(pt2[0], pt2[1]); else ctx.lineTo(pt2[0], pt2[1]);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        var u2 = fract(t * 0.11 + i * 0.27);
        var bp2 = qPoint(x0, y0, cx, cy, sx, sy, u2);
        addGlow(ctx, bp2[0], bp2[1], 8, 7, col, 0.36 * fade * dim);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawGhostSigil(ctx, kind, x, y, sc, alpha, t, col) {
    if (!(alpha > 0.01)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    addGlow(ctx, 0, 0, 28, 28, col, 0.32 * alpha);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(mixc(col, [255, 250, 236], 0.45), 1);
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = clamp(alpha, 0, 1);
    if (kind === 'bell') {
      ctx.beginPath();
      ctx.moveTo(-2.6, -12.4);
      ctx.bezierCurveTo(-3.4, -8.6, -8.6, -5.2, -11.4, 1.4);
      ctx.bezierCurveTo(-12.6, 4.4, -14.2, 6.4, -15.4, 8.2);
      ctx.lineTo(15.4, 8.2);
      ctx.bezierCurveTo(14.2, 6.4, 12.6, 4.4, 11.4, 1.4);
      ctx.bezierCurveTo(8.6, -5.2, 3.4, -8.6, 2.6, -12.4);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -14.2, 2.6, PI * 0.15, PI * 0.85, true);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 12.2, 2.5, 0, TAU);
      ctx.stroke();
      /* ripples */
      ctx.globalAlpha = clamp(alpha * 0.7, 0, 1);
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(-21, 1, 7, PI * 0.65, PI * 1.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(21, 1, 7, -PI * 0.35, PI * 0.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(-23.5, 1, 12, PI * 0.72, PI * 1.28); ctx.stroke();
      ctx.beginPath(); ctx.arc(23.5, 1, 12, -PI * 0.28, PI * 0.28); ctx.stroke();
    } else {
      /* sun-bow */
      ctx.beginPath();
      ctx.arc(0, 0, 14.5, -1.24, 1.24);
      ctx.stroke();
      ctx.lineWidth = 1.3;
      ctx.globalAlpha = clamp(alpha * 0.75, 0, 1);
      ctx.beginPath();
      ctx.moveTo(4.6, -13.7); ctx.lineTo(4.6, 13.7);
      ctx.stroke();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-13, 0); ctx.lineTo(19, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(23.5, 0); ctx.lineTo(17.5, -3.6); ctx.lineTo(17.5, 3.6); ctx.closePath();
      ctx.fillStyle = rgba(mixc(col, [255, 250, 236], 0.45), 1);
      ctx.fill();
      ctx.beginPath(); ctx.arc(-8, 0, 2, 0, TAU); ctx.stroke();
      /* little rays off the back of the crescent */
      ctx.lineWidth = 1.3;
      ctx.globalAlpha = clamp(alpha * 0.7, 0, 1);
      for (var r = -1; r <= 1; r += 2) {
        ctx.beginPath();
        ctx.moveTo(-11.6, r * 7.4); ctx.lineTo(-18.5, r * 11.6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSocketBase(ctx, s, sk, idx, t) {
    var k = depthK(sk.y) * 1.06;
    var dim = getDim(s), mo = getMotion(s), n = getNight(s);
    var build = (s && s.build) === 'bell' ? 'bell' : 'bow';
    var sparks = isFinite(s && s.sparks) ? +s.sparks : 0;
    var selected = sk.kind !== 'bow' && sk.kind !== 'bell';
    var colSel = kindColor(build);
    var near = false;
    var pl = s && s.player;
    if (pl && isFinite(pl.x) && isFinite(pl.y)) near = Math.hypot(pl.x - sk.x, (pl.y - sk.y) * 1.8) < 84;
    var pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + idx * 1.7);
    ctx.save();
    ctx.translate(sk.x, sk.y);
    ctx.scale(k, k);
    softShadow(ctx, 0, 4, 40, 11, 0.42);
    /* worn dirt clearing */
    softPuff(ctx, 0, 2, 44, 14, [96, 80, 74], 0.28 * (1 - 0.35 * n));
    if (selected) {
      /* gentle selection pool */
      var selA = (0.13 + 0.08 * pulse + (near ? 0.16 : 0)) * dim;
      addGlow(ctx, 0, -2, 40, 15, colSel, selA);
      ellipseRing(ctx, 0, -2, 35 + 2 * pulse, 12.5 + 0.8 * pulse, colSel, selA * 1.9 + 0.1, 1.3, [4, 5]);
    }
    /* rim wall */
    var rimG = ctx.createLinearGradient(0, -16, 0, 8);
    rimG.addColorStop(0, rgba([76, 82, 116], 1));
    rimG.addColorStop(0.55, rgba([40, 46, 74], 1));
    rimG.addColorStop(1, rgba([20, 24, 44], 1));
    ctx.fillStyle = rimG;
    ctx.beginPath();
    ctx.moveTo(-33, -7);
    ctx.quadraticCurveTo(-34, 7, 0, 7);
    ctx.quadraticCurveTo(34, 7, 33, -7);
    ctx.closePath();
    ctx.fill();
    /* top face */
    var topG = ctx.createLinearGradient(-30, -16, 30, 2);
    topG.addColorStop(0, rgba([122, 122, 154], 1));
    topG.addColorStop(0.45, rgba([86, 92, 126], 1));
    topG.addColorStop(1, rgba([52, 60, 92], 1));
    ctx.fillStyle = topG;
    ctx.beginPath();
    ctx.ellipse(0, -7, 33, 10.2, 0, 0, TAU);
    ctx.fill();
    /* upper-left rim highlight */
    ctx.save();
    ctx.strokeStyle = rgba(mixc([196, 208, 240], [255, 210, 150], 0.35 * (1 - n)), 0.5 * dim);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, -7, 32, 9.8, 0, PI * 1.04, PI * 1.68);
    ctx.stroke();
    ctx.restore();
    /* warm/cool bounce on top edge */
    addGlow(ctx, 0, -6, 28, 9, sk.kind === 'bell' ? C.ice : C.amber, (0.14 + 0.1 * n) * dim);
    /* carved groove rings */
    ellipseRing(ctx, 0, -7, 26.5, 7.9, [20, 24, 44], 0.6, 2.2);
    ellipseRing(ctx, 0, -7, 22.5, 6.6, selected ? colSel : kindColor(sk.kind), 0.34 + 0.14 * pulse, 1.1);
    /* dark recess */
    ellipseFill(ctx, 0, -7, 19, 5.6, rgba([13, 17, 34], 0.82));
    ellipseRing(ctx, 0, -6.4, 18.2, 5.2, [156, 170, 214], 0.22, 1);
    /* glyph in recess */
    if (sk.kind === 'bow') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(C.cream, 0.55 + 0.25 * pulse);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, -7, 4.4, -1.15, 1.15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4.5, -7); ctx.lineTo(3.2, -7); ctx.stroke();
      ctx.restore();
      addGlow(ctx, 0, -7, 20, 7, C.amber, 0.3 * dim);
    } else if (sk.kind === 'bell') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(C.moon, 0.55 + 0.25 * pulse);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, -7, 4.2, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(1.6, -7, 3.3, 0.7, TAU - 0.7); ctx.stroke();
      ctx.restore();
      addGlow(ctx, 0, -7, 20, 7, C.ice, 0.3 * dim);
    } else {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(colSel, (0.3 + 0.18 * pulse) * dim);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, -7, 3.2, 0, TAU);
      ctx.stroke();
      ctx.restore();
      addGlow(ctx, 0, -7, 18, 6, colSel, (0.18 + 0.12 * pulse) * dim);
    }
    /* four brass studs */
    var studs = [[-22.5, -7.5], [22.5, -7.5], [0, -14.6], [0, 0.2]];
    for (var i = 0; i < 4; i++) {
      var st = studs[i];
      ctx.fillStyle = rgba(C.bronze, 0.95);
      ctx.beginPath(); ctx.ellipse(st[0], st[1], 2.2, 1.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(C.brassHi, 0.7);
      ctx.beginPath(); ctx.ellipse(st[0] - 0.5, st[1] - 0.4, 0.9, 0.55, 0, 0, TAU); ctx.fill();
    }
    if (selected) {
      /* ghost sigil of the chosen construct, floating above the socket */
      var bob = Math.sin(t * 1.8 + idx * 1.3) * 3 * mo;
      var baseA = (0.4 + 0.14 * pulse + (near ? 0.28 : 0)) * dim;
      /* rising light ticks to draw the eye without text */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var d = 0; d < 3; d++) {
        var ph = fract(t * 0.35 + d / 3 + idx * 0.21);
        var ty = -27 - ph * 16;
        ctx.globalAlpha = clamp((1 - ph) * 0.55 * baseA * 1.4, 0, 1);
        ctx.fillStyle = rgba(mixc(colSel, C.cream, 0.5), 1);
        ctx.beginPath(); ctx.ellipse(0, ty, 1.1, 2.3, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
      drawGhostSigil(ctx, build, 0, -40 - 1 + bob, near ? 0.98 : 0.84, baseA, t, colSel);
      /* cost pips: 3 sparks to build */
      var cost = 3;
      for (var c = 0; c < cost; c++) {
        var px = (c - 1) * 9;
        var owned = c < sparks;
        if (owned) {
          addGlow(ctx, px, -19, 6.5, 6.5, C.gold, 0.5 * dim);
          diamond(ctx, px, -19, 2.5, 3.4, C.cream, 0.95 * dim);
        } else {
          diamond(ctx, px, -19, 2.5, 3.4, colSel, 0.45 * dim, true, 1.1);
        }
      }
    } else {
      /* level pips for built socket */
      var lv = sk.level >= 2 ? 2 : 1;
      for (var l = 0; l < 2; l++) {
        var lx = (l - 0.5) * 9;
        if (l < lv) {
          addGlow(ctx, lx, -19, 7, 7, sk.kind === 'bell' ? C.ice : C.gold, 0.55 * dim);
          diamond(ctx, lx, -19, 2.6, 3.6, C.cream, 0.95 * dim);
        } else {
          diamond(ctx, lx, -19, 2.6, 3.6, sk.kind === 'bell' ? C.ice : C.warm, 0.35 * dim, true, 1);
        }
      }
      if (near && sk.level < 2) {
        /* upgrade pips: 4 sparks */
        for (var u = 0; u < 4; u++) {
          var ux = (u - 1.5) * 8;
          if (u < sparks) {
            addGlow(ctx, ux, -31, 5, 5, C.gold, 0.4 * dim);
            diamond(ctx, ux, -31, 2, 2.8, C.cream, 0.85 * dim);
          } else {
            diamond(ctx, ux, -31, 2, 2.8, C.gold, 0.4 * dim, true, 1);
          }
        }
      }
    }
    /* moss & tiny grass sprigs */
    ctx.strokeStyle = rgba(mixc([46, 74, 70], [30, 48, 66], n), 0.85);
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (var g = 0; g < 3; g++) {
      var gx = (g === 0 ? -29 : g === 1 ? 28 : 30);
      var gy = g === 2 ? -2 : -5;
      var sw = Math.sin(t * 1.5 + g + idx) * 1.6 * mo;
      ctx.beginPath();
      ctx.moveTo(gx, gy + 3);
      ctx.quadraticCurveTo(gx + sw * 0.5, gy - 2, gx + sw + (g === 0 ? -2 : 2), gy - 6);
      ctx.stroke();
    }
    softPuff(ctx, -27, -6, 9, 4, [74, 104, 84], 0.35 * dim);
    softPuff(ctx, 24, -1, 8, 3.5, [64, 96, 84], 0.28 * dim);
    /* flash ring when socket just changed */
    if (sk.flash > 0.02) {
      var fl = clamp(sk.flash, 0, 1);
      var fc = kindColor(sk.kind);
      addGlow(ctx, 0, -20, 60, 46, fc, 0.35 * fl * dim);
      ellipseRing(ctx, 0, -4, 30 + 22 * fl, 10 + 8 * fl, mixc(fc, [255, 255, 255], 0.5), 0.7 * fl * dim, 2);
    }
    ctx.restore();
  }

  function drawThreats(ctx, s, t) {
    var dim = getDim(s), mo = getMotion(s);
    var fxs = list(s && s.fx);
    ctx.save();
    for (var i = 0; i < fxs.length; i++) {
      var f = fxs[i];
      if (!f || f.kind !== 'warn') continue;
      var x = +f.x || 0, y = +f.y || 0;
      var life = clamp(isFinite(f.life) ? f.life : 0.5, 0, 1);
      var k = depthK(y) * 1.08;
      var prog = 1 - life;
      var pulse = 0.65 + 0.35 * Math.sin(t * 11 + i);
      var fadeIn = smooth(0, 0.12, prog), fadeOut = smooth(0, 0.18, life);
      var a = (0.28 + 0.4 * pulse) * fadeIn * fadeOut * dim;
      var rx = (37 + 3 * pulse) * k, ry = 12.5 * k;
      ctx.save();
      ctx.translate(x, y);
      /* scorched ground */
      softPuff(ctx, 0, 0, rx * 1.15, ry * 1.5, [112, 40, 44], 0.3 * fadeOut * dim);
      addGlow(ctx, 0, 0, rx * 1.3, ry * 1.9, C.danger, 0.18 * pulse * fadeOut * dim);
      ellipseFill(ctx, 0, 0, rx * 0.9, ry * 0.9, rgba(mixc(C.danger, C.emberRed, 0.4), 1), 0.1 * fadeOut * dim);
      /* rotating dashed ring */
      ctx.save();
      ctx.strokeStyle = rgba(mixc(C.danger, [255, 210, 140], 0.25), 1);
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = clamp(a * 1.25, 0, 1);
      ctx.setLineDash([6.5 * k, 4.5 * k]);
      ctx.lineDashOffset = -t * 34 * mo;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      /* inner contracting ring as the strike nears */
      var rp = 1 - prog * 0.55;
      ellipseRing(ctx, 0, 0, rx * rp, ry * rp, mixc(C.danger, C.cream, 0.3), a * 0.95, 1.6);
      ellipseRing(ctx, 0, 0, rx * 0.55, ry * 0.55, C.danger, a * 0.55, 1.3);
      /* four ticks */
      ctx.save();
      ctx.strokeStyle = rgba(mixc(C.danger, C.cream, 0.2), 1);
      ctx.globalAlpha = clamp(a * 1.1, 0, 1);
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (var q = 0; q < 4; q++) {
        var ang = q * PI / 2 + (q % 2) * 0.25;
        var dx = Math.cos(ang), dy = Math.sin(ang) * (ry / rx);
        ctx.beginPath();
        ctx.moveTo(dx * rx * 1.08, dy * rx * 0.98);
        ctx.lineTo(dx * rx * 1.32, dy * rx * 1.24);
        ctx.stroke();
      }
      ctx.restore();
      diamond(ctx, 0, 0, 4.2 * k, 3.2 * k, [255, 236, 196], 0.5 + 0.35 * pulse, false, 1);
      ctx.restore();
    }

    /* enemy windup ground cue — quiet, the creature artist owns the main telegraph */
    var ens = list(s && s.enemies);
    for (var e = 0; e < ens.length; e++) {
      var en = ens[e];
      if (!en || !(en.windup > 0.05) || !isFinite(en.x) || !isFinite(en.y)) continue;
      var w = clamp(en.windup, 0, 1);
      var kk = depthK(en.y) * 1.05;
      var rad = (en.kind === 'warden' ? 55 : en.kind === 'hound' ? 31 : 25) * kk * (0.55 + 0.45 * w);
      ctx.save();
      ctx.translate(en.x, en.y);
      softPuff(ctx, 0, 1, rad * 1.15, rad * 0.42, [118, 48, 48], 0.24 * w * dim);
      addGlow(ctx, 0, 0, rad * 1.25, rad * 0.46, C.danger, 0.13 * w * (0.75 + 0.25 * Math.sin(t * 10)) * dim);
      ellipseRing(ctx, 0, 0, rad, rad * 0.37, C.danger, 0.28 + 0.26 * w, 2.1, [5, 5]);
      ctx.save();
      ctx.strokeStyle = rgba(mixc(C.danger, C.cream, 0.35), 1);
      ctx.globalAlpha = clamp(0.6 * w + 0.1, 0, 1);
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, rad, rad * 0.37, 0, -PI / 2, -PI / 2 + TAU * w);
      ctx.stroke();
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPickups(ctx, s, t) {
    var ps = list(s && s.pickups);
    var dim = getDim(s), mo = getMotion(s), n = getNight(s);
    ctx.save();
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      if (!p || !isFinite(p.x) || !isFinite(p.y)) continue;
      var x = p.x, y = p.y;
      var ph = hash(i * 3.3 + 1.1) * TAU + (p.x || 0) * 0.01;
      var bob = Math.sin(t * 2.1 + ph) * 3.6 * mo;
      var k = depthK(y) * 1.02;
      var wisp = p.kind === 'wisp';
      ctx.save();
      ctx.translate(x, y + bob);
      var gy = 18 * k - bob;
      if (!wisp) {
        /* spark — warm ember */
        addGlow(ctx, 0, gy, 26 * k, 9 * k, C.amber, 0.35 * dim);
        ellipseFill(ctx, 0, gy, 9 * k, 3 * k, rgba([10, 12, 24], 0.35));
        addGlow(ctx, 0, 0, 30 * k, 30 * k, C.gold, (0.5 + 0.12 * Math.sin(t * 3 + ph)) * dim);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        /* teardrop flame */
        var fg = ctx.createLinearGradient(0, -14 * k, 0, 10 * k);
        fg.addColorStop(0, rgba([255, 248, 218], 1));
        fg.addColorStop(0.45, rgba(C.warm, 0.95));
        fg.addColorStop(1, rgba(C.ember, 0.15));
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(0, -15 * k);
        ctx.bezierCurveTo(5.4 * k, -6 * k, 7.2 * k, -0.5 * k, 0, 8.5 * k);
        ctx.bezierCurveTo(-7.2 * k, -0.5 * k, -5.4 * k, -6 * k, 0, -15 * k);
        ctx.fill();
        ctx.restore();
        star4(ctx, 0, -1 * k, 10.5 * k, t * 0.35, 0.92 * dim, [255, 250, 228]);
        addGlow(ctx, 0, -1 * k, 10 * k, 10 * k, C.cream, 0.8 * dim);
        for (var m = 0; m < 2; m++) {
          var ma = t * 1.7 + ph + m * PI;
          var mx = Math.cos(ma) * 10 * k, my = Math.sin(ma) * 5 * k - 2 * k;
          addGlow(ctx, mx, my, 5.5 * k, 5.5 * k, C.cream, 0.65 * dim);
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba([255, 250, 232], 0.9 * dim);
          ctx.beginPath(); ctx.arc(mx, my, 1.2 * k, 0, TAU); ctx.fill(); ctx.restore();
        }
      } else {
        /* wisp — a curious mint spirit, clearly rarer and more magical */
        addGlow(ctx, 0, gy, 36 * k, 12 * k, C.mint, 0.36 * dim);
        ellipseFill(ctx, 0, gy, 12 * k, 4 * k, rgba([8, 20, 24], 0.35));
        var wp = 0.75 + 0.25 * Math.sin(t * 2.6 + ph);
        addGlow(ctx, 0, -1 * k, 46 * k, 44 * k, C.teal, 0.42 * wp * dim);
        addGlow(ctx, 0, -1 * k, 22 * k, 22 * k, C.mint, 0.55 * wp * dim);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        /* curled spirit body */
        var wg = ctx.createLinearGradient(0, -17 * k, 0, 13 * k);
        wg.addColorStop(0, rgba([242, 255, 246], 1));
        wg.addColorStop(0.5, rgba(C.mint, 0.95));
        wg.addColorStop(1, rgba(C.teal, 0.2));
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(0, -17 * k);
        ctx.bezierCurveTo(8.6 * k, -10 * k, 10.4 * k, -1 * k, 6 * k, 7 * k);
        ctx.bezierCurveTo(3 * k, 11.5 * k, -1 * k, 10.5 * k, -1.6 * k, 7.4 * k);
        ctx.bezierCurveTo(1.6 * k, 7 * k, 3 * k, 3 * k, 0, -1 * k);
        ctx.bezierCurveTo(-4 * k, -4.5 * k, -6.4 * k, -10 * k, 0, -17 * k);
        ctx.fill();
        /* trailing wisp tails */
        ctx.strokeStyle = rgba(C.mint, 0.62 * wp);
        ctx.lineWidth = 1.8 * k;
        ctx.lineCap = 'round';
        for (var tl = 0; tl < 2; tl++) {
          var sw = Math.sin(t * 3.1 + ph + tl * 1.7) * 4 * k * mo;
          ctx.beginPath();
          ctx.moveTo((tl === 0 ? 3 : -3) * k, 9 * k);
          ctx.quadraticCurveTo((tl === 0 ? 9 : -8) * k + sw, 14 * k, (tl === 0 ? 5 : -5) * k + sw * 1.4, 19 * k);
          ctx.stroke();
        }
        ctx.restore();
        star4(ctx, 0, -4 * k, 7.5 * k, -t * 0.3, 0.95 * dim, [246, 255, 248]);
        /* tiny warm heart */
        addGlow(ctx, 0, -4 * k, 7 * k, 7 * k, C.gold, 0.85 * dim);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba([255, 248, 226], 0.95 * dim);
        ctx.beginPath(); ctx.arc(0, -4 * k, 1.8 * k, 0, TAU); ctx.fill(); ctx.restore();
        /* orbiting motes + pulsing ground ring */
        for (var wm = 0; wm < 3; wm++) {
          var wa = t * 1.5 + ph + wm * TAU / 3;
          var wx = Math.cos(wa) * 16 * k, wy = Math.sin(wa) * 7 * k - 2 * k;
          addGlow(ctx, wx, wy, 6.5 * k, 6.5 * k, C.mint, 0.62 * dim);
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba([236, 255, 244], 0.9 * dim);
          ctx.beginPath(); ctx.arc(wx, wy, 1.3 * k, 0, TAU); ctx.fill(); ctx.restore();
        }
        ellipseRing(ctx, 0, gy, (18 + 3 * Math.sin(t * 1.8 + ph)) * k, (6.5 + 1 * Math.sin(t * 1.8 + ph)) * k, C.mint, 0.42 * dim, 1.4, [3, 4]);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  HL.ground = function (ctx, s) {
    if (!ctx) return;
    s = s || {};
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    var t = getT(s);
    var hollow = getScene(s) === 'hollow';
    drawTrailGlaze(ctx, s, t);
    drawBridgeAndExit(ctx, s, t);
    drawHollowRoots(ctx, s, t);
    drawLinks(ctx, s, t);
    var sks = getSockets(s);
    for (var i = 0; i < sks.length; i++) drawSocketBase(ctx, s, sks[i], i, t);
    drawThreats(ctx, s, t);
    drawPickups(ctx, s, t);
    ctx.restore();
  };
  /* =====================================================================
     HL.beacon — the Hollowlight itself: stone plinth, runed shaft, brass
     brazier, layered flame, HP ward ring, rising embers
     ===================================================================== */
  function beaconTendrils(ctx, t, inten, dim, hollow, mo) {
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < 6; i++) {
      var dir = i % 2 === 0 ? 1 : -1;
      var d0 = 40 + hash(i * 4.7 + 1.3) * 26;
      var len = 46 + hash(i * 9.1 + 2.7) * 62;
      var bend = (hash(i * 6.3 + 4.1) - 0.5) * 16;
      var px = dir * (d0 + len) * 0.5, py = bend * 0.5;
      var ex = dir * (d0 + len), ey = bend;
      var a = (hollow ? 0.82 : 0.45) * dim * (0.62 + 0.38 * inten);
      var pulse = 0.7 + 0.3 * Math.sin(t * 1.9 + i * 1.4);
      var col = hollow ? mixc(C.warm, C.cream, 0.35) : C.amber;
      var steps = 12;
      /* soft halo of the tendril */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(col, 1);
      ctx.globalAlpha = clamp(a * 0.16 * pulse, 0, 1);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(dir * d0, 2);
      ctx.quadraticCurveTo(px, py + 5, ex, ey + 3);
      ctx.stroke();
      ctx.globalAlpha = clamp(a * 0.8 * pulse, 0, 1);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dir * d0, 2);
      ctx.quadraticCurveTo(px, py + 5, ex, ey + 3);
      ctx.stroke();
      ctx.restore();
      /* travelling bead along the tendril */
      var u = fract(t * (0.36 + 0.12 * hash(i * 3.3)) + i * 0.27);
      var bx = (1 - u) * (1 - u) * dir * d0 + 2 * (1 - u) * u * px + u * u * ex;
      var by = (1 - u) * (1 - u) * 2 + 2 * (1 - u) * u * (py + 5) + u * u * (ey + 3);
      addGlow(ctx, bx, by, 9, 7, C.cream, a * 0.9 * Math.sin(u * PI));
      diamond(ctx, bx, by, 1.9, 2.5, [255, 250, 232], a * 0.95 * Math.sin(u * PI));
      /* little side rootlet */
      if (steps > 0 && i < 4) {
        var sx = dir * (d0 + len * 0.42), sy = bend * 0.2 + 2;
        ctx.save();
        ctx.strokeStyle = rgba(col, 0.5 * a * pulse);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + dir * 8, sy + 4, sx + dir * 13, sy + 9);
        ctx.stroke();
        ctx.restore();
      }
      void mo;
    }
    ctx.restore();
  }

  function beaconPetalCollar(ctx, t, dim, mo) {
    ctx.save();
    for (var i = 0; i < 9; i++) {
      var ang = -PI * 0.92 + (i / 8) * PI * 0.84;
      var sw = Math.sin(t * 1.3 + i * 0.9) * 0.05 * mo;
      var rx = Math.cos(ang) * 27, ry = -111 + Math.sin(ang) * 6;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(ang + PI / 2 + sw + (ang < -PI / 2 - 0.04 ? -0.35 : 0));
      var pg = ctx.createLinearGradient(0, 0, 0, -15);
      pg.addColorStop(0, rgba([150, 120, 150], 0.9));
      pg.addColorStop(0.55, rgba([226, 190, 196], 0.94));
      pg.addColorStop(1, rgba([255, 228, 214], 0.98));
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(0, 2);
      ctx.bezierCurveTo(-5.2, -3, -4.4, -10, 0, -15);
      ctx.bezierCurveTo(4.4, -10, 5.2, -3, 0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba([255, 238, 224], 0.42 * dim);
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -12); ctx.stroke();
      ctx.restore();
    }
    /* two cluster leaves at the sides */
    for (var k = -1; k <= 1; k += 2) {
      ctx.save();
      ctx.translate(k * 28, -108);
      ctx.rotate(k * 1.15 + Math.sin(t * 1.2 + k) * 0.06 * mo);
      ctx.fillStyle = rgba([70, 110, 112], 0.85);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(k * 4, -5, k * 14, -4, k * 17, 1);
      ctx.bezierCurveTo(k * 11, 5, k * 3, 4, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function beaconStone(ctx, s, t, hollow, inten, dim, hp, low) {
    var lit = mixc(C.amber, [255, 210, 150], 0.3);
    /* --- stepped plinth --- */
    /* bottom step side */
    var sideG = ctx.createLinearGradient(-58, 0, 58, 0);
    if (hollow) {
      sideG.addColorStop(0, rgba([122, 118, 142], 1));
      sideG.addColorStop(0.4, rgba([78, 76, 104], 1));
      sideG.addColorStop(1, rgba([40, 42, 66], 1));
    } else {
      sideG.addColorStop(0, rgba([96, 96, 128], 1));
      sideG.addColorStop(0.45, rgba([60, 66, 98], 1));
      sideG.addColorStop(1, rgba([32, 38, 64], 1));
    }
    ctx.fillStyle = sideG;
    ctx.beginPath();
    ctx.ellipse(0, 5, 56, 15.5, 0, 0, PI);
    ctx.lineTo(-56, -2);
    ctx.ellipse(0, -2, 56, 15.5, 0, PI, 0, true);
    ctx.closePath();
    ctx.fill();
    var topG = ctx.createLinearGradient(-52, -16, 48, 12);
    if (hollow) {
      topG.addColorStop(0, rgba([178, 176, 196], 1));
      topG.addColorStop(0.55, rgba([118, 118, 148], 1));
      topG.addColorStop(1, rgba([72, 74, 104], 1));
    } else {
      topG.addColorStop(0, rgba([138, 138, 168], 1));
      topG.addColorStop(0.55, rgba([92, 98, 132], 1));
      topG.addColorStop(1, rgba([54, 62, 96], 1));
    }
    ctx.fillStyle = topG;
    ctx.beginPath(); ctx.ellipse(0, -2, 56, 15.5, 0, 0, TAU); ctx.fill();
    /* top-face highlight arc + worn groove */
    ctx.save();
    ctx.strokeStyle = rgba(hollow ? [236, 230, 240] : [206, 216, 246], 0.42 * dim);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(0, -2, 54, 14.4, 0, PI * 1.04, PI * 1.7); ctx.stroke();
    ctx.restore();
    ellipseRing(ctx, 0, -2, 45, 11.6, hollow ? [60, 58, 86] : [30, 36, 62], 0.5, 1.8);
    ellipseRing(ctx, 0, -2, 41, 10.4, lit, 0.2 * inten * dim, 1.1, [5, 5]);
    /* stone joints */
    ctx.strokeStyle = rgba([24, 28, 52], 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-36, 3); ctx.lineTo(-38, 15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(22, 6); ctx.lineTo(24, 18); ctx.stroke();
    /* moss patch */
    softPuff(ctx, -38, 2, 16, 6, [72, 104, 86], 0.36 * dim);
    softPuff(ctx, 40, 5, 12, 5, [64, 96, 86], 0.3 * dim);

    /* upper step */
    var sg2 = ctx.createLinearGradient(-42, -14, 42, 0);
    if (hollow) {
      sg2.addColorStop(0, rgba([148, 144, 168], 1));
      sg2.addColorStop(0.5, rgba([92, 90, 120], 1));
      sg2.addColorStop(1, rgba([48, 50, 78], 1));
    } else {
      sg2.addColorStop(0, rgba([110, 110, 142], 1));
      sg2.addColorStop(0.5, rgba([70, 76, 110], 1));
      sg2.addColorStop(1, rgba([38, 44, 72], 1));
    }
    ctx.fillStyle = sg2;
    ctx.beginPath();
    ctx.ellipse(0, -8, 41, 11.6, 0, 0, PI);
    ctx.lineTo(-41, -14);
    ctx.ellipse(0, -14, 41, 11.6, 0, PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hollow ? rgba([148, 144, 170], 1) : rgba([108, 112, 148], 1);
    ctx.beginPath(); ctx.ellipse(0, -14, 41, 11.6, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.strokeStyle = rgba(hollow ? [240, 234, 242] : [210, 218, 246], 0.5 * dim);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, -14, 40, 11, 0, PI * 1.06, PI * 1.68); ctx.stroke();
    ctx.restore();
    softPuff(ctx, 0, -14, 30, 8, [255, 214, 160], 0.2 * inten * dim);

    /* --- tapered shaft --- */
    var shaftTopY = -98, shaftBotY = -20;
    var gShaft = ctx.createLinearGradient(-27, -60, 27, -60);
    if (hollow) {
      gShaft.addColorStop(0, rgba([216, 206, 214], 1));
      gShaft.addColorStop(0.34, rgba([158, 152, 172], 1));
      gShaft.addColorStop(0.72, rgba([96, 94, 122], 1));
      gShaft.addColorStop(1, rgba([58, 58, 88], 1));
    } else {
      gShaft.addColorStop(0, rgba([150, 142, 160], 1));
      gShaft.addColorStop(0.34, rgba([100, 100, 132], 1));
      gShaft.addColorStop(0.72, rgba([62, 68, 102], 1));
      gShaft.addColorStop(1, rgba([36, 42, 72], 1));
    }
    ctx.fillStyle = gShaft;
    ctx.beginPath();
    ctx.moveTo(-26, shaftBotY);
    ctx.bezierCurveTo(-25, -46, -21, -74, -18, shaftTopY);
    ctx.lineTo(18, shaftTopY);
    ctx.bezierCurveTo(21, -74, 25, -46, 26, shaftBotY);
    ctx.quadraticCurveTo(0, shaftBotY + 7, -26, shaftBotY);
    ctx.closePath();
    ctx.fill();
    /* warm rim light from flame along the left flank */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(lit, 0.55 * inten * dim);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, -24);
    ctx.bezierCurveTo(-23, -46, -20, -74, -17, -95);
    ctx.stroke();
    ctx.restore();
    /* dark right flank contour */
    ctx.strokeStyle = rgba([20, 24, 46], 0.55);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(24, -24);
    ctx.bezierCurveTo(23, -46, 20, -74, 17, -95);
    ctx.stroke();
    /* carved collar bands */
    for (var bi = 0; bi < 3; bi++) {
      var by = -26 - bi * 27;
      var hw = 25.4 - bi * 2.2;
      ctx.strokeStyle = rgba([24, 28, 52], 0.5);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-hw, by); ctx.quadraticCurveTo(0, by + 4.4, hw, by); ctx.stroke();
      ctx.strokeStyle = rgba(hollow ? [232, 222, 226] : [164, 170, 208], 0.34);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-hw + 1.2, by - 1.7); ctx.quadraticCurveTo(0, by + 2.5, hw - 1.2, by - 1.7); ctx.stroke();
    }
    /* glowing runes — three glyphs down the face */
    var runeCol = hollow ? mixc(C.cream, C.rose, 0.35) : C.cream;
    for (var ri = 0; ri < 3; ri++) {
      var ry = -40 - ri * 20;
      var pul = 0.62 + 0.38 * Math.sin(t * 2.4 + ri * 1.9 + Math.sin(t * 0.7 + ri) * 1.2);
      var ra = clamp((0.55 + 0.45 * inten) * pul * dim, 0, 1);
      addGlow(ctx, 0, ry, 22, 15, C.amber, 0.32 * ra);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba(runeCol, ra);
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (ri === 0) {
        ctx.moveTo(-5.5, ry + 4.4); ctx.lineTo(0, ry - 4.6); ctx.lineTo(5.5, ry + 4.4);
        ctx.moveTo(-2.6, ry + 1.4); ctx.lineTo(2.6, ry + 1.4);
      } else if (ri === 1) {
        ctx.moveTo(0, ry - 5.4); ctx.lineTo(0, ry + 5.4);
        ctx.moveTo(-5.2, ry - 1); ctx.quadraticCurveTo(0, ry - 6.2, 5.2, ry - 1);
        ctx.moveTo(-4.2, ry + 3.4); ctx.quadraticCurveTo(0, ry - 1.4, 4.2, ry + 3.4);
      } else {
        ctx.arc(0, ry, 4.4, 0, TAU);
        ctx.moveTo(-5.8, ry); ctx.lineTo(5.8, ry);
        ctx.moveTo(0, ry - 7.4); ctx.lineTo(0, ry - 4.4);
        ctx.moveTo(0, ry + 4.4); ctx.lineTo(0, ry + 7.2);
      }
      ctx.stroke();
      ctx.restore();
      star4(ctx, 0, ry, 5 + 1.6 * pul, t * 0.12, 0.42 * ra, [255, 250, 232]);
    }
    /* hollow: pale roots wrapping the shaft */
    if (hollow) {
      ctx.save();
      ctx.lineCap = 'round';
      for (var wi = 0; wi < 3; wi++) {
        var dirw = wi % 2 === 0 ? 1 : -1;
        var wob = Math.sin(t * 0.9 + wi * 2.1) * 2 * getMotion(s);
        ctx.strokeStyle = rgba([206, 200, 222], 0.62 * dim);
        ctx.lineWidth = 3.4 - wi * 0.6;
        ctx.beginPath();
        ctx.moveTo(dirw * 24, -8 - wi * 5);
        ctx.bezierCurveTo(dirw * 6, -26, -dirw * 26, -44 - wi * 6, -dirw * 12 + wob, -66 - wi * 9);
        ctx.stroke();
        ctx.strokeStyle = rgba([255, 236, 214], 0.48 * dim);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(dirw * 24, -8 - wi * 5);
        ctx.bezierCurveTo(dirw * 6, -26, -dirw * 26, -44 - wi * 6, -dirw * 12 + wob, -66 - wi * 9);
        ctx.stroke();
        /* tiny bud */
        addGlow(ctx, -dirw * 12 + wob, -66 - wi * 9, 11, 11, mixc(C.mint, C.rose, 0.4), 0.5 * dim);
        diamond(ctx, -dirw * 12 + wob, -66 - wi * 9, 2.4, 3.2, [240, 255, 240], 0.85 * dim);
      }
      ctx.restore();
    }
    /* low-hp cracks glowing danger through the shaft */
    if (low > 0.04) {
      var cp = low * (0.55 + 0.45 * Math.sin(t * 7.3 + Math.sin(t * 2.9) * 2));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      var crackCol = mixc(C.danger, C.hot, 0.3);
      ctx.strokeStyle = rgba(crackCol, clamp(0.72 * cp * dim, 0, 1));
      ctx.lineWidth = 2;
      addGlow(ctx, -8, -52, 38, 46, C.danger, 0.28 * cp * dim);
      ctx.beginPath();
      ctx.moveTo(-16, -84); ctx.lineTo(-9, -70); ctx.lineTo(-14, -58); ctx.lineTo(-5, -44);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(15, -62); ctx.lineTo(8, -50); ctx.lineTo(13, -38); ctx.lineTo(6, -28);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9, -70); ctx.lineTo(-2, -66); ctx.lineTo(3, -70);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-34, -4); ctx.lineTo(-22, 2); ctx.lineTo(-14, -1); ctx.lineTo(-4, 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  function beaconBowl(ctx, s, t, hollow, inten, dim, mo) {
    /* stem collar */
    var colG = ctx.createLinearGradient(-14, -100, 14, -96);
    colG.addColorStop(0, rgba(C.brassHi, 1));
    colG.addColorStop(0.45, rgba(C.brass, 1));
    colG.addColorStop(1, rgba(C.bronze, 1));
    ctx.fillStyle = colG;
    ctx.beginPath();
    ctx.moveTo(-15, -100);
    ctx.quadraticCurveTo(-19, -94, -13, -90);
    ctx.lineTo(13, -90);
    ctx.quadraticCurveTo(19, -94, 15, -100);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba(C.bronzeD, 0.8);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-13, -90); ctx.quadraticCurveTo(0, -87, 13, -90); ctx.stroke();

    /* bowl back rim */
    var bowlG = ctx.createLinearGradient(-30, -112, 28, -92);
    bowlG.addColorStop(0, rgba(mixc(C.brassHi, [255, 240, 205], 0.3), 1));
    bowlG.addColorStop(0.35, rgba(C.brass, 1));
    bowlG.addColorStop(0.72, rgba(C.bronze, 1));
    bowlG.addColorStop(1, rgba(C.bronzeD, 1));
    ctx.fillStyle = bowlG;
    ctx.beginPath();
    ctx.moveTo(-31, -111);
    ctx.bezierCurveTo(-29, -99, -19, -90, 0, -89);
    ctx.bezierCurveTo(19, -90, 29, -99, 31, -111);
    ctx.closePath();
    ctx.fill();
    /* bowl rim ellipse */
    var rimG = ctx.createLinearGradient(-31, -111, 31, -111);
    rimG.addColorStop(0, rgba(C.brassHi, 1));
    rimG.addColorStop(0.4, rgba(C.brass, 0.96));
    rimG.addColorStop(1, rgba(C.bronze, 0.95));
    ctx.fillStyle = rimG;
    ctx.beginPath(); ctx.ellipse(0, -111, 31, 7.6, 0, 0, TAU); ctx.fill();
    /* dark inner mouth, lit from the flame above */
    var innerG = ctx.createRadialGradient(0, -111, 1, 0, -111, 26);
    innerG.addColorStop(0, rgba([255, 246, 214], 0.98 * clamp(inten * dim, 0, 1)));
    innerG.addColorStop(0.45, rgba([255, 186, 102], 0.9 * clamp(inten * dim, 0, 1)));
    innerG.addColorStop(1, rgba([92, 46, 24], 0.95));
    ctx.fillStyle = innerG;
    ctx.beginPath(); ctx.ellipse(0, -111, 25.6, 5.7, 0, 0, TAU); ctx.fill();
    /* rim highlight */
    ctx.strokeStyle = rgba([255, 246, 220], 0.72 * dim);
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(0, -111, 30.4, 7.4, 0, PI * 1.02, PI * 1.74); ctx.stroke();
    /* hammered band and studs on the bowl belly */
    ctx.strokeStyle = rgba(C.bronzeD, 0.65);
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-27, -101); ctx.quadraticCurveTo(0, -93.4, 27, -101); ctx.stroke();
    ctx.strokeStyle = rgba(C.brassHi, 0.45 * dim);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-25.4, -102.6); ctx.quadraticCurveTo(0, -95.2, 25.4, -102.6); ctx.stroke();
    for (var i = -2; i <= 2; i++) {
      var sx = i * 9.2, sy = -98.6 + Math.abs(i) * 1.3;
      ctx.fillStyle = rgba(C.brassHi, 0.8 * dim);
      ctx.beginPath(); ctx.arc(sx, sy, 1.25, 0, TAU); ctx.fill();
    }
    /* warm bounce under the bowl belly */
    addGlow(ctx, 0, -96, 26, 12, C.amber, 0.34 * inten * dim);

    /* prongs — curved brass fingers cradling the flame */
    ctx.save();
    ctx.lineCap = 'round';
    var prongDefs = [
      [-27, -110, -40, -126, -33, -146, -27, -150, 4.2],
      [27, -110, 40, -126, 33, -146, 27, -150, 4.2],
      [-15, -106, -24, -120, -21, -134, -17, -137, 3],
      [15, -106, 24, -120, 21, -134, 17, -137, 3]
    ];
    for (var p = 0; p < prongDefs.length; p++) {
      var d = prongDefs[p];
      var sway = Math.sin(t * 1.1 + p) * 0.6 * mo;
      ctx.strokeStyle = rgba(C.bronzeD, 0.9);
      ctx.lineWidth = d[8] + 1.8;
      ctx.beginPath();
      ctx.moveTo(d[0], d[1]);
      ctx.bezierCurveTo(d[2], d[3], d[4] + sway, d[5], d[6] + sway, d[7]);
      ctx.stroke();
      ctx.strokeStyle = rgba(p < 2 ? C.brass : C.brass, 0.95);
      ctx.lineWidth = d[8];
      ctx.beginPath();
      ctx.moveTo(d[0], d[1]);
      ctx.bezierCurveTo(d[2], d[3], d[4] + sway, d[5], d[6] + sway, d[7]);
      ctx.stroke();
      ctx.strokeStyle = rgba(C.brassHi, 0.7 * dim);
      ctx.lineWidth = d[8] * 0.36;
      ctx.beginPath();
      ctx.moveTo(d[0] - Math.sign(d[0]) * 1.2, d[1]);
      ctx.bezierCurveTo(d[2] - Math.sign(d[0]) * 1.4, d[3] - 1, d[4] - Math.sign(d[0]) * 1.4 + sway, d[5], d[6] - Math.sign(d[0]) * 1.2 + sway, d[7] + 1);
      ctx.stroke();
      /* knuckle bevel */
      ctx.fillStyle = rgba(C.brassHi, 0.9 * dim);
      ctx.beginPath(); ctx.arc(d[6] + sway, d[7], d[8] * 0.5, 0, TAU); ctx.fill();
    }
    ctx.restore();

    if (hollow) beaconPetalCollar(ctx, t, dim, mo);
  }

  function beaconFlame(ctx, x0, y0, t, inten, dim, hollow, sput, mo) {
    /* y0 = mouth of the bowl; layers build from outer amber to hot core */
    var f1 = Math.sin(t * 5.3) * 0.06 * mo + Math.sin(t * 9.1 + 1.3) * 0.035 * mo;
    var f2 = Math.sin(t * 3.7 + 0.8) * 0.09 * mo;
    var h = 66 * (1 + f1) * sput;
    var w = 25.5 * (1 + f2 * 0.5);
    var a0 = clamp(inten * dim, 0, 1);
    var tipCol = hollow ? mixc(C.warm, C.mint, 0.32) : C.warm;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    /* outer amber body */
    var g1 = ctx.createLinearGradient(0, y0 + 4, 0, y0 - h);
    g1.addColorStop(0, rgba(C.ember, 0.22 * a0));
    g1.addColorStop(0.22, rgba(C.amber, 0.86 * a0));
    g1.addColorStop(0.62, rgba(C.warm, 0.95 * a0));
    g1.addColorStop(1, rgba(mixc(C.gold, tipCol, 0.5), 0.25 * a0));
    ctx.fillStyle = g1;
    ctx.beginPath();
    ctx.moveTo(sinTip(t, mo, 1) * 6, y0 - h);
    ctx.bezierCurveTo(w * 0.82, y0 - h * 0.56, w * 1.04, y0 - h * 0.1, 0, y0 + 5);
    ctx.bezierCurveTo(-w * 1.04, y0 - h * 0.1, -w * 0.82, y0 - h * 0.56, sinTip(t, mo, 1) * 6, y0 - h);
    ctx.closePath();
    ctx.fill();

    /* two side tongues licking outward */
    for (var sd = -1; sd <= 1; sd += 2) {
      var th = (30 + 8 * Math.sin(t * 4.4 + sd * 1.2)) * sput;
      var lean = sd * (11 + 5 * Math.sin(t * 3.1 + sd * 0.6) * mo);
      var gT = ctx.createLinearGradient(0, y0, lean, y0 - th);
      gT.addColorStop(0, rgba(C.amber, 0.6 * a0));
      gT.addColorStop(0.55, rgba(C.warm, 0.75 * a0));
      gT.addColorStop(1, rgba(C.gold, 0.05 * a0));
      ctx.fillStyle = gT;
      ctx.beginPath();
      ctx.moveTo(sd * 6, y0 + 2);
      ctx.bezierCurveTo(sd * 20, y0 - th * 0.22, lean + sd * 7, y0 - th * 0.66, lean, y0 - th);
      ctx.bezierCurveTo(lean - sd * 6, y0 - th * 0.56, sd * 6, y0 - th * 0.3, sd * 3, y0 + 2);
      ctx.closePath();
      ctx.fill();
    }

    /* mid golden tongue */
    var h2 = h * 0.72, w2 = w * 0.66;
    var g2 = ctx.createLinearGradient(0, y0 + 2, 0, y0 - h2);
    g2.addColorStop(0, rgba(C.gold, 0.5 * a0));
    g2.addColorStop(0.4, rgba([255, 224, 150], 0.94 * a0));
    g2.addColorStop(1, rgba(C.cream, 0.16 * a0));
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.moveTo(sinTip(t, mo, 1.7) * 4, y0 - h2);
    ctx.bezierCurveTo(w2 * 0.86, y0 - h2 * 0.52, w2 * 1.02, y0 - h2 * 0.1, 0, y0 + 3);
    ctx.bezierCurveTo(-w2 * 1.02, y0 - h2 * 0.1, -w2 * 0.86, y0 - h2 * 0.52, sinTip(t, mo, 1.7) * 4, y0 - h2);
    ctx.closePath();
    ctx.fill();

    /* hot cream core */
    var h3 = h * 0.46, w3 = w * 0.36;
    var g3 = ctx.createRadialGradient(0, y0 - h3 * 0.36, 1, 0, y0 - h3 * 0.4, h3);
    g3.addColorStop(0, rgba([255, 255, 246], 0.98 * a0));
    g3.addColorStop(0.55, rgba(C.cream, 0.86 * a0));
    g3.addColorStop(1, rgba(C.cream, 0.0));
    ctx.fillStyle = g3;
    ctx.beginPath();
    ctx.moveTo(0, y0 - h3);
    ctx.bezierCurveTo(w3 * 0.9, y0 - h3 * 0.5, w3 * 1.0, y0 - h3 * 0.08, 0, y0 + 2);
    ctx.bezierCurveTo(-w3 * 1.0, y0 - h3 * 0.08, -w3 * 0.9, y0 - h3 * 0.5, 0, y0 - h3);
    ctx.closePath();
    ctx.fill();
    /* white-hot bead at the bowl mouth */
    addGlow(ctx, 0, y0 - 3, 26, 12, [255, 250, 228], 0.8 * a0);
    /* sparks dancing at the crown */
    for (var k = 0; k < 3; k++) {
      var su = fract(t * (0.5 + 0.15 * k) + k * 0.33);
      var sx = Math.sin(t * 2.3 + k * 2.1) * (6 + su * 14);
      var sy = y0 - h * 0.86 - su * 26;
      addGlow(ctx, sx, sy, 6 * (1 - su * 0.5), 6 * (1 - su * 0.5), C.cream, Math.sin(su * PI) * 0.75 * a0);
    }
    ctx.restore();
  }
  function sinTip(t, mo, f) {
    return Math.sin(t * 4.1 * f) * 3.4 * mo + Math.sin(t * 7.3 * f + 0.7) * 1.8 * mo;
  }

  function beaconWard(ctx, t, hp, dim, low) {
    var segs = 14;
    var rx = 66, ry = 20, y = 4;
    var lit = Math.round(hp * segs);
    var colBase = low > 0.55 ? C.danger : low > 0.22 ? mixc(C.gold, C.amber, 0.5) : C.gold;
    var colHot = mixc(colBase, [255, 252, 235], 0.55);
    /* faint track */
    ellipseRing(ctx, 0, y, rx, ry, [24, 28, 52], 0.4, 3.4);
    addGlow(ctx, 0, y, rx * 1.3, ry * 1.8, colBase, (0.1 + 0.14 * (lit / segs)) * dim);
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < segs; i++) {
      var a0 = (i / segs) * TAU + 0.055 - PI / 2;
      var a1 = ((i + 1) / segs) * TAU - 0.055 - PI / 2;
      var on = i < lit;
      var pp = 0.72 + 0.28 * Math.sin(t * (low > 0.22 ? 5.2 : 2.4) + i * 0.7);
      if (on) {
        var isEdge = i === lit - 1;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(isEdge ? colHot : colBase, 1);
        ctx.globalAlpha = clamp((isEdge ? 0.5 + 0.35 * pp : 0.7 * pp) * dim, 0, 1);
        ctx.lineWidth = isEdge ? 4.4 : 3.2;
        ctx.beginPath(); ctx.ellipse(0, y, rx, ry, 0, a0, a1); ctx.stroke();
        ctx.restore();
        /* bright cap */
        var mid = (a0 + a1) / 2;
        var cx = Math.cos(mid) * rx, cy = y + Math.sin(mid) * ry;
        addGlow(ctx, cx, cy, 7, 5.5, colHot, (isEdge ? 0.85 : 0.55) * pp * dim);
      } else {
        ctx.save();
        ctx.strokeStyle = rgba(colBase, 1);
        ctx.globalAlpha = clamp(0.2 * dim, 0, 1);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(0, y, rx, ry, 0, a0, a1); ctx.stroke();
        ctx.restore();
      }
    }
    /* two diamond marks at the poles */
    diamond(ctx, 0, y + ry + 5, 3.4, 4.2, colBase, 0.75 * dim, false);
    diamond(ctx, 0, y - ry - 5, 3.4, 4.2, colBase, 0.55 * dim, false);
    ctx.restore();
  }

  function beaconEmbers(ctx, t, inten, dim, mo, hollow) {
    var count = mo < 0.9 ? 3 : 9;
    var colA = hollow ? mixc(C.mint, C.cream, 0.5) : C.warm;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < count; i++) {
      var sp = 0.26 + hash(i * 4.1 + 2.2) * 0.26;
      var u = fract(t * sp + hash(i * 7.3 + 1.9));
      var spread = 10 + u * 34 + hash(i * 9.7 + 3.1) * 16;
      var ex = Math.sin(t * (1.1 + hash(i) * 1.2) + i * 2.4) * spread * (0.35 + u * 0.8)
        + (hash(i * 5.9 + 4.4) - 0.5) * 44 * u;
      var ey = -124 - u * (88 + hash(i * 11.3) * 34);
      var ea = Math.sin(clamp(u * 1.15, 0, 1) * PI) * (0.55 + 0.35 * Math.sin(t * 5 + i * 1.7)) * inten * dim;
      if (ea <= 0.01) continue;
      var sz = (2.1 - u * 1.1) * (0.8 + 0.4 * hash(i * 3.7));
      addGlow(ctx, ex, ey, 10 * (1 - u * 0.4), 10 * (1 - u * 0.4), colA, ea * 0.9);
      ctx.globalAlpha = clamp(ea, 0, 1);
      ctx.fillStyle = rgba(hollow ? [240, 255, 244] : [255, 248, 226], 1);
      ctx.beginPath();
      ctx.ellipse(ex, ey, sz * 0.72, sz, Math.sin(t + i) * 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  HL.beacon = function (ctx, s) {
    if (!ctx) return;
    s = s || {};
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    var b = getBeacon(s);
    var t = getT(s), dim = getDim(s), mo = getMotion(s);
    var hollow = getScene(s) === 'hollow';
    var hp = clamp(b.hp / b.maxHp, 0, 1);
    var inten = 0.62 + 0.38 * hp;
    var low = smooth(0.48, 0.14, hp);
    var sput = 1 - low * 0.42 * (0.5 + 0.5 * Math.sin(t * 15 + Math.sin(t * 6.3) * 2.1)) * (0.5 + 0.5 * mo);
    var k = depthK(b.y) * 0.92;
    var dw = getDawn(s), ph = getPhase(s);
    var lift = 1 + 0.16 * clamp(dw + (ph === 'ritual' ? 0.35 : 0) + (ph === 'victory' ? 0.5 : 0), 0, 1);

    ctx.translate(b.x, b.y);
    ctx.scale(k, k);
    /* ground contact shadow */
    softShadow(ctx, 0, 8, 68, 16, 0.48);
    /* warm pool of light on the grass */
    var poolCol = hollow ? mixc(C.amber, C.mint, 0.14) : C.amber;
    addGlow(ctx, 0, 4, 196 * lift, 56 * lift, poolCol, 0.34 * inten * dim * sput);
    addGlow(ctx, 0, 2, 92, 28, C.warm, 0.32 * inten * dim * sput);

    beaconTendrils(ctx, t, inten, dim, hollow, mo);

    /* back halo engaged before the stone so edges catch it */
    var haloA = (0.3 + 0.08 * Math.sin(t * 2.7) * mo) * inten * dim * sput;
    addGlow(ctx, 0, -148, 136 * lift, 126 * lift, C.amber, haloA);
    addGlow(ctx, 0, -142, 66, 64, C.warm, haloA * 1.15);

    /* dark silhouette-cloth behind the brazier for separation */
    softPuff(ctx, 0, -128, 44, 46, [18, 20, 44], 0.36 * dim);

    beaconStone(ctx, s, t, hollow, inten, dim, hp, low);
    beaconBowl(ctx, s, t, hollow, inten, dim, mo);

    /* inner mouth glow behind flame base */
    addGlow(ctx, 0, -113, 40, 18, C.cream, 0.6 * inten * dim * sput);
    beaconFlame(ctx, 0, -109, t, inten, dim, hollow, sput, mo);

    /* crisp star glint in the flame heart for a painterly sparkle */
    var glP = 0.55 + 0.35 * Math.sin(t * 3.3 + 0.4) * mo;
    star4(ctx, 0, -146, 15 * (0.9 + 0.14 * Math.sin(t * 2.2 + 1)) * lift, t * 0.25, 0.72 * glP * inten * dim * sput, [255, 250, 232]);

    /* light rays off the flame, subtle, valley only */
    if (!hollow) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var r = 0; r < 5; r++) {
        var ang = -PI / 2 + (r - 2) * 0.36 + Math.sin(t * 0.8 + r * 1.7) * 0.06 * mo;
        var len = 74 + 12 * Math.sin(t * 1.9 + r * 2.1);
        var ra = (0.1 + 0.05 * Math.sin(t * 2.1 + r)) * inten * dim * sput;
        var gR = ctx.createLinearGradient(0, -140, Math.cos(ang) * len, -140 + Math.sin(ang) * len);
        gR.addColorStop(0, rgba([255, 228, 170], ra));
        gR.addColorStop(1, rgba([255, 228, 170], 0));
        ctx.strokeStyle = gR;
        ctx.lineWidth = 5 - r * 0.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 22, -140 + Math.sin(ang) * 22);
        ctx.lineTo(Math.cos(ang) * len, -140 + Math.sin(ang) * len);
        ctx.stroke();
      }
      ctx.restore();
    }

    beaconEmbers(ctx, t, inten, dim, mo, hollow);
    beaconWard(ctx, t, hp, dim, low);
    ctx.restore();
  };
  /* =====================================================================
     HL.tower — sun-bow and slow-bell, one instance per built socket
     HL.tower(ctx, s, socket);  socket = { x, y, kind, level, flash }
     ===================================================================== */
  var towerMem = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  function towerMemory(sk) {
    var ok = towerMem && sk && typeof sk === 'object';
    if (!ok) return { aim: -0.22, recoil: 0, lastT: null, phase: ((sk && sk.x) || 0) * 0.013 };
    var m = towerMem.get(sk);
    if (!m) {
      m = { aim: -0.22, recoil: 0, lastT: null, phase: (((sk.x || 0) + (sk.y || 0)) * 0.017) % 6.283 };
      towerMem.set(sk, m);
    }
    return m;
  }

  /* shared stone-and-brass pedestal under a tower turret */
  function towerPedestal(ctx, kind, t, dim, n, hollow, flash) {
    var bow = kind === 'bow';
    var lit = bow ? mixc(C.amber, C.cream, 0.3) : mixc(C.ice, C.silver, 0.4);
    softShadow(ctx, 0, 5, 36, 11, 0.44);
    /* foot pool */
    addGlow(ctx, 0, 1, 62, 22, bow ? C.amber : C.ice, (0.18 + 0.12 * n) * dim * (0.8 + 0.4 * flash));
    /* lower drum */
    var gLow = ctx.createLinearGradient(-30, -6, 30, 8);
    if (bow) {
      gLow.addColorStop(0, rgba([120, 106, 112], 1));
      gLow.addColorStop(0.45, rgba([76, 70, 92], 1));
      gLow.addColorStop(1, rgba([38, 42, 68], 1));
    } else {
      gLow.addColorStop(0, rgba([128, 138, 172], 1));
      gLow.addColorStop(0.45, rgba([74, 84, 122], 1));
      gLow.addColorStop(1, rgba([32, 40, 70], 1));
    }
    ctx.fillStyle = gLow;
    ctx.beginPath();
    ctx.ellipse(0, 2.5, 29, 9.4, 0, 0, PI);
    ctx.lineTo(-29, -5);
    ctx.ellipse(0, -5, 29, 9.4, 0, PI, 0, true);
    ctx.closePath();
    ctx.fill();
    var gTop = ctx.createLinearGradient(-28, -14, 26, 4);
    gTop.addColorStop(0, rgba(bow ? [164, 150, 158] : [156, 168, 202], 1));
    gTop.addColorStop(0.5, rgba(bow ? [106, 100, 124] : [98, 112, 152], 1));
    gTop.addColorStop(1, rgba(bow ? [62, 62, 90] : [56, 68, 106], 1));
    ctx.fillStyle = gTop;
    ctx.beginPath(); ctx.ellipse(0, -5, 29, 9.4, 0, 0, TAU); ctx.fill();
    ctx.save();
    ctx.strokeStyle = rgba(mixc([216, 222, 246], lit, 0.4), 0.5 * dim);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(0, -5, 28, 8.8, 0, PI * 1.03, PI * 1.7); ctx.stroke();
    ctx.restore();
    ellipseRing(ctx, 0, -5, 23, 7, [22, 26, 48], 0.5, 1.8);
    ellipseRing(ctx, 0, -5, 20.5, 6, lit, (0.26 + 0.2 * flash) * dim, 1.1, [3, 4]);
    /* brass studs around the drum */
    for (var i = 0; i < 5; i++) {
      var a = -PI * 0.86 + i * PI * 0.43;
      var sx = Math.cos(a) * 25.5, sy = -5 + Math.sin(a) * 8;
      ctx.fillStyle = rgba(C.bronze, 0.95);
      ctx.beginPath(); ctx.ellipse(sx, sy, 2, 1.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(C.brassHi, 0.7 * dim);
      ctx.beginPath(); ctx.arc(sx - 0.4, sy - 0.4, 0.8, 0, TAU); ctx.fill();
    }
    softPuff(ctx, -23, 1, 11, 4.5, [72, 104, 84], 0.34 * dim);
    softPuff(ctx, 22, 4, 9, 3.6, [62, 96, 84], 0.26 * dim);
    if (flash > 0.03) {
      ellipseRing(ctx, 0, 0, 34 + 14 * flash, 11 + 5 * flash, bow ? C.cream : C.ice, 0.62 * flash * dim, 2.2);
    }
  }

  /* ---------------- sun-bow ---------------- */
  function drawSunBow(ctx, s, sk, t, tgt) {
    var dim = getDim(s), mo = getMotion(s), n = getNight(s);
    var hollow = getScene(s) === 'hollow';
    var level = sk.level >= 2 ? 2 : 1;
    var flash = clamp(+sk.flash || 0, 0, 1);
    var k = depthK(sk.y) * 1.02 * (level >= 2 ? 1.05 : 1);
    var mem = towerMemory(sk);
    var PIVY = -62;
    var dt = 0;
    if (mem.lastT != null) dt = clamp(t - mem.lastT, 0, 0.06);
    if (dt < 0) dt = 0;
    mem.lastT = t;
    /* --- aim --- */
    var restAim = -0.24 + 0.05 * Math.sin(t * 0.7 + mem.phase) * mo;
    var want = restAim;
    var ens = list(s && s.enemies);
    var best = null, bestD = 365 * 365;
    for (var i = 0; i < ens.length; i++) {
      var e = ens[i];
      if (!e || !isFinite(e.x) || !isFinite(e.y)) continue;
      if (e.hp != null && e.hp <= 0) continue;
      var dx = e.x - sk.x, dy = (e.y - sk.y) - PIVY * k;
      var d2 = dx * dx + dy * dy;
      if (d2 < bestD) { bestD = d2; best = e; }
    }
    if (best) {
      want = Math.atan2((best.y - sk.y) - PIVY * k, best.x - sk.x);
      /* keep the turret on the upper side of the pedestal */
      if (want > 0.92) want = 0.92;
      if (want < -2.8) want = -2.8;
    }
    var da = want - mem.aim;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    var turn = tgt > 0 ? (1 - Math.exp(-dt * 7.5)) : 1;
    mem.aim += da * turn;
    if (!isFinite(mem.aim)) mem.aim = restAim;

    /* --- recoil from fresh shots leaving this tower --- */
    mem.recoil = clamp(mem.recoil - dt * 5.6, 0, 1);
    var shots = list(s && s.shots);
    var px0 = sk.x, py0 = sk.y + PIVY * k;
    for (var q = 0; q < shots.length; q++) {
      var sh = shots[q];
      if (!sh || !isFinite(sh.x) || !isFinite(sh.y)) continue;
      if (sh.kind && sh.kind !== 'bow') continue;
      var ddx = sh.x - px0, ddy = sh.y - py0;
      if (ddx * ddx + ddy * ddy < 52 * 52) mem.recoil = Math.max(mem.recoil, 0.92);
    }
    var rc = mem.recoil;

    ctx.save();
    ctx.translate(sk.x, sk.y);
    ctx.scale(k, k);
    towerPedestal(ctx, 'bow', t, dim, n, hollow, flash);

    /* column between pedestal and pivot */
    var colG = ctx.createLinearGradient(-16, -30, 16, -30);
    colG.addColorStop(0, rgba([152, 132, 128], 1));
    colG.addColorStop(0.4, rgba([100, 88, 104], 1));
    colG.addColorStop(1, rgba([52, 48, 76], 1));
    ctx.fillStyle = colG;
    ctx.beginPath();
    ctx.moveTo(-14.5, -9);
    ctx.bezierCurveTo(-14, -24, -12.5, -40, -11, -52);
    ctx.lineTo(11, -52);
    ctx.bezierCurveTo(12.5, -40, 14, -24, 14.5, -9);
    ctx.quadraticCurveTo(0, -3.6, -14.5, -9);
    ctx.closePath();
    ctx.fill();
    /* brass bands on the column */
    for (var b = 0; b < 3; b++) {
      var by = -17 - b * 12;
      var bw = 14.6 - b * 1.2;
      var bg = ctx.createLinearGradient(-bw, by, bw, by);
      bg.addColorStop(0, rgba(C.brassHi, 0.95));
      bg.addColorStop(0.4, rgba(C.brass, 0.95));
      bg.addColorStop(1, rgba(C.bronze, 0.95));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-bw, by - 2.2);
      ctx.quadraticCurveTo(0, by + 1.6, bw, by - 2.2);
      ctx.lineTo(bw - 0.5, by + 1.6);
      ctx.quadraticCurveTo(0, by + 5.4, -bw + 0.5, by + 1.6);
      ctx.closePath();
      ctx.fill();
    }
    /* carved sun chevrons on the column */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(mixc(C.amber, C.cream, 0.4), (0.5 + 0.22 * Math.sin(t * 2.2)) * dim);
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var c = 0; c < 2; c++) {
      var cy = -37 - c * 7;
      ctx.beginPath();
      ctx.moveTo(-4.6, cy + 3); ctx.lineTo(0, cy - 2); ctx.lineTo(4.6, cy + 3);
      ctx.stroke();
    }
    ctx.restore();
    /* warm rim on the left of the column + cool rim from the night sky */
    ctx.strokeStyle = rgba(C.brassHi, 0.42 * dim);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-13.4, -12); ctx.bezierCurveTo(-13, -26, -11.8, -40, -10.4, -51);
    ctx.stroke();
    /* pivot socket collar */
    var pcG = ctx.createLinearGradient(-13, -62, 13, -62);
    pcG.addColorStop(0, rgba(C.brassHi, 1));
    pcG.addColorStop(0.5, rgba(C.bronze, 1));
    pcG.addColorStop(1, rgba(C.bronzeD, 1));
    ctx.fillStyle = pcG;
    ctx.beginPath(); ctx.arc(0, PIVY, 11.5, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba([54, 40, 46], 1);
    ctx.beginPath(); ctx.arc(0, PIVY, 8, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(C.brassHi, 0.6 * dim);
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, PIVY, 10.4, PI * 1.05, PI * 1.7); ctx.stroke();

    /* ambient warm halo (before the turret so the silhouette reads) */
    addGlow(ctx, 0, PIVY, (level >= 2 ? 82 : 66), (level >= 2 ? 72 : 60), C.amber, (0.24 + 0.22 * flash) * dim * (0.82 + 0.18 * n));

    /* --- turret, pivoting at (0, PIVY) --- */
    ctx.save();
    ctx.translate(0, PIVY);
    ctx.rotate(mem.aim);
    var kick = rc * 3.4;
    ctx.translate(-kick, 0);

    /* sun rays behind the disc */
    var rayN = level >= 2 ? 16 : 12;
    var cX = -6, cY = 0;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var r = 0; r < rayN; r++) {
      var ra = (r / rayN) * TAU + t * 0.10 * mo;
      var rIn = 21;
      var rOut = 32 + 7 * Math.sin(t * 2.1 + r * 1.7) + (level >= 2 ? 9 : 0);
      if (r % 2 === 1) rOut -= 5;
      var hw = 0.075;
      var gRay = ctx.createLinearGradient(cX + Math.cos(ra) * rIn, cY + Math.sin(ra) * rIn, cX + Math.cos(ra) * rOut, cY + Math.sin(ra) * rOut);
      var rayA = (0.5 + 0.16 * Math.sin(t * 3 + r * 2.3)) * dim;
      gRay.addColorStop(0, rgba(C.gold, 0.85 * rayA));
      gRay.addColorStop(1, rgba(C.amber, 0));
      ctx.fillStyle = gRay;
      ctx.beginPath();
      ctx.moveTo(cX + Math.cos(ra) * rIn, cY + Math.sin(ra) * rIn);
      ctx.lineTo(cX + Math.cos(ra - hw) * rOut, cY + Math.sin(ra - hw) * rOut);
      ctx.lineTo(cX + Math.cos(ra + hw) * rOut, cY + Math.sin(ra + hw) * rOut);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    addGlow(ctx, cX, cY, 46 + (level >= 2 ? 12 : 0), 44 + (level >= 2 ? 10 : 0), C.amber, (0.5 + 0.2 * flash) * dim);
    addGlow(ctx, cX, cY, 28, 28, C.cream, (0.42 + 0.25 * flash) * dim);

    /* sun disc */
    var dR = 17.5;
    var dG = ctx.createRadialGradient(cX - 5, cY - 5, 1, cX, cY, dR);
    dG.addColorStop(0, rgba([255, 252, 236], 1));
    dG.addColorStop(0.4, rgba([255, 224, 150], 1));
    dG.addColorStop(0.78, rgba(C.amber, 1));
    dG.addColorStop(1, rgba([208, 116, 58], 1));
    ctx.fillStyle = dG;
    ctx.beginPath(); ctx.arc(cX, cY, dR, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba([255, 246, 218], 0.75 * dim);
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(cX, cY, dR - 1.4, PI * 0.95, PI * 1.6); ctx.stroke();
    /* faint corona ring */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba(C.gold, (0.4 + 0.15 * Math.sin(t * 3.1)) * dim);
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 4]);
    ctx.lineDashOffset = -t * 6 * mo;
    ctx.beginPath(); ctx.arc(cX, cY, dR + 3.2, 0, TAU); ctx.stroke();
    ctx.restore();

    /* inner limb pair for level 2 */
    if (level >= 2) {
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        ctx.save();
        ctx.strokeStyle = rgba([58, 40, 38], 0.92);
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(7, sgn * 30);
        ctx.bezierCurveTo(-7, sgn * 27, -17, sgn * 14, -11.5, 0);
        ctx.stroke();
        ctx.strokeStyle = rgba(C.brass, 1);
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(7, sgn * 30);
        ctx.bezierCurveTo(-7, sgn * 27, -17, sgn * 14, -11.5, 0);
        ctx.stroke();
        ctx.strokeStyle = rgba(C.brassHi, 0.85 * dim);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(6.4, sgn * 29);
        ctx.bezierCurveTo(-6, sgn * 25.6, -15.6, sgn * 13.4, -10.8, 0);
        ctx.stroke();
        ctx.restore();
        /* inner tip knob */
        ctx.fillStyle = rgba(C.brass, 1);
        ctx.beginPath(); ctx.arc(7, sgn * 30, 2.7, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(C.brassHi, 0.85 * dim);
        ctx.beginPath(); ctx.arc(6.3, sgn * 30 - 0.7, 1, 0, TAU); ctx.fill();
      }
    }

    /* main crescent limbs */
    var limbG = ctx.createLinearGradient(-30, -47, 10, 47);
    limbG.addColorStop(0, rgba([110, 66, 34], 0.98));
    limbG.addColorStop(0.2, rgba(C.brass, 1));
    limbG.addColorStop(0.46, rgba([255, 226, 156], 1));
    limbG.addColorStop(0.6, rgba(C.gold, 1));
    limbG.addColorStop(0.82, rgba([170, 110, 52], 1));
    limbG.addColorStop(1, rgba([96, 58, 32], 0.98));
    ctx.fillStyle = limbG;
    ctx.beginPath();
    ctx.moveTo(9, -47);
    ctx.bezierCurveTo(-16, -43, -31, -22, -21, 0);
    ctx.bezierCurveTo(-31, 22, -16, 43, 9, 47);
    ctx.bezierCurveTo(-5, 40, -12.5, 22, -12.5, 0);
    ctx.bezierCurveTo(-12.5, -22, -5, -40, 9, -47);
    ctx.closePath();
    ctx.fill();
    /* dark contour on the outer belly */
    ctx.strokeStyle = rgba([48, 28, 26], 0.85);
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(9, -47);
    ctx.bezierCurveTo(-16, -43, -31, -22, -21, 0);
    ctx.bezierCurveTo(-31, 22, -16, 43, 9, 47);
    ctx.stroke();
    /* gold rim highlight along the outer belly */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba([255, 240, 196], (0.72 + 0.2 * Math.sin(t * 2.6)) * dim);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(7, -44.5);
    ctx.bezierCurveTo(-14.5, -40, -28.2, -21, -18.6, -1);
    ctx.stroke();
    ctx.globalAlpha = 0.45 * dim;
    ctx.beginPath();
    ctx.moveTo(-18.6, 1);
    ctx.bezierCurveTo(-28.2, 21, -14.5, 40, 7, 44.5);
    ctx.stroke();
    ctx.restore();
    /* inner curve shadow line */
    ctx.strokeStyle = rgba([70, 42, 28], 0.65);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(7, -43);
    ctx.bezierCurveTo(-5, -36, -12, -21, -12, 0);
    ctx.bezierCurveTo(-12, 21, -5, 36, 7, 43);
    ctx.stroke();
    /* inlaid sun ticks along the limbs */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba([255, 248, 220], 0.7 * dim);
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    for (var tk = 0; tk < 4; tk++) {
      var ty = -36 + tk * 24;
      var txOut = -21.6 + Math.pow(Math.abs(ty) / 47, 1.7) * 26;
      ctx.beginPath();
      ctx.moveTo(txOut + 5.2, ty - 1.2);
      ctx.lineTo(txOut + 10.4, ty + 1.2);
      ctx.stroke();
    }
    ctx.restore();

    /* tip knobs + curled finials */
    for (var sd = -1; sd <= 1; sd += 2) {
      var tx = 9, tyy = sd * 47;
      ctx.strokeStyle = rgba(C.brass, 0.95);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(tx + 1.8, tyy + sd * 3.2, 3.6, sd > 0 ? -PI * 0.2 : PI * 0.82, sd > 0 ? PI * 0.95 : PI * 0.5, sd < 0);
      ctx.stroke();
      ctx.fillStyle = rgba([58, 36, 28], 1);
      ctx.beginPath(); ctx.arc(tx, tyy, 4.8, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(C.brass, 1);
      ctx.beginPath(); ctx.arc(tx, tyy, 3.6, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(C.brassHi, 0.9 * dim);
      ctx.beginPath(); ctx.arc(tx - 1, tyy - sd * 1, 1.4, 0, TAU); ctx.fill();
    }

    /* leather grip with brass caps and gem boss */
    var gripG = ctx.createLinearGradient(-27, 0, -16, 0);
    gripG.addColorStop(0, rgba([96, 58, 40], 1));
    gripG.addColorStop(0.45, rgba([62, 38, 32], 1));
    gripG.addColorStop(1, rgba([34, 22, 26], 1));
    ctx.fillStyle = gripG;
    ctx.beginPath();
    ctx.moveTo(-27, -11.5);
    ctx.quadraticCurveTo(-19, -13.5, -14.4, -11);
    ctx.lineTo(-14.2, 11);
    ctx.quadraticCurveTo(-19, 13.5, -27, 11.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba([128, 84, 56], 0.6 * dim);
    ctx.lineWidth = 1;
    for (var wr = 0; wr < 5; wr++) {
      var wy = -8 + wr * 4;
      ctx.beginPath(); ctx.moveTo(-26, wy); ctx.lineTo(-15.4, wy + 2.2); ctx.stroke();
    }
    /* brass caps */
    for (var cp = -1; cp <= 1; cp += 2) {
      var cg = ctx.createLinearGradient(-28, 0, -14, 0);
      cg.addColorStop(0, rgba(C.brassHi, 1));
      cg.addColorStop(0.5, rgba(C.brass, 1));
      cg.addColorStop(1, rgba(C.bronze, 1));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(-20.6, cp * 11.4, 6.6, 2.6, 0, 0, TAU);
      ctx.fill();
    }
    addGlow(ctx, -20.5, 0, 15, 15, C.amber, (0.55 + 0.2 * Math.sin(t * 3.4)) * dim);
    diamond(ctx, -20.5, 0, 3.6, 4.8, [255, 196, 110], 0.98);
    diamond(ctx, -21, -0.6, 1.7, 2.4, [255, 250, 236], 0.95);

    /* string: V from tip to nock, pulled back, snapping forward on recoil */
    var wob = (mo > 0.6 ? Math.sin(t * 46) * rc * 1.6 : 0);
    var nockX = -9 + rc * 9 + wob;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba([255, 238, 196], 0.28 * dim);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(9, -47); ctx.lineTo(nockX, 0); ctx.lineTo(9, 47);
    ctx.stroke();
    ctx.strokeStyle = rgba([250, 242, 224], 0.96 * dim);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(9, -47); ctx.lineTo(nockX, 0); ctx.lineTo(9, 47);
    ctx.stroke();
    ctx.restore();

    /* nocked arrow, drawn bow: shaft, fletching, glowing head */
    var arrowA = (1 - rc * 0.55) * (0.7 + 0.3 * dim);
    ctx.save();
    ctx.globalAlpha = clamp(arrowA, 0, 1);
    ctx.translate(-rc * 2.2, 0);
    var ax0 = nockX + 2, ax1 = 35;
    /* shaft glow */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var sg = ctx.createLinearGradient(ax0, 0, 44, 0);
    sg.addColorStop(0, rgba(C.amber, 0.1));
    sg.addColorStop(0.55, rgba(C.gold, 0.34));
    sg.addColorStop(1, rgba(C.cream, 0.8));
    ctx.strokeStyle = sg;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax0, 0); ctx.lineTo(ax1, 0); ctx.stroke();
    ctx.restore();
    var shaftG = ctx.createLinearGradient(ax0, 0, 38, 0);
    shaftG.addColorStop(0, rgba([190, 118, 62], 1));
    shaftG.addColorStop(0.6, rgba([255, 206, 130], 1));
    shaftG.addColorStop(1, rgba([255, 246, 222], 1));
    ctx.strokeStyle = shaftG;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax0, 0); ctx.lineTo(ax1, 0); ctx.stroke();
    /* fletchings */
    ctx.fillStyle = rgba(mixc(C.rose, C.gold, 0.4), 0.95);
    ctx.beginPath();
    ctx.moveTo(ax0 + 2, -0.6);
    ctx.quadraticCurveTo(ax0 + 9, -8.5, ax0 + 15.5, -7.2);
    ctx.lineTo(ax0 + 12.5, -0.6);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ax0 + 2, 0.6);
    ctx.quadraticCurveTo(ax0 + 9, 8.5, ax0 + 15.5, 7.2);
    ctx.lineTo(ax0 + 12.5, 0.6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba([255, 246, 224], 0.65 * dim);
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(ax0 + 4, -2); ctx.quadraticCurveTo(ax0 + 9, -6, ax0 + 13.5, -5.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax0 + 4, 2); ctx.quadraticCurveTo(ax0 + 9, 6, ax0 + 13.5, 5.4); ctx.stroke();
    /* arrowhead — hot diamond */
    addGlow(ctx, 38, 0, 19 + (level >= 2 ? 4 : 0), 16, C.amber, (0.72 + 0.2 * Math.sin(t * 4.1)) * dim);
    ctx.fillStyle = rgba([255, 228, 164], 1);
    ctx.beginPath();
    ctx.moveTo(43.5, 0);
    ctx.quadraticCurveTo(39, -3.6, 33.2, -4.8);
    ctx.lineTo(35.6, 0);
    ctx.lineTo(33.2, 4.8);
    ctx.quadraticCurveTo(39, 3.6, 43.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba([255, 252, 238], 0.96);
    ctx.beginPath();
    ctx.moveTo(41, 0); ctx.lineTo(35.8, -2.1); ctx.lineTo(37, 0); ctx.lineTo(35.8, 2.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* level-2 motes orbiting the sun disc */
    if (level >= 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var mt = 0; mt < 4; mt++) {
        var ma = t * 1.55 * mo + mt * TAU / 4;
        var mx = cX + Math.cos(ma) * 27, my = cY + Math.sin(ma) * 24;
        var msz = 5.5 + 1.6 * Math.sin(t * 3 + mt);
        addGlow(ctx, mx, my, msz * 2, msz * 2, C.gold, 0.8 * dim);
        ctx.globalAlpha = clamp(0.9 * dim, 0, 1);
        ctx.fillStyle = rgba([255, 248, 220], 1);
        ctx.beginPath(); ctx.arc(mx, my, 1.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    /* flash sparkle on the disc */
    if (flash > 0.04) {
      addGlow(ctx, cX, cY, 74 * (0.6 + 0.5 * flash), 70 * (0.6 + 0.5 * flash), C.cream, 0.7 * flash * dim);
      star4(ctx, cX, cY, 26 * flash, t * 1.2, 0.9 * flash * dim, [255, 252, 236]);
    }
    ctx.restore(); /* turret */

    /* tiny idle sparkle at the arrow's aim line for level 2 (outside rotation, soft) */
    if (level >= 2 && rc > 0.2) {
      var tipX = Math.cos(mem.aim) * 46, tipY = PIVY + Math.sin(mem.aim) * 46;
      star4(ctx, tipX, tipY, 10 * rc, t * 1.5, 0.7 * rc * dim, [255, 248, 224]);
    }
    ctx.restore();
  }

  /* ---------------- slow-bell ---------------- */
  function bellHaloAndRings(ctx, t, level, flash, dim, mo) {
    var mx = 56 + (level >= 2 ? 8 : 0);
    for (var i = 0; i < 3; i++) {
      var u = fract(t / (2.9 - (level >= 2 ? 0.35 : 0)) + i / 3);
      var rx = 13 + u * mx;
      var ry = rx * 0.42;
      var a = Math.pow(1 - u, 1.35) * (0.44 + 0.3 * flash) * dim * (0.75 + 0.25 * mo);
      if (a < 0.012) continue;
      addGlow(ctx, 0, -82, rx * 1.12, ry * 1.7, C.ice, a * 0.34);
      ellipseRing(ctx, 0, -82, rx, ry, mixc(C.silver, C.moon, 0.5), a, 2);
      ellipseRing(ctx, 0, -82, rx * 0.85, ry * 0.85, mixc(C.gold, C.cream, 0.5), a * 0.62, 1.05);
      /* glyphs riding the ripple */
      for (var k = 0; k < 6; k++) {
        var th = (k / 6) * TAU + t * 0.7 * mo * (i === 1 ? -1 : 1);
        var gx = Math.cos(th) * rx, gy = -82 + Math.sin(th) * ry;
        diamond(ctx, gx, gy, 2.1, 2.8, [244, 248, 255], clamp(a * 1.5, 0, 1));
      }
    }
  }

  function drawSlowBell(ctx, s, sk, t, tgt) {
    var dim = getDim(s), mo = getMotion(s), n = getNight(s);
    var hollow = getScene(s) === 'hollow';
    var level = sk.level >= 2 ? 2 : 1;
    var flash = clamp(+sk.flash || 0, 0, 1);
    var sc = level >= 2 ? 1.08 : 1;
    var k = depthK(sk.y) * 1.02 * sc;
    var mem = towerMemory(sk);
    var dt = 0;
    if (mem.lastT != null) dt = clamp(t - mem.lastT, 0, 0.06);
    if (dt < 0) dt = 0;
    mem.lastT = t;
    mem.recoil = clamp(mem.recoil - dt * 4.2, 0, 1);
    /* bell shakes when a fresh orb leaves this socket */
    var shots = list(s && s.shots);
    for (var q = 0; q < shots.length; q++) {
      var sh = shots[q];
      if (!sh || sh.kind !== 'bell' || !isFinite(sh.x) || !isFinite(sh.y)) continue;
      var ddx = sh.x - sk.x, ddy = sh.y - (sk.y - 76 * k);
      if (ddx * ddx + ddy * ddy < 58 * 58) mem.recoil = Math.max(mem.recoil, 0.88);
    }
    var kick = mem.recoil;
    var swingAmp = (level >= 2 ? 0.11 : 0.09) * (0.35 + 0.65 * mo);
    var swing = swingAmp * Math.sin(t * 1.3 + mem.phase) + kick * 0.11 * Math.sin(t * 15 + mem.phase);
    var APEX = -118;

    ctx.save();
    ctx.translate(sk.x, sk.y);
    ctx.scale(k, k);
    towerPedestal(ctx, 'bell', t, dim, n, hollow, flash);

    /* cool halo behind the belfry */
    addGlow(ctx, 0, -93, (level >= 2 ? 74 : 62), (level >= 2 ? 70 : 60), C.silver, (0.24 + 0.22 * flash) * dim * (0.82 + 0.18 * n));
    addGlow(ctx, 0, -82, 36, 30, C.ice, (0.3 + 0.2 * flash) * dim);

    /* stacked cool stones with brass bindings */
    var blocks = [
      [0, -13, 28, 25, 7, [176, 190, 224], [104, 120, 160], [50, 62, 100]],
      [-13, -32, 22, 19, 5.4, [152, 168, 204], [86, 102, 144], [42, 54, 92]],
      [-32, -50, 16.5, 14, 4.2, [130, 146, 186], [74, 90, 132], [36, 46, 84]],
      [-50, -66, 12, 10, 3.2, [116, 132, 172], [66, 80, 122], [32, 42, 78]]
    ];
    for (var b = 0; b < blocks.length; b++) {
      var B = blocks[b];
      var gB = ctx.createLinearGradient(-B[2], 0, B[2], 0);
      gB.addColorStop(0, rgba(B[5], 1));
      gB.addColorStop(0.45, rgba(B[6], 1));
      gB.addColorStop(1, rgba(B[7], 1));
      ctx.fillStyle = gB;
      ctx.beginPath();
      ctx.ellipse(0, B[0], B[2], B[4], 0, 0, PI);
      ctx.lineTo(-B[3], B[1]);
      ctx.ellipse(0, B[1], B[3], B[4], 0, PI, 0, true);
      ctx.closePath();
      ctx.fill();
      /* ledge top */
      ctx.fillStyle = rgba(B[5], 1);
      ctx.beginPath(); ctx.ellipse(0, B[1], B[3], B[4], 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = rgba([232, 240, 255], 0.45 * dim);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(0, B[1], B[3] - 1, B[4] - 0.8, 0, PI * 1.05, PI * 1.68); ctx.stroke();
      /* cool rim on the left edge, dark seam below */
      ctx.strokeStyle = rgba([214, 228, 255], 0.4 * dim);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-B[2] + 0.8, B[0] - 1);
      ctx.lineTo(-B[3] + 0.8, B[1] + 0.5);
      ctx.stroke();
      ctx.strokeStyle = rgba([18, 22, 46], 0.5);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(B[2] - 1, B[0] - 1); ctx.lineTo(B[3] - 1, B[1] + 0.5); ctx.stroke();
      /* brass binding at the joint */
      if (b > 0) {
        var bb = ctx.createLinearGradient(-B[3] - 2, 0, B[3] + 2, 0);
        bb.addColorStop(0, rgba(C.brassHi, 0.95));
        bb.addColorStop(0.45, rgba(C.brass, 0.95));
        bb.addColorStop(1, rgba(C.bronze, 0.95));
        ctx.fillStyle = bb;
        ctx.beginPath();
        ctx.moveTo(-B[3] - 1.5, B[1] - 1.8);
        ctx.quadraticCurveTo(0, B[1] + 2.2, B[3] + 1.5, B[1] - 1.8);
        ctx.lineTo(B[3] + 1.2, B[1] + 1.4);
        ctx.quadraticCurveTo(0, B[1] + 5.4, -B[3] - 1.2, B[1] + 1.4);
        ctx.closePath();
        ctx.fill();
      }
    }
    /* capital block with crescent inlay */
    var capG = ctx.createLinearGradient(-17, -74, 17, -74);
    capG.addColorStop(0, rgba([170, 186, 220], 1));
    capG.addColorStop(0.45, rgba([106, 122, 164], 1));
    capG.addColorStop(1, rgba([52, 64, 104], 1));
    ctx.fillStyle = capG;
    ctx.beginPath();
    ctx.ellipse(0, -66, 14, 4.4, 0, 0, PI);
    ctx.lineTo(-16.5, -76);
    ctx.ellipse(0, -76, 16.5, 5, 0, PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba([150, 166, 202], 1);
    ctx.beginPath(); ctx.ellipse(0, -76, 16.5, 5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba([232, 240, 255], 0.5 * dim);
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.ellipse(0, -76, 15.6, 4.5, 0, PI * 1.04, PI * 1.68); ctx.stroke();
    /* crescent inlay on the capital face */
    ctx.save();
    ctx.translate(0, -71);
    ctx.fillStyle = rgba(C.gold, 0.92 * dim);
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0.55, TAU - 0.55);
    ctx.arc(1.5, 0, 2.7, TAU - 0.85, 0.85, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    addGlow(ctx, 0, -71, 13, 8, C.ice, (0.34 + 0.18 * Math.sin(t * 2 + mem.phase)) * dim);
    /* carved rune dots down the tower face */
    for (var rd = 0; rd < 3; rd++) {
      var ry = -24 - rd * 12;
      ctx.fillStyle = rgba(mixc(C.ice, C.cream, 0.55), (0.5 + 0.3 * Math.sin(t * 2.1 + rd * 1.7)) * dim);
      ctx.beginPath(); ctx.arc(0, ry, 1.5, 0, TAU); ctx.fill();
    }
    /* moss on the base stones */
    softPuff(ctx, -24, -11, 12, 5, [72, 104, 100], 0.34 * dim);
    softPuff(ctx, 21, -32, 9, 4, [66, 98, 100], 0.28 * dim);

    /* boughs — two branches arc out and meet at the apex */
    function bough(side, thick, colOuter, colMid, colHi) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(colOuter, 0.96);
      ctx.lineWidth = thick + 2.6;
      ctx.beginPath();
      ctx.moveTo(side * 13, -77);
      ctx.bezierCurveTo(side * 34, -88, side * 31, -111, 0, APEX);
      ctx.stroke();
      ctx.strokeStyle = rgba(colMid, 1);
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(side * 13, -77);
      ctx.bezierCurveTo(side * 34, -88, side * 31, -111, 0, APEX);
      ctx.stroke();
      ctx.strokeStyle = rgba(colHi, 0.68 * dim);
      ctx.lineWidth = thick * 0.32;
      ctx.beginPath();
      ctx.moveTo(side * 15, -79.5);
      ctx.bezierCurveTo(side * 31.6, -89.6, side * 28.4, -109.4, 0, APEX + 1.2);
      ctx.stroke();
      ctx.restore();
    }
    bough(-1, 5.4, [24, 30, 58], [104, 120, 162], [212, 226, 255]);
    bough(1, 5.4, [24, 30, 58], [84, 100, 144], [180, 198, 236]);
    if (level >= 2) {
      bough(-1, 3.2, [32, 38, 66], [152, 164, 198], C.gold);
      bough(1, 3.2, [32, 38, 66], [132, 146, 184], C.gold);
      /* gold inlay lines along the outer boughs */
      ctx.save();
      ctx.strokeStyle = rgba(C.gold, 0.85 * dim);
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      for (var gs = -1; gs <= 1; gs += 2) {
        ctx.beginPath();
        ctx.moveTo(gs * 17, -82.5);
        ctx.bezierCurveTo(gs * 34, -92, gs * 30.4, -110, 1.6 * gs, APEX + 2.6);
        ctx.stroke();
      }
      ctx.restore();
    }
    /* brass collars where the boughs spring */
    for (var cs = -1; cs <= 1; cs += 2) {
      ctx.fillStyle = rgba(C.brass, 1);
      ctx.beginPath(); ctx.ellipse(cs * 13, -77.4, 4.6, 2.8, cs * 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(C.brassHi, 0.85 * dim);
      ctx.beginPath(); ctx.ellipse(cs * 12.4, -78.2, 2, 1.1, cs * 0.3, 0, TAU); ctx.fill();
    }
    /* crescent wing filigree for level 2 */
    if (level >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(mixc(C.gold, C.ice, 0.35), 0.8 * dim);
      ctx.lineWidth = 1.6;
      for (var wg = -1; wg <= 1; wg += 2) {
        ctx.beginPath();
        ctx.moveTo(wg * 33, -92);
        ctx.quadraticCurveTo(wg * 46, -98, wg * 43, -108);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(wg * 36, -88);
        ctx.quadraticCurveTo(wg * 50, -91, wg * 52, -99);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(wg * 30, -99);
        ctx.quadraticCurveTo(wg * 39, -108, wg * 35, -115);
        ctx.stroke();
        /* tiny star bead on the wing tips */
        addGlow(ctx, wg * 43, -108, 9, 9, C.gold, 0.6 * dim);
        star4(ctx, wg * 43, -108, 4.2, t * 0.2, 0.85 * dim, [255, 250, 230]);
        addGlow(ctx, wg * 52, -99, 8, 8, C.ice, 0.55 * dim);
      }
      ctx.restore();
    }
    /* hanging side crystals */
    var crystals = level >= 2
      ? [[-25, -94, 10], [25, -94, 10], [-14.5, -103.5, 8], [14.5, -103.5, 8]]
      : [[-25, -94, 10], [25, -94, 10]];
    for (var ci = 0; ci < crystals.length; ci++) {
      var cr = crystals[ci];
      var sw = Math.sin(t * 1.6 + ci * 1.9 + mem.phase) * 0.1 * mo + kick * 0.12 * Math.sin(t * 14 + ci);
      ctx.save();
      ctx.translate(cr[0], cr[1]);
      ctx.rotate(sw + (ci % 2 === 0 ? -0.06 : 0.06));
      ctx.strokeStyle = rgba([206, 220, 250], 0.65 * dim);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, cr[2]); ctx.stroke();
      var cg = ctx.createLinearGradient(-3, cr[2], 3, cr[2] + 12);
      cg.addColorStop(0, rgba([240, 248, 255], 1));
      cg.addColorStop(0.55, rgba([164, 196, 244], 0.95));
      cg.addColorStop(1, rgba([92, 126, 196], 0.9));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(0, cr[2] + 2);
      ctx.lineTo(3.4, cr[2] + 7.2);
      ctx.lineTo(0, cr[2] + 15);
      ctx.lineTo(-3.4, cr[2] + 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba([250, 252, 255], 0.7 * dim);
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(-0.6, cr[2] + 4); ctx.lineTo(-0.2, cr[2] + 11.4); ctx.stroke();
      addGlow(ctx, 0, cr[2] + 8, 12, 12, C.ice, (0.45 + 0.15 * Math.sin(t * 2.4 + ci)) * dim);
      ctx.restore();
    }

    /* crown: brass finial, spire, silver crescent */
    var finG = ctx.createLinearGradient(-5, -112, 5, -110);
    finG.addColorStop(0, rgba(C.brassHi, 1));
    finG.addColorStop(0.5, rgba(C.brass, 1));
    finG.addColorStop(1, rgba(C.bronze, 1));
    ctx.fillStyle = finG;
    ctx.beginPath();
    ctx.moveTo(0, -124);
    ctx.lineTo(4, -112.5);
    ctx.quadraticCurveTo(0, -109.5, -4, -112.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba(C.brass, 1);
    ctx.beginPath(); ctx.ellipse(0, -112.4, 5.6, 2.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rgba(C.brassHi, 0.9 * dim);
    ctx.beginPath(); ctx.arc(-1.2, -117, 1.2, 0, TAU); ctx.fill();
    /* crescent crown */
    ctx.save();
    ctx.translate(0, -127.5);
    ctx.rotate(Math.sin(t * 0.9 + mem.phase) * 0.08 * mo);
    addGlow(ctx, 1, 0, 26, 26, C.silver, (0.5 + 0.22 * flash) * dim);
    var crG = ctx.createLinearGradient(-8, -10, 9, 10);
    crG.addColorStop(0, rgba([255, 253, 244], 1));
    crG.addColorStop(0.5, rgba([220, 232, 255], 1));
    crG.addColorStop(1, rgba([150, 174, 228], 1));
    ctx.fillStyle = crG;
    ctx.beginPath();
    ctx.arc(0, 0, 8.4, 0.52, TAU - 0.52, false);
    ctx.arc(4, 0, 6.9, TAU - 0.9, 0.9, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba([255, 252, 238], 0.8 * dim);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, 7.4, 0.7, TAU - 0.7, false); ctx.stroke();
    star4(ctx, 2.6, -1.2, 4 + 1.2 * Math.sin(t * 2.7), t * 0.22, 0.9 * dim, [255, 255, 250]);
    ctx.restore();

    /* --- hanging bell, swinging --- */
    ctx.save();
    ctx.translate(0, -116);
    ctx.rotate(swing);
    /* chain links */
    ctx.strokeStyle = rgba([206, 218, 246], 0.9 * dim);
    ctx.lineWidth = 1.4;
    for (var lk = 0; lk < 2; lk++) {
      ctx.beginPath();
      if (lk === 0) ctx.ellipse(0, 1.6, 1.5, 2.1, 0, 0, TAU);
      else ctx.ellipse(0, 4.6, 2.1, 1.5, 0, 0, TAU);
      ctx.stroke();
    }
    /* crown loop */
    ctx.fillStyle = rgba(C.brass, 1);
    ctx.beginPath(); ctx.ellipse(0, 5.2, 4.4, 2, 0, 0, TAU); ctx.fill();
    /* bell body */
    var bodyG = ctx.createLinearGradient(-17, 0, 17, 0);
    bodyG.addColorStop(0, rgba([244, 248, 255], 1));
    bodyG.addColorStop(0.22, rgba([196, 210, 242], 1));
    bodyG.addColorStop(0.58, rgba([130, 150, 198], 1));
    bodyG.addColorStop(0.84, rgba([86, 104, 156], 1));
    bodyG.addColorStop(1, rgba([58, 74, 122], 1));
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.moveTo(-5, 5.4);
    ctx.bezierCurveTo(-6.4, 12, -11.2, 15.4, -14.8, 23.4);
    ctx.quadraticCurveTo(-16.4, 27, -17.2, 29.2);
    ctx.lineTo(17.2, 29.2);
    ctx.quadraticCurveTo(16.4, 27, 14.8, 23.4);
    ctx.bezierCurveTo(11.2, 15.4, 6.4, 12, 5, 5.4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba([26, 34, 62], 0.82);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    /* left highlight band */
    ctx.save();
    ctx.strokeStyle = rgba([255, 255, 255], 0.72 * dim);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8.4, 10.4);
    ctx.bezierCurveTo(-9.4, 15.4, -12, 19, -13.6, 24.6);
    ctx.stroke();
    ctx.strokeStyle = rgba([255, 255, 255], 0.35 * dim);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-5.6, 9); ctx.bezierCurveTo(-6.6, 12.4, -7.6, 14.2, -8.2, 16);
    ctx.stroke();
    ctx.restore();
    /* gold waist band with rune ticks */
    var bandG = ctx.createLinearGradient(-13, 0, 13, 0);
    bandG.addColorStop(0, rgba(C.brassHi, 1));
    bandG.addColorStop(0.4, rgba(C.brass, 1));
    bandG.addColorStop(1, rgba(C.bronze, 1));
    ctx.fillStyle = bandG;
    ctx.beginPath();
    ctx.moveTo(-11.3, 17.8);
    ctx.quadraticCurveTo(0, 21.6, 11.3, 17.8);
    ctx.lineTo(12.3, 20.9);
    ctx.quadraticCurveTo(0, 24.8, -12.3, 20.9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba([64, 38, 22], 0.78);
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    for (var rt = -2; rt <= 2; rt++) {
      ctx.beginPath();
      ctx.moveTo(rt * 3.4, 20.1 + (0.9 - Math.abs(rt) * 0.22));
      ctx.lineTo(rt * 3.4, 23.1 + (0.9 - Math.abs(rt) * 0.22));
      ctx.stroke();
    }
    /* crescent emblem above the band */
    ctx.fillStyle = rgba([255, 246, 220], 0.95 * dim);
    ctx.beginPath();
    ctx.arc(0, 13.4, 4, 0.55, TAU - 0.55);
    ctx.arc(1.8, 13.4, 3.3, TAU - 0.9, 0.9, true);
    ctx.closePath();
    ctx.fill();
    addGlow(ctx, 0.6, 13.4, 11, 11, C.cream, 0.55 * dim);
    /* mouth opening and lip */
    ctx.fillStyle = rgba([26, 32, 60], 0.95);
    ctx.beginPath(); ctx.ellipse(0, 29.2, 16.6, 3.9, 0, 0, TAU); ctx.fill();
    var lipG = ctx.createLinearGradient(-17, 0, 17, 0);
    lipG.addColorStop(0, rgba([236, 242, 255], 1));
    lipG.addColorStop(0.5, rgba([160, 178, 220], 0.96));
    lipG.addColorStop(1, rgba([84, 100, 150], 0.95));
    ctx.strokeStyle = lipG;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(0, 29.2, 16.6, 3.9, 0, 0, PI); ctx.stroke();
    ctx.strokeStyle = rgba([34, 42, 72], 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 29.2, 16.6, 3.9, 0, 0, TAU); ctx.stroke();
    /* clapper, counter-swinging */
    ctx.save();
    ctx.translate(0, 26);
    ctx.rotate(-swing * 0.7);
    ctx.strokeStyle = rgba(C.bronze, 0.95);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(0, 5.2); ctx.stroke();
    addGlow(ctx, 0, 6.4, 12, 12, C.gold, (0.6 + 0.2 * kick) * dim);
    var clG = ctx.createRadialGradient(-1.2, 5.2, 0.4, 0, 6.4, 4);
    clG.addColorStop(0, rgba([255, 244, 200], 1));
    clG.addColorStop(0.6, rgba(C.gold, 1));
    clG.addColorStop(1, rgba(C.bronze, 1));
    ctx.fillStyle = clG;
    ctx.beginPath(); ctx.arc(0, 6.4, 3.6, 0, TAU); ctx.fill();
    ctx.restore();
    /* flash glint on the bell shoulder */
    if (flash > 0.04) {
      addGlow(ctx, 0, 16, 44 * (0.6 + 0.5 * flash), 40 * (0.6 + 0.5 * flash), C.ice, 0.7 * flash * dim);
      star4(ctx, -4, 11, 16 * flash, t * 1.1, 0.9 * flash * dim, [255, 255, 250]);
    }
    ctx.restore(); /* bell swing */

    /* ripples & chime beads in tower space */
    bellHaloAndRings(ctx, t, level, flash, dim, mo);
    if (level >= 2) {
      /* five chime beads orbiting the bell mouth */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var cb = 0; cb < 5; cb++) {
        var ca = t * 1.15 * mo + cb * TAU / 5;
        var bx = Math.cos(ca) * 24, by = -86 + Math.sin(ca) * 8.5 + Math.sin(t * 2.6 + cb) * 1.6;
        var ba = 0.55 + 0.35 * Math.sin(t * 3 + cb * 1.3);
        addGlow(ctx, bx, by, 9, 9, C.gold, ba * dim);
        ctx.globalAlpha = clamp(ba * dim, 0, 1);
        ctx.fillStyle = rgba([255, 248, 220], 1);
        ctx.beginPath(); ctx.arc(bx, by, 1.6, 0, TAU); ctx.fill();
      }
      /* soft orbiting motes around the crown */
      for (var om = 0; om < 4; om++) {
        var oa = -t * 0.9 * mo + om * TAU / 4 + 0.4;
        var ox = Math.cos(oa) * 34, oy = -101 + Math.sin(oa) * 9;
        var oal = 0.5 + 0.3 * Math.sin(t * 2.2 + om * 1.7);
        addGlow(ctx, ox, oy, 8, 8, C.ice, oal * dim);
        ctx.globalAlpha = clamp(oal * dim, 0, 1);
        ctx.fillStyle = rgba([240, 250, 255], 1);
        ctx.beginPath(); ctx.arc(ox, oy, 1.3, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  HL.tower = function (ctx, s, socket) {
    if (!ctx) return;
    s = s || {};
    var sk = socket;
    if (!sk || typeof sk !== 'object') return;
    if (sk.kind !== 'bow' && sk.kind !== 'bell') return;
    if (!isFinite(sk.x) || !isFinite(sk.y)) return;
    if (!(sk.level > 0)) return;
    var t = getT(s), n = getNight(s);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    /* smoothness only when time is advancing sanely */
    var tgt = (s && typeof s.time === 'number' && isFinite(s.time)) ? 1 : 0;
    /* aim memory still turns immediately at first sight */
    if (sk.kind === 'bow') drawSunBow(ctx, s, sk, t, tgt);
    else drawSlowBell(ctx, s, sk, t, tgt);
    void n;
    ctx.restore();
  };
  /* =====================================================================
     HL.effects — shots, transient impacts, foreground flora, victory wash
     ===================================================================== */
  var GRASS = [], FERNS = [], EMBERS_FG = [], FLIES = [], PETALS = [], MOTES_FG = [];
  (function () {
    var i;
    for (i = 0; i < 26; i++) {
      var left = i < 13;
      var dir = left ? 1 : -1;
      var r1 = hash(i * 3.71 + 1.3), r2 = hash(i * 5.33 + 2.9), r3 = hash(i * 7.19 + 4.1);
      var r4 = hash(i * 9.07 + 5.7), r5 = hash(i * 11.3 + 6.9);
      GRASS.push({
        x: left ? 4 + r1 * 120 : 1276 - r1 * 120,
        y: 675 + r2 * 11,
        h: 26 + r3 * 24 + (r4 > 0.7 ? 11 : 0),
        lean: dir * (r4 - 0.28) * 24,
        w: 4.4 + r5 * 3.4,
        ph: r1 * 6.283 + i * 0.71,
        warm: r5
      });
    }
    for (i = 0; i < 4; i++) {
      var lf = i % 2 === 0;
      FERNS.push({
        x: lf ? 34 + (i >> 1) * 34 : 1246 - (i >> 1) * 34,
        y: 680 + (i >> 1) * 2,
        h: 46 + hash(i * 4.7 + 2.2) * 16,
        lean: lf ? 26 + hash(i * 6.1 + 1.4) * 16 : -(26 + hash(i * 6.1 + 1.4) * 16),
        ph: hash(i * 8.3 + 3.1) * 6.283,
        n: 6
      });
    }
    for (i = 0; i < 7; i++) {
      EMBERS_FG.push({
        off: hash(i * 2.31 + 0.7), sp: 0.085 + hash(i * 4.17 + 1.9) * 0.06,
        rise: 120 + hash(i * 6.43 + 3.3) * 84, sway: 14 + hash(i * 8.27 + 4.1) * 24,
        ph: hash(i * 10.13 + 5.2) * 6.283, sz: 0.7 + hash(i * 12.7 + 6.1) * 0.7,
        drift: (hash(i * 14.3 + 7.4) - 0.35) * 44
      });
    }
    for (i = 0; i < 20; i++) {
      FLIES.push({
        x: 96 + hash(i * 3.11 + 1.6) * 1088,
        y: 384 + hash(i * 5.47 + 2.8) * 250,
        amp: 22 + hash(i * 7.73 + 3.9) * 40,
        sp: 0.32 + hash(i * 9.19 + 4.4) * 0.5,
        ph: hash(i * 11.3 + 5.1) * 6.283,
        sz: 0.7 + hash(i * 13.7 + 6.2) * 0.75
      });
    }
    for (i = 0; i < 16; i++) {
      PETALS.push({
        off: hash(i * 2.73 + 0.9), x: 0.06 + hash(i * 4.61 + 1.7) * 0.88,
        sp: 0.55 + hash(i * 6.29 + 2.6) * 0.75, amp: 18 + hash(i * 8.17 + 3.8) * 46,
        ph: hash(i * 10.7 + 4.9) * 6.283, sz: 5.2 + hash(i * 12.3 + 5.6) * 4.2,
        rot: hash(i * 14.1 + 6.7) * 6.283, kind: hash(i * 16.3 + 7.3) > 0.48 ? 1 : 0,
        drift: (hash(i * 18.7 + 8.1) - 0.3) * 90
      });
    }
    for (i = 0; i < 8; i++) {
      MOTES_FG.push({
        off: hash(i * 3.37 + 0.5), x: 0.1 + hash(i * 5.71 + 1.1) * 0.8,
        sp: 0.045 + hash(i * 7.51 + 2.3) * 0.04, amp: 14 + hash(i * 9.33 + 3.7) * 30,
        ph: hash(i * 11.71 + 4.3) * 6.283, sz: 0.8 + hash(i * 13.9 + 5.9) * 0.8
      });
    }
  })();

  function petal(ctx, x, y, size, rot, colA, colB, a) {
    if (!(a > 0.004)) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = clamp(a, 0, 1);
    var g = ctx.createLinearGradient(-size, 0, size, 0);
    g.addColorStop(0, rgba(colA, 1));
    g.addColorStop(1, rgba(colB, 1));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.bezierCurveTo(-size * 0.4, -size * 0.62, size * 0.55, -size * 0.5, size, 0);
    ctx.bezierCurveTo(size * 0.55, size * 0.5, -size * 0.4, size * 0.62, -size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba([255, 250, 240], 0.34);
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-size * 0.7, 0); ctx.quadraticCurveTo(0, -size * 0.1, size * 0.62, 0); ctx.stroke();
    ctx.restore();
  }

  /* ---------------- shots: bow bolts and slow-bell orbs ---------------- */
  function drawBowShot(ctx, x, y, tx, ty, t, idx, dim, mo, warmOnly) {
    var dx = tx - x, dy = ty - y;
    var dl = Math.sqrt(dx * dx + dy * dy);
    var ux = dl > 0.001 ? dx / dl : 1, uy = dl > 0.001 ? dy / dl : 0;
    var len = warmOnly ? 34 : 46;
    var tailX = x - ux * len, tailY = y - uy * len;

    /* tapered additive trail */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var g = ctx.createLinearGradient(tailX, tailY, x, y);
    g.addColorStop(0, rgba(C.ember, 0));
    g.addColorStop(0.45, rgba(C.amber, 0.42 * dim));
    g.addColorStop(0.82, rgba(C.gold, 0.78 * dim));
    g.addColorStop(1, rgba(C.cream, 0.96 * dim));
    ctx.strokeStyle = g;
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(x, y); ctx.stroke();
    var g2 = ctx.createLinearGradient(tailX, tailY, x, y);
    g2.addColorStop(0, rgba(C.amber, 0));
    g2.addColorStop(0.5, rgba(C.warm, 0.7 * dim));
    g2.addColorStop(1, rgba([255, 250, 232], 1));
    ctx.strokeStyle = g2;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(tailX + ux * 6, tailY + uy * 6);
    ctx.lineTo(x - ux * 2, y - uy * 2);
    ctx.stroke();
    /* tail motes drifting off the fletching */
    var px = -uy, py = ux;
    for (var k = 1; k <= 4; k++) {
      var u = k / 5;
      var wob = Math.sin(t * 11 + k * 2.1 + idx * 1.7) * 2.4 * (0.4 + 0.6 * mo) * (1 - u * 0.4);
      var mx = x - ux * len * u + px * wob;
      var my = y - uy * len * u + py * wob;
      var ma = (1 - u) * 0.42 * dim;
      addGlow(ctx, mx, my, 9 * (1 - u * 0.5), 9 * (1 - u * 0.5), k % 2 ? C.amber : C.gold, ma);
      ctx.globalAlpha = clamp(ma * 1.6, 0, 1);
      ctx.fillStyle = rgba([255, 244, 214], 1);
      ctx.beginPath(); ctx.arc(mx, my, 1.1, 0, TAU); ctx.fill();
    }
    ctx.restore();

    /* fletching near the tail */
    var fx0 = x - ux * (len - 14), fy0 = y - uy * (len - 14);
    var fl = Math.sin(t * 16 + idx) * 0.9 * mo;
    ctx.save();
    ctx.translate(fx0, fy0);
    ctx.rotate(Math.atan2(uy, ux));
    ctx.globalAlpha = clamp(0.86 * dim, 0, 1);
    ctx.fillStyle = rgba(mixc(C.rose, C.gold, 0.35), 1);
    ctx.beginPath();
    ctx.moveTo(-6, -0.8); ctx.quadraticCurveTo(-2, -7 - fl, 6.5, -5.4 - fl * 0.5); ctx.lineTo(3.5, -0.8);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, 0.8); ctx.quadraticCurveTo(-2, 7 + fl, 6.5, 5.4 + fl * 0.5); ctx.lineTo(3.5, 0.8);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    /* head bloom */
    var pulse = 0.9 + 0.1 * Math.sin(t * 12 + idx);
    addGlow(ctx, x, y, 28 * pulse, 24 * pulse, C.amber, 0.82 * dim);
    addGlow(ctx, x, y, 15 * pulse, 14 * pulse, C.cream, 0.9 * dim);
    star4(ctx, x, y, (9 + 2.5 * Math.sin(t * 13 + idx * 2.1)) * (0.6 + 0.4 * mo), t * 2.2 + idx, 0.9 * dim, [255, 248, 222]);

    /* elongated diamond head aligned to travel */
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(uy, ux));
    ctx.globalAlpha = clamp(0.96 * dim, 0, 1);
    var hg = ctx.createLinearGradient(-8, 0, 10, 0);
    hg.addColorStop(0, rgba(C.gold, 1));
    hg.addColorStop(0.55, rgba([255, 236, 184], 1));
    hg.addColorStop(1, rgba([255, 252, 240], 1));
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(9.5, 0);
    ctx.quadraticCurveTo(4.5, -3.8, -8, -4.2);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 4.2);
    ctx.quadraticCurveTo(4.5, 3.8, 9.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = rgba([255, 252, 238], 0.95);
    ctx.beginPath();
    ctx.moveTo(6.8, 0); ctx.lineTo(0.8, -1.6); ctx.lineTo(-1.4, 0); ctx.lineTo(0.8, 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBellShot(ctx, x, y, tx, ty, t, idx, dim, mo, cool) {
    var dx = tx - x, dy = ty - y;
    var dl = Math.sqrt(dx * dx + dy * dy);
    var ux = dl > 0.001 ? dx / dl : 1, uy = dl > 0.001 ? dy / dl : 0;
    var px = -uy, py = ux;
    var col = cool ? mixc(C.silver, C.moon, 0.45) : mixc(C.gold, C.cream, 0.4);
    var len = 40;
    var tailX = x - ux * len, tailY = y - uy * len;

    /* cool tapered trail */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var g = ctx.createLinearGradient(tailX, tailY, x, y);
    g.addColorStop(0, rgba(cool ? C.mist : C.amber, 0));
    g.addColorStop(0.5, rgba(col, 0.42 * dim));
    g.addColorStop(1, rgba([246, 250, 255], 0.85 * dim));
    ctx.strokeStyle = g;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(tailX, tailY); ctx.lineTo(x, y); ctx.stroke();
    ctx.restore();

    /* fading mini-rings left behind */
    for (var r = 0; r < 3; r++) {
      var u = 0.26 + r * 0.24;
      var wob = Math.sin(t * 5 + r * 1.9 + idx * 2.3) * 3.2 * (0.4 + 0.6 * mo);
      var rx = x - ux * len * u + px * wob, ry = y - uy * len * u + py * wob;
      var rr = 8.6 - r * 1.9 + Math.sin(t * 7 + r + idx) * 0.7;
      var a = (1 - r * 0.26) * 0.5 * dim;
      ellipseRing(ctx, rx, ry, rr, rr * 0.86, col, a, 1.6);
      ellipseRing(ctx, rx, ry, rr * 0.62, rr * 0.55, mixc(col, C.cream, 0.5), a * 0.7, 1);
    }

    /* orb bloom */
    var pulse = 0.92 + 0.08 * Math.sin(t * 6.4 + idx * 1.3);
    addGlow(ctx, x, y, 31 * pulse, 31 * pulse, cool ? C.ice : C.gold, 0.58 * dim);
    addGlow(ctx, x, y, 17 * pulse, 17 * pulse, [236, 246, 255], 0.92 * dim);
    /* orb body */
    ctx.save();
    ctx.globalAlpha = clamp(dim, 0, 1);
    var og = ctx.createRadialGradient(x - 2.4, y - 2.4, 0.6, x, y, 8.2);
    og.addColorStop(0, rgba([255, 255, 255], 1));
    og.addColorStop(0.38, rgba(cool ? [214, 234, 255] : [255, 236, 190], 1));
    og.addColorStop(0.78, rgba(cool ? [150, 184, 240] : [255, 176, 96], 0.96));
    og.addColorStop(1, rgba(cool ? [92, 122, 190] : [210, 110, 58], 0.7));
    ctx.fillStyle = og;
    ctx.beginPath(); ctx.arc(x, y, 8.2, 0, TAU); ctx.fill();
    /* ring + crescent mark */
    ctx.strokeStyle = rgba([246, 250, 255], 0.9 * dim);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(x, y, 10.4, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(cool ? C.silver : C.cream, 0.55 * dim);
    ctx.lineWidth = 1;
    ctx.setLineDash([2.6, 3.2]);
    ctx.lineDashOffset = -t * 9 * mo;
    ctx.beginPath(); ctx.arc(x, y, 13.4, 0, TAU); ctx.stroke();
    ctx.restore();
    /* crescent inside the orb */
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(uy, ux) * 0.5 + t * 0.7 * mo + idx);
    ctx.fillStyle = rgba([255, 253, 244], 0.94 * dim);
    ctx.beginPath();
    ctx.arc(0, 0, 4.1, 0.5, TAU - 0.5);
    ctx.arc(1.8, 0, 3.3, TAU - 0.9, 0.9, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    /* gold point */
    star4(ctx, x, y, 5 + 1.2 * Math.sin(t * 8 + idx), t * 1.4 + idx, 0.9 * dim, [255, 238, 190]);
    ctx.fillStyle = rgba([255, 232, 170], 0.9 * dim);
    ctx.beginPath(); ctx.arc(x, y, 1.3, 0, TAU); ctx.fill();
  }

  function drawShots(ctx, s, t, dim, mo) {
    var shots = list(s && s.shots);
    for (var i = 0; i < shots.length; i++) {
      var sh = shots[i];
      if (!sh || !isFinite(sh.x) || !isFinite(sh.y)) continue;
      var tx = isFinite(sh.tx) ? sh.tx : sh.x + 1;
      var ty = isFinite(sh.ty) ? sh.ty : sh.y;
      if (sh.kind === 'bell') drawBellShot(ctx, sh.x, sh.y, tx, ty, t, i, dim, mo, true);
      else if (sh.kind === 'bow') drawBowShot(ctx, sh.x, sh.y, tx, ty, t, i, dim, mo, false);
      else {
        drawBowShot(ctx, sh.x, sh.y, tx, ty, t, i, dim, mo, true);
        addGlow(ctx, sh.x, sh.y, 18, 18, mixc(C.gold, C.silver, 0.35), 0.4 * dim);
      }
    }
  }

  /* ---------------- transient fx ---------------- */
  function fxProgress(f, dur, t) {
    var life = f.life;
    if (typeof life !== 'number' || !isFinite(life)) return fract(t * 1.1 + (isFinite(f.x) ? f.x * 0.013 : 0));
    if (life > 1.0001) return clamp(1 - life / dur, 0, 1);
    if (life >= 0) return clamp(1 - life, 0, 1);
    return fract(t * 1.1);
  }
  function nearestSocketKind(s, x, y) {
    var socks = getSockets(s);
    var best = null, bd = 150 * 150;
    for (var i = 0; i < socks.length; i++) {
      var sk = socks[i];
      var dx = sk.x - x, dy = sk.y - y;
      var d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = sk.kind; }
    }
    if (best === 'bell') return 'bell';
    if (best === 'bow') return 'bow';
    return getScene(s) === 'hollow' ? 'bell' : 'bow';
  }

  function fxSpark(ctx, x, y, u, t, dim, mo) {
    var k = 1 - u;
    var y0 = y - 30 * easeOut(u);
    addGlow(ctx, x, y0, 34 * (0.6 + 0.4 * k), 32 * (0.6 + 0.4 * k), C.gold, 0.56 * k * dim);
    addGlow(ctx, x, y0, 18, 18, C.cream, 0.6 * k * dim);
    star4(ctx, x, y0, (10 + 14 * Math.sin(clamp(u, 0, 1) * PI)) * (0.6 + 0.4 * mo), t * 2 + u * 3, k * dim, [255, 248, 220]);
    ellipseRing(ctx, x, y - 2, 8 + easeOut(u) * 24, (8 + easeOut(u) * 24) * 0.4, mixc(C.gold, C.cream, 0.4), k * 0.72 * dim, 2);
    ellipseRing(ctx, x, y - 2, 5 + easeOut(u) * 14, (5 + easeOut(u) * 14) * 0.4, C.amber, k * 0.45 * dim, 1.2);
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * TAU + 0.35 + u * 0.9 * (i % 2 ? 1 : -1);
      var r = 8 + easeOut(u) * (24 + (i % 3) * 5);
      var mx = x + Math.cos(a) * r;
      var my = y - 12 - u * (26 + (i % 3) * 9) + Math.sin(a) * r * 0.4;
      var ma = k * (0.55 + 0.35 * Math.sin(t * 9 + i * 1.7)) * dim;
      addGlow(ctx, mx, my, 7, 7, i % 2 ? C.gold : C.cream, ma);
      if (ma > 0.03) {
        ctx.save();
        ctx.globalAlpha = clamp(ma * 1.5, 0, 1);
        ctx.fillStyle = rgba([255, 250, 230], 1);
        ctx.beginPath(); ctx.arc(mx, my, 1.2, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    diamond(ctx, x, y0, 2.2 * k, 3.4 * k, [255, 252, 238], 0.9 * k * dim);
  }

  function fxHurt(ctx, x, y, u, t, dim, mo) {
    var k = 1 - u;
    var cy = y - 44;
    addGlow(ctx, x, cy, 46 * (0.7 + 0.45 * u), 42 * (0.7 + 0.45 * u), C.danger, 0.72 * k * dim);
    addGlow(ctx, x, cy + 3, 26 * (0.7 + 0.3 * u), 24, C.emberRed, 0.82 * k * dim);
    addGlow(ctx, x, cy, 12, 12, [255, 226, 190], 0.7 * k * k * dim);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < 7; i++) {
      var a = (i / 7) * TAU + 0.42 + (hash(i * 3.3 + 1.2) - 0.5) * 0.5;
      var r0 = 9 + easeOut(u) * (22 + i * 1.6);
      var r1 = r0 + (15 + hash(i * 5.1 + 2.4) * 9) * (1 - u * 0.55);
      var mx = Math.cos(a), my = Math.sin(a) * 0.9;
      ctx.strokeStyle = rgba(i % 2 ? C.danger : C.emberRed, 0.85 * k * dim);
      ctx.lineWidth = 3 * (1 - u * 0.55);
      ctx.beginPath();
      ctx.moveTo(x + mx * r0, cy + my * r0);
      ctx.lineTo(x + mx * r1, cy + my * r1);
      ctx.stroke();
      ctx.strokeStyle = rgba([255, 232, 200], 0.7 * k * k * dim);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x + mx * r0, cy + my * r0);
      ctx.lineTo(x + mx * (r0 + (r1 - r0) * 0.6), cy + my * (r0 + (r1 - r0) * 0.6));
      ctx.stroke();
    }
    ctx.restore();
    star4(ctx, x, cy, 17 * (0.5 + 0.5 * Math.sin(clamp(u, 0, 1) * PI)), t * 3 + 0.4, 0.85 * k * dim, [255, 238, 214]);
    ellipseRing(ctx, x, y - 1, 12 + easeOut(u) * 32, (12 + easeOut(u) * 32) * 0.4, C.danger, 0.56 * k * dim, 1.8);
    ellipseRing(ctx, x, y - 1, 8 + easeOut(u) * 20, (8 + easeOut(u) * 20) * 0.4, [255, 210, 170], 0.36 * k * dim, 1.1);
  }

  function fxKill(ctx, x, y, u, t, dim, mo) {
    var k = 1 - u;
    var cy = y - 36;
    /* core flash */
    addGlow(ctx, x, cy, 58 * (0.6 + u * 0.8), 54 * (0.6 + u * 0.8), C.gold, Math.pow(k, 1.5) * 0.8 * dim);
    addGlow(ctx, x, cy, 30 * (0.7 + u * 0.6), 28, C.cream, Math.pow(k, 1.3) * 0.9 * dim);
    star4(ctx, x, cy, 30 * Math.pow(k, 1.2) * (0.6 + 0.4 * mo), t * 1.8 + 0.3, k * dim, [255, 250, 230]);
    /* expanding rings on the ground */
    var rx = 10 + easeOut(u) * 66;
    addGlow(ctx, x, y, rx * 1.05, rx * 0.5, C.gold, k * 0.35 * dim);
    ellipseRing(ctx, x, y, rx, rx * 0.42, mixc(C.cream, C.silver, 0.4), Math.pow(k, 1.15) * 0.82 * dim, 2.6);
    ellipseRing(ctx, x, y, rx * 0.68, rx * 0.68 * 0.42, C.gold, Math.pow(k, 1.3) * 0.6 * dim, 1.5);
    ellipseRing(ctx, x, y, 8 + easeOut(u) * 38, (8 + easeOut(u) * 38) * 0.42, C.amber, Math.pow(k, 1.4) * 0.5 * dim, 1.2, [4, 4]);

    /* ink & violet petals flung outward */
    for (var i = 0; i < 9; i++) {
      var a = (i / 9) * TAU + hash(i * 3.1 + 0.6) * 0.7;
      var sp = 34 + hash(i * 7.3 + 2.2) * 30;
      var r = 6 + easeOut(u) * sp;
      var px = x + Math.cos(a) * r;
      var py = y - 30 + Math.sin(a) * r * 0.56 - u * 12 + u * u * 10;
      var rot = a + u * 2.2 * (i % 2 ? 1 : -1);
      var sz = (4.6 + hash(i * 5.9 + 4.1) * 3.2) * (1 - u * 0.5);
      var pa = Math.pow(k, 0.9) * 0.82 * dim;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.globalAlpha = clamp(pa, 0, 1);
      ctx.fillStyle = rgba(mixc(C.violet, C.ink, 0.45 + hash(i * 2.3) * 0.35), 1);
      ctx.beginPath();
      ctx.ellipse(0, 0, sz * 1.45, sz * 0.68, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(mixc(C.rose, C.violet, 0.5), 0.45);
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(-sz * 1.1, 0); ctx.lineTo(sz * 1.1, 0); ctx.stroke();
      ctx.restore();
    }
    /* embers */
    for (var e = 0; e < 10; e++) {
      var ea = (e / 10) * TAU + hash(e * 5.3 + 1.3) * 0.9;
      var esp = 28 + hash(e * 11.7 + 2.6) * 44;
      var ex = x + Math.cos(ea) * easeOut(u) * esp;
      var ey = y - 28 + Math.sin(ea) * easeOut(u) * esp * 0.55 - u * 24 - u * u * 16;
      var ea2 = Math.pow(k, 1.15) * 0.85 * dim;
      var col = mixc(C.gold, C.amber, hash(e * 4.1 + 3.7));
      addGlow(ctx, ex, ey, 7 * k + 2, 7 * k + 2, col, ea2);
      if (ea2 > 0.03) {
        ctx.save();
        ctx.globalAlpha = clamp(ea2 * 1.4, 0, 1);
        ctx.fillStyle = rgba([255, 246, 220], 1);
        ctx.beginPath(); ctx.arc(ex, ey, 1.4 * (0.5 + 0.5 * k), 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }

  function fxBuild(ctx, x, y, u, t, s, dim, mo) {
    var kind = nearestSocketKind(s, x, y);
    var col = kind === 'bell' ? mixc(C.silver, C.ice, 0.35) : mixc(C.gold, C.warm, 0.35);
    var colHi = mixc(col, [255, 252, 240], 0.65);
    var k = 1 - u;
    var inten = Math.pow(k, 0.8);

    /* base glow + dust */
    addGlow(ctx, x, y - 8, 78 * (0.7 + 0.3 * k), 34 * (0.7 + 0.3 * k), col, 0.5 * inten * dim);
    for (var d = 0; d < 5; d++) {
      var ds = (hash(d * 3.7 + 1.1) - 0.5) * 2;
      var dx = x + ds * (10 + u * 42);
      var dy = y - 1 - hash(d * 5.1 + 2.3) * 5 - u * 6;
      softPuff(ctx, dx, dy, 15 + u * 16, 6 + u * 6, [158, 146, 150], 0.3 * k * dim);
    }

    /* column of light */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var topY = y - 178;
    var wB = 15 * (0.75 + 0.35 * k), wT = 8 * (0.6 + 0.3 * k);
    var cg = ctx.createLinearGradient(0, y, 0, topY);
    cg.addColorStop(0, rgba(col, 0.62 * inten * dim));
    cg.addColorStop(0.3, rgba(col, 0.34 * inten * dim));
    cg.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(x - wB, y);
    ctx.quadraticCurveTo(x - wB * 0.82, y - 70, x - wT, topY);
    ctx.lineTo(x + wT, topY);
    ctx.quadraticCurveTo(x + wB * 0.82, y - 70, x + wB, y);
    ctx.closePath();
    ctx.fill();
    var cg2 = ctx.createLinearGradient(0, y, 0, y - 130);
    cg2.addColorStop(0, rgba([255, 253, 244], 0.68 * inten * dim));
    cg2.addColorStop(0.5, rgba(colHi, 0.34 * inten * dim));
    cg2.addColorStop(1, rgba(colHi, 0));
    ctx.fillStyle = cg2;
    ctx.beginPath();
    ctx.moveTo(x - 4.4, y);
    ctx.lineTo(x - 2.4, y - 132);
    ctx.lineTo(x + 2.4, y - 132);
    ctx.lineTo(x + 4.4, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* double ground rings */
    var r1 = 16 + easeOut(u) * 56;
    addGlow(ctx, x, y, r1 * 1.15, r1 * 0.52, col, 0.34 * k * dim);
    ellipseRing(ctx, x, y, r1, r1 * 0.42, mixc(col, [255, 250, 236], 0.4), 0.78 * k * dim, 2.5);
    ellipseRing(ctx, x, y, r1 * 0.72, r1 * 0.72 * 0.42, C.gold, 0.6 * k * dim, 1.5);
    var r2 = 10 + Math.max(0, easeOut(u) - 0.12) * 46;
    ellipseRing(ctx, x, y, r2, r2 * 0.42, colHi, 0.56 * k * dim, 1.6, [5, 4]);

    /* rune diamonds rising in a ring */
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * TAU + t * 0.55 * mo;
      var rr = 12 + 22 * easeOut(u) * (0.75 + 0.3 * hash(i * 3.3 + 0.8));
      var gx = x + Math.cos(a) * rr;
      var gy = y - 26 - easeOut(u) * (58 + hash(i * 5.7 + 1.6) * 52) + Math.sin(a) * rr * 0.3;
      var da = Math.sin(clamp(u * 1.15, 0, 1) * PI) * 0.92 * dim;
      addGlow(ctx, gx, gy, 11, 11, col, da * 0.6);
      diamond(ctx, gx, gy, 2.8, 4.4, mixc(col, [255, 252, 240], 0.55), da);
    }

    /* star flash at the top of the column */
    var sy = y - 74;
    addGlow(ctx, x, sy, 37, 36, col, 0.56 * inten * dim);
    star4(ctx, x, sy, 25 * (0.45 + 0.75 * Math.sin(clamp(u, 0, 1) * PI)) * (0.55 + 0.45 * mo), t * 1.3 + 0.2, Math.pow(k, 1.2) * dim, [255, 252, 238]);

    /* rising motes */
    for (var m = 0; m < 7; m++) {
      var mx = x + Math.sin(m * 2.4 + t * 1.3 * mo) * (9 + u * 26);
      var my = y - 8 - easeOut(u) * (52 + hash(m * 9.3 + 2.1) * 74);
      var ma = Math.pow(k, 1.1) * (0.6 + 0.3 * Math.sin(t * 7 + m * 1.3)) * dim;
      addGlow(ctx, mx, my, 8, 8, m % 2 ? col : colHi, ma);
      if (ma > 0.03) {
        ctx.save();
        ctx.globalAlpha = clamp(ma * 1.3, 0, 1);
        ctx.fillStyle = rgba([255, 252, 240], 1);
        ctx.beginPath(); ctx.arc(mx, my, 1.2, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }

  function fxBell(ctx, x, y, u, t, dim, mo) {
    var k = depthK(y);
    var rxMax = 61 * k;
    var cx = x, cy = y - 4;
    addGlow(ctx, x, y - 30, 54, 46, C.ice, Math.pow(1 - u, 2) * 0.5 * dim);
    addGlow(ctx, x, y - 28, 26, 24, [244, 250, 255], Math.pow(1 - u, 2.4) * 0.6 * dim);
    for (var i = 0; i < 3; i++) {
      var ui = clamp((u - i * 0.16) / 0.72, 0, 1);
      if (ui <= 0.001) continue;
      var rx = 8 + easeOut(ui) * rxMax;
      var ry = rx * 0.42;
      var a = Math.pow(1 - ui, 1.25) * 0.82 * dim;
      if (a < 0.012) continue;
      addGlow(ctx, cx, cy, rx * 1.1, ry * 1.7, C.silver, a * 0.34);
      ellipseRing(ctx, cx, cy, rx, ry, mixc(C.silver, C.moon, 0.5), a, 2.2);
      ellipseRing(ctx, cx, cy, rx * 0.86, ry * 0.86, mixc(C.gold, C.cream, 0.5), a * 0.6, 1.1);
      for (var g = 0; g < 6; g++) {
        var th = (g / 6) * TAU + t * 0.6 * mo * (i === 1 ? -1 : 1);
        var gx = cx + Math.cos(th) * rx;
        var gy = cy + Math.sin(th) * ry;
        diamond(ctx, gx, gy, 2.1, 2.8, [246, 250, 255], clamp(a * 1.5, 0, 1));
      }
    }
    /* brief crown star at the ring center */
    star4(ctx, cx, cy - 22, 18 * Math.pow(1 - u, 1.2) * (0.6 + 0.4 * mo), t * 1.6, 0.85 * dim * Math.pow(1 - u, 1.2), [255, 252, 240]);
  }

  function fxRitual(ctx, x, y, u, t, s, dim, mo, hollow) {
    var env = smooth(0, 0.14, u) * (1 - smooth(0.74, 1, u));
    if (env < 0.008) return;
    var d = env * dim;
    var topY = y - 250;
    var sway = Math.sin(t * 0.9 * mo + 0.6) * 8 * (0.4 + 0.6 * mo);

    /* base glow + halo */
    addGlow(ctx, x, y - 6, 96 * (0.8 + 0.2 * env), 36, C.rose, 0.5 * d);
    addGlow(ctx, x, y - 78, 64, 108, mixc(C.warm, C.rose, 0.45), 0.3 * d);
    addGlow(ctx, x, y - 150, 44, 70, C.cream, 0.2 * d);

    /* tall warm rose-gold pillar */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var pg = ctx.createLinearGradient(0, y, 0, topY);
    pg.addColorStop(0, rgba([255, 222, 176], 0.58 * d));
    pg.addColorStop(0.35, rgba(mixc(C.rose, C.gold, 0.4), 0.3 * d));
    pg.addColorStop(0.75, rgba(C.rose, 0.13 * d));
    pg.addColorStop(1, rgba(C.rose, 0));
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(x - 36, y);
    ctx.bezierCurveTo(x - 30, y - 90, x - 22 + sway, y - 170, x - 16 + sway * 0.6, topY);
    ctx.lineTo(x + 16 + sway * 0.6, topY);
    ctx.bezierCurveTo(x + 22 + sway, y - 170, x + 30, y - 90, x + 36, y);
    ctx.closePath();
    ctx.fill();
    var pg2 = ctx.createLinearGradient(0, y, 0, y - 190);
    pg2.addColorStop(0, rgba([255, 248, 226], 0.6 * d));
    pg2.addColorStop(0.45, rgba(C.cream, 0.26 * d));
    pg2.addColorStop(1, rgba(C.cream, 0));
    ctx.fillStyle = pg2;
    ctx.beginPath();
    ctx.moveTo(x - 11, y);
    ctx.bezierCurveTo(x - 8, y - 60, x - 5 + sway * 0.5, y - 120, x - 3 + sway * 0.5, y - 190);
    ctx.lineTo(x + 3 + sway * 0.5, y - 190);
    ctx.bezierCurveTo(x + 5 + sway * 0.5, y - 120, x + 8, y - 60, x + 11, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* large ring(s) at the base */
    var er = easeOut(clamp(u * 1.25, 0, 1));
    var rx = 16 + er * 88;
    var ry = rx * 0.4;
    addGlow(ctx, x, y, rx * 1.12, ry * 1.7, C.rose, 0.32 * d);
    ellipseRing(ctx, x, y, rx, ry, mixc(C.gold, C.cream, 0.45), 0.82 * d, 2.6);
    ellipseRing(ctx, x, y, rx * 0.86, ry * 0.86, mixc(C.rose, C.warm, 0.4), 0.68 * d, 1.6);
    ellipseRing(ctx, x, y, rx * 0.62, ry * 0.62, [255, 246, 222], 0.52 * d, 1.2, [5, 5]);

    /* fourteen rising petals around the column */
    for (var i = 0; i < 14; i++) {
      var r1 = hash(i * 3.9 + 1.7), r2 = hash(i * 5.3 + 2.9), r3 = hash(i * 7.7 + 4.3);
      var ang = i * 2.399 + t * 0.4 * mo;
      var radius = 18 + r1 * 42 + u * 14;
      var px = x + Math.cos(ang) * radius + sway * 0.4 * u;
      var py = y - 10 - easeOut(u) * (100 + r2 * 130);
      var pr = (t * 1.1 + i) * (i % 2 ? 1 : -1) * (0.3 + 0.7 * mo);
      var pa = env * (0.56 + 0.4 * Math.sin(clamp(u, 0, 1) * PI + i * 1.3)) * 0.95 * dim;
      var sz = 4.2 + r3 * 2.6;
      var cA = i % 3 === 0 ? [255, 228, 170] : [255, 186, 150];
      var cB = i % 3 === 0 ? [255, 178, 130] : [240, 140, 130];
      addGlow(ctx, px, py, sz * 2.4, sz * 2.4, i % 3 === 0 ? C.gold : C.rose, pa * 0.42);
      petal(ctx, px, py, sz, pr, cA, cB, pa);
    }

    /* crown star */
    var starA = env * 0.92 * dim;
    addGlow(ctx, x + sway * 0.5, y - 152, 34, 34, C.cream, starA * 0.6);
    star4(ctx, x + sway * 0.5, y - 152, 21 * (0.6 + 0.4 * Math.sin(u * PI)) * (0.6 + 0.4 * mo), t * 1.1, starA, [255, 250, 232]);
    /* ground sparkle ring of tiny diamonds */
    for (var g = 0; g < 10; g++) {
      var th = (g / 10) * TAU + t * 0.5 * mo;
      diamond(ctx, x + Math.cos(th) * rx, y + Math.sin(th) * ry, 2.2, 3.2, [255, 246, 222], clamp(0.72 * d, 0, 1));
    }
  }

  function fxSlash(ctx, x, y, u, t, dim) {
    var k = 1 - u;
    var cx = x, cy = y - 40;
    addGlow(ctx, cx, cy, 26 * (0.6 + 0.4 * k), 22, C.cream, Math.pow(k, 2) * 0.62 * dim);
    star4(ctx, cx, cy, 15 * k + 2, 0.72 + t * 0.4, Math.pow(k, 1.4) * dim, [255, 248, 224]);
    for (var i = 0; i < 3; i++) {
      var gi = i - 1;
      var gx = cx + gi * 13 + 6 * u;
      var gy = cy - 11 + gi * 7 - u * 6;
      diamond(ctx, gx, gy, 1.7, 5.6 * (0.5 + 0.5 * k), [255, 246, 220], Math.pow(k, 1.4) * 0.85 * dim);
      addGlow(ctx, gx, gy, 9, 9, C.gold, Math.pow(k, 2) * 0.4 * dim);
    }
  }

  function fxDash(ctx, x, y, u, t, dim) {
    var k = 1 - u;
    for (var i = 0; i < 4; i++) {
      var off = (hash(i * 5.3 + 1.1) - 0.5) * 24;
      var sign = i % 2 ? 1 : -1;
      var px = x + off + sign * u * (18 + i * 6);
      var py = y - 2 - hash(i * 3.7 + 2.3) * 4 - u * 4;
      softPuff(ctx, px, py, 15 + u * 22, 6.5 + u * 7, [178, 166, 160], 0.32 * k * dim);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var g = ctx.createLinearGradient(x - 30 - u * 18, y - 54, x + 8, y - 40);
    g.addColorStop(0, rgba(C.cream, 0));
    g.addColorStop(1, rgba(C.cream, 0.36 * k * dim));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x - 28 - u * 18, y - 54);
    ctx.quadraticCurveTo(x - 10, y - 52, x + 8, y - 40);
    ctx.stroke();
    ctx.restore();
  }

  function drawFx(ctx, s, t, dim, mo, n, dw, hollow) {
    var fxs = list(s && s.fx);
    for (var i = 0; i < fxs.length; i++) {
      var f = fxs[i];
      if (!f || typeof f !== 'object') continue;
      if (f.kind === 'warn') continue; /* ground draws the warning runes */
      if (!isFinite(f.x) || !isFinite(f.y)) continue;
      var x = f.x, y = f.y;
      var u;
      switch (f.kind) {
        case 'spark': u = fxProgress(f, 0.7, t); fxSpark(ctx, x, y, u, t, dim, mo); break;
        case 'hurt': u = fxProgress(f, 0.45, t); fxHurt(ctx, x, y, u, t, dim, mo); break;
        case 'kill': u = fxProgress(f, 0.72, t); fxKill(ctx, x, y, u, t, dim, mo); break;
        case 'build': u = fxProgress(f, 1.15, t); fxBuild(ctx, x, y, u, t, s, dim, mo); break;
        case 'bell': u = fxProgress(f, 1.0, t); fxBell(ctx, x, y, u, t, dim, mo); break;
        case 'ritual': u = fxProgress(f, 2.2, t); fxRitual(ctx, x, y, u, t, s, dim, mo, hollow); break;
        case 'slash': u = fxProgress(f, 0.32, t); fxSlash(ctx, x, y, u, t, dim); break;
        case 'dash': u = fxProgress(f, 0.45, t); fxDash(ctx, x, y, u, t, dim); break;
        default:
          u = fxProgress(f, 0.8, t);
          addGlow(ctx, x, y - 24, 34 + u * 24, 32 + u * 18, C.gold, Math.pow(1 - u, 1.2) * 0.5 * dim);
          ellipseRing(ctx, x, y, 10 + easeOut(u) * 26, (10 + easeOut(u) * 26) * 0.4, C.cream, (1 - u) * 0.55 * dim, 1.6);
          star4(ctx, x, y - 24, 12 * (1 - u), t * 1.5, (1 - u) * 0.7 * dim, [255, 248, 224]);
          break;
      }
    }
  }

  /* ---------------- ambient foreground ---------------- */
  function drawFlies(ctx, s, t, dim, mo, n, dw, hollow) {
    var count = hollow ? 10 : 9;
    if (s && s.menu) count = Math.ceil(count * 0.65);
    if (s && s.reduced) count = Math.ceil(count * 0.45);
    var sx = hollow ? 7 : 0;
    var baseCol = hollow ? mixc(C.mint, [214, 255, 232], 0.3) : mixc([255, 214, 130], [255, 196, 108], n);
    var vis = (hollow ? 0.34 + 0.66 * n : 0.22 + 0.78 * n) * dim;
    vis *= 0.8 + 0.2 * dw;
    var ampK = 0.35 + 0.65 * mo;
    for (var i = 0; i < count; i++) {
      var f = FLIES[(i + sx) % FLIES.length];
      var fx = f.x + Math.sin(t * f.sp + f.ph) * f.amp * ampK + Math.sin(t * f.sp * 0.37 + f.ph * 2.1) * 22 * ampK;
      var fy = f.y + Math.cos(t * f.sp * 0.77 + f.ph * 1.7) * f.amp * 0.56 * ampK + Math.sin(t * 0.5 + f.ph) * 9 * ampK;
      var blink = Math.pow(0.5 + 0.5 * Math.sin(t * (1.05 + f.sp * 0.8) + f.ph * 1.3), 1.9);
      var b = (0.22 + 0.78 * blink) * vis;
      if (b < 0.02) continue;
      var sz = f.sz * (0.8 + 0.2 * blink);
      addGlow(ctx, fx, fy, 17 * sz, 17 * sz, baseCol, b * 0.6);
      addGlow(ctx, fx, fy, 7 * sz, 7 * sz, mixc(baseCol, [255, 255, 248], 0.55), b * 0.85);
      ctx.save();
      ctx.globalAlpha = clamp(b * 1.05, 0, 1);
      ctx.fillStyle = rgba(hollow ? [240, 255, 244] : [255, 250, 220], 1);
      ctx.beginPath(); ctx.arc(fx, fy, 1.45 * sz, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawBeaconEmbers(ctx, s, t, dim, mo, hollow) {
    var bc = getBeacon(s);
    var count = 7;
    if (s && s.menu) count = 4;
    if (s && s.reduced) count = 3;
    var col = hollow ? mixc([255, 214, 170], [214, 242, 232], 0.4) : mixc(C.gold, C.amber, 0.45);
    var colHi = mixc(col, [255, 252, 236], 0.55);
    for (var i = 0; i < count; i++) {
      var e = EMBERS_FG[i];
      var u = fract(t * e.sp + e.off);
      var ex = bc.x + Math.sin(u * 5.2 + e.ph) * e.sway * (0.4 + 0.6 * u) * (0.45 + 0.55 * mo) + e.drift * u;
      var ey = bc.y - 74 - u * e.rise;
      var env = smooth(0, 0.14, u) * (1 - smooth(0.68, 1, u)) * dim;
      if (env < 0.02) continue;
      var fl = 0.72 + 0.28 * Math.sin(t * 5.3 + e.ph * 3.1);
      var sz = e.sz * (1 - u * 0.4);
      addGlow(ctx, ex, ey, 11 * sz, 11 * sz, col, env * 0.62 * fl);
      addGlow(ctx, ex, ey, 5 * sz, 5 * sz, colHi, env * 0.7 * fl);
      ctx.save();
      ctx.globalAlpha = clamp(env * 0.92, 0, 1);
      ctx.fillStyle = rgba([255, 248, 228], 1);
      ctx.beginPath(); ctx.arc(ex, ey, 1.5 * sz, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function grassPalette(n, dw, hollow, warm) {
    if (hollow) {
      var base = [8, 18, 34];
      var mid = mixc([28, 60, 72], [22, 48, 64], 0.35);
      var tip = mixc([127, 182, 196], [185, 245, 208], 0.3 + 0.45 * warm);
      tip = mixc(tip, [240, 220, 190], dw * 0.28);
      return { base: base, mid: mid, tip: tip };
    }
    var baseV = mixc([18, 28, 36], [10, 18, 38], n * 0.85);
    var midV = mixc([46, 68, 62], [34, 52, 84], n * 0.85);
    var tipWarm = mixc([255, 170, 96], [255, 214, 150], 0.3 + 0.3 * warm);
    var tipV = mixc(tipWarm, [132, 156, 208], n * 0.88);
    tipV = mixc(tipV, [255, 204, 168], dw * 0.55);
    return { base: baseV, mid: midV, tip: tipV };
  }

  function drawBlade(ctx, b, t, dim, mo, pal) {
    var swayK = 0.32 + 0.68 * mo;
    var sway = (Math.sin(t * (0.85 + b.warm * 0.3) * (0.45 + 0.55 * mo) + b.ph) * (4 + b.h * 0.13) * swayK) +
               Math.sin(t * 1.9 + b.ph * 2.3) * 1.8 * mo;
    var tipX = b.x + b.lean + sway;
    var tipY = b.y - b.h;
    var cx1 = b.x + b.lean * 0.22 + sway * 0.32, cy1 = b.y - b.h * 0.56;
    var hw = b.w * 0.5;
    var g = ctx.createLinearGradient(b.x, b.y, tipX, tipY);
    g.addColorStop(0, rgba(pal.base, 1));
    g.addColorStop(0.5, rgba(pal.mid, 1));
    g.addColorStop(0.86, rgba(pal.tip, 0.96));
    g.addColorStop(1, rgba(mixc(pal.tip, [255, 255, 250], 0.3), 0.94));
    ctx.save();
    ctx.globalAlpha = clamp(dim, 0, 1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(b.x - hw, b.y);
    ctx.quadraticCurveTo(cx1 - b.w * 0.42, cy1, tipX, tipY);
    ctx.quadraticCurveTo(cx1 + b.w * 0.5, cy1, b.x + hw, b.y + 1);
    ctx.closePath();
    ctx.fill();
    /* bright edge stroke */
    ctx.strokeStyle = rgba(mixc(pal.tip, [255, 255, 250], 0.42), 0.5 * dim);
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(b.x - hw * 0.55, b.y - b.h * 0.2);
    ctx.quadraticCurveTo(cx1 - b.w * 0.3, cy1, tipX, tipY + 1);
    ctx.stroke();
    ctx.restore();
  }

  function drawFern(ctx, f, t, dim, mo, pal) {
    var swayK = 0.3 + 0.7 * mo;
    var sway = Math.sin(t * 0.8 + f.ph) * 6 * swayK + Math.sin(t * 1.6 + f.ph * 2) * 2 * mo;
    var x0 = f.x, y0 = f.y;
    var x1 = f.x + f.lean * 0.55 + sway * 0.5, y1 = f.y - f.h * 0.62;
    var x2 = f.x + f.lean + sway, y2 = f.y - f.h;
    /* stem */
    ctx.save();
    ctx.globalAlpha = clamp(dim, 0, 1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(pal.base, 0.96);
    ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2); ctx.stroke();
    ctx.strokeStyle = rgba(pal.mid, 0.96);
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2); ctx.stroke();
    /* leaflets */
    for (var i = 0; i < f.n; i++) {
      var u = 0.16 + (i / (f.n - 1)) * 0.76;
      var p = qPoint(x0, y0, x1, y1, x2, y2, u);
      var p2 = qPoint(x0, y0, x1, y1, x2, y2, Math.min(1, u + 0.04));
      var tx = p2[0] - p[0], ty = p2[1] - p[1];
      var tl = Math.sqrt(tx * tx + ty * ty) || 1;
      tx /= tl; ty /= tl;
      var nx = -ty, ny = tx;
      var ll = (15 - u * 7) * (0.85 + 0.3 * hash(i * 3.1 + 0.7));
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        var ex = p[0] + nx * sgn * ll + tx * 5, ey = p[1] + ny * sgn * ll + ty * 5;
        var leafG = ctx.createLinearGradient(p[0], p[1], ex, ey);
        leafG.addColorStop(0, rgba(pal.mid, 1));
        leafG.addColorStop(0.7, rgba(pal.tip, 0.95));
        leafG.addColorStop(1, rgba(mixc(pal.tip, [255, 255, 250], 0.28), 0.92));
        ctx.fillStyle = leafG;
        ctx.beginPath();
        ctx.moveTo(p[0] + tx * 2, p[1] + ty * 2);
        ctx.quadraticCurveTo(p[0] + nx * sgn * ll * 0.5 - tx * 4, p[1] + ny * sgn * ll * 0.5 - ty * 4, ex, ey);
        ctx.quadraticCurveTo(p[0] + nx * sgn * ll * 0.5 + tx * 5, p[1] + ny * sgn * ll * 0.5 + ty * 5, p[0] - tx * 3, p[1] - ty * 3);
        ctx.closePath();
        ctx.fill();
      }
    }
    /* tip curl */
    ctx.fillStyle = rgba(mixc(pal.tip, [255, 255, 250], 0.3), 0.92);
    ctx.beginPath(); ctx.ellipse(x2, y2, 4, 2.2, Math.atan2(y2 - y1, x2 - x1), 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawForeground(ctx, s, t, dim, mo, n, dw, hollow) {
    /* soft vignette tufts anchoring the corners */
    softPuff(ctx, 62, 690, 130, 40, hollow ? [6, 14, 30] : [14, 20, 32], 0.5 * dim);
    softPuff(ctx, 1218, 690, 130, 40, hollow ? [6, 14, 30] : [14, 20, 32], 0.5 * dim);
    for (var f = 0; f < FERNS.length; f++) {
      var fr = FERNS[f];
      var palF = grassPalette(n, dw, hollow, 0.55 + hash(f * 3.3 + 0.9) * 0.3);
      drawFern(ctx, fr, t, dim, mo, palF);
    }
    for (var i = 0; i < GRASS.length; i++) {
      var b = GRASS[i];
      var pal = grassPalette(n, dw, hollow, b.warm);
      drawBlade(ctx, b, t, dim, mo, pal);
    }
    /* warm/cool corner bloom that ties the flora to the scene light */
    if (!hollow) {
      addGlow(ctx, 30, 688, 150, 54, mixc(C.amber, C.silver, n * 0.6), (0.13 + 0.05 * dw) * dim);
      addGlow(ctx, 1252, 692, 150, 54, mixc(C.amber, C.silver, n * 0.6), (0.12 + 0.05 * dw) * dim);
    } else {
      addGlow(ctx, 34, 688, 150, 54, mixc(C.teal, C.mint, 0.35), (0.12 + 0.06 * n) * dim);
      addGlow(ctx, 1250, 690, 150, 54, mixc(C.teal, C.mint, 0.35), (0.12 + 0.06 * n) * dim);
    }
  }

  /* ---------------- victory / dawn response ---------------- */
  function drawVictory(ctx, s, t, dim, mo, n, dw, hollow) {
    var state = getPhase(s) === 'victory';
    var full = Math.max(dw, state ? 0.58 : 0);
    if (state && dw > 0) full = Math.max(dw, 0.58 + 0.12 * Math.sin(t * 0.5));
    if (full < 0.02) return;
    var a = full * dim;
    var bc = getBeacon(s);

    /* warm rose-gold wash from the top of the frame */
    ctx.save();
    var washK = hollow ? 0.6 : 1;
    var wg = ctx.createLinearGradient(0, 0, 0, 470);
    wg.addColorStop(0, rgba([255, 176, 136], 0.26 * a * washK));
    wg.addColorStop(0.42, rgba([255, 208, 160], 0.1 * a * washK));
    wg.addColorStop(1, rgba([255, 208, 160], 0));
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, W, 470);
    ctx.restore();

    /* slanted light shafts, stronger in the valley, localized in the hollow */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var beams = hollow ? 3 : 5;
    for (var i = 0; i < beams; i++) {
      var bx = hollow ? bc.x + (i - 1) * 78 : 130 + i * 236 + 22 * Math.sin(i * 2.1);
      var bw = (hollow ? 36 : 40) + i * 7;
      var slant = hollow ? 0.2 : 0.4;
      var len = hollow ? 300 : 540;
      var sh = 0.1 + 0.05 * Math.sin(t * 0.6 + i * 1.4) * mo;
      ctx.save();
      ctx.translate(bx, -30);
      ctx.rotate(slant);
      var bg = ctx.createLinearGradient(0, 0, 0, len);
      bg.addColorStop(0, rgba([255, 232, 190], sh * a * (hollow ? 0.8 : 1)));
      bg.addColorStop(0.45, rgba([255, 212, 168], sh * 0.55 * a));
      bg.addColorStop(1, rgba([255, 200, 160], 0));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-bw * 0.45, 0);
      ctx.lineTo(bw * 0.45, 0);
      ctx.lineTo(bw * 1.55, len);
      ctx.lineTo(-bw * 0.05, len);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    if (hollow) {
      addGlow(ctx, bc.x, bc.y - 210, 390, 260, [255, 196, 150], 0.2 * a);
      addGlow(ctx, bc.x, 22, 360, 130, [255, 204, 158], 0.2 * a);
    } else {
      addGlow(ctx, 640, 26, 640, 190, [255, 206, 158], 0.2 * a);
      addGlow(ctx, 640, 440, 520, 60, [255, 190, 150], 0.1 * a);
    }

    /* rising petals and motes */
    var pCount = (s && s.reduced) ? 8 : 16;
    for (var p = 0; p < pCount; p++) {
      var pt = PETALS[p % PETALS.length];
      if (hollow && Math.abs(pt.x - 0.5) > 0.3) continue;
      var xf = hollow ? clamp(0.5 + (pt.x - 0.5) * 0.55, 0.16, 0.84) : pt.x;
      var dur = 7.5 + pt.sp * 4;
      var u = fract(t / dur + pt.off);
      var x = xf * W + Math.sin(u * 6.5 + pt.ph) * pt.amp * (0.4 + 0.6 * mo) + u * pt.drift;
      var y = -26 + u * (H * 0.88);
      var rot = pt.rot + u * (2.0 + pt.sp * 2) * (pt.kind ? 1 : -1) + Math.sin(t * 0.8 + pt.ph) * 0.6 * mo;
      var pa = smooth(0, 0.1, u) * (1 - smooth(0.78, 1, u)) * (0.72 + 0.28 * Math.sin(u * 9 + pt.ph)) * 0.9 * a;
      if (pa < 0.02) continue;
      var cA = pt.kind ? [255, 222, 176] : [255, 236, 188];
      var cB = pt.kind ? [255, 164, 146] : [255, 190, 122];
      if (pt.kind) addGlow(ctx, x, y, pt.sz * 2.4, pt.sz * 2.4, C.rose, pa * 0.26);
      petal(ctx, x, y, pt.sz, rot, cA, cB, pa);
    }
    var mCount = (s && s.reduced) ? 4 : 8;
    for (var m = 0; m < mCount; m++) {
      var mt = MOTES_FG[m % MOTES_FG.length];
      if (hollow && Math.abs(mt.x - 0.5) > 0.3) continue;
      var mxF = hollow ? clamp(0.5 + (mt.x - 0.5) * 0.55, 0.16, 0.84) : mt.x;
      var mu = fract(t * mt.sp + mt.off);
      var mx = mxF * W + Math.sin(mu * 5.4 + mt.ph) * mt.amp * (0.4 + 0.6 * mo) + Math.sin(t * 0.6 + mt.ph) * 12 * mo;
      var my = H * 0.92 - mu * H * 0.82;
      var ma = Math.sin(mu * PI) * 0.9 * a;
      var sz = mt.sz * (0.7 + 0.5 * Math.sin(mu * PI));
      addGlow(ctx, mx, my, 14 * sz, 14 * sz, m % 2 ? C.gold : C.rose, ma * 0.6);
      addGlow(ctx, mx, my, 6 * sz, 6 * sz, [255, 248, 228], ma * 0.7);
      if (ma > 0.04) {
        ctx.save();
        ctx.globalAlpha = clamp(ma, 0, 1);
        ctx.fillStyle = rgba([255, 250, 232], 1);
        ctx.beginPath(); ctx.arc(mx, my, 1.3 * sz, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }

  HL.effects = function (ctx, s) {
    if (!ctx) return;
    s = s || {};
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    var t = getT(s), n = getNight(s), dw = getDawn(s), dim = getDim(s), mo = getMotion(s);
    var hollow = getScene(s) === 'hollow';

    drawShots(ctx, s, t, dim, mo);
    drawFx(ctx, s, t, dim, mo, n, dw, hollow);
    drawFlies(ctx, s, t, dim, mo, n, dw, hollow);
    drawBeaconEmbers(ctx, s, t, dim, mo, hollow);
    drawVictory(ctx, s, t, dim, mo, n, dw, hollow);
    drawForeground(ctx, s, t, dim, mo, n, dw, hollow);

    ctx.restore();
  };
})();
