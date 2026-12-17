/*! Hollowlight — Knight unit (HL.knight)
 *  Painterly Canvas 2D hero renderer: steel plate, closed visor helm, brass filigree,
 *  wind-blown crimson scarf, swinging caged lantern, bright arming sword, swing trail,
 *  dash afterimages, hit feedback, defeat/victory poses and depth scaling.
 *  Offline, stateless, no external assets, no readbacks. Exposes only HL.knight.
 */
(function () {
  'use strict';

  var HL = (window.HL = window.HL || {});
  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, v) { var t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')'; }

  function linGrad(ctx, x, y, dx, dy, stops) {
    if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) dx = 0.001;
    var g = ctx.createLinearGradient(x, y, x + dx, y + dy);
    for (var i = 0; i < stops.length; i++) {
      var s = stops[i];
      g.addColorStop(clamp01(s[0]), rgba(s[1], s[2] == null ? 1 : s[2]));
    }
    return g;
  }

  function tracePoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function strokeLine(ctx, pts, color, w, cap) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = cap || 'round'; ctx.lineJoin = 'round';
    ctx.stroke();
  }
  function addSpiral(ctx, cx, cy, r0, r1, a0, turns, dir) {
    var N = 18;
    for (var i = 0; i <= N; i++) {
      var k = i / N, a = a0 + dir * turns * TAU * k, r = lerp(r0, r1, k);
      var px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r * 0.88;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
  }
  function addCircle(ctx, cx, cy, r) {
    ctx.moveTo(cx + r, cy);
    ctx.arc(cx, cy, r, 0, TAU);
  }
  function strokeFiligree(ctx, P, build, alpha, lw) {
    var cols = [P.brassLo, P.brassMid, P.brassHi];
    var ws = [lw == null ? 1.7 : lw, lw == null ? 1.0 : lw * 0.6, lw == null ? 0.48 : lw * 0.3];
    var al = [0.95, 0.95, 0.9];
    var a = alpha == null ? 1 : alpha;
    for (var i = 0; i < 3; i++) {
      ctx.save();
      ctx.beginPath();
      build(ctx);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = ws[i]; ctx.strokeStyle = rgba(cols[i], al[i] * a);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- palettes
  var PAL_VALLEY = {
    hi: hex('#e9edf4'), mid: hex('#8d9bb9'), lo: hex('#3e4b71'), deep: hex('#192146'), ink: hex('#0e0d1c'), edge: hex('#cfe0ff'),
    scarfHi: hex('#ffa868'), scarfMid: hex('#d93a2e'), scarfLo: hex('#8f1b29'), scarfDeep: hex('#4a1020'),
    brassHi: hex('#ffe6a0'), brassMid: hex('#d39a48'), brassLo: hex('#744c24'),
    leatherHi: hex('#a8744a'), leatherMid: hex('#6a4128'), leatherLo: hex('#361e18'),
    glow: hex('#ffa850'), shadowTint: hex('#2a3358')
  };
  var PAL_NIGHT = {
    hi: hex('#dbe6fb'), mid: hex('#7488b4'), lo: hex('#2e3c6a'), deep: hex('#111a3e'), ink: hex('#070a1a'), edge: hex('#bcd4ff'),
    scarfHi: hex('#ff8464'), scarfMid: hex('#c9323a'), scarfLo: hex('#7e162b'), scarfDeep: hex('#360c20'),
    brassHi: hex('#ffe39a'), brassMid: hex('#bf8c42'), brassLo: hex('#684424'),
    leatherHi: hex('#8f6a4a'), leatherMid: hex('#523628'), leatherLo: hex('#241820'),
    glow: hex('#ff9e4c'), shadowTint: hex('#1c2a55')
  };
  var PAL_DAWN = {
    hi: hex('#f7efe2'), mid: hex('#a29fba'), lo: hex('#535a86'), deep: hex('#262b54'), ink: hex('#12101e'), edge: hex('#ffe4c4'),
    scarfHi: hex('#ffb478'), scarfMid: hex('#de4532'), scarfLo: hex('#94202e'), scarfDeep: hex('#5a1424'),
    brassHi: hex('#ffecb0'), brassMid: hex('#e0a94f'), brassLo: hex('#825626'),
    leatherHi: hex('#b47e4e'), leatherMid: hex('#6f4529'), leatherLo: hex('#3a2218'),
    glow: hex('#ffb058'), shadowTint: hex('#3a3558')
  };
  function mixPal(a, b, t) {
    var out = {};
    for (var k in a) out[k] = mixc(a[k], b[k], t);
    return out;
  }
  function buildPal(night, dawn) {
    var P = mixPal(PAL_VALLEY, PAL_NIGHT, night);
    if (dawn > 0) P = mixPal(P, PAL_DAWN, dawn * 0.9);
    return P;
  }
  function farPal(P) {
    var F = {}, k;
    for (k in P) F[k] = mixc(mixc(P[k], P.shadowTint, 0.32), [10, 12, 28], 0.14);
    return F;
  }

  // ---------------------------------------------------------------- sprites
  var SPR = null;
  function sprites() {
    if (SPR) return SPR;
    var S = { glow: null, shadow: null };
    if (typeof document !== 'undefined' && document.createElement) {
      try {
        var c = document.createElement('canvas'); c.width = c.height = 128;
        var g = c.getContext('2d');
        if (g) {
          var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
          gr.addColorStop(0, 'rgba(255,228,176,0.95)');
          gr.addColorStop(0.2, 'rgba(255,184,100,0.62)');
          gr.addColorStop(0.52, 'rgba(255,142,62,0.22)');
          gr.addColorStop(1, 'rgba(255,120,40,0)');
          g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
          S.glow = c;
        }
        var c2 = document.createElement('canvas'); c2.width = c2.height = 128;
        var g2 = c2.getContext('2d');
        if (g2) {
          var gr2 = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
          gr2.addColorStop(0, 'rgba(8,10,26,0.88)');
          gr2.addColorStop(0.5, 'rgba(8,10,26,0.48)');
          gr2.addColorStop(1, 'rgba(8,10,26,0)');
          g2.fillStyle = gr2; g2.fillRect(0, 0, 128, 128);
          S.shadow = c2;
        }
      } catch (e) { S.glow = null; S.shadow = null; }
    }
    SPR = S;
    return S;
  }
  function glowAt(ctx, gx, gy, r, alpha, rx, ry) {
    if (alpha <= 0.002 || r <= 0) return;
    var S = sprites();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp01(alpha);
    if (S.glow) {
      var w = rx == null ? r : rx, h = ry == null ? r : ry;
      ctx.drawImage(S.glow, gx - w, gy - h, w * 2, h * 2);
    } else {
      var gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
      gr.addColorStop(0, rgba([255, 224, 168], 0.8));
      gr.addColorStop(0.5, rgba([255, 152, 74], 0.3));
      gr.addColorStop(1, rgba([255, 120, 40], 0));
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(gx, gy, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- pose tables
  var IDLE_KEY = { hx: 5.0, hy: 58.5, ang: -0.50, lunge: 0.0, lean: 0.050, crouch: 0.0 };
  var ATK_KEYS = [
    { u: 0.00, hx: 5.0, hy: 58.5, ang: -0.50, lunge: 0.0, lean: 0.050, crouch: 0.0 },
    { u: 0.14, hx: -3.5, hy: 76.0, ang: 1.45, lunge: -2.4, lean: -0.05, crouch: 1.4 },
    { u: 0.22, hx: 1.0, hy: 91.0, ang: 2.22, lunge: -3.4, lean: -0.09, crouch: 0.8 },
    { u: 0.32, hx: 16.5, hy: 89.0, ang: 0.38, lunge: 3.0, lean: 0.155, crouch: 2.4 },
    { u: 0.42, hx: 25.0, hy: 71.0, ang: -0.56, lunge: 7.4, lean: 0.235, crouch: 3.4 },
    { u: 0.52, hx: 22.0, hy: 55.0, ang: -1.12, lunge: 6.4, lean: 0.195, crouch: 2.9 },
    { u: 0.72, hx: 9.8, hy: 56.5, ang: -0.84, lunge: 1.7, lean: 0.085, crouch: 0.8 },
    { u: 0.90, hx: 5.6, hy: 58.3, ang: -0.54, lunge: 0.15, lean: 0.052, crouch: 0.0 },
    { u: 1.00, hx: 5.0, hy: 58.5, ang: -0.50, lunge: 0.0, lean: 0.050, crouch: 0.0 }
  ];
  function sampleKeys(u) {
    u = clamp01(u);
    var i = 0;
    while (i < ATK_KEYS.length - 2 && u > ATK_KEYS[i + 1].u) i++;
    var a = ATK_KEYS[i], b = ATK_KEYS[i + 1];
    var k = smooth(0, 1, (u - a.u) / (b.u - a.u));
    return {
      hx: lerp(a.hx, b.hx, k), hy: lerp(a.hy, b.hy, k), ang: lerp(a.ang, b.ang, k),
      lunge: lerp(a.lunge, b.lunge, k), lean: lerp(a.lean, b.lean, k), crouch: lerp(a.crouch, b.crouch, k)
    };
  }

  // ---------------------------------------------------------------- rig helpers
  function solveIK(sx, sy, hx, hy, L1, L2, bend) {
    var dx = hx - sx, dy = hy - sy;
    var d = hyp(dx, dy);
    if (d < 0.001) { dx = 0.001; d = 0.001; }
    var reach = (L1 + L2) * 0.992;
    if (d > reach) { var k2 = reach / d; hx = sx + dx * k2; hy = sy + dy * k2; dx = hx - sx; dy = hy - sy; d = reach; }
    var base = Math.atan2(dy, dx);
    var ca = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    var ka = base + bend * Math.acos(ca);
    return { x: sx + Math.cos(ka) * L1, y: sy + Math.sin(ka) * L1, hx: hx, hy: hy };
  }
  function torsoPt(px, py, lean, lx, ly) {
    var c = Math.cos(lean), s = Math.sin(lean);
    return [px + lx * c + ly * s, py - lx * s + ly * c];
  }

  function limbPlate(ctx, P, x0, y0, x1, y1, w0, w1, band, lw) {
    var dx = x1 - x0, dy = y1 - y0, L = hyp(dx, dy);
    if (L < 0.05) return;
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(Math.atan2(dy, dx));
    var wm = (w0 + w1) * 0.5;
    var g = linGrad(ctx, 0, wm, 0, -2 * wm, [
      [0, P.hi, 1], [0.2, P.hi, 1], [0.46, P.mid, 1], [0.82, P.lo, 1], [1, P.deep, 1]
    ]);
    ctx.beginPath();
    ctx.moveTo(0.16 * L, w0); ctx.lineTo(0.84 * L, w1); ctx.quadraticCurveTo(L, w1, L, w1 * 0.42);
    ctx.lineTo(L, -w1 * 0.42); ctx.quadraticCurveTo(L, -w1, 0.84 * L, -w1); ctx.lineTo(0.16 * L, -w0);
    ctx.quadraticCurveTo(0, -w0, 0, -w0 * 0.42); ctx.lineTo(0, w0 * 0.42); ctx.quadraticCurveTo(0, w0, 0.16 * L, w0);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.84); ctx.lineWidth = lw || 1.05; ctx.lineJoin = 'round'; ctx.stroke();
    // painterly front highlight
    ctx.beginPath(); ctx.moveTo(0.16 * L, w0 * 0.62); ctx.lineTo(0.82 * L, w1 * 0.58);
    ctx.strokeStyle = rgba(mixc(P.hi, [220, 232, 252], 0.28), 0.85); ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.stroke();
    // cool reflected sliver on shadow side
    ctx.beginPath(); ctx.moveTo(0.2 * L, -w0 * 0.74); ctx.lineTo(0.76 * L, -w1 * 0.7);
    ctx.strokeStyle = rgba(P.edge, 0.34); ctx.lineWidth = 0.85; ctx.stroke();
    if (band) {
      var bx = 0.22 * L, bw = lerp(w0, w1, 0.22);
      ctx.strokeStyle = rgba(P.ink, 0.55); ctx.lineWidth = 3.1;
      ctx.beginPath(); ctx.moveTo(bx, bw * 0.86); ctx.lineTo(bx + 0.02 * L, -bw * 0.86); ctx.stroke();
      ctx.strokeStyle = rgba(P.brassLo, 0.98); ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(bx, bw * 0.84); ctx.lineTo(bx + 0.02 * L, -bw * 0.84); ctx.stroke();
      ctx.strokeStyle = rgba(P.brassHi, 0.92); ctx.lineWidth = 0.75;
      ctx.beginPath(); ctx.moveTo(bx - 0.35, bw * 0.72); ctx.lineTo(bx - 0.3, bw * 0.1); ctx.stroke();
    }
    ctx.restore();
  }

  function drawKnee(ctx, P, kx, ky, ang, sc) {
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(ang);
    ctx.scale(sc, sc);
    var g = ctx.createRadialGradient(1.2, 2.0, 0.4, 0, 0, 6.8);
    g.addColorStop(0, rgba(P.hi, 1)); g.addColorStop(0.45, rgba(P.mid, 1)); g.addColorStop(1, rgba(P.deep, 1));
    ctx.beginPath();
    ctx.moveTo(-4.6, -3.6); ctx.quadraticCurveTo(-5.2, 0, -3.4, 3.4);
    ctx.quadraticCurveTo(-0.5, 5.2, 3.2, 4.0); ctx.quadraticCurveTo(6.6, 2.6, 6.6, 0.2);
    ctx.quadraticCurveTo(5.4, -2.6, 2.4, -3.8); ctx.quadraticCurveTo(-1.4, -4.9, -4.6, -3.6);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.86); ctx.lineWidth = 1.05 / sc; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2.6, 3.1); ctx.quadraticCurveTo(0.6, 4.2, 4.2, 1.8);
    ctx.strokeStyle = rgba(P.hi, 0.9); ctx.lineWidth = 1.25 / sc; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0.1, 0.1, 1.15, 0, TAU); ctx.fillStyle = rgba(P.brassMid, 1); ctx.fill();
    ctx.beginPath(); ctx.arc(-0.2, 0.4, 0.45, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.95); ctx.fill();
    ctx.restore();
  }

  function drawBoot(ctx, P, ax, ay, pitch) {
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(pitch);
    var g = linGrad(ctx, 0, 7, 0, -8.5, [
      [0, P.leatherHi, 1], [0.4, P.leatherMid, 1], [1, P.leatherLo, 1]
    ]);
    ctx.beginPath();
    ctx.moveTo(-4.5, 0.4);
    ctx.quadraticCurveTo(-5.5, 3.4, -4.2, 6.4);
    ctx.quadraticCurveTo(-2.0, 7.6, 1.0, 6.6);
    ctx.quadraticCurveTo(4.6, 5.4, 8.4, 4.0);
    ctx.quadraticCurveTo(11.2, 3.4, 12.8, 3.4);
    ctx.quadraticCurveTo(12.4, 1.4, 10.2, 0.2);
    ctx.lineTo(3.8, -0.2);
    ctx.quadraticCurveTo(1.0, -0.4, -0.6, -0.1);
    ctx.quadraticCurveTo(-3.4, -0.4, -4.5, 0.4);
    ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.88); ctx.lineWidth = 1.05; ctx.lineJoin = 'round'; ctx.stroke();
    // steel sabaton plates clipped inside boot silhouette
    ctx.save();
    ctx.clip();
    var sg = linGrad(ctx, 0, 5.5, 0, -5.5, [[0, P.hi, 1], [0.4, P.mid, 1], [1, P.lo, 1]]);
    ctx.beginPath();
    ctx.moveTo(6.6, 5.0); ctx.lineTo(11.6, 3.8); ctx.lineTo(13.0, 3.4); ctx.lineTo(12.4, 1.4);
    ctx.lineTo(10.0, 0.4); ctx.lineTo(5.8, 0.6); ctx.closePath();
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.75); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1.2, 6.8); ctx.lineTo(6.6, 5.0); ctx.lineTo(6.8, 1.4); ctx.lineTo(2.4, 2.2); ctx.closePath();
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.75); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.2, 6.3); ctx.lineTo(5.8, 5.0);
    ctx.strokeStyle = rgba(P.hi, 0.9); ctx.lineWidth = 1.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7.8, 4.4); ctx.lineTo(11.4, 3.4);
    ctx.strokeStyle = rgba(P.hi, 0.85); ctx.lineWidth = 0.9; ctx.stroke();
    // ankle strap + brass buckle
    ctx.beginPath(); ctx.moveTo(0.6, 7.4); ctx.lineTo(1.4, 1.0);
    ctx.strokeStyle = rgba(P.leatherLo, 0.95); ctx.lineWidth = 1.7; ctx.stroke();
    ctx.beginPath(); ctx.arc(1.1, 4.4, 0.85, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.95); ctx.fill();
    ctx.restore();
    // toe highlight + sole
    ctx.beginPath(); ctx.moveTo(9.0, 4.0); ctx.quadraticCurveTo(11.0, 3.6, 12.6, 3.4);
    ctx.strokeStyle = rgba(P.edge, 0.6); ctx.lineWidth = 0.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4.3, 0.25); ctx.lineTo(10.2, 0.2);
    ctx.strokeStyle = rgba(P.ink, 0.85); ctx.lineWidth = 1.7; ctx.stroke();
    ctx.restore();
  }

  function drawLeg(ctx, P, hip, ax, ay, pitch) {
    var sol = solveIK(hip[0], hip[1], ax, ay, 22.5, 23.0, 1);
    var kx = sol.x, ky = sol.y;
    ax = sol.hx; ay = sol.hy;
    // padded under-gambeson
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(mixc(P.deep, P.ink, 0.3), 1);
    ctx.lineWidth = 12.5;
    ctx.beginPath(); ctx.moveTo(hip[0], hip[1] + 2); ctx.lineTo(kx, ky); ctx.stroke();
    var tdx = kx - hip[0], tdy = ky - hip[1];
    limbPlate(ctx, P, hip[0] + tdx * 0.02, hip[1] + tdy * 0.02, hip[0] + tdx * 0.86, hip[1] + tdy * 0.86, 5.7, 4.5, 0, 1.05);
    // cuisse articulation line
    limbPlate(ctx, P, lerp(hip[0], kx, 0.52), lerp(hip[1], ky, 0.52), lerp(hip[0], kx, 0.82), lerp(hip[1], ky, 0.82), 4.9, 4.4, 0, 0.85);
    var sdx = ax - kx, sdy = ay - ky;
    limbPlate(ctx, P, kx + sdx * 0.10, ky + sdy * 0.10, kx + sdx * 0.95, ky + sdy * 0.95, 4.9, 3.3, 1, 1.0);
    drawKnee(ctx, P, kx, ky, 0.16, 1.0);
    drawBoot(ctx, P, ax, ay, pitch);
    return { kx: kx, ky: ky, ax: ax, ay: ay };
  }

  function drawArm(ctx, P, Sx, Sy, Hx, Hy, bend, band, handAng) {
    var sol = solveIK(Sx, Sy, Hx, Hy, 14.2, 14.8, bend);
    var ex = sol.x, ey = sol.y, hx = sol.hx, hy = sol.hy;
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(mixc(P.deep, P.ink, 0.3), 1);
    ctx.lineWidth = 9.4;
    ctx.beginPath(); ctx.moveTo(Sx, Sy); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    limbPlate(ctx, P, lerp(Sx, ex, 0.10), lerp(Sy, ey, 0.10), lerp(Sx, ex, 0.86), lerp(Sy, ey, 0.86), 4.5, 3.8, 0, 1.0);
    limbPlate(ctx, P, lerp(ex, hx, 0.10), lerp(ey, hy, 0.10), lerp(ex, hx, 0.92), lerp(ey, hy, 0.92), 4.2, 3.0, band ? 1 : 0, 0.98);
    drawKnee(ctx, P, ex, ey, Math.atan2(ey - Sy, ex - Sx) + 1.3, 0.74);
    // gauntlet: flared cuff + fist
    var ang = handAng == null ? Math.atan2(hy - ey, hx - ex) : handAng;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    var g = linGrad(ctx, 0, 4.2, 0, -8.4, [[0, P.hi, 1], [0.3, P.mid, 1], [0.8, P.lo, 1], [1, P.deep, 1]]);
    ctx.beginPath();
    ctx.moveTo(-3.0, 4.9); ctx.lineTo(2.2, 3.6); ctx.quadraticCurveTo(3.8, 3.4, 4.0, 1.8);
    ctx.lineTo(4.0, -1.8); ctx.quadraticCurveTo(3.8, -3.4, 2.2, -3.6); ctx.lineTo(-3.0, -4.9);
    ctx.quadraticCurveTo(-1.6, 0, -3.0, 4.9); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.86); ctx.lineWidth = 1.0; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2.4, 4.2); ctx.quadraticCurveTo(-1.2, 0, -2.4, -4.2);
    ctx.strokeStyle = rgba(P.brassLo, 0.95); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2.2, 3.6); ctx.quadraticCurveTo(-1.1, 0.4, -2.2, -2.0);
    ctx.strokeStyle = rgba(P.brassHi, 0.85); ctx.lineWidth = 0.55; ctx.stroke();
    // knuckle block
    var gf = linGrad(ctx, 0, 3.4, 0, -6.8, [[0, P.hi, 1], [0.35, P.mid, 1], [1, P.lo, 1]]);
    ctx.beginPath();
    ctx.moveTo(2.6, 3.3); ctx.quadraticCurveTo(6.4, 3.5, 8.2, 2.2); ctx.quadraticCurveTo(9.0, 0, 8.0, -2.2);
    ctx.quadraticCurveTo(6.2, -3.5, 2.6, -3.3); ctx.closePath();
    ctx.fillStyle = gf; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.86); ctx.lineWidth = 0.95; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4.4, 2.4); ctx.lineTo(7.4, 1.5);
    ctx.strokeStyle = rgba(P.hi, 0.9); ctx.lineWidth = 1.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4.2, 0.2); ctx.lineTo(4.6, -2.6);
    ctx.strokeStyle = rgba(P.ink, 0.5); ctx.lineWidth = 0.7; ctx.stroke();
    ctx.beginPath(); ctx.arc(4.6, 2.2, 0.55, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.95); ctx.fill();
    ctx.restore();
    return { ex: ex, ey: ey, hx: hx, hy: hy, ang: ang };
  }

  // ---------------------------------------------------------------- sword
  function drawSword(ctx, P, R, hx, hy, ang) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    // grip
    var gg = linGrad(ctx, 0, 1.9, 0, -3.8, [[0, P.leatherHi, 1], [0.45, P.leatherMid, 1], [1, P.leatherLo, 1]]);
    ctx.beginPath();
    ctx.moveTo(-4.2, 1.9); ctx.lineTo(1.8, 1.9); ctx.quadraticCurveTo(2.4, 0, 1.8, -1.9); ctx.lineTo(-4.2, -1.9);
    ctx.quadraticCurveTo(-4.8, 0, -4.2, 1.9); ctx.closePath();
    ctx.fillStyle = gg; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.85); ctx.lineWidth = 0.9; ctx.stroke();
    for (var w = 0; w < 3; w++) {
      var wx = -3.2 + w * 1.6;
      ctx.beginPath(); ctx.moveTo(wx, 1.8); ctx.lineTo(wx + 0.5, -1.8);
      ctx.strokeStyle = rgba(P.brassLo, 0.95); ctx.lineWidth = 1.1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(wx - 0.2, 1.4); ctx.lineTo(wx + 0.2, -0.2);
      ctx.strokeStyle = rgba(P.brassHi, 0.8); ctx.lineWidth = 0.45; ctx.stroke();
    }
    // pommel
    var pg = ctx.createRadialGradient(-6.2, 0.8, 0.3, -5.6, 0, 3.2);
    pg.addColorStop(0, rgba(P.brassHi, 1)); pg.addColorStop(0.5, rgba(P.brassMid, 1)); pg.addColorStop(1, rgba(P.brassLo, 1));
    ctx.beginPath(); ctx.arc(-5.6, 0, 2.75, 0, TAU); ctx.fillStyle = pg; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.85); ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath(); ctx.arc(-6.1, 0.7, 0.7, 0, TAU); ctx.fillStyle = rgba(mixc(P.glow, [255, 255, 255], 0.4), 0.95); ctx.fill();
    // crossguard quillons (curved, 3-pass brass)
    function quillon() {
      ctx.moveTo(3.4, 6.6); ctx.quadraticCurveTo(0.8, 3.8, 2.4, 0.6); ctx.quadraticCurveTo(0.8, -3.8, 3.4, -6.6);
      ctx.moveTo(3.4, 6.6); ctx.quadraticCurveTo(4.4, 5.2, 4.6, 3.6);
      ctx.moveTo(3.4, -6.6); ctx.quadraticCurveTo(4.4, -5.2, 4.6, -3.6);
    }
    var qCols = [P.ink, P.brassLo, P.brassMid, P.brassHi], qW = [5.0, 3.4, 1.9, 0.75], qA = [0.85, 0.98, 0.98, 0.9];
    for (var q = 0; q < 4; q++) {
      ctx.save(); ctx.beginPath(); quillon(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = qW[q]; ctx.strokeStyle = rgba(qCols[q], qA[q]); ctx.stroke(); ctx.restore();
    }
    // blade: bright arming sword with fuller and crisp cutting edge
    var bg = linGrad(ctx, 0, 2.5, 0, -5.0, [
      [0, mixc(P.hi, [255, 255, 255], 0.45), 1], [0.3, P.hi, 1], [0.55, mixc(P.hi, P.mid, 0.55), 1],
      [0.82, P.mid, 1], [1, mixc(P.mid, P.lo, 0.55), 1]
    ]);
    ctx.beginPath();
    ctx.moveTo(4.0, 2.45); ctx.lineTo(38.0, 1.85); ctx.lineTo(44.5, 1.55); ctx.lineTo(52.5, 0);
    ctx.lineTo(44.5, -1.55); ctx.lineTo(38.0, -1.85); ctx.lineTo(4.0, -2.45); ctx.closePath();
    ctx.fillStyle = bg; ctx.fill();
    // fuller groove
    ctx.beginPath(); ctx.moveTo(6.0, 0.25); ctx.lineTo(35.5, 0.15); ctx.lineTo(35.5, -0.65); ctx.lineTo(6.0, -0.75); ctx.closePath();
    ctx.fillStyle = rgba(mixc(P.mid, P.lo, 0.55), 0.55); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6.4, 0.55); ctx.lineTo(35.0, 0.45);
    ctx.strokeStyle = rgba(P.hi, 0.8); ctx.lineWidth = 0.6; ctx.stroke();
    // outline + cutting edge
    ctx.beginPath();
    ctx.moveTo(4.0, 2.45); ctx.lineTo(38.0, 1.85); ctx.lineTo(44.5, 1.55); ctx.lineTo(52.5, 0);
    ctx.lineTo(44.5, -1.55); ctx.lineTo(38.0, -1.85); ctx.lineTo(4.0, -2.45); ctx.closePath();
    ctx.strokeStyle = rgba(P.ink, 0.9); ctx.lineWidth = 0.95; ctx.lineJoin = 'round'; ctx.stroke();
    // top highlight along spine
    ctx.beginPath(); ctx.moveTo(5.6, 1.9); ctx.lineTo(37.0, 1.35); ctx.lineTo(44.0, 1.05); ctx.lineTo(50.0, 0.3);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 0.95; ctx.lineCap = 'round'; ctx.stroke();
    // warm-lit cutting edge
    ctx.beginPath(); ctx.moveTo(6.0, -1.95); ctx.lineTo(37.5, -1.4); ctx.lineTo(44.2, -1.15); ctx.lineTo(51.2, -0.15);
    ctx.strokeStyle = rgba(mixc(P.glow, [255, 250, 230], 0.65), 0.95); ctx.lineWidth = 0.9; ctx.lineCap = 'round'; ctx.stroke();
    // ricasso collar
    ctx.beginPath(); ctx.moveTo(4.2, 2.3); ctx.lineTo(5.6, 2.2); ctx.lineTo(5.6, -2.2); ctx.lineTo(4.2, -2.3); ctx.closePath();
    ctx.fillStyle = rgba(P.brassMid, 1); ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.8); ctx.lineWidth = 0.7; ctx.stroke();
    // glint star on blade
    var gx = 22 + 3 * Math.sin(R.t * 0.9), gy = 1.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(gx - 4.5, gy); ctx.lineTo(gx + 4.5, gy); ctx.moveTo(gx, gy - 3.2); ctx.lineTo(gx, gy + 3.2); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  // ---------------------------------------------------------------- lantern
  function drawLantern(ctx, P, R, hand, theta, night, dawn) {
    var hx = hand[0], hy = hand[1];
    var hookX = hx + 7.6, hookY = hy + 2.6;
    // crook rod from fist to hook (3-pass brass)
    var rodCols = [P.ink, P.brassLo, P.brassMid, P.brassHi], rodW = [3.6, 2.5, 1.4, 0.55], rodA = [0.85, 0.98, 0.98, 0.9];
    for (var i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(hx - 1.5, hy - 0.4);
      ctx.quadraticCurveTo(hx + 3.4, hy + 5.2, hookX - 0.6, hookY + 0.6);
      ctx.lineCap = 'round'; ctx.lineWidth = rodW[i]; ctx.strokeStyle = rgba(rodCols[i], rodA[i]); ctx.stroke();
    }
    // hook curl
    ctx.beginPath();
    ctx.moveTo(hookX - 0.6, hookY + 0.6);
    ctx.quadraticCurveTo(hookX + 2.2, hookY + 0.8, hookX + 1.8, hookY - 1.6);
    ctx.quadraticCurveTo(hookX + 1.2, hookY - 3.2, hookX - 0.4, hookY - 2.6);
    ctx.lineCap = 'round'; ctx.lineWidth = 1.9; ctx.strokeStyle = rgba(P.brassLo, 1); ctx.stroke();
    ctx.lineWidth = 0.8; ctx.strokeStyle = rgba(P.brassHi, 0.9); ctx.stroke();

    ctx.save();
    ctx.translate(hookX, hookY);
    ctx.rotate(theta);
    var glassY = -15.8;
    // chain links + bail
    var lc = [P.ink, P.brassLo, P.brassHi];
    for (var li = 0; li < 2; li++) {
      var ly = -1.6 - li * 1.9;
      ctx.beginPath();
      if (li === 0) ctx.arc(0, ly, 1.25, 0, TAU);
      else { ctx.save(); ctx.scale(1.25, 0.55); ctx.arc(0, ly / 0.55, 1.15, 0, TAU); ctx.restore(); }
      ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(P.ink, 0.85); ctx.stroke();
      ctx.lineWidth = 0.8; ctx.strokeStyle = rgba(P.brassMid, 1); ctx.stroke();
    }
    // bail ring
    ctx.beginPath(); ctx.arc(0, -5.4, 1.9, 0, TAU);
    ctx.lineWidth = 1.6; ctx.strokeStyle = rgba(P.brassLo, 1); ctx.stroke();
    ctx.lineWidth = 0.7; ctx.strokeStyle = rgba(P.brassHi, 0.9); ctx.stroke();
    // top knob
    var bg0 = linGrad(ctx, -1.6, -6.6, 3.2, 0, [[0, P.brassHi, 1], [0.5, P.brassMid, 1], [1, P.brassLo, 1]]);
    ctx.beginPath(); ctx.arc(0, -7.1, 1.5, 0, TAU); ctx.fillStyle = bg0; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.85); ctx.lineWidth = 0.75; ctx.stroke();
    // bell cap
    var capG = linGrad(ctx, -5.8, 0, 11.6, 0, [[0, P.brassLo, 1], [0.28, P.brassHi, 1], [0.55, P.brassMid, 1], [0.85, P.brassLo, 1], [1, mixc(P.brassLo, P.ink, 0.4), 1]]);
    ctx.beginPath();
    ctx.moveTo(-5.9, -10.5); ctx.quadraticCurveTo(-4.4, -9.6, -2.8, -8.2); ctx.lineTo(-1.9, -7.2);
    ctx.lineTo(1.9, -7.2); ctx.lineTo(2.8, -8.2); ctx.quadraticCurveTo(4.4, -9.6, 5.9, -10.5);
    ctx.quadraticCurveTo(0, -11.2, -5.9, -10.5); ctx.closePath();
    ctx.fillStyle = capG; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.88); ctx.lineWidth = 0.95; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4.2, -9.7); ctx.quadraticCurveTo(-2.6, -8.6, -1.6, -7.8);
    ctx.strokeStyle = rgba(P.brassHi, 0.95); ctx.lineWidth = 0.9; ctx.lineCap = 'round'; ctx.stroke();
    // glass body
    var gPath = function () {
      ctx.beginPath();
      ctx.moveTo(-4.5, -10.7);
      ctx.quadraticCurveTo(-5.5, -13.6, -4.9, -16.0);
      ctx.quadraticCurveTo(-4.4, -19.2, -3.3, -21.2);
      ctx.lineTo(3.3, -21.2);
      ctx.quadraticCurveTo(4.4, -19.2, 4.9, -16.0);
      ctx.quadraticCurveTo(5.5, -13.6, 4.5, -10.7);
      ctx.closePath();
    };
    gPath();
    var glassG = linGrad(ctx, -5.2, glassY, 10.4, 0, [
      [0, hex('#e0662a'), 0.98], [0.22, hex('#ffa64c'), 1], [0.5, hex('#fff4cf'), 1],
      [0.78, hex('#ffb85c'), 1], [1, hex('#d85a24'), 0.98]
    ]);
    ctx.fillStyle = glassG; ctx.fill();
    // flame
    var fl = R.flick;
    ctx.beginPath();
    ctx.moveTo(0.2 * Math.sin(R.t * 7.1), -13.9 - 0.5 * fl);
    ctx.quadraticCurveTo(2.3, -15.6, 1.2, -17.5);
    ctx.quadraticCurveTo(0.6, -18.6, 0, -19.0 - 0.5 * fl);
    ctx.quadraticCurveTo(-0.6, -18.6, -1.2, -17.5);
    ctx.quadraticCurveTo(-2.3, -15.6, 0.2 * Math.sin(R.t * 7.1), -13.9 - 0.5 * fl);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,251,232,0.96)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, -16.4, 1.15, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.98)'; ctx.fill();
    // glass outline
    gPath();
    ctx.strokeStyle = rgba(mixc(P.ink, hex('#7a3a14'), 0.5), 0.9); ctx.lineWidth = 0.95; ctx.lineJoin = 'round'; ctx.stroke();
    // cage ribs & bands
    function cage() {
      ctx.moveTo(-2.8, -10.8); ctx.quadraticCurveTo(-3.7, -15.6, -2.5, -21.1);
      ctx.moveTo(2.8, -10.8); ctx.quadraticCurveTo(3.7, -15.6, 2.5, -21.1);
      ctx.moveTo(-4.9, -15.9); ctx.quadraticCurveTo(0, -15.1, 4.9, -15.9);
      ctx.moveTo(-3.8, -20.4); ctx.quadraticCurveTo(0, -19.9, 3.8, -20.4);
    }
    var cCols = [P.ink, P.brassLo, P.brassHi], cW = [2.2, 1.35, 0.5], cA = [0.9, 1, 0.85];
    for (var c = 0; c < 3; c++) {
      ctx.save(); ctx.beginPath(); cage(); ctx.lineWidth = cW[c]; ctx.strokeStyle = rgba(cCols[c], cA[c]);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
    }
    // base plate + finial drop
    var baseG = linGrad(ctx, -3.8, 0, 7.6, 0, [[0, P.brassLo, 1], [0.3, P.brassHi, 1], [0.6, P.brassMid, 1], [1, P.brassLo, 1]]);
    ctx.beginPath();
    ctx.moveTo(-3.5, -21.0); ctx.lineTo(3.5, -21.0); ctx.lineTo(3.9, -22.6); ctx.lineTo(2.2, -23.5);
    ctx.lineTo(0.9, -24.2); ctx.lineTo(0.7, -25.4); ctx.quadraticCurveTo(0, -26.5, -0.7, -25.4);
    ctx.lineTo(-0.9, -24.2); ctx.lineTo(-2.2, -23.5); ctx.lineTo(-3.9, -22.6); ctx.closePath();
    ctx.fillStyle = baseG; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.88); ctx.lineWidth = 0.9; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-2.2, -22.2); ctx.lineTo(1.8, -22.2);
    ctx.strokeStyle = rgba(P.brassHi, 0.9); ctx.lineWidth = 0.75; ctx.stroke();
    // glass center in local (y-up) frame
    var cx = Math.sin(theta) * 15.8, cy = -Math.cos(theta) * 15.8;
    ctx.restore();
    return [hookX + cx, hookY + cy];
  }

  // ---------------------------------------------------------------- scarf / ribbons
  function drawScarf(ctx, P, R, A, o) {
    var n = 12, i;
    var pts = [];
    var x = A[0], y = A[1];
    var seg = o.len / n;
    var phase = o.wave || 0;
    for (i = 0; i <= n; i++) {
      var w = i / n;
      var angD = o.lift * Math.pow(1 - w, 1.55) - o.droop * (0.16 + 0.84 * w * w)
        + o.amp * Math.sin(phase - w * 5.4 + o.ph2) * (0.22 + 0.78 * w)
        + o.amp * 0.42 * Math.sin(phase * 1.63 - w * 9.6 + 1.9 + o.ph2) * (w * w);
      var ang = Math.PI - angD;
      var tx = Math.cos(ang), ty = Math.sin(ang);
      pts.push({ x: x, y: y, tx: tx, ty: ty, w: w });
      x += tx * seg; y += ty * seg;
    }
    var top = [], bot = [], mid = [];
    for (i = 0; i <= n; i++) {
      var p = pts[i];
      var nx = -p.ty, ny = p.tx;
      if (ny < 0) { nx = -nx; ny = -ny; }
      var hw = o.w0 * (0.58 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.14 + 0.92 * p.w))) * (1 - 0.62 * smooth(0.52, 1.0, p.w));
      top.push([p.x + nx * hw, p.y + ny * hw]);
      bot.push([p.x - nx * hw, p.y - ny * hw]);
      mid.push([p.x, p.y]);
    }
    var pe = pts[n];
    var notch = [pe.x - pe.tx * o.notch, pe.y - pe.ty * o.notch];

    function ribbonPath() {
      ctx.beginPath();
      ctx.moveTo(top[0][0], top[0][1]);
      for (var j = 1; j <= n; j++) ctx.lineTo(top[j][0], top[j][1]);
      ctx.lineTo(notch[0], notch[1]);
      for (j = n; j >= 0; j--) ctx.lineTo(bot[j][0], bot[j][1]);
      ctx.closePath();
    }
    var m = pts[6], mnx = -m.ty, mny = m.tx;
    if (mny < 0) { mnx = -mnx; mny = -mny; }
    var hwM = o.w0 * 1.15, tone = o.tone || 0;
    var g = linGrad(ctx, m.x + mnx * hwM, m.y + mny * hwM, -mnx * hwM * 2, -mny * hwM * 2, [
      [0, mixc(P.scarfHi, P.scarfMid, 0.2 + 0.45 * tone), 1],
      [0.26, mixc(P.scarfMid, P.scarfHi, 0.16 * (1 - tone)), 1],
      [0.62, mixc(P.scarfMid, P.scarfLo, 0.72 + 0.2 * tone), 1],
      [1, mixc(P.scarfDeep, P.scarfLo, 0.15), 1]
    ]);
    ribbonPath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.58);
    ctx.lineWidth = 0.95; ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.save();
    ribbonPath();
    ctx.clip();
    // shadow strip along lower edge
    ctx.beginPath();
    ctx.moveTo(lerp(mid[0][0], bot[0][0], 0.25), lerp(mid[0][1], bot[0][1], 0.25));
    for (i = 1; i <= n; i++) ctx.lineTo(lerp(mid[i][0], bot[i][0], 0.28), lerp(mid[i][1], bot[i][1], 0.28));
    for (i = n; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
    ctx.closePath();
    ctx.fillStyle = rgba(P.scarfDeep, 0.38);
    ctx.fill();
    // root occlusion
    var rg = linGrad(ctx, pts[0].x, pts[0].y, pts[2].x - pts[0].x, pts[2].y - pts[0].y, [[0, P.ink, 0.42], [0.55, P.ink, 0.12], [1, P.ink, 0]]);
    ctx.fillStyle = rg;
    ctx.fillRect(Math.min(top[0][0], bot[0][0]) - 6, Math.min(top[0][1], bot[0][1]) - 6, 22, 22);
    // fold creases
    for (var f = 0; f < 2; f++) {
      var fi = f === 0 ? 4 : 8;
      ctx.beginPath();
      ctx.moveTo(top[fi][0], top[fi][1]);
      ctx.quadraticCurveTo(mid[fi][0] - pts[fi].tx * o.w0 * 0.7, mid[fi][1] - pts[fi].ty * o.w0 * 0.7, bot[fi][0], bot[fi][1]);
      ctx.strokeStyle = rgba(P.scarfDeep, 0.5); ctx.lineWidth = 1.15; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(top[fi][0] + 1.6, top[fi][1] + 0.4);
      ctx.quadraticCurveTo(mid[fi][0] - pts[fi].tx * o.w0 * 0.4 + 1.4, mid[fi][1] - pts[fi].ty * o.w0 * 0.4 + 0.4, lerp(mid[fi][0], bot[fi][0], 0.55), lerp(mid[fi][1], bot[fi][1], 0.55));
      ctx.strokeStyle = rgba(P.scarfHi, 0.34); ctx.lineWidth = 0.8; ctx.stroke();
    }
    // top highlight strokes
    var hiPts = [], hiPts2 = [];
    for (i = 1; i <= n - 2; i++) hiPts.push([lerp(mid[i][0], top[i][0], 0.84), lerp(mid[i][1], top[i][1], 0.84)]);
    for (i = 1; i <= 5; i++) hiPts2.push([lerp(mid[i][0], top[i][0], 0.9), lerp(mid[i][1], top[i][1], 0.9)]);
    strokeLine(ctx, hiPts, rgba(mixc(P.scarfHi, [255, 240, 220], 0.25), 0.82), 1.25, 'round');
    strokeLine(ctx, hiPts2, rgba(mixc(P.scarfHi, [255, 238, 218], 0.32), 0.8), 0.8, 'round');
    ctx.restore();
  }

  // ---------------------------------------------------------------- helm
  function helmPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(-8.8, -3.6);
    ctx.bezierCurveTo(-11.8, -1.4, -12.0, 5.6, -8.4, 9.4);
    ctx.bezierCurveTo(-5.8, 12.6, -1.8, 13.8, 2.2, 13.5);
    ctx.quadraticCurveTo(5.6, 13.3, 7.6, 11.2);
    ctx.lineTo(11.2, 9.9);
    ctx.quadraticCurveTo(13.2, 8.8, 13.5, 6.5);
    ctx.quadraticCurveTo(13.2, 4.7, 11.0, 3.7);
    ctx.quadraticCurveTo(8.9, 3.1, 7.9, 1.7);
    ctx.quadraticCurveTo(8.1, 0.0, 6.7, -1.6);
    ctx.quadraticCurveTo(4.9, -3.2, 1.4, -3.8);
    ctx.quadraticCurveTo(-4.0, -4.2, -8.8, -3.6);
    ctx.closePath();
  }
  function drawHelm(ctx, P, R) {
    var cg = linGrad(ctx, 4.0, 17.0, -14, -8, [[0, mixc(P.hi, [226, 240, 255], 0.2), 1], [0.3, P.mid, 1], [0.7, P.lo, 1], [1, P.deep, 1]]);
    // swept comb attached to the dome: its base runs along the crown silhouette
    function crestOuter() {
      ctx.beginPath();
      ctx.moveTo(6.4, 11.6);
      ctx.quadraticCurveTo(6.2, 14.2, 4.4, 15.8);
      ctx.quadraticCurveTo(2.0, 17.6, -1.6, 17.0);
      ctx.quadraticCurveTo(-6.4, 16.0, -10.2, 12.6);
      ctx.quadraticCurveTo(-12.0, 10.8, -13.6, 8.2);
    }
    function crestPath() {
      crestOuter();
      ctx.quadraticCurveTo(-11.4, 9.6, -8.6, 9.7);
      ctx.quadraticCurveTo(-5.8, 12.4, -1.8, 13.2);
      ctx.quadraticCurveTo(2.0, 13.5, 6.4, 11.6);
      ctx.closePath();
    }
    // skull + fixed visor
    helmPath(ctx);
    var sg = linGrad(ctx, 7.0, 13.6, -15.0, -15.0, [
      [0, mixc(P.hi, [226, 238, 255], 0.22), 1], [0.18, P.hi, 1], [0.44, P.mid, 1], [0.74, P.lo, 1], [1, P.deep, 1]
    ]);
    ctx.fillStyle = sg; ctx.fill();
    ctx.save();
    helmPath(ctx); ctx.clip();
    // cool sky rim on crown/back
    var rg = linGrad(ctx, -9.5, 9.5, 7, -3, [[0, P.edge, 0.3], [0.45, P.edge, 0.06], [1, P.edge, 0]]);
    ctx.fillStyle = rg; ctx.fillRect(-13, -5, 27, 21);
    // deep shadow low-back so the steel carries weight
    var dg = linGrad(ctx, 0, 4.0, -8.5, -6.0, [[0, P.deep, 0], [0.55, P.deep, 0.3], [1, P.deep, 0.58]]);
    ctx.fillStyle = dg; ctx.fillRect(-13, -5, 16, 12);
    // warm lantern bounce on chin / front of the snout
    var wg = linGrad(ctx, 13.5, 1.0, -9, 5, [[0, P.glow, 0.44], [0.5, P.glow, 0.14], [1, P.glow, 0]]);
    ctx.fillStyle = wg; ctx.fillRect(0, -5, 15, 13);
    // brow shadow band under the crown edge
    ctx.beginPath(); ctx.moveTo(0.4, 12.2); ctx.quadraticCurveTo(6.0, 12.2, 11.4, 9.4); ctx.lineTo(11.6, 8.4); ctx.quadraticCurveTo(6.0, 10.4, 0.4, 10.2); ctx.closePath();
    ctx.fillStyle = rgba(P.ink, 0.34); ctx.fill();
    // lower jaw plate shade
    ctx.beginPath(); ctx.moveTo(-8.8, -1.0); ctx.quadraticCurveTo(-2.0, -1.4, 3.4, -2.2); ctx.quadraticCurveTo(6.2, -2.6, 8.0, -0.6);
    ctx.lineTo(8.0, -5.0); ctx.lineTo(-13.0, -5.0); ctx.closePath();
    ctx.fillStyle = rgba(P.deep, 0.5); ctx.fill();
    ctx.restore();
    helmPath(ctx);
    ctx.strokeStyle = rgba(P.ink, 0.95); ctx.lineWidth = 1.15; ctx.lineJoin = 'round'; ctx.stroke();
    // attached crest comb: filled over the crown, outlined only along its outer sweep
    crestPath();
    ctx.fillStyle = cg; ctx.fill();
    // soft contact shadow where the comb meets the crown
    ctx.save();
    crestPath(); ctx.clip();
    ctx.beginPath(); ctx.moveTo(-13.6, 8.2); ctx.quadraticCurveTo(-11.4, 9.6, -8.6, 9.7); ctx.quadraticCurveTo(-5.8, 12.4, -1.8, 13.2); ctx.quadraticCurveTo(2.0, 13.5, 6.4, 11.6);
    ctx.strokeStyle = rgba(P.ink, 0.5); ctx.lineWidth = 2.6; ctx.stroke();
    ctx.restore();
    crestOuter();
    ctx.strokeStyle = rgba(P.ink, 0.92); ctx.lineWidth = 1.05; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5.2, 12.2); ctx.quadraticCurveTo(4.9, 14.0, 3.5, 15.2); ctx.quadraticCurveTo(1.5, 16.6, -1.4, 16.1);
    ctx.strokeStyle = rgba(P.edge, 0.8); ctx.lineWidth = 0.9; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4.4, 12.0); ctx.quadraticCurveTo(3.8, 14.0, 2.0, 15.2); ctx.quadraticCurveTo(-0.2, 16.2, -3.4, 15.5); ctx.quadraticCurveTo(-7.0, 14.7, -10.4, 11.5);
    ctx.strokeStyle = rgba(P.brassLo, 0.94); ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = rgba(P.brassHi, 0.9); ctx.lineWidth = 0.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8.4, 14.0); ctx.quadraticCurveTo(-11.0, 11.2, -12.9, 8.6);
    ctx.strokeStyle = rgba(P.hi, 0.6); ctx.lineWidth = 0.8; ctx.lineCap = 'round'; ctx.stroke();
    // forehead highlight + glint
    ctx.beginPath(); ctx.moveTo(5.0, 10.7); ctx.quadraticCurveTo(6.4, 10.0, 7.4, 8.8);
    ctx.strokeStyle = rgba(mixc(P.hi, [226, 240, 255], 0.4), 0.95); ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(5.5, 10.4, 0.6, 0, TAU); ctx.fillStyle = 'rgba(226,238,255,0.9)'; ctx.fill();
    // back rim below the comb
    ctx.beginPath(); ctx.moveTo(-9.7, 4.6); ctx.quadraticCurveTo(-9.5, 6.8, -8.3, 8.1);
    ctx.strokeStyle = rgba(P.edge, 0.55); ctx.lineWidth = 0.95; ctx.lineCap = 'round'; ctx.stroke();
    // snout ridge highlight (top line of the fixed visor)
    ctx.beginPath(); ctx.moveTo(7.8, 11.0); ctx.quadraticCurveTo(9.6, 10.8, 11.4, 9.7); ctx.quadraticCurveTo(12.9, 8.7, 13.2, 6.9);
    ctx.strokeStyle = rgba(mixc(P.hi, [240, 246, 255], 0.3), 0.9); ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.stroke();
    // visor hinge seam from brow down behind the slit
    ctx.beginPath(); ctx.moveTo(2.4, 11.4); ctx.quadraticCurveTo(3.2, 8.6, 2.8, 5.4); ctx.quadraticCurveTo(2.6, 2.6, 1.2, -0.4);
    ctx.strokeStyle = rgba(P.ink, 0.5); ctx.lineWidth = 0.85; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(1.4, 11.0); ctx.quadraticCurveTo(2.2, 8.4, 1.8, 5.2);
    ctx.strokeStyle = rgba(P.hi, 0.42); ctx.lineWidth = 0.75; ctx.stroke();
    // closed visor: crisp horizontal eye slit
    ctx.beginPath();
    ctx.moveTo(3.2, 8.05); ctx.lineTo(6.6, 8.35); ctx.lineTo(10.6, 7.75);
    ctx.lineTo(10.35, 6.55); ctx.lineTo(6.4, 7.15); ctx.lineTo(3.35, 6.95);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10,9,22,0.97)'; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.9); ctx.lineWidth = 0.75; ctx.lineJoin = 'round'; ctx.stroke();
    // brow highlight along the top lip of the slit
    ctx.beginPath(); ctx.moveTo(3.3, 8.65); ctx.quadraticCurveTo(7.0, 8.95, 10.85, 8.25);
    ctx.strokeStyle = rgba(mixc(P.hi, [236, 244, 255], 0.35), 0.92); ctx.lineWidth = 1.05; ctx.lineCap = 'round'; ctx.stroke();
    // warm ember catchlight inside the slit (the lantern, reflected)
    ctx.beginPath();
    if (ctx.ellipse) ctx.ellipse(8.7, 7.55, 1.15, 0.42, -0.08, 0, TAU); else ctx.arc(8.7, 7.55, 0.6, 0, TAU);
    ctx.fillStyle = 'rgba(255,214,140,0.85)'; ctx.fill();
    // lower visor seam under the slit, sweeping to the chin
    ctx.beginPath(); ctx.moveTo(3.2, 6.35); ctx.quadraticCurveTo(6.4, 6.4, 9.0, 5.9); ctx.quadraticCurveTo(11.4, 5.4, 13.0, 5.0);
    ctx.strokeStyle = rgba(P.ink, 0.55); ctx.lineWidth = 0.85; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3.6, 5.9); ctx.quadraticCurveTo(6.6, 5.9, 9.6, 5.35);
    ctx.strokeStyle = rgba(P.hi, 0.42); ctx.lineWidth = 0.75; ctx.stroke();
    // breathing holes: neat cluster on the lower beak plate
    var brh = [[9.1, 4.9], [10.1, 4.75], [11.05, 4.5], [9.35, 3.95], [10.3, 3.75], [11.2, 3.5], [9.7, 3.0]];
    for (var i = 0; i < brh.length; i++) {
      ctx.beginPath(); ctx.arc(brh[i][0], brh[i][1], 0.34, 0, TAU);
      ctx.fillStyle = rgba(P.ink, 0.86); ctx.fill();
      ctx.beginPath(); ctx.arc(brh[i][0] - 0.1, brh[i][1] - 0.16, 0.12, 0, TAU);
      ctx.fillStyle = rgba(P.hi, 0.5); ctx.fill();
    }
    // cheek filigree
    strokeFiligree(ctx, P, function (c) {
      addSpiral(c, -2.0, 0.8, 0.3, 1.85, 0.75, 1.1, 1);
      c.moveTo(0.6, -0.3); c.quadraticCurveTo(-1.6, -1.2, -4.8, -1.0);
      addSpiral(c, -5.1, 1.3, 0.2, 1.05, -0.4, 0.78, -1);
    }, 0.95, 1.3);
    // brass hinge strap + pin
    ctx.beginPath(); ctx.moveTo(2.75, 7.4); ctx.quadraticCurveTo(1.9, 5.6, 2.4, 4.0);
    ctx.strokeStyle = rgba(P.brassLo, 0.95); ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = rgba(P.brassHi, 0.8); ctx.lineWidth = 0.55; ctx.stroke();
    var hg = ctx.createRadialGradient(3.0, 5.9, 0.2, 3.3, 5.5, 1.65);
    hg.addColorStop(0, rgba(P.brassHi, 1)); hg.addColorStop(0.55, rgba(P.brassMid, 1)); hg.addColorStop(1, rgba(P.brassLo, 1));
    ctx.beginPath(); ctx.arc(3.25, 5.55, 1.45, 0, TAU); ctx.fillStyle = hg; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.86); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.beginPath(); ctx.arc(2.95, 5.9, 0.42, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.95); ctx.fill();
    // nape plate hint + crest-root rivets
    ctx.beginPath(); ctx.moveTo(-8.2, -2.6); ctx.quadraticCurveTo(-4.6, -1.6, -1.2, -2.8);
    ctx.strokeStyle = rgba(P.ink, 0.45); ctx.lineWidth = 0.8; ctx.stroke();
    var crv = [[-6.6, 10.8], [-3.0, 11.9], [0.8, 11.8]];
    for (i = 0; i < crv.length; i++) {
      ctx.beginPath(); ctx.arc(crv[i][0], crv[i][1], 0.62, 0, TAU); ctx.fillStyle = rgba(P.brassMid, 1); ctx.fill();
      ctx.beginPath(); ctx.arc(crv[i][0] - 0.14, crv[i][1] + 0.16, 0.26, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.9); ctx.fill();
    }
  }

  function drawCowl(ctx, P, R) {
    var g = linGrad(ctx, -6, 40, 12, -9.5, [
      [0, mixc(P.scarfHi, P.scarfMid, 0.25), 0.98], [0.28, P.scarfMid, 1], [0.72, P.scarfLo, 1], [1, P.scarfDeep, 1]
    ]);
    function cowlPath() {
      ctx.beginPath();
      ctx.moveTo(-8.0, 34.4);
      ctx.quadraticCurveTo(-8.8, 38.6, -4.6, 39.8);
      ctx.quadraticCurveTo(-0.6, 40.9, 3.8, 39.2);
      ctx.quadraticCurveTo(6.8, 37.8, 7.2, 34.4);
      ctx.quadraticCurveTo(7.0, 31.4, 3.4, 30.7);
      ctx.quadraticCurveTo(-1.4, 29.8, -5.8, 31.2);
      ctx.quadraticCurveTo(-7.7, 31.8, -8.0, 34.4);
      ctx.closePath();
    }
    cowlPath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.62); ctx.lineWidth = 0.95; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.save(); cowlPath(); ctx.clip();
    // folds
    ctx.beginPath(); ctx.moveTo(-6.4, 37.6); ctx.quadraticCurveTo(-2.6, 39.4, 1.8, 38.4);
    ctx.strokeStyle = rgba(P.scarfDeep, 0.65); ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6.6, 35.4); ctx.quadraticCurveTo(-2.2, 36.8, 3.2, 35.4); ctx.quadraticCurveTo(5.6, 34.6, 6.4, 33.2);
    ctx.strokeStyle = rgba(P.scarfDeep, 0.55); ctx.lineWidth = 1.15; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-5.2, 38.4); ctx.quadraticCurveTo(-1.6, 39.8, 2.2, 39.0);
    ctx.strokeStyle = rgba(P.scarfHi, 0.9); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4.8, 36.6); ctx.quadraticCurveTo(-1.2, 37.6, 2.8, 36.6);
    ctx.strokeStyle = rgba(P.scarfHi, 0.6); ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4.2, 33.4); ctx.quadraticCurveTo(-0.2, 35.2, 4.4, 33.4);
    ctx.strokeStyle = rgba(P.scarfDeep, 0.5); ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
    // brass clasp pin at throat
    var pg = ctx.createRadialGradient(4.2, 34.6, 0.2, 4.0, 34.2, 1.7);
    pg.addColorStop(0, rgba(P.brassHi, 1)); pg.addColorStop(0.6, rgba(P.brassMid, 1)); pg.addColorStop(1, rgba(P.brassLo, 1));
    ctx.beginPath(); ctx.arc(4.0, 34.2, 1.55, 0, TAU); ctx.fillStyle = pg; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.82); ctx.lineWidth = 0.75; ctx.stroke();
  }

  // ---------------------------------------------------------------- torso group
  function drawTorso(ctx, P, R) {
    var i;
    // fauld lames (behind cuirass)
    for (i = 2; i >= 0; i--) {
      var topY = 4.4 - i * 3.3, botY = topY - 4.9;
      var xL = -7.3 - i * 0.55, xR = 7.0 + i * 0.45;
      function lamePath() {
        ctx.beginPath();
        ctx.moveTo(xL, topY);
        ctx.quadraticCurveTo(0, topY + 1.3, xR, topY);
        ctx.quadraticCurveTo(xR + 0.9, botY + 2.6, xR - 0.7, botY);
        ctx.quadraticCurveTo(0, botY - 1.7, xL + 0.7, botY);
        ctx.quadraticCurveTo(xL - 0.9, botY + 2.6, xL, topY);
        ctx.closePath();
      }
      lamePath();
      var lg = linGrad(ctx, 0, topY + 1, 0, -6.5, [[0, P.hi, 1], [0.28, P.hi, 0.9], [0.52, P.mid, 1], [0.84, P.lo, 1], [1, P.deep, 1]]);
      // horizontal variation: front lit, back shadow
      var hg = linGrad(ctx, xR, 0, xL - xR, 0, [[0, [226, 238, 255], 0.18], [0.4, [226, 238, 255], 0.03], [0.7, P.deep, 0.1], [1, P.ink, 0.4]]);
      ctx.fillStyle = lg; ctx.fill();
      ctx.fillStyle = hg; ctx.fill();
      ctx.strokeStyle = rgba(P.ink, 0.84); ctx.lineWidth = 1.0; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(xL + 1.4, botY + 1.15); ctx.quadraticCurveTo(0, botY + 2.5, xR - 1.4, botY + 1.1);
      ctx.strokeStyle = rgba(P.hi, 0.72); ctx.lineWidth = 1.05; ctx.lineCap = 'round'; ctx.stroke();
      if (i === 2) {
        ctx.beginPath(); ctx.moveTo(xL + 2.0, botY + 0.35); ctx.quadraticCurveTo(0, botY + 1.75, xR - 2.0, botY + 0.3);
        ctx.strokeStyle = rgba(P.brassLo, 0.9); ctx.lineWidth = 1.5; ctx.stroke();
        ctx.strokeStyle = rgba(P.brassHi, 0.75); ctx.lineWidth = 0.55; ctx.stroke();
      }
    }
    for (i = 0; i < 3; i++) {
      var rx = -4.6 + i * 4.7, ry = -3.0 + (i === 1 ? 0.35 : 0);
      ctx.beginPath(); ctx.arc(rx, ry, 0.62, 0, TAU); ctx.fillStyle = rgba(P.brassMid, 0.95); ctx.fill();
      ctx.beginPath(); ctx.arc(rx - 0.15, ry + 0.15, 0.25, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.9); ctx.fill();
    }

    // cuirass
    function cuirassPath() {
      ctx.beginPath();
      ctx.moveTo(-6.6, 4.6);
      ctx.quadraticCurveTo(-8.2, 12.0, -7.4, 21.0);
      ctx.quadraticCurveTo(-7.0, 28.6, -5.4, 32.8);
      ctx.quadraticCurveTo(-3.0, 35.4, 0.6, 35.0);
      ctx.quadraticCurveTo(3.8, 35.0, 5.6, 33.4);
      ctx.quadraticCurveTo(7.8, 30.4, 9.0, 24.4);
      ctx.quadraticCurveTo(10.0, 18.0, 8.4, 12.4);
      ctx.quadraticCurveTo(7.3, 8.0, 6.4, 4.6);
      ctx.quadraticCurveTo(0.0, 2.8, -6.6, 4.6);
      ctx.closePath();
    }
    cuirassPath();
    var cg = linGrad(ctx, 7.5, 33.0, -14.5, -25.5, [
      [0, mixc(P.hi, [214, 228, 250], 0.22), 1], [0.16, P.hi, 1], [0.42, P.mid, 1], [0.72, P.lo, 1], [1, P.deep, 1]
    ]);
    ctx.fillStyle = cg; ctx.fill();
    ctx.save();
    cuirassPath(); ctx.clip();
    // warm bounce on front lower plate
    var wb = linGrad(ctx, 9.5, 6, -9, 9, [[0, P.glow, 0.42], [0.55, P.glow, 0.12], [1, P.glow, 0]]);
    ctx.fillStyle = wb; ctx.fillRect(-9, 1, 20, 20);
    // cool sky sheen top-back
    var sb = linGrad(ctx, -7, 33, 6, -10, [[0, P.edge, 0.45], [0.6, P.edge, 0.08], [1, P.edge, 0]]);
    ctx.fillStyle = sb; ctx.fillRect(-9, 20, 19, 16);
    // side shadow sweep
    var sd = linGrad(ctx, -1, 0, -7.5, 0, [[0, P.deep, 0], [1, P.deep, 0.42]]);
    ctx.fillStyle = sd; ctx.fillRect(-9, 0, 9, 38);
    // brass filigree
    strokeFiligree(ctx, P, function (c) {
      addCircle(c, 4.0, 21.6, 2.25);
      addCircle(c, 4.0, 21.6, 0.7);
      for (var k = 0; k < 8; k++) {
        var a = k * TAU / 8 + 0.2, r0 = 2.9, r1 = k % 2 === 0 ? 4.3 : 3.7;
        c.moveTo(4.0 + Math.cos(a) * r0, 21.6 + Math.sin(a) * r0);
        c.lineTo(4.0 + Math.cos(a) * r1, 21.6 + Math.sin(a) * r1);
      }
      addSpiral(c, 0.4, 19.6, 0.35, 2.5, 1.3, 1.2, 1);
      addSpiral(c, 6.4, 16.6, 0.35, 2.05, 4.5, 1.1, -1);
      c.moveTo(4.0, 19.3); c.quadraticCurveTo(2.8, 14.4, 0.6, 10.8);
      addSpiral(c, 0.0, 9.5, 0.25, 1.5, 0.7, 0.9, 1);
      c.moveTo(4.0, 19.3); c.quadraticCurveTo(6.0, 16.0, 6.8, 13.4);
      addSpiral(c, 6.8, 12.6, 0.2, 1.1, 3.5, 0.8, -1);
    }, 0.96, 1.55);
    ctx.restore();
    // keel ridge highlight
    ctx.beginPath(); ctx.moveTo(8.5, 10.5); ctx.quadraticCurveTo(9.1, 18.5, 7.6, 25.6); ctx.quadraticCurveTo(6.8, 29.6, 5.2, 32.2);
    ctx.strokeStyle = rgba(mixc(P.hi, [220, 232, 252], 0.28), 0.82); ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4.4, 9.6); ctx.quadraticCurveTo(5.6, 14.5, 4.8, 18.2);
    ctx.strokeStyle = rgba(P.hi, 0.45); ctx.lineWidth = 1.0; ctx.stroke();
    cuirassPath();
    ctx.strokeStyle = rgba(P.ink, 0.92); ctx.lineWidth = 1.08; ctx.lineJoin = 'round'; ctx.stroke();

    // belt
    var bl = linGrad(ctx, 0, 8.4, 0, -4.4, [[0, P.leatherHi, 1], [0.4, P.leatherMid, 1], [1, P.leatherLo, 1]]);
    ctx.beginPath();
    ctx.moveTo(-7.0, 7.6); ctx.quadraticCurveTo(0, 6.4, 7.2, 7.6);
    ctx.lineTo(7.0, 4.9); ctx.quadraticCurveTo(0, 3.7, -6.8, 4.9); ctx.closePath();
    ctx.fillStyle = bl; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.86); ctx.lineWidth = 0.95; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6.2, 7.0); ctx.quadraticCurveTo(0, 5.95, 6.4, 7.0);
    ctx.strokeStyle = rgba(P.leatherHi, 0.75); ctx.lineWidth = 0.75; ctx.lineCap = 'round'; ctx.stroke();
    var bk = linGrad(ctx, 0, 1.9, 0, -3.8, [[0, P.brassHi, 1], [0.45, P.brassMid, 1], [1, P.brassLo, 1]]);
    ctx.beginPath();
    roundRect(ctx, 4.3, 4.2, 3.4, 3.6, 0.9);
    ctx.fillStyle = bk; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.88); ctx.lineWidth = 0.9; ctx.stroke();
    ctx.beginPath(); roundRect(ctx, 5.1, 4.9, 1.8, 2.2, 0.5);
    ctx.strokeStyle = rgba(P.ink, 0.65); ctx.lineWidth = 0.7; ctx.stroke();
    ctx.beginPath(); ctx.arc(5.3, 6.6, 0.5, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.95); ctx.fill();

    // gorget hint
    ctx.beginPath();
    ctx.moveTo(-4.6, 33.0); ctx.quadraticCurveTo(0, 30.6, 5.6, 32.8);
    ctx.lineTo(5.2, 36.4); ctx.quadraticCurveTo(0, 34.4, -4.2, 36.6); ctx.closePath();
    ctx.fillStyle = linGrad(ctx, 4, 36, -8, 0, [[0, P.hi, 1], [0.4, P.mid, 1], [1, P.lo, 1]]);
    ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.85); ctx.lineWidth = 0.95; ctx.stroke();

    // far pauldron (behind helm, in shadow palette)
    drawPauldron(ctx, R.PF, R, false);

    // helm
    ctx.save();
    ctx.translate(2.2, 42.0);
    ctx.rotate(-R.headTilt);
    drawHelm(ctx, P, R);
    ctx.restore();

    // scarf cowl
    drawCowl(ctx, P, R);
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w * 0.5, h * 0.5);
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawPauldron(ctx, P, R, near) {
    ctx.save();
    if (!near) {
      ctx.translate(2.4, 2.9);
      ctx.scale(0.82, 0.82);
    } else {
      ctx.translate(-1.2, -2.8);
    }
    // haute-piece fin behind dome
    var fg = linGrad(ctx, -10.5, 43, 6, -12, [[0, P.hi, 1], [0.35, P.mid, 1], [0.8, P.lo, 1], [1, P.deep, 1]]);
    ctx.beginPath();
    ctx.moveTo(-4.8, 37.6);
    ctx.quadraticCurveTo(-7.2, 40.6, -10.4, 43.2);
    ctx.quadraticCurveTo(-9.6, 39.6, -7.6, 35.4);
    ctx.closePath();
    ctx.fillStyle = fg; ctx.fill();
    ctx.strokeStyle = rgba(P.ink, 0.88); ctx.lineWidth = 1.0; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8.2, 40.4); ctx.quadraticCurveTo(-7.2, 39.2, -6.2, 37.2);
    ctx.strokeStyle = rgba(P.edge, 0.75); ctx.lineWidth = 0.85; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6.0, 38.4); ctx.quadraticCurveTo(-7.8, 40.0, -9.4, 41.8);
    ctx.strokeStyle = rgba(P.brassHi, 0.85); ctx.lineWidth = 0.8; ctx.stroke();
    // main dome
    function domePath() {
      ctx.beginPath();
      ctx.moveTo(-7.6, 27.2);
      ctx.quadraticCurveTo(-8.6, 32.8, -5.6, 37.4);
      ctx.quadraticCurveTo(-2.0, 41.4, 2.9, 39.7);
      ctx.quadraticCurveTo(6.8, 38.2, 8.0, 32.8);
      ctx.quadraticCurveTo(8.2, 29.2, 5.6, 27.6);
      ctx.quadraticCurveTo(-1.2, 25.0, -7.6, 27.2);
      ctx.closePath();
    }
    domePath();
    var dg = linGrad(ctx, 6.4, 39.4, -12.6, -12.2, [
      [0, mixc(P.hi, [216, 230, 250], 0.26), 1], [0.2, P.hi, 1], [0.46, P.mid, 1], [0.78, P.lo, 1], [1, P.deep, 1]
    ]);
    ctx.fillStyle = dg; ctx.fill();
    ctx.save(); domePath(); ctx.clip();
    // warm bounce low front
    var wb = linGrad(ctx, 8.4, 28, -8, 6, [[0, P.glow, 0.36], [0.6, P.glow, 0.08], [1, P.glow, 0]]);
    ctx.fillStyle = wb; ctx.fillRect(-9, 24, 19, 19);
    // lames
    function lameArc(y0, sag) {
      ctx.beginPath();
      ctx.moveTo(-9.2, y0 + 2.2);
      ctx.quadraticCurveTo(-1.0, y0 - sag, 9.0, y0 + 2.8);
      ctx.strokeStyle = rgba(P.ink, 0.78); ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-9.0, y0 + 2.75);
      ctx.quadraticCurveTo(-1.0, y0 - sag + 0.6, 8.8, y0 + 3.35);
      ctx.strokeStyle = rgba(P.hi, 0.78); ctx.lineWidth = 1.0; ctx.stroke();
    }
    lameArc(28.6, 2.6);
    lameArc(31.8, 2.2);
    // fold-in shade under top dome
    var fs = linGrad(ctx, -2, 39, 1, -8, [[0, P.hi, 0.35], [0.5, P.mid, 0], [1, P.lo, 0.35]]);
    ctx.fillStyle = fs; ctx.fillRect(-12, 25, 24, 18);
    ctx.restore();
    domePath();
    ctx.strokeStyle = rgba(P.ink, 0.92); ctx.lineWidth = 1.08; ctx.lineJoin = 'round'; ctx.stroke();
    // brass rim on lower edge + rivets
    ctx.beginPath();
    ctx.moveTo(-6.6, 27.8); ctx.quadraticCurveTo(-0.6, 25.9, 5.4, 28.0);
    ctx.strokeStyle = rgba(P.brassLo, 0.95); ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = rgba(P.brassHi, 0.88); ctx.lineWidth = 0.7; ctx.stroke();
    var rv = [[-4.8, 28.1], [-0.8, 27.5], [3.4, 28.2]];
    for (var i = 0; i < rv.length; i++) {
      ctx.beginPath(); ctx.arc(rv[i][0], rv[i][1], 0.62, 0, TAU); ctx.fillStyle = rgba(P.brassMid, 1); ctx.fill();
      ctx.beginPath(); ctx.arc(rv[i][0] - 0.15, rv[i][1] + 0.15, 0.24, 0, TAU); ctx.fillStyle = rgba(P.brassHi, 0.95); ctx.fill();
    }
    // top highlight strokes
    ctx.beginPath(); ctx.moveTo(-4.4, 37.4); ctx.quadraticCurveTo(-1.0, 40.2, 3.6, 38.6);
    ctx.strokeStyle = rgba(mixc(P.hi, [226, 238, 255], 0.32), 0.92); ctx.lineWidth = 1.55; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(4.4, 37.6, 0.7, 0, TAU); ctx.fillStyle = 'rgba(232,242,255,0.85)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(5.4, 36.2); ctx.quadraticCurveTo(6.6, 34.2, 6.8, 32.2);
    ctx.strokeStyle = rgba(P.edge, 0.55); ctx.lineWidth = 0.9; ctx.stroke();
    // scroll filigree on dome
    strokeFiligree(ctx, P, function (c) {
      addSpiral(c, 0.8, 32.6, 0.35, 2.25, 0.4, 1.1, 1);
      c.moveTo(2.6, 34.4); c.quadraticCurveTo(4.2, 35.4, 5.8, 34.6);
      addSpiral(c, 5.2, 33.2, 0.2, 1.05, 4.2, 0.8, -1);
    }, 0.93, 1.45);
    ctx.restore();
  }

  // ---------------------------------------------------------------- slash trail
  var STRIKE0 = 0.20, STRIKE1 = 0.54, TRAIL_SPAN = 0.19;
  function drawSlash(ctx, P, R, u) {
    if (u <= STRIKE0 || u >= 0.70) return;
    var head = Math.min(u, STRIKE1);
    var fade = u <= STRIKE1 ? 1 : 1 - smooth(STRIKE1, 0.69, u);
    if (fade <= 0.01) return;
    var span = TRAIL_SPAN * (u > STRIKE1 ? lerp(1, 0.72, (u - STRIKE1) / 0.16) : 1);
    var tail = Math.max(STRIKE0 + 0.06, head - span);
    if (head - tail < 0.006) return;
    var N = 16, i, rOut = 50, maxTh = 13.5;
    var outP = [];
    for (i = 0; i <= N; i++) {
      var k0 = sampleKeys(lerp(tail, head, i / N));
      outP.push([k0.hx + Math.cos(k0.ang) * rOut, k0.hy + Math.sin(k0.ang) * rOut]);
    }
    // crescent band: outer arc at rOut, inner arc pulled in by a blade-shaped thickness profile
    function ribbon(innerFrac, dOut, dIn) {
      ctx.beginPath();
      for (i = 0; i <= N; i++) {
        var k = sampleKeys(lerp(tail, head, i / N));
        var ro = rOut + (dOut || 0);
        var x = k.hx + Math.cos(k.ang) * ro, y = k.hy + Math.sin(k.ang) * ro;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (i = N; i >= 0; i--) {
        var k2 = sampleKeys(lerp(tail, head, i / N));
        var w = i / N;
        var th = maxTh * Math.pow(Math.sin(Math.PI * Math.pow(w, 0.72)), 0.85) * innerFrac;
        var ri = rOut - th + (dIn || 0);
        ctx.lineTo(k2.hx + Math.cos(k2.ang) * ri, k2.hy + Math.sin(k2.ang) * ri);
      }
      ctx.closePath();
    }
    var tailP = outP[0], headP = outP[N];
    var gx = headP[0] - tailP[0], gy = headP[1] - tailP[1];
    // (a) soft outer bloom, additive
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade;
    ribbon(1.25, 5.0, 2.0);
    ctx.fillStyle = linGrad(ctx, tailP[0], tailP[1], gx, gy, [
      [0, [255, 116, 48], 0], [0.45, [255, 140, 62], 0.16], [0.82, [255, 178, 92], 0.3], [1, [255, 210, 140], 0.42]
    ]);
    ctx.fill();
    ctx.restore();
    // (b) dark warm under-edge so the crescent keeps contrast against bright scenes
    ribbon(1.06, 1.1, 1.1);
    ctx.fillStyle = rgba([96, 16, 26], 0.4 * fade);
    ctx.fill();
    // (c) main amber crescent
    ctx.save();
    ctx.globalAlpha = fade;
    ribbon(1, 0, 0);
    ctx.fillStyle = linGrad(ctx, tailP[0], tailP[1], gx, gy, [
      [0, [255, 118, 50], 0.02], [0.4, [255, 146, 64], 0.55], [0.76, [255, 196, 112], 0.86], [1, [255, 240, 200], 0.97]
    ]);
    ctx.fill();
    ctx.restore();
    // (d) hot core hugging the cutting edge, additive
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade;
    ribbon(0.4, -0.5, 0);
    ctx.fillStyle = linGrad(ctx, tailP[0], tailP[1], gx, gy, [
      [0, [255, 170, 90], 0], [0.5, [255, 210, 136], 0.42], [0.86, [255, 238, 194], 0.8], [1, [255, 251, 236], 0.98]
    ]);
    ctx.fill();
    ctx.restore();
    // (e) crisp strokes: cutting edge bright, inner edge faint, plus brush streaks
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (i = 3; i <= N; i++) {
      if (i === 3) ctx.moveTo(outP[i][0], outP[i][1]); else ctx.lineTo(outP[i][0], outP[i][1]);
    }
    ctx.strokeStyle = linGrad(ctx, outP[3][0], outP[3][1], headP[0] - outP[3][0], headP[1] - outP[3][1], [
      [0, [255, 176, 96], 0], [0.45, [255, 216, 142], 0.6], [1, [255, 250, 232], 0.98]
    ]);
    ctx.lineWidth = 2.2; ctx.stroke();
    function innerArc(frac, col, a0, a1, lw) {
      ctx.beginPath();
      for (var q = 1; q <= N - 1; q++) {
        var k = sampleKeys(lerp(tail, head, q / N));
        var w = q / N;
        var th = maxTh * Math.pow(Math.sin(Math.PI * Math.pow(w, 0.72)), 0.85) * frac;
        var x = k.hx + Math.cos(k.ang) * (rOut - th), y = k.hy + Math.sin(k.ang) * (rOut - th);
        if (q === 1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = linGrad(ctx, tailP[0], tailP[1], gx, gy, [[0, col, a0], [1, col, a1]]);
      ctx.lineWidth = lw; ctx.stroke();
    }
    innerArc(1, [255, 196, 130], 0, 0.75, 1.15);
    innerArc(0.55, [255, 236, 198], 0, 0.34, 0.9);
    innerArc(0.8, [255, 246, 222], 0, 0.4, 0.8);
    ctx.restore();
    // (f) sparks off the cutting edge + head glint
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < 6; i++) {
      var wt = 0.5 + i * 0.09;
      if (wt > 1) wt = 1;
      var kk = sampleKeys(lerp(tail, head, wt));
      var cc = Math.cos(kk.ang), ss = Math.sin(kk.ang);
      var rSp = rOut + 2.5 + ((i * 37) % 9) * 0.8 + 1.6 * Math.sin(i * 3.1 + R.t * 9);
      var sx = kk.hx + cc * rSp, sy = kk.hy + ss * rSp;
      var ssz = 0.75 + ((i * 13) % 5) * 0.22;
      var spA = (1 - Math.abs(wt - 0.86) / 0.42);
      if (spA < 0.05) spA = 0.05;
      ctx.beginPath(); ctx.arc(sx, sy, ssz, 0, TAU);
      ctx.fillStyle = rgba(i % 2 ? [255, 232, 172] : [255, 178, 92], 0.8 * spA * fade);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + cc * (3.5 + i * 0.9), sy + ss * (3.5 + i * 0.9));
      ctx.strokeStyle = rgba([255, 206, 128], 0.42 * spA * fade); ctx.lineWidth = 1.0; ctx.lineCap = 'round'; ctx.stroke();
    }
    if (u > 0.3 && u < 0.6) {
      var gl = 0.5 + 0.5 * Math.sin((u - 0.3) / 0.3 * Math.PI);
      var tk = sampleKeys(Math.min(u, STRIKE1));
      var gcx = tk.hx + Math.cos(tk.ang) * (rOut - 1), gcy = tk.hy + Math.sin(tk.ang) * (rOut - 1);
      var fl = gl * fade;
      ctx.strokeStyle = rgba([255, 250, 236], 0.92 * fl); ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gcx - 6.5, gcy); ctx.lineTo(gcx + 6.5, gcy); ctx.moveTo(gcx, gcy - 6.5); ctx.lineTo(gcx, gcy + 6.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(gcx, gcy, 2.0, 0, TAU); ctx.fillStyle = rgba([255, 250, 236], 0.9 * fl); ctx.fill();
      ctx.save(); ctx.translate(gcx, gcy); ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = rgba([255, 240, 204], 0.62 * fl); ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- dash ghosts, hit, motes
  function drawGhosts(ctx, R, wx, wy, face, sc, dk) {
    if (dk <= 0.02) return;
    if (!R.reduced) {
      ctx.save();
      ctx.lineCap = 'round';
      // trailing wind streaks swept back along the dash path
      for (var j = 0; j < 6; j++) {
        var ly = wy - (16 + j * 15) * sc;
        var lx0 = wx - face * (10 + j * 5) * sc;
        var len = (52 + (j % 3) * 26) * dk * sc;
        var lg = linGrad(ctx, lx0, ly, -face * len, 0, [
          [0, [226, 240, 255], 0.44 * dk], [0.45, [186, 214, 255], 0.22 * dk], [1, [150, 186, 255], 0]
        ]);
        ctx.beginPath();
        ctx.moveTo(lx0, ly);
        ctx.quadraticCurveTo(lx0 - face * len * 0.5, ly - 2.2 * sc, lx0 - face * len, ly - 1.0 * sc);
        ctx.strokeStyle = lg; ctx.lineWidth = (1.7 - (j % 2) * 0.55) * sc; ctx.stroke();
      }
      // dust kicked up behind the heels
      for (j = 0; j < 3; j++) {
        var dkx = wx - face * (10 + j * 13) * dk * sc, dky = wy - (2 + j * 1.7) * sc;
        ctx.beginPath();
        if (ctx.ellipse) ctx.ellipse(dkx, dky, (7 + j * 4.5) * sc, (2.6 + j * 0.8) * sc, 0, 0, TAU);
        else ctx.arc(dkx, dky, 4 * sc, 0, TAU);
        ctx.fillStyle = 'rgba(214,216,236,' + ((0.22 - j * 0.06) * dk).toFixed(3) + ')';
        ctx.fill();
      }
      ctx.restore();
    }
    var n = R.reduced ? 1 : 3;
    for (var i = n; i >= 1; i--) {
      var off = -(5 + i * 10) * dk * sc;
      var a = (0.56 - i * 0.11) * dk;
      if (a < 0.05) continue;
      ctx.save();
      ctx.translate(wx + face * off, wy);
      ctx.scale(face * sc, -sc);
      // legs as cool tapered streaks
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(170,206,255,' + (a * 0.9).toFixed(3) + ')';
      ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.moveTo(3, 46); ctx.lineTo(17, 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2, 46); ctx.lineTo(-15, 9); ctx.stroke();
      // torso silhouette, lit on the leading side and melting away behind
      ctx.fillStyle = linGrad(ctx, 12, 0, -22, 0, [[0, [214, 234, 255], a], [0.5, [152, 192, 250], a * 0.72], [1, [118, 158, 232], a * 0.28]]);
      ctx.beginPath();
      ctx.moveTo(-8, 45); ctx.quadraticCurveTo(-11, 62, -6, 77);
      ctx.quadraticCurveTo(-2, 87, 5, 87); ctx.quadraticCurveTo(12, 85, 13, 75);
      ctx.quadraticCurveTo(10, 62, 8, 47); ctx.quadraticCurveTo(0, 42, -8, 45);
      ctx.closePath(); ctx.fill();
      // helm + visor wedge
      ctx.beginPath(); ctx.arc(4, 99, 10, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(9.5, 105); ctx.lineTo(21, 96); ctx.lineTo(10, 91); ctx.closePath(); ctx.fill();
      // rim light on the leading edge
      ctx.strokeStyle = 'rgba(234,244,255,' + (a * 1.3).toFixed(3) + ')';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(9, 48); ctx.quadraticCurveTo(11.5, 62, 12.6, 75); ctx.stroke();
      ctx.beginPath(); ctx.arc(4, 99, 10.2, -0.9, 0.5); ctx.stroke();
      // sword arc streak swept back
      ctx.strokeStyle = linGrad(ctx, 6, 70, -44, -20, [[0, [255, 240, 212], a * 1.5], [1, [255, 186, 118], 0]]);
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(6, 68); ctx.quadraticCurveTo(-14, 64, -38, 48); ctx.stroke();
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(2, 74); ctx.quadraticCurveTo(-16, 70, -30, 58); ctx.stroke();
      // scarf streamer
      ctx.fillStyle = linGrad(ctx, -4, 88, -52, 2, [[0, [255, 130, 98], a * 1.3], [0.6, [236, 76, 66], a * 0.8], [1, [200, 52, 60], 0]]);
      ctx.beginPath(); ctx.moveTo(-4, 88); ctx.quadraticCurveTo(-26, 99, -58, 91); ctx.quadraticCurveTo(-40, 84, -34, 76); ctx.closePath(); ctx.fill();
      // lantern ember trail
      ctx.strokeStyle = linGrad(ctx, 22, 54, -28, -4, [[0, [255, 238, 194], a * 1.7], [1, [255, 150, 70], 0]]);
      ctx.lineWidth = 5.2;
      ctx.beginPath(); ctx.moveTo(22, 54); ctx.lineTo(-4, 50); ctx.stroke();
      ctx.beginPath(); ctx.arc(22, 54, 4.2, 0, TAU); ctx.fillStyle = 'rgba(255,208,136,' + (a * 1.6).toFixed(3) + ')'; ctx.fill();
      ctx.restore();
    }
  }

  function drawHitFX(ctx, P, R, hk, sprX, sprY) {
    if (hk <= 0.01) return;
    var a = Math.pow(hk, 1.4);
    glowAt(ctx, -2, 65, 24 + 16 * (1 - hk), 0.85 * a);
    // white flash burst at the point of impact
    var fl = Math.pow(hk, 2.4);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(-2, 65);
    var burst = 15 + 24 * (1 - hk);
    ctx.beginPath();
    for (var q = 0; q < 12; q++) {
      var qa = q * Math.PI / 6 + 0.4;
      var qr = q % 2 === 0 ? burst : burst * 0.3;
      if (q === 0) ctx.moveTo(Math.cos(qa) * qr, Math.sin(qa) * qr);
      else ctx.lineTo(Math.cos(qa) * qr, Math.sin(qa) * qr);
    }
    ctx.closePath();
    ctx.fillStyle = rgba([255, 250, 240], 0.88 * fl); ctx.fill();
    ctx.restore();
    // red / amber impact flecks thrown out from the chest
    var cols = [[255, 240, 214], [255, 144, 96], P.scarfMid];
    for (var i = 0; i < 6; i++) {
      var ang = 2.05 + i * 0.29 + 0.1 * Math.sin(i * 7.3);
      var d0 = 11 + (1 - hk) * 22 + i * 2.4;
      var d1 = d0 + 8 + (i % 3) * 4.5;
      ctx.beginPath();
      ctx.moveTo(-2 + Math.cos(ang) * d0, 65 + Math.sin(ang) * d0 * 0.82);
      ctx.lineTo(-2 + Math.cos(ang) * d1, 65 + Math.sin(ang) * d1 * 0.82);
      ctx.strokeStyle = rgba(cols[i % 3], (0.9 - i * 0.05) * a);
      ctx.lineWidth = 1.9 - (i % 2) * 0.6; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.save();
    ctx.translate(-3, 65);
    ctx.rotate(0.78);
    ctx.strokeStyle = rgba([255, 244, 220], 0.9 * a); ctx.lineWidth = 1.6;
    ctx.strokeRect(-6.5, -6.5, 13, 13);
    ctx.restore();
    // small dust ring at feet
    ctx.beginPath();
    if (ctx.ellipse) ctx.ellipse(0, 6, 18 + 10 * (1 - hk), 4.5, 0, 0, TAU); else ctx.arc(0, 6, 10, 0, TAU);
    ctx.strokeStyle = rgba([226, 214, 220], 0.35 * a); ctx.lineWidth = 1.4; ctx.stroke();
  }

  function drawRaiseFX(ctx, P, R, tip, rk) {
    if (rk <= 0.01) return;
    glowAt(ctx, tip[0], tip[1], 24, 0.55 * rk);
    for (var i = 0; i < 7; i++) {
      var ph = (R.t * 0.42 + i * 0.371) % 1;
      var mx = tip[0] + Math.sin(i * 2.3 + R.t * 0.8) * (6 + i * 1.3);
      var my = tip[1] + (i - 3) * 3.2 + ph * 22;
      var ma = rk * Math.sin(Math.PI * ph) * 0.85;
      ctx.beginPath(); ctx.arc(mx, my, 1.1 + (i % 3) * 0.4, 0, TAU);
      ctx.fillStyle = rgba([255, 224, 150], ma); ctx.fill();
    }
  }

  // ---------------------------------------------------------------- main entry
  HL.knight = function (ctx, s) {
    if (!ctx || !s) return;
    var t = +s.time || 0;
    var p = s.player || {};
    var night = clamp01(+s.night || 0);
    var dawn = clamp01(+s.dawn || 0);
    var phase = s.phase || 'fight';
    var reduced = !!s.reduced;
    var P = buildPal(night, dawn);
    var PF = farPal(P);

    var x = +p.x; if (!isFinite(x)) x = 640;
    var y = +p.y; if (!isFinite(y)) y = 532;
    var face = p.face < 0 ? -1 : 1;
    var depth = clamp01((y - 422) / 232);
    var sc = 0.88 + 0.26 * depth;
    var mv = p.moving ? (typeof p.moving === 'number' ? clamp01(p.moving) : 1) : 0;
    var stride = +p.stride || 0;
    var swing = clamp01(+p.swing || 0);
    var dash = clamp01(+p.dash || 0);
    var hit = clamp01(+p.hit || 0);
    var invuln = +p.invuln || 0; if (!isFinite(invuln)) invuln = 0;

    var downK = phase === 'defeat' ? 1 : 0;
    var raiseK = (phase === 'victory' || phase === 'ritual') ? smooth(0.10, 0.62, dawn) : 0;
    if (downK > 0) raiseK = 0;
    var dashK = Math.pow(dash, 0.72) * (1 - downK);
    var hitK = hit * (1 - downK);
    var u = 1 - swing;
    var atkW = swing > 0.0005 ? smooth(0.90, 0.74, u) : 0;
    var wW = mv * (1 - atkW) * (1 - downK) * (1 - raiseK);
    var K = swing > 0.0005 ? sampleKeys(u) : IDLE_KEY;
    var br = Math.sin(t * 1.95);
    var flick = 1 + (0.055 * Math.sin(t * 11.3) + 0.035 * Math.sin(t * 17.7 + 1.3)) * (reduced ? 0.35 : 1);
    var ampS = reduced ? 0.45 : 1;

    // ---- pose
    var bob = wW * (-1.5 * Math.cos(2 * stride)) + (0.75 * br) * (1 - 0.55 * wW) * (1 - 0.6 * downK);
    var crouch = K.crouch * atkW + 5.6 * dashK + 1.6 * hitK + 20.5 * downK - 1.0 * raiseK;
    var pelvisX = K.lunge * atkW + 1.1 * wW * Math.cos(2 * stride + 0.5) - 3.8 * hitK + 3.8 * dashK;
    var pelvisY = 48.5 + bob - crouch;
    var lean = K.lean * atkW + 0.05 * (1 - atkW) + 0.078 * wW + 0.022 * wW * Math.sin(2 * stride + 0.3)
      + 0.31 * dashK - 0.27 * hitK + 0.40 * downK - 0.055 * raiseK + 0.012 * br * (1 - 0.5 * mv);
    var headTilt = 0.05 + 0.022 * br * (1 - 0.5 * mv) + 0.035 * wW + 0.13 * dashK - 0.17 * hitK + 0.44 * downK - 0.15 * raiseK;

    // feet targets
    var nearFx = -4.0, farFx = 5.4, nearLift = 0, farLift = 0, nearPitch = -0.03, farPitch = 0.03;
    if (wW > 0.001) {
      var ax = 12.5;
      nearFx = lerp(nearFx, 0.8 + ax * Math.cos(stride), wW);
      farFx = lerp(farFx, 0.8 - ax * Math.cos(stride), wW);
      nearLift = Math.pow(Math.max(0, -Math.sin(stride)), 1.15) * 9.2 * wW;
      farLift = Math.pow(Math.max(0, Math.sin(stride)), 1.15) * 9.2 * wW;
      nearPitch = lerp(nearPitch, 0.30 * Math.sin(stride + 0.65) - 0.20 * Math.max(0, Math.sin(stride)), wW);
      farPitch = lerp(farPitch, -0.30 * Math.sin(stride + 0.65) - 0.20 * Math.max(0, -Math.sin(stride)), wW);
    }
    if (atkW > 0) {
      var ln = K.lunge;
      nearFx += ln * 0.85;
      nearLift += 3.0 * Math.sin(Math.PI * clamp01(Math.abs(ln) / 7.5)) * atkW;
      nearPitch += 0.16 * clamp01(ln / 7.5) * atkW;
      farFx -= ln * 0.12;
    }
    if (dashK > 0) {
      nearFx = lerp(nearFx, 17, dashK); nearLift = lerp(nearLift, 3.2, dashK); nearPitch = lerp(nearPitch, 0.25, dashK);
      farFx = lerp(farFx, -15, dashK); farLift = lerp(farLift, 4.0, dashK); farPitch = lerp(farPitch, -0.55, dashK);
    }
    if (hitK > 0) {
      nearFx = lerp(nearFx, -2.5, hitK); farFx = lerp(farFx, 1.5, hitK);
    }
    if (downK > 0) {
      nearFx = lerp(nearFx, 10.5, downK); nearLift = lerp(nearLift, 0, downK); nearPitch = lerp(nearPitch, 0.05, downK);
      farFx = lerp(farFx, -13, downK); farLift = lerp(farLift, 4.5, downK); farPitch = lerp(farPitch, -0.85, downK);
    }
    var ankleBaseY = 8.3;
    var nearAnkle = [pelvisX + nearFx, ankleBaseY + nearLift];
    var farAnkle = [pelvisX + farFx, ankleBaseY + farLift];
    var hipN = [pelvisX + 1.1, pelvisY - 0.4];
    var hipF = [pelvisX - 1.6, pelvisY - 0.8];
    // in defeat the pelvis sits low; feet slide outward relative to pelvis
    if (downK > 0) { nearAnkle[0] = pelvisX + nearFx; farAnkle[0] = pelvisX + farFx; }

    // hand targets (torso-independent local space)
    var hxS = K.hx + wW * (1.6 * Math.cos(stride + 0.5) + 0.6) + (1 - wW * 0.6) * 0.6 * br * (1 - atkW);
    var hyS = K.hy + wW * 0.9 * Math.cos(2 * stride + 0.3) + (1 - wW * 0.6) * 0.6 * br;
    var angS = K.ang + wW * 0.07 * Math.sin(stride + 0.2) + (1 - wW) * 0.025 * br;
    hxS += 3.5 * hitK; hyS += 4.0 * hitK; angS += 0.25 * hitK;
    hxS = lerp(hxS, -11.5, dashK); hyS = lerp(hyS, 61.0, dashK); angS = lerp(angS, -2.5, dashK);
    hxS = lerp(hxS, 16.5, downK); hyS = lerp(hyS, 46.5, downK); angS = lerp(angS, -1.28, downK);
    hxS = lerp(hxS, 8.0, raiseK); hyS = lerp(hyS, 99.0, raiseK); angS = lerp(angS, 1.42, raiseK);

    var hxL = 14.5 + wW * (1.2 * Math.sin(stride + 0.4)) + 0.5 * br + (1 - wW) * 0.25 * Math.sin(t * 1.3);
    var hyL = 63.0 + wW * 0.8 * Math.abs(Math.cos(stride)) + 0.45 * br;
    hxL += 3.0 * hitK; hyL += 3.5 * hitK;
    hxL = lerp(hxL, 8.5, dashK); hyL = lerp(hyL, 64.5, dashK);
    hxL = lerp(hxL, 11.0, downK); hyL = lerp(hyL, 27.0, downK);
    hxL = lerp(hxL, 16.0, raiseK); hyL = lerp(hyL, 65.0, raiseK);

    // shoulders
    var S_near = torsoPt(pelvisX, pelvisY, lean, -1.2, 30.6);
    var S_far = torsoPt(pelvisX, pelvisY, lean, 2.4, 30.0);

    // scarf anchor (world-local back of neck)
    var A_main = torsoPt(pelvisX, pelvisY, lean, -4.8, 36.0);
    var A_sash = torsoPt(pelvisX, pelvisY, lean, -5.4, 4.2);

    // lantern pendulum angle
    var thIdle = 0.10 * Math.sin(1.8 * t + 0.3) + 0.03 * Math.sin(3.1 * t);
    var theta = thIdle + wW * 0.30 * Math.sin(stride + 0.9) - 0.9 * dashK + 0.5 * hitK * Math.cos(12 * hit) - 0.25 * raiseK;
    if (reduced) theta *= 0.45;

    var R = {
      t: t, night: night, dawn: dawn, scene: s.scene || 'valley', mv: mv, wW: wW, stride: stride,
      reduced: reduced, flick: flick, br: br, downK: downK, raiseK: raiseK, dashK: dashK, hitK: hitK,
      headTilt: headTilt, P: P, PF: PF
    };

    // ================================================= world-space ground & speed effects
    var wx = x, wy = y;
    // warm lantern pool on the ground (ahead of the knight)
    var poolX = wx + face * sc * 22;
    var poolW = (118 + 46 * night) * sc, poolH = poolW * 0.36;
    var poolA = (0.22 + 0.34 * night + 0.10 * dawn) * flick * (1 - 0.5 * downK);
    glowAt(ctx, poolX, wy + 2.5, poolW, poolA, poolW, poolH);
    glowAt(ctx, poolX, wy + 2.0, poolW * 0.5, poolA * 0.7, poolW * 0.5, poolH * 0.55);
    // contact shadow
    var S = sprites();
    var shW = 66 * sc * (1 - 0.18 * dashK + 0.16 * downK), shH = 20 * sc * (1 + 0.08 * downK);
    var shX = wx + face * 2.5 * sc, shY = wy + 1.5;
    ctx.save();
    if (S.shadow) {
      ctx.globalAlpha = 0.72 * (1 - 0.25 * dashK);
      ctx.drawImage(S.shadow, shX - shW * 0.5, shY - shH * 0.5, shW, shH);
      ctx.globalAlpha = 0.55 * (1 - 0.25 * dashK);
      ctx.drawImage(S.shadow, shX + face * 1.5 * sc - shW * 0.31, shY - shH * 0.3, shW * 0.62, shH * 0.62);
    } else {
      ctx.fillStyle = 'rgba(8,10,26,0.42)';
      ctx.beginPath(); ctx.arc(shX, shY, shW * 0.5, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // dash afterimages
    drawGhosts(ctx, R, wx, wy, face, sc, dashK);

    // ================================================= local y-up hero frame
    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(face * sc, -sc);

    var blink = 1;
    if (invuln > 0 && !reduced) blink = 0.80 + 0.20 * Math.cos(t * 22);
    ctx.globalAlpha = blink;

    // waist sash ribbons (behind legs)
    var wv = t * (3.8 + 4.8 * wW + 2.0 * dashK) + stride * 0.85 * wW;
    drawScarf(ctx, P, R, A_sash, {
      len: 19 + 3 * wW + 5 * dashK, w0: 2.75, lift: 0.14 - 0.1 * dashK,
      droop: 1.05 - 0.55 * wW - 0.45 * dashK, amp: 0.30 * ampS, wave: wv + 1.1, ph2: 0.6, tone: 0.3, notch: 3.2
    });
    drawScarf(ctx, P, R, [A_sash[0] + 1.2, A_sash[1] - 0.8], {
      len: 14 + 2 * wW + 4 * dashK, w0: 2.35, lift: 0.05 - 0.05 * dashK,
      droop: 1.12 - 0.5 * wW - 0.4 * dashK, amp: 0.26 * ampS, wave: wv + 2.6, ph2: 2.3, tone: 0.55, notch: 2.6
    });

    // long wind-blown scarf: two layered silk ribbons trailing from the cowl
    drawScarf(ctx, P, R, [A_main[0] - 0.8, A_main[1] - 0.8], {
      len: 46 + 7 * wW + 5 * dashK - 6 * downK, w0: 3.1,
      lift: 0.54 - 0.26 * wW - 0.46 * dashK - 0.44 * downK,
      droop: 0.84 - 0.54 * wW - 0.78 * dashK + 0.3 * downK,
      amp: 0.31 * ampS * (1 + 0.1 * dashK), wave: wv + 1.9, ph2: 2.3, tone: 0.46, notch: 3.6
    });
    drawScarf(ctx, P, R, A_main, {
      len: 60 + 10 * wW + 7 * dashK - 7 * downK, w0: 4.5,
      lift: 0.70 - 0.32 * wW - 0.54 * dashK - 0.56 * downK,
      droop: 0.72 - 0.46 * wW - 0.72 * dashK + 0.34 * downK,
      amp: (0.25 + 0.04 * wW - 0.12 * dashK - 0.06 * downK) * ampS, wave: wv, ph2: 0, tone: 0, notch: 5.2
    });

    // far arm (lantern) + far leg first
    var farArm = drawArm(ctx, PF, S_far[0], S_far[1], hxL, hyL, -1, true, null);
    drawLeg(ctx, PF, hipF, farAnkle[0], farAnkle[1], farPitch);
    drawLeg(ctx, P, hipN, nearAnkle[0], nearAnkle[1], nearPitch);

    // torso group in leaning frame
    ctx.save();
    ctx.translate(pelvisX, pelvisY);
    ctx.rotate(-lean);
    drawTorso(ctx, P, R);
    ctx.restore();

    // near arm (sword)
    var nearArm = drawArm(ctx, P, S_near[0], S_near[1], hxS, hyS, -1, true, null);
    // sword
    drawSword(ctx, P, R, nearArm.hx, nearArm.hy, angS);

    // near pauldron over shoulder
    ctx.save();
    ctx.translate(pelvisX, pelvisY);
    ctx.rotate(-lean);
    drawPauldron(ctx, P, R, true);
    ctx.restore();

    // lantern assembly
    var glass = drawLantern(ctx, P, R, [farArm.hx, farArm.hy], theta, night, dawn);

    // reset blink for luminous effects
    ctx.globalAlpha = 1;

    // slash arc
    if (atkW > 0) drawSlash(ctx, P, R, u);

    // lantern halo (drawn over the figure so it blooms)
    var nightA = 0.26 + 0.32 * night + 0.10 * dawn;
    var haloA = nightA * flick * (1 - 0.35 * downK) * (1 + 0.15 * raiseK);
    glowAt(ctx, glass[0], glass[1], 24 * flick, Math.min(0.75, haloA * 1.15));
    glowAt(ctx, glass[0], glass[1], (66 + 34 * night) * flick, Math.min(0.7, haloA));
    // hot core right on the glass
    glowAt(ctx, glass[0], glass[1], 10.5, 0.6 * flick);

    // victory / ritual gold
    if (raiseK > 0) {
      var tip = [nearArm.hx + Math.cos(angS) * 52.5, nearArm.hy + Math.sin(angS) * 52.5];
      drawRaiseFX(ctx, P, R, tip, raiseK);
    }

    // hit feedback
    if (hitK > 0.01) drawHitFX(ctx, P, R, hitK);

    ctx.restore();
  };
})();
