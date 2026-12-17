/* Hollowlight — creatures (moon moth, spectral hound, root warden)
 * Self-contained classic IIFE. Extends window.HL with HL.enemy(ctx, s, enemy) only.
 * Painterly Canvas 2D, no external assets, no globals, no state mutation.
 * Local design units: 1 unit = 1 logical pixel at depth zoom 1 (y = 532).
 */
(function () {
  'use strict';

  var HL = (window.HL = window.HL || {});
  if (!Array.isArray(HL.ready)) HL.ready = [];

  var TAU = Math.PI * 2;
  var WALK_MIN = 422, WALK_SPAN = 232;
  var WHITE = [255, 255, 255];
  var ICE = [143, 216, 255];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clamp01(v) { v = +v; if (!(v > 0)) return 0; return v > 1 ? 1 : v; }
  function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function easeOutCubic(k) { k = clamp01(k); return 1 - Math.pow(1 - k, 3); }
  function easeOutQuad(k) { k = clamp01(k); return 1 - (1 - k) * (1 - k); }
  function easeInOut(k) { k = clamp01(k); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function lerp2(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }

  /* ---------------- colour ---------------- */

  var rgbCache = {};
  function rgb(c) {
    if (typeof c !== 'string') return c;
    var hit = rgbCache[c];
    if (hit) return hit;
    var h = c.charAt(0) === '#' ? c.slice(1) : c;
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var v = parseInt(h, 16);
    if (!isFinite(v)) return [255, 255, 255];
    hit = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    rgbCache[c] = hit;
    return hit;
  }
  function mix(a, b, k) {
    a = rgb(a); b = rgb(b); k = clamp01(k);
    return [Math.round(lerp(a[0], b[0], k)), Math.round(lerp(a[1], b[1], k)), Math.round(lerp(a[2], b[2], k))];
  }
  function css(c, a) {
    c = rgb(c);
    if (a === undefined) return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    a = clamp01(a);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')';
  }

  /* ---------------- deterministic per-enemy texture ---------------- */

  function hashStr(str) {
    var h = 2166136261;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var texCache = new Map();
  function getTex(kind, id) {
    var key = kind + '|' + (id === undefined || id === null ? '0' : String(id));
    var tx = texCache.get(key);
    if (tx) return tx;
    var rnd = mulberry32(hashStr(key) || 0x9e3779b9);
    tx = { phase: rnd() * TAU };

    if (kind === 'moth') {
      tx.spotSeed = rnd();
    } else if (kind === 'hound') {
      var i, x, y;
      tx.hackles = [];
      for (i = 0; i < 16; i++) {
        x = -46 + i * 5.4 + (rnd() - 0.5) * 2;
        y = -59 - 8 * Math.exp(-Math.pow((x - 24) / 20, 2)) - 2 * Math.exp(-Math.pow((x + 34) / 11, 2));
        tx.hackles.push({ x: x, y: y, len: 8 + rnd() * 9, tilt: -0.95 + rnd() * 1.25, w: 3.8 + rnd() * 3 });
      }
      tx.fringe = [];
      for (i = 0; i < 7; i++) {
        x = -36 + i * 10.5 + (rnd() - 0.5) * 3;
        y = -33 + Math.abs(x - 4) * 0.06 + rnd() * 2;
        tx.fringe.push({ x: x, y: y, len: 7 + rnd() * 7, tilt: 0.5 + rnd() * 0.5, w: 3.2 + rnd() * 2 });
      }
      tx.ruff = [];
      for (i = 0; i < 5; i++) {
        tx.ruff.push({ x: 40 - i * 1.5, y: -60 + i * 6, len: 9 + rnd() * 6, tilt: 0.5 + rnd() * 0.5, w: 3.8 + rnd() * 2 });
      }
      tx.tendrils = [];
      var tdx = [-30, -16, -2, 12, 26];
      for (i = 0; i < tdx.length; i++) {
        tx.tendrils.push({ x: tdx[i] + (rnd() - 0.5) * 3, y: -34 + Math.abs(tdx[i] - 2) * 0.07, len: 12 + rnd() * 11, w: 4.2 + rnd() * 2.2, ph: rnd() * TAU });
      }
      tx.fur = [];
      for (i = 0; i < 22; i++) {
        tx.fur.push({ x: -42 + rnd() * 84, y: -58 + rnd() * 26, len: 8 + rnd() * 9, ang: 2.6 + rnd() * 0.9, w: 1.5 + rnd() * 1.5 });
      }
    } else if (kind === 'warden') {
      var wc, ca, cr, cx0, cy0, len, ang, bend, ex0, ey0;
      tx.cracks = [];
      for (wc = 0; wc < 22; wc++) {
        ca = rnd() * TAU; cr = Math.sqrt(rnd());
        cx0 = 6 + Math.cos(ca) * 34 * cr; cy0 = -78 + Math.sin(ca) * 32 * cr;
        len = 9 + rnd() * 15;
        ang = -1.45 + (rnd() - 0.5) * 0.9;
        bend = (rnd() - 0.5) * 8;
        ex0 = cx0 + Math.cos(ang) * len; ey0 = cy0 + Math.sin(ang) * len;
        tx.cracks.push({ pts: [[cx0, cy0], [cx0 + Math.cos(ang) * len * 0.5 + bend, cy0 + Math.sin(ang) * len * 0.5], [ex0, ey0]], w: 1.4 + rnd() * 1.8, a: 0.4 + rnd() * 0.35, lit: false });
      }
      tx.cracks.push({ pts: [[-37, -88], [-32, -99], [-22, -107]], w: 2.4, a: 0.5, lit: true });
      tx.cracks.push({ pts: [[-40, -70], [-37, -82], [-29, -94]], w: 2.0, a: 0.42, lit: true });
      tx.cracks.push({ pts: [[-12, -112], [2, -118], [16, -119]], w: 2.2, a: 0.5, lit: true });
      tx.cracks.push({ pts: [[-24, -104], [-10, -112], [4, -116]], w: 1.8, a: 0.4, lit: true });
      tx.cracks.push({ pts: [[30, -116], [40, -110], [48, -100]], w: 2.0, a: 0.45, lit: true });

      tx.fissures = [];
      var tgts = [[66, 2], [96, 9], [122, 1], [150, 11]];
      for (i = 0; i < tgts.length; i++) {
        var target = tgts[i], baseY = 4 + i * 1.6;
        var ptsF = [[18 + i * 2, baseY]];
        for (var si = 1; si <= 4; si++) {
          var tt = si / 4;
          ptsF.push([18 + (target[0] - 18) * tt, baseY + (target[1] - baseY) * tt + (si < 4 ? (rnd() - 0.5) * 8 : 0)]);
        }
        tx.fissures.push({ pts: ptsF });
      }
      tx.antlerMoss = [
        { x: 49, y: -137, len: 24, ph: 0.4, dim: 1 },
        { x: 41, y: -124, len: 18, ph: 1.6, dim: 1 },
        { x: 57, y: -149, len: 15, ph: 2.7, dim: 1 },
        { x: 11, y: -135, len: 22, ph: 3.3, dim: 0.68 },
        { x: 20, y: -124, len: 15, ph: 4.1, dim: 0.68 }
      ];
    }

    if (texCache.size > 96) texCache.clear();
    texCache.set(key, tx);
    return tx;
  }

  /* ---------------- environment ---------------- */

  function buildEnv(s, e) {
    var y = num(e.y, 532);
    var zoom = 0.86 + 0.28 * clamp01((y - WALK_MIN) / WALK_SPAN);
    var face = num(e.face, 1) < 0 ? -1 : 1;
    var night = clamp01(num(s.night, 1));
    var dawn = clamp01(num(s.dawn, 0));
    var calm = s.reduced ? 0.3 : 1;
    var slow = num(e.slow, 0) > 0;
    var hit = clamp01(num(e.hit, 0));
    var rim = mix('#FFD0A0', '#C6DCFF', night);
    rim = mix(rim, [255, 230, 172], dawn * 0.85);
    if (slow) rim = mix(rim, ICE, 0.4);
    var rimHot = mix(rim, WHITE, 0.55);
    if (hit > 0.01) rimHot = mix(rimHot, WHITE, hit * 0.6);
    var env = {
      t: num(s.time, 0),
      windup: clamp01(num(e.windup, 0)),
      attack: clamp01(num(e.attack, 0)),
      hit: hit,
      face: face,
      zoom: zoom,
      night: night,
      dawn: dawn,
      calm: calm,
      slow: slow,
      slowK: slow ? 0.34 : 1,
      rim: rim,
      rimHot: rimHot,
      T: function (c) {
        var col = rgb(c);
        if (slow) col = mix(col, ICE, 0.3);
        if (hit > 0.01) col = mix(col, WHITE, hit * 0.2);
        return col;
      }
    };
    return env;
  }
  function tone(env, hex, dim) {
    var c = env.T(hex);
    if (dim === undefined || dim >= 0.999) return c;
    return mix(c, [8, 13, 32], 1 - dim);
  }

  /* ---------------- geometry & paint helpers ---------------- */

  function crPoint(p0, p1, p2, p3, t, out) {
    var t2 = t * t, t3 = t2 * t;
    out[0] = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
    out[1] = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
    return out;
  }
  function samplePath(pts, S) {
    var n = pts.length;
    if (n < 2) return pts.slice();
    S = S || 6;
    var out = [], tmp = [0, 0], i, j;
    for (i = 0; i < n - 1; i++) {
      var p0 = pts[i > 0 ? i - 1 : 0], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2 < n ? i + 2 : n - 1];
      for (j = 0; j < S; j++) {
        crPoint(p0, p1, p2, p3, j / S, tmp);
        out.push([tmp[0], tmp[1]]);
      }
    }
    out.push([pts[n - 1][0], pts[n - 1][1]]);
    return out;
  }
  function ribbonPoints(dense, w0, w1, pow) {
    var left = [], right = [], n = dense.length, i;
    pow = pow || 1;
    var acc = 0, lens = [0];
    for (i = 1; i < n; i++) {
      acc += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
      lens.push(acc);
    }
    var total = acc || 1;
    for (i = 0; i < n; i++) {
      var a = dense[i > 0 ? i - 1 : 0], b = dense[i < n - 1 ? i + 1 : n - 1];
      var dx = b[0] - a[0], dy = b[1] - a[1];
      var dl = Math.hypot(dx, dy) || 1;
      var nx = -dy / dl, ny = dx / dl;
      var f = lens[i] / total;
      var hw = lerp(w0, w1, Math.pow(f, pow)) * 0.5;
      left.push([dense[i][0] + nx * hw, dense[i][1] + ny * hw]);
      right.push([dense[i][0] - nx * hw, dense[i][1] - ny * hw]);
    }
    return { left: left, right: right, dense: dense, lens: lens, total: total };
  }
  function ribbonPoly(pts, w0, w1, pow, S) {
    var rb = ribbonPoints(samplePath(pts, S || 6), w0, w1, pow);
    return rb.left.concat(rb.right.slice().reverse());
  }
  function tracePoly(ctx, pts, close) {
    if (!pts || !pts.length) return;
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close !== false) ctx.closePath();
  }
  function traceLine(ctx, pts, from, to) {
    from = from === undefined ? 0 : from;
    to = to === undefined ? pts.length - 1 : to;
    if (from < 0) from = 0;
    if (to > pts.length - 1) to = pts.length - 1;
    if (to < from) return;
    ctx.moveTo(pts[from][0], pts[from][1]);
    for (var i = from + 1; i <= to; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  }
  function rfill(ctx, pts, w0, w1, pow, style, S) {
    var rb = ribbonPoints(samplePath(pts, S || 6), w0, w1, pow);
    var poly = rb.left.concat(rb.right.slice().reverse());
    ctx.beginPath();
    tracePoly(ctx, poly);
    ctx.fillStyle = style;
    ctx.fill();
    return rb;
  }
  function curveThrough(ctx, pts, closed) {
    var n = pts.length;
    if (n < 2) return;
    if (n === 2) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      return;
    }
    if (closed) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 0; i < n; i++) {
        var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        ctx.bezierCurveTo(
          p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
          p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
          p2[0], p2[1]
        );
      }
      ctx.closePath();
    } else {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var j = 0; j < n - 1; j++) {
        var a = pts[j > 0 ? j - 1 : 0], b = pts[j], c = pts[j + 1], d = pts[j + 2 < n ? j + 2 : n - 1];
        ctx.bezierCurveTo(
          b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6,
          c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6,
          c[0], c[1]
        );
      }
    }
  }
  function curveStroke(ctx, pts, color, width, alpha) {
    var dense = samplePath(pts, 5);
    ctx.beginPath();
    traceLine(ctx, dense, 0, dense.length - 1);
    ctx.strokeStyle = alpha === undefined ? color : css(color, alpha);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  function crescent(ctx, r, r2, a0, a1) {
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a1);
    var mid = (a0 + a1) * 0.5;
    ctx.quadraticCurveTo(Math.cos(mid) * r2, Math.sin(mid) * r2, Math.cos(a0) * r, Math.sin(a0) * r);
    ctx.closePath();
  }
  function addGlow(ctx, x, y, r, col, alpha, squash) {
    alpha = clamp01(alpha);
    if (alpha <= 0.002) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    if (squash) ctx.scale(1, squash);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    col = rgb(col);
    g.addColorStop(0, css(col, alpha));
    g.addColorStop(0.45, css(col, alpha * 0.45));
    g.addColorStop(1, css(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function groundShadow(ctx, cx, cy, rx, ry, alpha) {
    rx = Math.max(1, rx); ry = Math.max(0.5, ry);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, 'rgba(4,8,18,' + alpha.toFixed(3) + ')');
    g.addColorStop(0.55, 'rgba(5,9,22,' + (alpha * 0.72).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(5,9,22,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function frostGlyph(ctx, x, y, r, alpha) {
    alpha = clamp01(alpha);
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(196,236,255,' + alpha.toFixed(3) + ')';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var i = 0; i < 3; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 3;
      ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.stroke();
    ctx.restore();
  }
  function subPolyline(dense, lens, total, frac) {
    var want = total * clamp01(frac), out = [];
    if (want <= 0 || dense.length < 2) return out;
    out.push([dense[0][0], dense[0][1]]);
    for (var i = 1; i < dense.length; i++) {
      if (lens[i] <= want) {
        out.push([dense[i][0], dense[i][1]]);
      } else {
        var seg = lens[i] - lens[i - 1] || 1;
        var k = (want - lens[i - 1]) / seg;
        out.push([lerp(dense[i - 1][0], dense[i][0], k), lerp(dense[i - 1][1], dense[i][1], k)]);
        break;
      }
    }
    return out;
  }

  /* ---------------- local health brush ---------------- */

  function hpBrush(ctx, e, o) {
    var hp = num(e.hp, 1), mx = Math.max(1, num(e.maxHp, 1));
    var f = clamp01(hp / mx);
    if (!o.boss && f >= 0.999) return;
    var w = o.w, h = o.h;
    var bend = o.bend === undefined ? -1.8 : o.bend;
    var x0 = -w / 2;
    var pts = [[x0, 0], [x0 + w * 0.32, bend], [x0 + w * 0.68, -bend * 0.7], [x0 + w, 0]];

    ctx.save();
    ctx.translate(0, o.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // inked backing stroke
    ctx.beginPath();
    tracePoly(ctx, ribbonPoly(pts, h * (o.boss ? 2.3 : 1.9), h * (o.boss ? 1.1 : 0.9), 0.7, 8));
    ctx.fillStyle = 'rgba(6,9,20,' + (o.boss ? 0.84 : 0.62).toFixed(3) + ')';
    ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,14,0.6)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (f > 0.004) {
      var dense = samplePath(pts, 10);
      var rb0 = ribbonPoints(dense, 1, 1, 0);
      var part = subPolyline(dense, rb0.lens, rb0.total, f);
      if (part.length >= 2) {
        ctx.save();
        ctx.beginPath();
        tracePoly(ctx, ribbonPoly(part, h * 0.95, h * 0.45, 0.8, 6));
        ctx.clip();
        var lg = ctx.createLinearGradient(x0, 0, x0 + w, 0);
        if (o.boss) {
          lg.addColorStop(0, css('#FF8A3C'));
          lg.addColorStop(0.45, css('#FFB055'));
          lg.addColorStop(0.8, css('#FFD27A'));
          lg.addColorStop(1, css('#FFF0C2'));
        } else {
          lg.addColorStop(0, css(o.colA || '#C6E4F6'));
          lg.addColorStop(1, css(o.colB || '#FFF0C8'));
        }
        ctx.fillStyle = lg;
        ctx.fillRect(x0 - 4, -h * 2.5, w + 8, h * 5);
        ctx.restore();

        var tipP = part[part.length - 1];
        if (o.boss && f > 0.02) {
          addGlow(ctx, tipP[0], tipP[1], h * 2.6, '#FFE7B0', 0.55);
          ctx.fillStyle = 'rgba(255,246,220,0.95)';
          ctx.beginPath(); ctx.arc(tipP[0], tipP[1], h * 0.42, 0, TAU); ctx.fill();
        }
      }
    }

    if (o.boss) {
      ctx.strokeStyle = 'rgba(6,9,20,0.72)';
      ctx.lineWidth = 1.4;
      for (var k = 1; k <= 3; k++) {
        var nx = x0 + w * k / 4;
        ctx.beginPath(); ctx.moveTo(nx, -h * 0.9); ctx.lineTo(nx, h * 0.9); ctx.stroke();
      }
      // small warm bead at the left cap
      addGlow(ctx, x0 - 2, 0, h * 2.1, '#FFB866', 0.42);
      ctx.fillStyle = '#FFE2A8';
      ctx.beginPath(); ctx.moveTo(x0 - h * 1.2, 0); ctx.lineTo(x0 - h * 0.1, -h * 0.55); ctx.lineTo(x0 - h * 0.1, h * 0.55); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- shared organic helpers ---------------- */

  function barkLimb(ctx, pts, w0, w1, env, o) {
    o = o || {};
    var dim = o.dim === undefined ? 1 : o.dim;
    var pow = o.pow === undefined ? 0.85 : o.pow;
    var dense = samplePath(pts, 7);
    var rb = ribbonPoints(dense, w0, w1, pow);
    var poly = rb.left.concat(rb.right.slice().reverse());
    var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9, i;
    for (i = 0; i < poly.length; i++) {
      var p = poly[i];
      if (p[0] < minx) minx = p[0];
      if (p[0] > maxx) maxx = p[0];
      if (p[1] < miny) miny = p[1];
      if (p[1] > maxy) maxy = p[1];
    }
    ctx.beginPath();
    tracePoly(ctx, poly);
    if (maxx - minx > 0.5 && maxy - miny > 0.5) {
      var g = ctx.createLinearGradient(minx, miny, maxx, maxy);
      g.addColorStop(0, css(tone(env, o.lit || '#5D72AB', dim)));
      g.addColorStop(0.34, css(tone(env, o.mid || '#28325B', dim)));
      g.addColorStop(1, css(tone(env, o.dark || '#0C1228', dim)));
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = css(tone(env, o.mid || '#28325B', dim));
    }
    ctx.fill();
    ctx.strokeStyle = css(tone(env, '#070B1B', dim), 0.7);
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    var side = o.rimSide === 'R' ? rb.right : rb.left;
    var from = Math.floor((side.length - 1) * (o.rimFrom === undefined ? 0.02 : o.rimFrom));
    var to = Math.ceil((side.length - 1) * (o.rimTo === undefined ? 0.8 : o.rimTo));
    ctx.beginPath();
    traceLine(ctx, side, from, to);
    ctx.strokeStyle = css(tone(env, o.rim || '#A9C2F0', dim), o.rimA === undefined ? 0.55 : o.rimA);
    ctx.lineWidth = o.rimW || 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    return rb;
  }

  function mossStrand(ctx, env, x, y, len, phase, t, calm, dim, cols) {
    dim = dim === undefined ? 1 : dim;
    cols = cols || ['#3D7370', '#63A39B', '#9AD3B6'];
    var sway = Math.sin(t * 1.5 * calm + phase) * 4 * calm;
    var sway2 = Math.sin(t * 1.5 * calm + phase + 0.9) * 6 * calm;
    var pts = [[x, y], [x + 2 + sway * 0.35, y + len * 0.45], [x + 4 + sway2, y + len]];
    rfill(ctx, pts, 6.5, 1.0, 1.0, css(tone(env, cols[0], dim)));
    rfill(ctx, [[x + 0.6, y], [x + 2.4 + sway * 0.35, y + len * 0.45], [x + 4 + sway2, y + len * 0.94]], 2.8, 0.5, 1.0, css(tone(env, cols[1], dim), 0.85));
    for (var i = 1; i <= 2; i++) {
      var q = pts[i];
      ctx.save();
      ctx.translate(q[0] + (i === 1 ? 2.5 : 0.5), q[1]);
      ctx.rotate(-0.5 + i * 0.7 + sway * 0.04);
      ctx.fillStyle = css(tone(env, cols[2], dim), 0.85);
      ctx.beginPath();
      ctx.ellipse(3.2, 0, 4.2, 1.7, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    return pts;
  }

  function drawAntler(ctx, env, beam, w0, w1, tines, dim) {
    var i;
    for (i = 0; i < tines.length; i++) {
      var tn = tines[i];
      barkLimb(ctx, tn.pts, tn.w0, tn.w1, env, { dim: dim, lit: '#59689E', mid: '#262E54', dark: '#0D1328', rim: '#BCD2FA', rimA: 0.62, rimW: 2.0, pow: 0.9 });
      var tip = tn.pts[tn.pts.length - 1], prev = tn.pts[tn.pts.length - 2];
      rfill(ctx, [[lerp(prev[0], tip[0], 0.5), lerp(prev[1], tip[1], 0.5)], tip], tn.w1 * 2 + 1.6, 0.8, 1, css(tone(env, '#C9D6EE', dim), 0.9));
    }
    barkLimb(ctx, beam, w0, w1, env, { dim: dim, lit: '#5E6FA6', mid: '#28325A', dark: '#0C1227', rim: '#C6DCFF', rimA: 0.66, rimW: 2.3, pow: 0.75 });
    var bt = beam[beam.length - 1], bp = beam[beam.length - 2];
    rfill(ctx, [[lerp(bp[0], bt[0], 0.6), lerp(bp[1], bt[1], 0.6)], bt], w1 * 2.6 + 1.4, 0.9, 1, css(tone(env, '#D3DFF2', dim), 0.92));
    var nub = beam[2];
    rfill(ctx, [[nub[0], nub[1]], [nub[0] + 6, nub[1] + 1], [nub[0] + 10, nub[1] + 5]], 5, 1, 1, css(tone(env, '#141B36', dim)));
  }

  /* ================================================================
   *  MOON MOTH — swift sickle-winged night flier (54–86 px)
   * ================================================================ */

  var FORE = [[1, -3], [9, -22], [21, -42], [36, -56], [52, -65], [62, -68], [54, -56], [46, -43], [38, -31], [26, -26], [12, -15], [-3, -6]];
  var HIND = [[0, -4], [-9, -18], [-22, -25], [-36, -21], [-47, -9], [-54, 6], [-60, 22], [-50, 12], [-40, 4], [-26, 2], [-10, 3]];
  var MOTH_SPOTS = [[13, -17, 2.1], [22, -27, 2.6], [38, -35, 2.2], [46, -52, 1.7]];

  function mothWing(ctx, env, tx, far) {
    var t = env.t, calm = env.calm, slowK = env.slowK;
    var dim = far ? 0.62 : 1;
    var tphase = tx.phase + (far ? 1.3 : 0);
    function c(hex) {
      var col = env.T(hex);
      return far ? mix(col, [9, 15, 38], 0.42) : col;
    }

    // hind wing
    var hind = [[0, -4], [-9, -18 + Math.sin(t * 3 * slowK * calm + tphase) * 1.5], [-22, -25], [-36, -21], [-47, -9], [-54, 6], [-60 + Math.sin(t * 2.4 * calm + tphase) * 2, 23], [-50, 12], [-40, 4], [-26, 2], [-10, 3]];
    ctx.beginPath();
    curveThrough(ctx, hind, true);
    var hg = ctx.createLinearGradient(0, -18, -50, 16);
    hg.addColorStop(0, css(c('#4F66AE')));
    hg.addColorStop(0.5, css(c('#283473')));
    hg.addColorStop(1, css(c('#141B44')));
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = css(c('#0E1433'), 0.85);
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // hind veins
    for (var hv = 0; hv < 3; hv++) {
      curveStroke(ctx, [[-4, -2], [-18 + hv * 2, -10 + hv * 3], [-34 + hv * 3, -4 + hv * 5], [-52 + hv * 2, 10 + hv * 4]], css(c('#0F1638'), far ? 0.4 : 0.55), 1.1);
    }
    // pale inner band
    curveStroke(ctx, [[-12, -4], [-26, -12], [-40, -4], [-48, 8]], css(c('#BFE0F4'), 0.55 * dim), 2.6);
    // gold crescent near the tail
    ctx.save();
    ctx.translate(-36, -3);
    ctx.rotate(-0.7);
    ctx.fillStyle = css(c('#FFE2A0'), 0.85 * dim);
    crescent(ctx, 7, 4.2, 0.2, 2.9);
    ctx.fill();
    ctx.restore();

    // swallowtail streamer
    var sw = Math.sin(t * 2.2 * slowK * calm + tphase) * 3 * calm;
    rfill(ctx, [[-50, 12], [-60 + sw * 0.4, 22], [-68 + sw, 32]], 4.5, 0.8, 1, css(c('#1A2256')));
    addGlow(ctx, -68 + sw, 32, 4.2, far ? c('#9FB6E8') : env.T('#CFEFFF'), far ? 0.35 : 0.55);

    // fore wing
    var fore = [[1, -3], [9, -22], [21, -42], [36, -56], [52, -65], [62, -68 - Math.sin(t * 3.2 * slowK * calm + tphase) * 1], [54, -56], [46, -43], [38, -31], [26, -26], [12, -15], [-3, -6]];
    ctx.beginPath();
    curveThrough(ctx, fore, true);
    var wg = ctx.createRadialGradient(24, -40, 2, 26, -38, 52);
    wg.addColorStop(0, css(c('#F2FBFF')));
    wg.addColorStop(0.22, css(c('#C3E4F8')));
    wg.addColorStop(0.48, css(c('#6C87C8')));
    wg.addColorStop(0.72, css(c('#394A8F')));
    wg.addColorStop(1, css(c('#141B46')));
    ctx.fillStyle = wg;
    ctx.fill();
    ctx.strokeStyle = css(c('#0E1434'), 0.9);
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // veins
    var veinC = css(c('#1B2356'), far ? 0.45 : 0.42);
    curveStroke(ctx, [[2, -4], [14, -22], [26, -38], [42, -52], [58, -63]], veinC, 1.4);
    curveStroke(ctx, [[4, -6], [16, -16], [28, -24], [42, -32]], veinC, 1.2);
    curveStroke(ctx, [[8, -14], [16, -30], [28, -46], [40, -56]], veinC, 1.1);
    curveStroke(ctx, [[22, -40], [34, -44], [46, -50]], veinC, 1.0);

    // luminous moonlit bands
    curveStroke(ctx, [[6, -12], [18, -28], [32, -44], [48, -56]], css(c('#EAF7FF'), 0.62 * dim), 4.6);
    curveStroke(ctx, [[0, -6], [12, -18], [24, -28], [38, -34]], css(c('#FFE2A6'), 0.34 * dim), 2.0);

    // moon crescent sigil
    ctx.save();
    ctx.translate(27, -39);
    ctx.rotate(-0.78);
    ctx.fillStyle = css(c('#FFE6A8'), 0.95 * dim);
    crescent(ctx, 8.5, 5.0, 0.35, 2.75);
    ctx.fill();
    ctx.restore();

    // dark rim spots with pale rings
    for (var si = 0; si < MOTH_SPOTS.length; si++) {
      var sp = MOTH_SPOTS[si];
      ctx.fillStyle = css(c('#182157'), 0.85);
      ctx.beginPath(); ctx.arc(sp[0], sp[1], sp[2], 0, TAU); ctx.fill();
      ctx.strokeStyle = css(c('#D7ECFF'), 0.55 * dim);
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(sp[0], sp[1], sp[2] + 0.9, 0, TAU); ctx.stroke();
    }

    // cooling jag on the inner trailing edge
    curveStroke(ctx, [[-2, -6], [12, -15], [26, -26], [38, -31], [46, -43], [54, -56]], css(c('#3C4C94'), 0.55), 1.6);

    // moonlight rim along the leading edge
    var edgeCol = far ? mix(env.rimHot, [20, 30, 70], 0.45) : env.rimHot;
    curveStroke(ctx, [[1, -3], [10, -23], [22, -43], [37, -57], [52, -66], [61, -68]], css(edgeCol, 0.82), 2.2);
  }

  function drawMoth(ctx, s, e, env) {
    var tx = getTex('moth', e.id);
    var t = env.t, wu = env.windup, atk = env.attack, hit = env.hit;
    var calm = env.calm, slowK = env.slowK;
    var stride = num(e.stride, 0);
    var wuE = easeOutCubic(wu);
    var atkL = Math.pow(atk, 1.5);
    var atkS = Math.pow(atk, 0.75);

    var flap = Math.sin(stride * 0.55 + t * 6.6 * slowK * calm + tx.phase);
    var bob = (Math.sin(t * 2.3 * calm + tx.phase) * 2.2 + Math.sin(stride * 0.5) * 1.4) * calm;

    var lx = 24 * atkL - 9 * wuE;
    var ly = 7 * wuE - 3 * atk;
    var hover = -35 - bob + 5 * wuE;
    var tilt = -0.08 * wuE + 0.2 * Math.pow(atk, 1.4) + 0.035 * Math.sin(t * 1.9 * calm + tx.phase);

    // ---- ground telegraph: two pale sickle wind-cuts ahead of the flier
    var tele = clamp01(wu * 0.86 + atk * 0.9);
    if (tele > 0.02) {
      ctx.save();
      var tr = 0.78 + 0.22 * Math.max(wuE, atk);
      for (var k = 0; k < 2; k++) {
        var R = (50 - k * 10) * tr;
        var a0 = -1.02 + k * 0.18, a1 = 0.7 - k * 0.16;
        var br = 0.8 + 0.2 * Math.sin(t * (5.5 + k * 2.1) * calm + k);
        var al = clamp01((0.36 * wu + 0.3 * wu * wu + 0.78 * atk) * br);
        var cx = 44 + k * 15, cy = 4 + k * 5;
        var streak = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        streak.addColorStop(0, css('#BEE9FF', 0.14 * wu + 0.05 * wuE + 0.3 * atk));
        streak.addColorStop(1, css('#BEE9FF', 0));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.38);
        ctx.fillStyle = streak;
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = css(k ? '#FFF3D6' : '#D6F3FF', Math.min(0.92, al));
        ctx.lineCap = 'round';
        ctx.lineWidth = (8.0 - k * 2.6) * (0.55 + 0.45 * tr);
        ctx.beginPath(); ctx.ellipse(cx, cy, R, R * 0.38, 0, a0, a1); ctx.stroke();
        ctx.strokeStyle = css('#FFF8E6', Math.min(0.9, al * 1.35));
        ctx.lineWidth = 1.9;
        ctx.beginPath(); ctx.ellipse(cx, cy, R - 3, R * 0.38 - 1.4, 0, a0 + 0.1, a1 - 0.08); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    groundShadow(ctx, 4 + lx * 0.5, 1.5, 28 - 4 * wuE + 4 * atk, 8, 0.48 - 0.08 * wuE);

    // ---- body
    ctx.save();
    ctx.translate(lx + Math.sin(t * 84) * 2.2 * hit, hover + ly);
    ctx.rotate(tilt);

    var baseRot = -0.16;
    var nearRot = baseRot - flap * 0.34 * calm - 0.46 * wuE + 0.98 * atkS;
    var farRot = baseRot + 0.12 + flap * 0.26 * calm - 0.36 * wuE + 0.84 * atkS;

    // far wing
    ctx.save();
    ctx.translate(-3, -3);
    ctx.rotate(farRot);
    ctx.scale(0.62, 0.62);
    mothWing(ctx, env, tx, true);
    ctx.restore();

    // abdomen
    var abdW = (Math.sin(t * 2.5 * calm + tx.phase) * 2 + Math.sin(stride * 0.6) * 1.4) * calm;
    rfill(ctx, [[-3, 2], [-10, 5 + abdW * 0.2], [-18, 8 + abdW * 0.6], [-27, 7 + abdW]], 15, 3.2, 0.85, css(env.T('#20285F')));
    ctx.strokeStyle = css(env.T('#A9CDEB'), 0.6);
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    for (var bi = 0; bi < 4; bi++) {
      var bx = -7 - bi * 5.4, byy = 4.5 + bi * 1.0 + abdW * (0.2 + bi * 0.2);
      ctx.beginPath();
      ctx.moveTo(bx, byy - 5.5 + bi * 0.6);
      ctx.quadraticCurveTo(bx - 2, byy, bx - 1, byy + 5 - bi * 0.6);
      ctx.stroke();
    }
    curveStroke(ctx, [[-4, -3], [-13, -1 + abdW * 0.3], [-23, 2 + abdW * 0.8]], css(env.T('#D9EEFB'), 0.55), 1.8);

    // near wing
    ctx.save();
    ctx.translate(2, -4);
    ctx.rotate(nearRot);
    ctx.scale(0.74, 0.74);
    mothWing(ctx, env, tx, false);
    ctx.restore();

    // thorax + moon-fur collar
    ctx.fillStyle = css(env.T('#1D2458'));
    ctx.beginPath();
    ctx.ellipse(0, -1, 8.5, 10.5, -0.25, 0, TAU);
    ctx.fill();
    var furC = [env.T('#D7EAF8'), env.T('#AFCBE8'), env.T('#3A4788')];
    ctx.lineCap = 'round';
    for (var fi = 0; fi < 9; fi++) {
      var fa = -2.9 + fi * 0.3;
      var fx0 = Math.cos(fa) * 7.0, fy0 = -1 + Math.sin(fa) * 8.6;
      var fx1 = Math.cos(fa) * 11.6 - 2.2, fy1 = -1 + Math.sin(fa) * 13.6 - 1 + Math.sin(t * 3 * calm + fi) * 0.4;
      ctx.strokeStyle = css(furC[fi % 3], 0.72);
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(fx0, fy0); ctx.lineTo(fx1, fy1); ctx.stroke();
    }

    // head + antennae
    ctx.save();
    ctx.translate(8.5, -5.5);
    ctx.rotate(0.08 + 0.10 * wuE - 0.16 * atk);
    ctx.fillStyle = css(env.T('#161D4A'));
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.4, 6.8, 0, 0, TAU);
    ctx.fill();
    curveStroke(ctx, [[-4.5, -3.8], [-1, -6.6], [3, -5.8]], css(env.T('#CBE4F6'), 0.75), 2.0);

    var sway = Math.sin(t * 2.6 * slowK * calm + tx.phase) * 2.2 * calm;
    for (var ai = 0; ai < 2; ai++) {
      var dir = ai ? 1 : -1;
      var stemPts = [[1.5, -4.5], [7 + dir * 1.2, -15 + sway * 0.4], [15 + dir * 2.5 + sway, -24 - ai * 2 + sway * 0.5], [25 + dir * 3 + sway * 1.4, -29 - ai * 4]];
      curveStroke(ctx, stemPts, css(env.T('#DCEBF9'), 0.85), 1.4);
      var ds = samplePath(stemPts, 4);
      ctx.strokeStyle = css(env.T('#BFDDEE'), 0.62);
      ctx.lineWidth = 0.9;
      for (var bi2 = 2; bi2 < ds.length - 1; bi2 += 2) {
        var p = ds[bi2];
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] + 3.2 + dir * 1.2, p[1] - 2.4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 0.6 + dir * 1.2, p[1] + 3.2); ctx.stroke();
      }
      addGlow(ctx, 25 + dir * 3 + sway * 1.4, -29 - ai * 4, 5.2, env.T('#FFE6A8'), 0.58);
      ctx.fillStyle = css(env.T('#FFF2CC'), 0.95);
      ctx.beginPath(); ctx.arc(25 + dir * 3 + sway * 1.4, -29 - ai * 4, 1.3, 0, TAU); ctx.fill();
    }

    // eyes: pale-gold crescents
    addGlow(ctx, 2.6, -0.6, 8, env.T('#FFE2A0'), 0.48 + 0.15 * wuE);
    ctx.fillStyle = css(env.T('#FFF1C9'));
    ctx.beginPath();
    ctx.ellipse(2.6, -0.8, 2.7, 3.1, 0.25, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(env.T('#3A2A18'));
    ctx.beginPath();
    ctx.ellipse(3.5, -0.5, 1.2, 1.75, 0.25, 0, TAU);
    ctx.fill();
    addGlow(ctx, 6.2, 0.6, 4.5, env.T('#FFE2A0'), 0.42);
    ctx.fillStyle = css(env.T('#FFF1C9'), 0.92);
    ctx.beginPath();
    ctx.ellipse(6.4, 0.6, 1.3, 1.6, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // attack slash (sickle wind arcs)
    if (atk > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var grow = 0.8 + 0.4 * (1 - atk);
      for (var sk = 0; sk < 2; sk++) {
        ctx.save();
        ctx.translate(9, -2 + sk * 2.4);
        ctx.rotate((-0.62 + sk * 0.42) + (1 - atk) * 0.55);
        var R = (34 + sk * 13) * grow;
        ctx.fillStyle = css(sk ? '#BFE6FF' : '#F2FCFF', Math.min(0.92, 0.85 * atk));
        crescent(ctx, R, R * 0.7, -1.28, 0.32);
        ctx.fill();
        ctx.strokeStyle = css('#FFF8E4', Math.min(0.95, 0.9 * atk));
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, R, -1.2, 0.24); ctx.stroke();
        ctx.restore();
      }
      addGlow(ctx, 34 * grow, -12, 26, env.T('#EAF8FF'), 0.45 * atk);
      ctx.restore();
    }

    // hit flash
    if (hit > 0.01) {
      addGlow(ctx, 6, -16, 44, env.T('#FFFFFF'), 0.42 * hit);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = css('#FFFFFF', 0.6 * hit);
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-16, 6); ctx.lineTo(-26, 12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(20, -42); ctx.lineTo(30, -50); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(36, -62); ctx.lineTo(48, -72); ctx.stroke();
      ctx.restore();
    }
    ctx.restore(); // body group

    if (env.slow) {
      var fa2 = 0.5 + 0.25 * Math.sin(t * 4 * calm);
      frostGlyph(ctx, -30, -46, 4.5, fa2);
      frostGlyph(ctx, 30, -58, 3.8, fa2 * 0.9);
      frostGlyph(ctx, 16, -8, 3.4, fa2 * 0.8);
    }

    hpBrush(ctx, e, { y: -94, w: 42, h: 4.4, colA: '#C6E4F6', colB: '#FFF0C8', boss: false });
  }

  /* ================================================================
   *  SPECTRAL HOUND — ink-furred hunter (54–86 px)
   * ================================================================ */

  function houndLeg(ctx, env, hx, hy, phase, front, near) {
    var calm = env.calm;
    var swing = Math.sin(phase) * (front ? 15 : 13) * (env.slow ? 0.55 : 1) * (0.55 + 0.45 * calm);
    var lift = Math.max(0, Math.cos(phase)) * (front ? 10 : 8.5) * calm;
    var fx = hx + swing + (front ? 5 : -3);
    var fy = -lift;
    var kx, ky;
    if (front) { kx = hx + 9 + swing * 0.45; ky = (hy + fy) * 0.5 + 1; }
    else { kx = hx - 12 + swing * 0.4; ky = (hy + fy) * 0.5 + 2; }

    ctx.beginPath();
    tracePoly(ctx, ribbonPoly([[hx, hy], [kx, ky], [fx, fy]], 11, 4.2, 0.9, 7));
    ctx.fillStyle = css(env.T(near ? '#111834' : '#090D21'));
    ctx.fill();

    ctx.strokeStyle = css(env.T(near ? '#6E8CC8' : '#3B5088'), near ? 0.55 : 0.3);
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy - 3);
    ctx.quadraticCurveTo(kx, ky - 3, fx, fy - 2.5);
    ctx.stroke();

    ctx.fillStyle = css(env.T(near ? '#131B3A' : '#0A0E24'));
    ctx.beginPath();
    ctx.ellipse(fx + 2, fy - 1.2, 6.4, 3.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = css(env.T(near ? '#7D99D0' : '#3B5088'), near ? 0.65 : 0.35);
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(fx + 4, fy - 0.4); ctx.quadraticCurveTo(fx + 9, fy + 0.4, fx + 10.5, fy + 2.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fx + 1.5, fy + 0.6); ctx.quadraticCurveTo(fx + 5.5, fy + 1.6, fx + 6.5, fy + 3.4); ctx.stroke();

    rfill(ctx, [[fx - 3, fy - 5], [fx - 8, fy - 1], [fx - 6, fy + 1]], 4.5, 0.8, 1, css(env.T(near ? '#0C1229' : '#070A1A')));
  }

  function drawHound(ctx, s, e, env) {
    var tx = getTex('hound', e.id);
    var t = env.t, wu = env.windup, atk = env.attack, hit = env.hit;
    var calm = env.calm;
    var stride = num(e.stride, 0);
    var wuE = easeOutCubic(wu);
    var atkE = Math.pow(atk, 1.35);
    var ga = stride * (env.slow ? 0.4 : 1);

    var lunge = 26 * atkE - 9 * wuE;
    var crouch = 7 * wuE - 3 * atkE + Math.sin(t * 1.8 * calm + tx.phase) * 1.2 * calm;
    var ox = lunge, oy = crouch * 0.8;

    // ---- ground telegraph: three spectral rake scores sweeping ahead
    var tele = clamp01(wu * 0.9 + atk);
    if (tele > 0.02) {
      var grow = 0.62 + 0.38 * wuE + 0.2 * atk;
      for (var i = 0; i < 3; i++) {
        var x0 = 44 + i * 8, y0 = 2 + i * 4.4;
        var len = (50 + i * 4) * grow;
        var x1 = x0 + len, y1 = 3 + i * 4.4 + i * 1.2;
        rfill(ctx, [[x0, y0 + 2.5], [x0 + len * 0.5, y0 + 0.2], [x1, y1 + 2.5]], 7.4 * tele + 2, 1.2, 1.3, 'rgba(5,8,20,' + (0.46 * tele).toFixed(3) + ')');
        var flick = 0.8 + 0.2 * Math.sin(t * 8.5 * calm + i * 1.9);
        var al = clamp01((0.34 * wu + 0.36 * wu * wu + 0.74 * atk) * flick);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        rfill(ctx, [[x0 + 3, y0 + 1.4], [x0 + len * 0.5, y0 - 0.6], [x1, y1 + 1.2]], 5.4 * (0.45 + 0.55 * tele) + 0.8, 0.8, 1.2, css(i === 1 ? '#DFFFFB' : '#8FE2E4', al));
        rfill(ctx, [[x0 + 8, y0 + 1.2], [x0 + len * 0.5, y0 - 0.5], [x1 - 2, y1 + 1.1]], 2.0 * (0.5 + 0.5 * tele) + 0.4, 0.4, 1.2, css('#F2FFFE', Math.min(0.92, al * 1.35)));
        ctx.restore();
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var pg = ctx.createRadialGradient(72, 8, 0, 72, 8, 64);
      pg.addColorStop(0, css('#7DE5E2', 0.16 * wu + 0.05 * wuE + 0.22 * atk));
      pg.addColorStop(1, css('#7DE5E2', 0));
      ctx.fillStyle = pg;
      ctx.translate(72, 8);
      ctx.scale(1, 20 / 64);
      ctx.beginPath(); ctx.arc(0, 0, 64, 0, TAU); ctx.fill();
      ctx.restore();
    }

    groundShadow(ctx, 2 + lunge * 0.62, 1.5, 50 + 6 * atkE, 10.5, 0.5 - 0.06 * wuE);

    // ---- far legs
    houndLeg(ctx, env, -40 + ox, -47 + oy, ga + Math.PI * 0.08, false, false);
    houndLeg(ctx, env, 20 + ox, -46 + oy, ga + Math.PI * 0.92, true, false);

    // ---- tail + rising ink plumes (behind the body)
    var tw = Math.sin(t * 2.1 * calm + tx.phase) * 5 * calm + Math.sin(ga * 0.5) * 4 * (env.slow ? 0.4 : 1);
    rfill(ctx, [[-42 + ox, -52 + oy], [-58 + ox, -58 + oy - tw * 0.3], [-70 + ox + tw * 0.4, -50 + oy - tw * 0.6], [-78 + ox + tw, -38 + oy]], 10, 1.8, 1.15, css(env.T('#0D132C')));
    curveStroke(ctx, [[-46 + ox, -57 + oy], [-60 + ox, -61 + oy - tw * 0.3], [-72 + ox + tw * 0.4, -54 + oy - tw * 0.6]], css(env.rim, 0.5), 1.7);
    rfill(ctx, [[-64 + ox + tw * 0.3, -52 + oy], [-74 + ox + tw * 0.8, -62 + oy - tw * 0.2], [-82 + ox + tw * 1.2, -64 + oy]], 5, 0.7, 1.2, css(env.T('#121A3C')));

    for (var ti = 0; ti < 3; ti++) {
      var tw2 = Math.sin(t * 1.9 * calm + ti * 1.6 + tx.phase) * 4 * calm;
      var bx = -20 + ti * 14 + ox, by = -58 - ti * 3 + oy;
      var rise = 10 + ti * 2 + 8 * wuE;
      rfill(ctx, [[bx, by], [bx - 4 + tw2 * 0.3, by - rise * 0.55 - 4 * wuE], [bx - 9 + tw2, by - rise - 8 * wuE]], 7.5, 1.0, 1.2, css(env.T('#0B1027')));
    }

    // ---- hanging ink tendrils (roots hidden behind the belly)
    for (var di = 0; di < tx.tendrils.length; di++) {
      var d = tx.tendrils[di];
      var sw2 = Math.sin(t * 1.7 * calm + d.ph) * 3.2 * calm;
      var liftT = 5 * wuE;
      var p0 = [d.x + ox, d.y + oy];
      var p1 = [d.x + ox + sw2 * 0.5 - 1, d.y + oy + d.len * 0.5 - liftT * 0.4];
      var p2 = [d.x + ox + sw2 - 1.5, d.y + oy + d.len - liftT];
      rfill(ctx, [p0, p1, p2], d.w, 1.1, 1.35, css(env.T('#0A0F24')));
      ctx.fillStyle = css(env.T('#131C3E'), 0.95);
      ctx.beginPath(); ctx.ellipse(p2[0], p2[1] + 1.5, 1.9, 2.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = css(env.rim, 0.35);
      ctx.beginPath(); ctx.ellipse(p2[0] - 0.6, p2[1] + 0.8, 0.7, 1.1, 0, 0, TAU); ctx.fill();
    }

    // ---- back hackles (bristle upward during windup)
    for (var hi = 0; hi < tx.hackles.length; hi++) {
      var h = tx.hackles[hi];
      var sway = Math.sin(t * 2.4 * calm + hi * 0.7) * 1.8 * calm;
      var len = h.len * (1 + 0.55 * wuE);
      var ang = -Math.PI / 2 + h.tilt * (1 - 0.5 * wuE);
      var hbx = h.x + ox, hby = h.y + 2 + oy;
      var tipx = hbx + Math.cos(ang) * len + sway;
      var tipy = hby + Math.sin(ang) * len;
      var midx = hbx + Math.cos(ang) * len * 0.45 + sway * 0.3;
      var midy = hby + Math.sin(ang) * len * 0.45 - 2;
      ctx.beginPath();
      tracePoly(ctx, ribbonPoly([[hbx, hby], [midx, midy], [tipx, tipy]], h.w, 0.7, 1.15, 5));
      ctx.fillStyle = css(env.T(hi % 4 === 0 ? '#1A2448' : '#0C122A'));
      ctx.fill();
      if (hi % 2 === 0) {
        ctx.strokeStyle = css(env.rim, 0.5);
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(hbx, hby - 1); ctx.quadraticCurveTo(midx, midy - 1.6, tipx, tipy); ctx.stroke();
      }
    }

    // ---- belly fringe
    for (var fj = 0; fj < tx.fringe.length; fj++) {
      var fr = tx.fringe[fj];
      var fsw = Math.sin(t * 2.2 * calm + fj) * 1.4 * calm;
      var fa = Math.PI / 2 + fr.tilt * 0.6;
      var fl = fr.len * (1 - 0.3 * wuE);
      var fbx = fr.x + ox, fby = fr.y + oy;
      rfill(ctx, [[fbx, fby], [fbx + Math.cos(fa) * fl * 0.55 + fsw * 0.4, fby + Math.sin(fa) * fl * 0.55], [fbx + Math.cos(fa) * fl + fsw, fby + Math.sin(fa) * fl]], fr.w, 0.8, 1.15, css(env.T('#0C122A')));
    }

    // ---- body
    var bodyP = [[-48 + ox, -42 + oy], [-45 + ox, -53 + oy], [-37 + ox, -61 + oy], [-24 + ox, -62 + oy], [-10 + ox, -60 + oy], [4 + ox, -62 + oy], [18 + ox, -67 + oy], [30 + ox, -69 + oy], [41 + ox, -63 + oy], [46 + ox, -51 + oy], [44 + ox, -39 + oy], [35 + ox, -30 + oy], [22 + ox, -26 + oy], [8 + ox, -27 + oy], [-6 + ox, -30 + oy], [-20 + ox, -31 + oy], [-33 + ox, -34 + oy], [-44 + ox, -37 + oy]];
    ctx.beginPath();
    curveThrough(ctx, bodyP, true);
    var bg = ctx.createLinearGradient(-34 + ox, -68 + oy, 16 + ox, -28 + oy);
    bg.addColorStop(0, css(env.T('#34427A')));
    bg.addColorStop(0.35, css(env.T('#1B244A')));
    bg.addColorStop(0.75, css(env.T('#0E1430')));
    bg.addColorStop(1, css(env.T('#080C1E')));
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = css(env.T('#05081A'), 0.75);
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // ink fur texture
    ctx.lineCap = 'round';
    for (var fi2 = 0; fi2 < tx.fur.length; fi2++) {
      var fu = tx.fur[fi2];
      var fpx = fu.x + ox, fpy = fu.y + oy;
      ctx.strokeStyle = css(env.T(fi2 % 3 === 0 ? '#465890' : '#070B1C'), fi2 % 3 === 0 ? 0.38 : 0.55);
      ctx.lineWidth = fu.w;
      ctx.beginPath();
      ctx.moveTo(fpx, fpy);
      ctx.quadraticCurveTo(fpx + Math.cos(fu.ang) * fu.len * 0.5, fpy + Math.sin(fu.ang) * fu.len * 0.5 - 2, fpx + Math.cos(fu.ang) * fu.len, fpy + Math.sin(fu.ang) * fu.len);
      ctx.stroke();
    }
    // moon rim on the spine
    curveStroke(ctx, [[-42 + ox, -55 + oy], [-30 + ox, -63 + oy], [-10 + ox, -62 + oy], [8 + ox, -64 + oy], [24 + ox, -70 + oy], [38 + ox, -66 + oy]], css(env.rimHot, 0.62), 2.3);

    // ---- near legs
    houndLeg(ctx, env, -34 + ox, -46 + oy, ga + Math.PI, false, true);
    houndLeg(ctx, env, 26 + ox, -45 + oy, ga, true, true);

    // ---- chest ruff (over the near side)
    for (var rj = 0; rj < tx.ruff.length; rj++) {
      var rf = tx.ruff[rj];
      var rsw = Math.sin(t * 2.6 * calm + rj * 0.8) * 1.6 * calm;
      var ra = 0.95 + rf.tilt * 0.45 - 0.3 * wuE;
      var rl = rf.len * (1 + 0.25 * wuE);
      var rbx = rf.x + ox, rby = rf.y + oy;
      rfill(ctx, [[rbx, rby], [rbx + Math.cos(ra) * rl * 0.55, rby + Math.sin(ra) * rl * 0.55 + rsw * 0.4], [rbx + Math.cos(ra) * rl, rby + Math.sin(ra) * rl + rsw]], rf.w, 0.8, 1.15, css(env.T(rj % 2 ? '#141C3C' : '#0C122A')));
      if (rj % 2 === 0) {
        ctx.strokeStyle = css(env.rim, 0.45);
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(rbx, rby - 1); ctx.lineTo(rbx + Math.cos(ra) * rl * 0.85, rby + Math.sin(ra) * rl * 0.85); ctx.stroke();
      }
    }

    // ---- spectral chest glow & ribs
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var pulse = 0.55 + 0.45 * Math.sin(t * 3.0 * calm + tx.phase);
    var vis = 0.14 + 0.18 * pulse + 0.36 * wuE + 0.34 * atk;
    var cx0 = 22 + ox, cy0 = -46 + oy;
    var cg2 = ctx.createRadialGradient(cx0, cy0, 0, cx0, cy0, 32);
    cg2.addColorStop(0, css('#D6FBF8', Math.min(0.85, vis * 1.1)));
    cg2.addColorStop(0.3, css('#7DE5E2', Math.min(0.6, vis * 0.62)));
    cg2.addColorStop(1, css('#3B9FB8', 0));
    ctx.fillStyle = cg2;
    ctx.beginPath(); ctx.ellipse(cx0, cy0, 32, 25, 0, 0, TAU); ctx.fill();
    ctx.lineCap = 'round';
    for (var ri = 0; ri < 4; ri++) {
      var rx0 = 30 - ri * 1.2, ry0 = -62 + ri * 6.2;
      ctx.strokeStyle = css(ri % 2 ? '#8FE9E2' : '#C4F8F4', Math.min(0.8, vis * (0.95 - ri * 0.1)));
      ctx.lineWidth = 2.5 - ri * 0.3;
      ctx.beginPath();
      ctx.moveTo(rx0 + ox, ry0 + oy);
      ctx.quadraticCurveTo(18 - ri * 2.2 + ox, ry0 + 6 + oy, 24 - ri * 3.4 + ox, ry0 + 15 + oy);
      ctx.stroke();
    }
    ctx.restore();

    // ---- head
    ctx.save();
    ctx.translate(44 + ox + 4 * atkE, -64 + oy + 7 * wuE + 5 * atkE);
    ctx.rotate(-0.05 + 0.26 * wuE - 0.32 * Math.pow(atk, 1.5) + 0.02 * Math.sin(t * 2 * calm + tx.phase));

    // swept ears
    rfill(ctx, [[-2, -8], [-10, -20], [-22, -32]], 9, 1, 1.15, css(env.T('#0A0F24')));
    curveStroke(ctx, [[-3, -10], [-11, -21], [-21, -31]], css(env.rim, 0.55), 1.6);
    rfill(ctx, [[-8, -6], [-18, -16], [-30, -24]], 7, 1, 1.15, css(env.T('#0C122A')));
    curveStroke(ctx, [[-9, -8], [-19, -17], [-29, -24]], css(env.rim, 0.4), 1.3);

    // upper skull + muzzle
    var HP = [[-10, -9], [-1, -14], [10, -13], [22, -8], [38, -3], [48, 1], [46, 7], [36, 8], [22, 8], [8, 9], [-4, 7], [-11, 1]];
    ctx.beginPath();
    curveThrough(ctx, HP, true);
    var hgr = ctx.createLinearGradient(-6, -14, 14, 10);
    hgr.addColorStop(0, css(env.T('#38467C')));
    hgr.addColorStop(0.45, css(env.T('#151D40')));
    hgr.addColorStop(1, css(env.T('#080C1E')));
    ctx.fillStyle = hgr;
    ctx.fill();
    ctx.strokeStyle = css(env.T('#05081A'), 0.8);
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // brow / muzzle rim light
    curveStroke(ctx, [[-8, -9], [4, -14], [20, -10], [38, -5], [49, 0]], css(env.rimHot, 0.65), 2.0);

    // cheek fur spikes
    rfill(ctx, [[-4, 2], [-14, 8], [-20, 15]], 6, 0.8, 1.15, css(env.T('#0B1026')));
    rfill(ctx, [[0, 6], [-9, 14], [-13, 21]], 5, 0.7, 1.15, css(env.T('#0C122A')));

    // upper teeth
    ctx.fillStyle = css(env.T('#DCE9F4'), 0.9);
    for (var ut = 0; ut < 3; ut++) {
      var utx = 22 + ut * 7, uty = 7.4 - ut * 0.5;
      ctx.beginPath(); ctx.moveTo(utx - 2, uty); ctx.lineTo(utx + 2, uty); ctx.lineTo(utx + 0.2, uty + 4.2); ctx.closePath(); ctx.fill();
    }
    // nose highlight
    curveStroke(ctx, [[48, 1], [50, 3], [46, 6]], css(env.T('#B9CFEA'), 0.75), 1.8);

    // eyes
    var eyeOpen = 1 - 0.35 * Math.max(0, 0.3 - wu) ;
    addGlow(ctx, 9, -4.4, 10, env.T('#9FE8F2'), 0.5 + 0.2 * wuE + 0.2 * atk);
    ctx.fillStyle = css(env.T('#EDFBFF'));
    ctx.beginPath(); ctx.ellipse(9, -4.4, 4.4, 2.0 * eyeOpen, -0.22, 0, TAU); ctx.fill();
    ctx.fillStyle = css(env.T('#0A1230'));
    ctx.beginPath(); ctx.ellipse(9.6, -4.3, 1.0, 1.7 * eyeOpen, -0.22, 0, TAU); ctx.fill();
    addGlow(ctx, 1.2, -6, 6.5, env.T('#9FE8F2'), 0.42);
    ctx.fillStyle = css(env.T('#DDF8FF'));
    ctx.beginPath(); ctx.ellipse(1.2, -6, 2.5, 1.3, -0.1, 0, TAU); ctx.fill();

    // mouth glow + lower jaw
    var jaw = 0.58 * Math.max(wu, Math.pow(atk, 2.4));
    var jawTw = 0.02 * Math.sin(t * 36 * calm) * wu;
    ctx.save();
    ctx.translate(10, 7);
    ctx.rotate(jaw + jawTw);
    addGlow(ctx, 16, 0, 20, env.T('#8FF2EE'), Math.min(0.6, jaw * 2.4 * 0.6 + 0.06));
    var JP = [[-6, 0], [6, 1], [20, 2], [32, 4], [36, 6], [28, 9], [12, 9], [0, 7], [-6, 4]];
    ctx.beginPath();
    curveThrough(ctx, JP, true);
    ctx.fillStyle = css(env.T('#0B1028'));
    ctx.fill();
    ctx.strokeStyle = css(env.T('#05081A'), 0.85);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = css(env.T('#DCE9F4'), 0.9);
    for (var lt = 0; lt < 3; lt++) {
      var ltx = 15 + lt * 6.5, lty = 1.6 + lt * 0.8;
      ctx.beginPath(); ctx.moveTo(ltx - 1.8, lty); ctx.lineTo(ltx + 1.8, lty); ctx.lineTo(ltx + 0.2, lty - 4.2); ctx.closePath(); ctx.fill();
    }
    curveStroke(ctx, [[-4, 5], [8, 9.6], [24, 9.6], [34, 7]], css(env.rim, 0.45), 1.4);
    ctx.restore();

    // ink whisker wisps trailing off the muzzle
    var wsw = Math.sin(t * 2.8 * calm + tx.phase) * 2.4 * calm;
    rfill(ctx, [[26, -8], [10, -20 + wsw * 0.4], [-8, -28 + wsw]], 3.4, 0.6, 1.2, css(env.T('#0C1230'), 0.9));
    rfill(ctx, [[18, 9], [2, 16 + wsw * 0.4], [-14, 20 + wsw]], 3.0, 0.6, 1.2, css(env.T('#0C1230'), 0.85));
    ctx.restore();

    // ---- spectral talons on the strike
    if (atk > 0.02) {
      ctx.save();
      ctx.translate(ox, oy);
      var a2 = Math.pow(atk, 0.8);
      for (var ci = 0; ci < 3; ci++) {
        var y0 = -52 + ci * 9;
        var pts2 = [[52 + ci * 4, y0], [84 + ci * 4, y0 + 3 + ci * 2], [112 + ci * 5, y0 + 16 + ci * 3]];
        rfill(ctx, pts2, 6.5 * a2, 0.6, 1.15, css(ci === 1 ? '#DFFCF8' : '#9FEDEB', Math.min(0.9, 0.8 * atk)));
        curveStroke(ctx, [[58 + ci * 4, y0 + 1], [86 + ci * 4, y0 + 4 + ci * 2], [108 + ci * 5, y0 + 14 + ci * 3]], css('#FFFFFF', 0.75 * atk), 1.6);
      }
      ctx.restore();
    }

    // ---- hit flash
    if (hit > 0.01) {
      addGlow(ctx, ox + 4, oy - 44, 62, env.T('#FFFFFF'), 0.4 * hit);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = css('#FFFFFF', 0.6 * hit);
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-30 + ox, -58 + oy); ctx.lineTo(-44 + ox, -68 + oy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10 + ox, -66 + oy); ctx.lineTo(18 + ox, -80 + oy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(44 + ox, -58 + oy); ctx.lineTo(58 + ox, -64 + oy); ctx.stroke();
      ctx.restore();
    }

    if (env.slow) {
      var fa3 = 0.5 + 0.25 * Math.sin(t * 4 * calm);
      frostGlyph(ctx, -44 + ox, -6, 4.2, fa3);
      frostGlyph(ctx, 30 + ox, -4, 4.6, fa3 * 0.9);
      frostGlyph(ctx, -6 + ox, -74 + oy, 3.6, fa3 * 0.85);
    }

    hpBrush(ctx, e, { y: -98, w: 48, h: 4.6, colA: '#9FEAE6', colB: '#E6FFFB', boss: false });
  }

  /* ================================================================
   *  ROOT WARDEN — antlered hollow guardian with ember heart (~155 px)
   * ================================================================ */

  function drawWardenFarArm(ctx, env, tx, ox, oy, wuE, atkE) {
    var calm = env.calm, t = env.t;
    var S = [-22 + ox, -84 + oy];
    var E = [-38 - 2 * wuE - 3 * atkE + ox, -66 + 2 * wuE + oy];
    var W = [-44 - 3 * wuE - 5 * atkE + ox, -48 + 3 * wuE + 4 * atkE + oy];
    barkLimb(ctx, [S, E], 18, 13, env, { dim: 0.72, lit: '#42528A', mid: '#1D2648', dark: '#0A0F22', rim: '#9FB9E8', rimA: 0.45, rimW: 2, rimTo: 0.75 });
    barkLimb(ctx, [E, W], 13, 9, env, { dim: 0.72, lit: '#3C4C82', mid: '#1B2344', dark: '#090E20', rim: '#9FB9E8', rimA: 0.45, rimW: 1.8, rimTo: 0.75 });
    // hooked broken claws curling down-in
    var ang = Math.atan2(W[1] - E[1], W[0] - E[0]);
    for (var i = 0; i < 2; i++) {
      var a0 = ang + (i ? 0.22 : -0.38);
      var mx = W[0] + Math.cos(a0) * 12, my = W[1] + Math.sin(a0) * 12;
      var ex2 = mx + Math.cos(a0 + 1.0) * 10, ey2 = my + Math.sin(a0 + 1.0) * 10;
      barkLimb(ctx, [W, [mx, my], [ex2, ey2]], 7, 1.8, env, { dim: 0.82, lit: '#4A588C', mid: '#20284C', dark: '#0A0F22', rim: '#DCE6F8', rimA: 0.45, rimW: 1.6, rimTo: 0.95 });
    }
    // moss wraps on the stump arm
    mossStrand(ctx, env, E[0] - 4, E[1] + 4, 20, 1.2 + ox * 0.02, t, calm, 0.74);
    mossStrand(ctx, env, W[0] - 2, W[1] + 3, 15, 2.4, t, calm, 0.74);
  }

  function drawWarden(ctx, s, e, env) {
    var tx = getTex('warden', e.id);
    var t = env.t, wu = env.windup, atk = env.attack, hit = env.hit;
    var calm = env.calm;
    var stride = num(e.stride, 0);
    var sLow = env.slow ? 0.38 : 1;
    var wuE = easeOutCubic(wu);
    var wuL = easeInOut(wu);
    var atkE = Math.pow(atk, 1.25);

    var fwd = -7 * wuE + 12 * atkE;
    var lift = 9 * wuE - 11 * atkE;
    var corePulse = 0.86 + 0.14 * Math.sin(t * 2.1 * calm + tx.phase) + 0.16 * wuE + 0.1 * atk;

    // ---- ground telegraph: ember fissures fanning out ahead of the slam
    var tele = clamp01(wu * 0.92 + atk);
    if (tele > 0.015) {
      var grow = 0.3 + 0.7 * wuE + 0.22 * atk;
      // warm pool
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(78, 9);
      ctx.scale(1, 30 / 82);
      var pg = ctx.createRadialGradient(0, 0, 0, 0, 0, 82);
      pg.addColorStop(0, css('#FF9A44', 0.16 * wu + 0.12 * wuE + 0.26 * atk));
      pg.addColorStop(1, css('#FF9A44', 0));
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(0, 0, 82, 0, TAU); ctx.fill();
      ctx.restore();

      for (var fi = 0; fi < tx.fissures.length; fi++) {
        var f = tx.fissures[fi];
        var pts = [], pi;
        for (pi = 0; pi < f.pts.length; pi++) {
          var q = f.pts[pi];
          pts.push([18 + (q[0] - 18) * grow, q[1]]);
        }
        rfill(ctx, pts, 8.2 * tele + 1.6, 1.2, 1.4, 'rgba(6,8,18,' + (0.56 * tele).toFixed(3) + ')');
        var fl = 0.78 + 0.22 * Math.sin(t * 7.5 * calm + fi * 1.4);
        var al = clamp01((0.34 * wu + 0.34 * wu * wu + 0.84 * atk) * fl);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        rfill(ctx, pts, 6.4 * (0.4 + 0.6 * tele) + 0.8, 0.7, 1.4, css('#FF9A44', al));
        rfill(ctx, pts, 2.8 * (0.4 + 0.6 * tele) + 0.4, 0.4, 1.4, css('#FFE7B0', Math.min(0.95, al * 1.3)));
        ctx.restore();
        if (wuE > 0.02 || atk > 0.02) {
          var tip = pts[pts.length - 1];
          addGlow(ctx, tip[0], tip[1] + 2, 8 + 8 * wuE + 12 * atk, env.T('#FFB866'), 0.24 * wuE + 0.5 * atk);
        }
      }
    }

    // ---- contact shadows + ember underglow
    groundShadow(ctx, fwd * 0.6 + 2, 2, 56, 14, 0.56);
    groundShadow(ctx, -31 + fwd * 0.2, 2, 22, 6.5, 0.42);
    groundShadow(ctx, 25 + fwd * 0.3, 2, 24, 7, 0.42);
    addGlow(ctx, 16 + fwd, 8, 58, env.T('#FF9A44'), 0.16 * corePulse, 0.42);

    // ---- body group
    ctx.save();
    ctx.scale(0.94, 0.94);
    ctx.translate(Math.sin(t * 74) * 2.6 * hit, 0);

    var stepPh = stride * 0.8 * sLow;
    var bLift = Math.max(0, Math.sin(stepPh)) * 3.5 * calm;
    var fLift = Math.max(0, Math.sin(stepPh + Math.PI)) * 4 * calm;
    var bSw = Math.sin(stepPh) * 3.5 * calm;
    var fSw = Math.sin(stepPh + Math.PI) * 4.5 * calm;

    // trailing back moss (drawn behind the torso so the roots are hidden)
    mossStrand(ctx, env, -34 + fwd * 0.5, -92 + lift, 38, 0.6, t, calm, 0.78);
    mossStrand(ctx, env, -38 + fwd * 0.5, -72 + lift, 48, 1.9, t, calm, 0.8);
    mossStrand(ctx, env, -28 + fwd * 0.4, -54 + lift, 30, 3.1, t, calm, 0.78);

    // far broken arm
    drawWardenFarArm(ctx, env, tx, fwd * 0.9, lift * 0.9, wuE, atkE);

    // ---- rear (far) leg + root toes
    var backPal = { dim: 0.72, lit: '#3F4F84', mid: '#1E2748', dark: '#0A0F22', rim: '#9FB9E8', rimA: 0.42, rimW: 2.2 };
    barkLimb(ctx, [[-18 + fwd * 0.25, -52 + lift * 0.3], [-31 + bSw * 0.4, -27 - bLift * 0.5], [-33 + bSw, -6 - bLift]], 32, 19, env, backPal);
    curveStroke(ctx, [[-26 + bSw * 0.3, -40 + lift * 0.2], [-30 + bSw * 0.5, -30 - bLift * 0.3], [-32 + bSw, -20 - bLift * 0.4]], css(tone(env, '#060A18', 0.72), 0.55), 1.8);
    rfill(ctx, [[-33 + bSw, -10 - bLift], [-50 + bSw, -4 - bLift * 0.4], [-64 + bSw, 0]], 13, 3.0, 1.15, css(tone(env, '#1D2648', 0.72)));
    rfill(ctx, [[-32 + bSw, -8 - bLift], [-30 + bSw, -1 - bLift * 0.2], [-33 + bSw, 3]], 12, 3.4, 1.05, css(tone(env, '#242F58', 0.72)));
    rfill(ctx, [[-34 + bSw, -8 - bLift], [-42 + bSw, -1], [-47 + bSw, 3]], 10, 2.6, 1.05, css(tone(env, '#1A2242', 0.72)));

    // ---- front (near) leg + splayed root toes
    barkLimb(ctx, [[15 + fwd * 0.35, -50 + lift * 0.35], [27 + fSw * 0.45, -27 - fLift * 0.5], [24 + fSw, -5 - fLift]], 34, 20, env, { lit: '#55689E', mid: '#242E56', dark: '#0C1226', rim: '#C6DCFF', rimA: 0.6, rimW: 2.6 });
    curveStroke(ctx, [[18 + fSw * 0.3, -40 + lift * 0.25], [23 + fSw * 0.5, -30 - fLift * 0.3], [26 + fSw * 0.8, -19 - fLift * 0.4]], css(tone(env, '#060A18', 1), 0.5), 1.8);
    curveStroke(ctx, [[30 + fSw * 0.3, -34 + lift * 0.25], [31 + fSw * 0.6, -22 - fLift * 0.4], [28 + fSw, -12 - fLift * 0.7]], css(tone(env, '#060A18', 1), 0.42), 1.4);
    rfill(ctx, [[24 + fSw, -9 - fLift], [42 + fSw, -3], [56 + fSw, 1]], 14, 3.2, 1.15, css(tone(env, '#29345F', 1)));
    rfill(ctx, [[24 + fSw, -7 - fLift], [27 + fSw, 0], [25 + fSw, 4]], 13, 3.6, 1.05, css(tone(env, '#313D6C', 1)));
    rfill(ctx, [[23 + fSw, -7 - fLift], [14 + fSw, -1], [8 + fSw, 3]], 11, 2.8, 1.05, css(tone(env, '#1D274B', 1)));

    // ---- torso group (follows the lunge / slam)
    ctx.save();
    ctx.translate(fwd, lift);

    // torso silhouette
    var TP = [[-36, -42], [-43, -58], [-41, -76], [-31, -95], [-15, -109], [4, -117], [23, -119], [40, -111], [51, -97], [54, -81], [48, -65], [39, -53], [27, -43], [9, -36], [-10, -35], [-25, -39]];
    ctx.beginPath();
    curveThrough(ctx, TP, true);
    var tg = ctx.createLinearGradient(-40, -116, 44, -36);
    tg.addColorStop(0, css(tone(env, '#5A6EA6', 1)));
    tg.addColorStop(0.28, css(tone(env, '#33406F', 1)));
    tg.addColorStop(0.62, css(tone(env, '#1B2445', 1)));
    tg.addColorStop(1, css(tone(env, '#0B1024', 1)));
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = css(tone(env, '#070A19', 1), 0.8);
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // carved bark cracks & moonlit bark strokes
    for (var ci = 0; ci < tx.cracks.length; ci++) {
      var ck = tx.cracks[ci];
      if (ck.lit) curveStroke(ctx, ck.pts, css(env.rim, ck.a), ck.w);
      else curveStroke(ctx, ck.pts, css(tone(env, '#060A18', 1), ck.a), ck.w);
    }

    // shelf fungi on the shoulder (tiny mint glow)
    ctx.fillStyle = css(tone(env, '#C9DCD7', 1), 0.92);
    ctx.beginPath(); ctx.ellipse(-11, -107, 6.5, 2.6, -0.35, 0, TAU); ctx.fill();
    ctx.fillStyle = css(tone(env, '#9FBDB8', 1), 0.92);
    ctx.beginPath(); ctx.ellipse(-17, -102, 5.0, 2.1, -0.2, 0, TAU); ctx.fill();
    addGlow(ctx, -12, -105, 13, env.T('#B9F5D0'), 0.22 * corePulse);

    // warm spill across the bark
    ctx.save();
    var sg = ctx.createRadialGradient(14, -77, 2, 14, -77, 64);
    sg.addColorStop(0, css(tone(env, '#FF9640', 1), Math.min(0.5, 0.22 * corePulse)));
    sg.addColorStop(1, css(tone(env, '#FF9640', 1), 0));
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(14, -77, 64, 0, TAU); ctx.fill();
    ctx.restore();

    // ember core cavity
    ctx.save();
    ctx.translate(14, -77);
    var cs = 1 + 0.05 * Math.sin(t * 2.3 * calm + tx.phase) + 0.14 * wuE + 0.09 * atk;
    ctx.scale(cs, cs);
    var CP = [[-12, -19], [-4, -23], [3, -17], [9, -23], [17, -16], [18, -4], [13, 4], [17, 12], [8, 19], [0, 16], [-7, 20], [-14, 11], [-10, 2], [-15, -8]];
    ctx.beginPath();
    curveThrough(ctx, CP, true);
    var cg = ctx.createRadialGradient(0, -2, 1, 0, 0, 24);
    cg.addColorStop(0, css(tone(env, '#FFF7DC', 1)));
    cg.addColorStop(0.22, css(tone(env, '#FFDF92', 1)));
    cg.addColorStop(0.48, css(tone(env, '#FFA94E', 1)));
    cg.addColorStop(0.76, css(tone(env, '#D65A22', 1)));
    cg.addColorStop(1, css(tone(env, '#4E160E', 1)));
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = css(tone(env, '#2A0B08', 1), 0.85);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    curveStroke(ctx, [[-13, -10], [-5, -6], [-2, 1], [-8, 7]], css(tone(env, '#3A110A', 1), 0.6), 2.2);
    curveStroke(ctx, [[16, 6], [9, 5], [5, 10], [10, 16]], css(tone(env, '#3A110A', 1), 0.55), 2.0);
    curveStroke(ctx, [[-4, 12], [0, 6], [-1, -4], [4, -10]], css(tone(env, '#FFFBE8', 1), 0.85), 2.4);
    curveStroke(ctx, [[8, 2], [11, -4], [8, -9]], css(tone(env, '#FFF3CC', 1), 0.7), 1.8);
    addGlow(ctx, 1, 0, 13, env.T('#FFF4D2'), 0.6 + 0.15 * Math.sin(t * 3.4 * calm));
    ctx.restore();

    // warm outer spill
    addGlow(ctx, 14, -77, 64 + 14 * wuE, env.T('#FF9648'), 0.16 * corePulse + 0.10 * wuE + 0.1 * atk);

    // bark plates peeling around the cavity
    var plates = [
      [[2, -96], [-10, -102], [-24, -100]],
      [[26, -94], [36, -92], [46, -84]],
      [[30, -66], [38, -58], [44, -48]],
      [[2, -56], [-8, -50], [-16, -44]],
      [[-8, -84], [-20, -86], [-32, -80]],
      [[22, -84], [34, -80], [44, -74]]
    ];
    for (var pl = 0; pl < plates.length; pl++) {
      barkLimb(ctx, plates[pl], 11, 4.5, env, { lit: '#2A355E', mid: '#1B2444', dark: '#090E20', rim: '#FFB866', rimA: 0.45 * corePulse, rimW: 1.8, rimSide: pl % 2 ? 'R' : 'L', rimTo: 0.9 });
    }

    // rising ember motes
    var m, my, mx2, ma;
    for (m = 0; m < 4; m++) {
      var rise = ((t * 14 + m * 23) % 34);
      my = -86 - rise;
      mx2 = 14 + Math.sin(t * 0.6 + m * 2.1) * (10 + rise * 0.25) + (m - 1.5) * 5;
      ma = (1 - rise / 34) * (0.55 + 0.25 * corePulse);
      addGlow(ctx, mx2, my, 4.5, env.T(m % 2 ? '#FFD27A' : '#FF9A44'), ma);
    }

    // ---- antlers (far then near)
    drawAntler(ctx, env,
      [[27, -111], [19, -123], [11, -135], [6, -147], [3, -158], [1, -168]], 8.5, 2.6,
      [
        { pts: [[19, -123], [8, -127], [-2, -131], [-9, -133]], w0: 5.5, w1: 1.4 },
        { pts: [[11, -135], [20, -145], [26, -155], [29, -163]], w0: 5, w1: 1.2 },
        { pts: [[6, -148], [-3, -158], [-9, -166]], w0: 4.6, w1: 1.1 }
      ], 0.62);

    drawAntler(ctx, env,
      [[35, -112], [41, -124], [49, -137], [57, -149], [61, -160], [65, -168]], 9.5, 3.0,
      [
        { pts: [[39, -120], [49, -121], [59, -126], [67, -130]], w0: 6, w1: 1.4 },
        { pts: [[47, -134], [39, -140], [31, -148], [25, -154]], w0: 5.8, w1: 1.3 },
        { pts: [[55, -146], [65, -148], [73, -154], [79, -158]], w0: 5.4, w1: 1.2 },
        { pts: [[60, -157], [55, -166], [51, -174]], w0: 4.8, w1: 1.2 }
      ], 1);
    // broken stub with pale scar
    barkLimb(ctx, [[52, -138], [57, -143]], 6.5, 5.5, env, { lit: '#59689E', mid: '#262E54', dark: '#0D1328', rim: '#C6DCFF', rimA: 0.5, rimW: 1.6, rimTo: 0.95 });
    rfill(ctx, [[54, -142], [57, -143], [59, -141]], 6.2, 0.8, 1, css(tone(env, '#D9E3F2', 1), 0.85));

    // moss on the antlers
    for (var am = 0; am < tx.antlerMoss.length; am++) {
      var ms = tx.antlerMoss[am];
      mossStrand(ctx, env, ms.x, ms.y, ms.len, ms.ph, t, calm, ms.dim);
    }

    // ---- head
    ctx.save();
    ctx.translate(34, -109);
    ctx.rotate(0.10 * wuE - 0.14 * atkE + 0.025 * Math.sin(t * 1.6 * calm + tx.phase));
    var HPW = [[-14, -8], [-4, -15], [8, -15], [20, -11], [32, -7], [46, -3], [56, 0], [54, 6], [44, 8], [30, 8], [16, 10], [2, 10], [-10, 6]];
    ctx.beginPath();
    curveThrough(ctx, HPW, true);
    var hgw = ctx.createLinearGradient(-8, -15, 14, 10);
    hgw.addColorStop(0, css(tone(env, '#5C6CA2', 1)));
    hgw.addColorStop(0.4, css(tone(env, '#2C365F', 1)));
    hgw.addColorStop(0.78, css(tone(env, '#111731', 1)));
    hgw.addColorStop(1, css(tone(env, '#0A0F22', 1)));
    ctx.fillStyle = hgw;
    ctx.fill();
    ctx.strokeStyle = css(tone(env, '#070A19', 1), 0.82);
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // brow rim light
    curveStroke(ctx, [[-10, -10], [2, -16], [16, -13], [32, -8], [46, -3], [55, 0]], css(env.rimHot, 0.62), 2.2);
    // cheek / snout grain
    curveStroke(ctx, [[-8, -3], [-3, 2], [2, 7]], css(tone(env, '#060A18', 1), 0.55), 1.6);
    curveStroke(ctx, [[8, -10], [14, -4], [12, 3]], css(tone(env, '#060A18', 1), 0.45), 1.3);
    curveStroke(ctx, [[37, -5], [42, 0], [40, 5]], css(tone(env, '#060A18', 1), 0.5), 1.3);
    curveStroke(ctx, [[48, -1], [52, 1], [51, 4]], css(tone(env, '#060A18', 1), 0.62), 1.6);

    // ember eyes
    var eyeGlow = 0.5 + 0.16 * wuE + 0.2 * atk + 0.06 * Math.sin(t * 3 * calm);
    addGlow(ctx, 20, -4, 10, env.T('#FFB55C'), eyeGlow);
    ctx.fillStyle = css(tone(env, '#120C0C', 1));
    ctx.beginPath(); ctx.ellipse(20, -4, 5.6, 3.4, -0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = css(tone(env, '#FFD27A', 1));
    ctx.beginPath(); ctx.ellipse(20.4, -3.8, 3.3, 1.8, -0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = css(tone(env, '#FFF2CC', 1));
    ctx.beginPath(); ctx.ellipse(21, -3.6, 1.5, 0.95, -0.15, 0, TAU); ctx.fill();

    addGlow(ctx, 30, -5, 7, env.T('#FFB55C'), eyeGlow * 0.75);
    ctx.fillStyle = css(tone(env, '#120C0C', 1));
    ctx.beginPath(); ctx.ellipse(30, -5, 3.6, 2.4, -0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = css(tone(env, '#FFD27A', 1));
    ctx.beginPath(); ctx.ellipse(30.2, -5, 2.0, 1.15, -0.2, 0, TAU); ctx.fill();

    // nostrils
    ctx.strokeStyle = css(tone(env, '#060A18', 1), 0.7);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(48, 1.4); ctx.lineTo(51.5, 2.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(46.5, 4.6); ctx.lineTo(49.5, 5.2); ctx.stroke();

    // moss beard
    var bdx = [2, 9, 17, 25];
    for (var bd = 0; bd < bdx.length; bd++) {
      mossStrand(ctx, env, bdx[bd], 8.5 + (bd % 2) * 1.2, 17 + (bd * 5) % 13, 0.8 + bd * 1.1, t, calm, 1);
    }
    ctx.restore();

    // ---- great arm (windup: raised high → slam: driven forward to the ground)
    var armRest = { e: [50, -70], w: [46, -36] };
    var armUp = { e: [52, -124], w: [68, -152] };
    var armSlam = { e: [66, -64], w: [92, -16] };
    var ex = lerp(armRest.e[0], armUp.e[0], wuL);
    var ey = lerp(armRest.e[1], armUp.e[1], wuL);
    var wx = lerp(armRest.w[0], armUp.w[0], wuL);
    var wy = lerp(armRest.w[1], armUp.w[1], wuL);
    ex = lerp(ex, armSlam.e[0], atkE); ey = lerp(ey, armSlam.e[1], atkE);
    wx = lerp(wx, armSlam.w[0], atkE); wy = lerp(wy, armSlam.w[1], atkE);
    var strain = Math.sin(t * 26 * calm) * 1.2 * wuE * (1 - atkE);
    ex += strain; wx += strain * 1.6;

    var shx = 34, shy = -98;
    var ux = ex - shx, uy = ey - shy, ul = Math.hypot(ux, uy) || 1;
    var unx = -uy / ul, uny = ux / ul;

    // jagged splinter shards on the elbow
    rfill(ctx, [[ex, ey], [ex - unx * 8 - ux / ul * 2, ey - uny * 8 - uy / ul * 2], [ex - unx * 13 - ux / ul * 13, ey - uny * 13 - uy / ul * 13]], 7, 1.0, 1.1, css(tone(env, '#1B2444', 1)));
    rfill(ctx, [[ex + ux * 0.12, ey + uy * 0.12], [ex + ux * 0.12 + unx * 11 - ux / ul * 2, ey + uy * 0.12 + uny * 11 - uy / ul * 2], [ex + ux * 0.12 + unx * 19 - ux / ul * 8, ey + uy * 0.12 + uny * 19 - uy / ul * 8]], 6, 0.9, 1.1, css(tone(env, '#232E56', 1)));

    // upper arm
    barkLimb(ctx, [[shx, shy], [lerp(shx, ex, 0.5) - 4, lerp(shy, ey, 0.5) + 2], [ex, ey]], 24, 17, env, { lit: '#5A6AA0', mid: '#28325A', dark: '#0C1227', rim: '#BCD2FA', rimA: 0.6, rimW: 2.4, rimTo: 0.9 });
    // forearm
    var fmx = (ex + wx) * 0.5 + 3, fmy = (ey + wy) * 0.5;
    var fux = wx - ex, fuy = wy - ey, ful = Math.hypot(fux, fuy) || 1;
    var fnx = -fuy / ful, fny = fux / ful;
    rfill(ctx, [[fmx, fmy], [fmx - fnx * 8 - fux / ful * 2, fmy - fny * 8 - fuy / ful * 2], [fmx - fnx * 14 - fux / ful * 10, fmy - fny * 14 - fuy / ful * 10]], 6.5, 0.9, 1.1, css(tone(env, '#1B2444', 1)));
    barkLimb(ctx, [[ex, ey], [fmx, fmy], [wx, wy]], 17, 11, env, { lit: '#56669C', mid: '#252F58', dark: '#0B1025', rim: '#BCD2FA', rimA: 0.58, rimW: 2.2, rimTo: 0.88 });

    // dark grain on the arm
    curveStroke(ctx, [[lerp(shx, ex, 0.2), lerp(shy, ey, 0.2) - 2], [lerp(shx, ex, 0.5), lerp(shy, ey, 0.5) - 3], [lerp(shx, ex, 0.8), lerp(shy, ey, 0.8) - 1]], css(tone(env, '#060A18', 1), 0.5), 1.8);
    curveStroke(ctx, [[lerp(ex, wx, 0.15) + 1, lerp(ey, wy, 0.15) + 2], [fmx + 1, fmy + 2], [lerp(ex, wx, 0.85) + 1, lerp(ey, wy, 0.85) + 2]], css(tone(env, '#060A18', 1), 0.48), 1.6);

    // talons
    var fa = Math.atan2(wy - ey, wx - ex);
    var raise = wuL * (1 - 0.5 * atkE);
    for (var ti = 0; ti < 3; ti++) {
      var ta = fa + (ti - 1) * (0.42 + 0.18 * raise) - 0.12 * atkE;
      var tl = 24 + ti * 3 + 4 * raise;
      var tx1 = wx + Math.cos(ta) * tl, ty1 = wy + Math.sin(ta) * tl;
      var cxm = wx + Math.cos(ta + 0.35) * tl * 0.55, cym = wy + Math.sin(ta + 0.35) * tl * 0.55;
      barkLimb(ctx, [[wx, wy], [cxm, cym], [tx1, ty1]], 8.5 - ti, 2.4, env, { lit: '#4E5E92', mid: '#202A50', dark: '#0A0F24', rim: '#FFD9A0', rimA: 0.5, rimW: 1.8, rimTo: 0.9 });
      rfill(ctx, [[lerp(cxm, tx1, 0.55), lerp(cym, ty1, 0.55)], [tx1, ty1]], 5.5 - ti * 0.6, 0.7, 1, css(tone(env, '#E6D8C2', 1), 0.92));
      if (wuE > 0.2) addGlow(ctx, tx1, ty1, 6.5, env.T('#FFC27A'), 0.4 * wuE * (1 - 0.4 * atkE));
    }

    // shoulder pauldron blending the joint
    rfill(ctx, [[shx - 10, shy + 4], [shx - 2, shy - 11], [shx + 12, shy - 8], [shx + 14, shy + 6], [shx + 2, shy + 12]], 18, 9, 0.8, css(tone(env, '#2A365E', 1)));
    curveStroke(ctx, [[shx - 7, shy - 3], [shx - 2, shy - 10], [shx + 9, shy - 8]], css(env.rim, 0.62), 2.2);
    curveStroke(ctx, [[shx - 4, shy + 6], [shx + 3, shy + 8], [shx + 10, shy + 3]], css(tone(env, '#060A18', 1), 0.55), 1.6);

    // moss trailing from the elbow, forearm and shoulder
    mossStrand(ctx, env, ex - 6, ey + 4, 27, 0.3, t, calm, 1);
    mossStrand(ctx, env, fmx - 3, fmy + 2, 33, 1.5, t, calm, 1);
    mossStrand(ctx, env, wx - 5, wy + 1, 20, 2.6, t, calm, 1);
    mossStrand(ctx, env, -20, -108, 26, 2.0, t, calm, 1);
    mossStrand(ctx, env, -30, -94, 40, 1.1, t, calm, 1);
    mossStrand(ctx, env, -33, -74, 30, 3.4, t, calm, 0.94);

    ctx.restore(); // torso group

    // ---- attack burst: jagged root spears erupting along the fissures
    if (atk > 0.02) {
      var burst = Math.pow(atk, 0.8);
      var sites = [[56, 1, 46, 0.9], [86, 6, 62, 1.0], [116, 2, 40, 0.85], [136, 10, 26, 0.7]];
      for (var bi2 = 0; bi2 < sites.length; bi2++) {
        var st = sites[bi2];
        var hgt = st[2] * burst * (0.6 + 0.4 * easeOutCubic(atk));
        var bx = st[0] + fwd * 0.5, by = st[1];
        var lean = 10 + bi2 * 2;
        barkLimb(ctx, [[bx, by], [bx + lean * 0.4, by - hgt * 0.55], [bx + lean, by - hgt]], st[3] * 15, 2.2, env, { lit: '#6A4E48', mid: '#2E2942', dark: '#120F22', rim: '#FFC078', rimA: 0.75, rimW: 2.2, rimTo: 0.95 });
        rfill(ctx, [[bx + 1, by - 2], [bx + lean * 0.4, by - hgt * 0.5], [bx + lean * 0.86, by - hgt * 0.94]], 4.5 * burst, 0.7, 1.1, css(env.T('#FFB866'), 0.85 * burst));
        addGlow(ctx, bx + lean * 0.8, by - hgt * 0.8, 22 + hgt * 0.2, env.T('#FF9648'), 0.35 * burst);
        for (var mi = 0; mi < 2; mi++) {
          var mt = ((t * 1.9 + bi2 * 0.37 + mi * 0.5) % 1);
          addGlow(ctx, bx + lean * 0.6 + mt * 26, by - hgt * 0.6 - mt * 30, 4.5, env.T('#FFE7B0'), 0.6 * burst * (1 - mt));
        }
      }
      addGlow(ctx, 84 + fwd * 0.5, 6, 70, env.T('#FFB866'), 0.22 * burst, 0.36);
    }

    // ---- hit flash
    if (hit > 0.01) {
      addGlow(ctx, fwd + 6, lift - 78, 88, env.T('#FFFFFF'), 0.36 * hit);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = css('#FFFFFF', 0.55 * hit);
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(fwd - 34, lift - 122); ctx.lineTo(fwd - 50, lift - 138); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fwd + 44, lift - 126); ctx.lineTo(fwd + 60, lift - 144); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fwd - 42, lift - 70); ctx.lineTo(fwd - 60, lift - 64); ctx.stroke();
      ctx.restore();
    }

    // ---- slow frost marks
    if (env.slow) {
      var fa4 = 0.5 + 0.25 * Math.sin(t * 4 * calm);
      frostGlyph(ctx, -42 + fwd, -96 + lift, 6.5, fa4);
      frostGlyph(ctx, 62 + fwd, -150 + lift, 5.5, fa4 * 0.9);
      frostGlyph(ctx, 46 + fwd, -40 + lift, 5, fa4 * 0.85);
      frostGlyph(ctx, -46, -10, 5.5, fa4 * 0.9);
    }

    // ---- boss health brush (always readable)
    hpBrush(ctx, e, { y: -184, w: 136, h: 7.2, boss: true, colA: '#FF8A3C', colB: '#FFE7B0', bend: -2.2 });

    ctx.restore(); // body group
  }

  /* ================================================================
   *  PUBLIC ENTRY
   * ================================================================ */

  HL.enemy = function (ctx, s, enemy) {
    if (!ctx || !s || !enemy) return;
    var kind = enemy.kind;
    if (kind !== 'moth' && kind !== 'hound' && kind !== 'warden') return;
    var env = buildEnv(s, enemy);
    var x = num(enemy.x, 0), y = num(enemy.y, 532);
    ctx.save();
    try {
      ctx.translate(x, y);
      ctx.scale(env.zoom * env.face, env.zoom);
      if (kind === 'moth') drawMoth(ctx, s, enemy, env);
      else if (kind === 'hound') drawHound(ctx, s, enemy, env);
      else drawWarden(ctx, s, enemy, env);
    } finally {
      ctx.restore();
    }
  };
})();
