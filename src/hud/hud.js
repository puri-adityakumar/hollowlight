(function (root) {
  'use strict';
  var HL = root.HL = root.HL || {};

  var W = 1280, H = 720;
  var DASH_TOTAL = 0.72;
  var COST_BUILD = 3;

  var C = {
    ink: '#0B1226', ink2: '#15203F', ivory: '#EEF3FF', warm: '#FFF4DA',
    gold: '#FFD166', goldDeep: '#D6A25B', brass: '#E3C283', brassDim: '#A98B56',
    mint: '#7BE0B0', danger: '#FF7A6B', secondary: '#9FB3D9', amber: '#FFB55C',
    ember: '#FF9947', core: '#FFF2CC'
  };

  var FONT_UI = '"Palatino Linotype","Book Antiqua",Palatino,"Noto Serif",Georgia,"Times New Roman",serif';
  var FONT_DISPLAY = '"Palatino Linotype","Book Antiqua",Palatino,"Noto Serif Display","Noto Serif",Georgia,"Times New Roman",serif';

  var MENU_BEGIN = { x: 508, y: 580, w: 264, h: 50 };
  var SOUND_CHIP = { x: 1192, y: 14, w: 32, h: 32 };
  var PAUSE_CHIP = { x: 1232, y: 14, w: 32, h: 32 };
  var PAUSE_RESUME = { x: 510, y: 368, w: 260, h: 46 };
  var PAUSE_RETRY = { x: 510, y: 428, w: 260, h: 42 };
  var PAUSE_SOUND = { x: 530, y: 488, w: 220, h: 32 };
  var DEFEAT_RETRY = { x: 490, y: 540, w: 300, h: 48 };
  var DEFEAT_SOUND = { x: 550, y: 596, w: 180, h: 32 };
  var VICTORY_REPLAY = { x: 490, y: 566, w: 300, h: 48 };
  var VICTORY_SOUND = { x: 550, y: 624, w: 180, h: 30 };

  /* ---------------------------------------------------------------- utils */

  function num(v, d) {
    return (typeof v === 'number' && isFinite(v)) ? v : d;
  }

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function hit(r, x, y) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function hash1(n) {
    var v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  }

  var alphaCache = {};
  function withAlpha(hex, a) {
    if (typeof hex !== 'string' || hex.charAt(0) !== '#') return hex;
    a = Math.round(clamp(a, 0, 1) * 100) / 100;
    var key = hex + '|' + a;
    var got = alphaCache[key];
    if (got) return got;
    var h = hex.slice(1);
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h, 16);
    if (!isFinite(n)) return hex;
    var out = 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    if (Object.keys(alphaCache).length > 400) alphaCache = {};
    alphaCache[key] = out;
    return out;
  }

  function fontStr(size, weight, style, family) {
    return (style ? style + ' ' : '') + (weight || 400) + ' ' + size + 'px ' + (family || FONT_UI);
  }

  function measureTracked(ctx, str, tracking) {
    var s = String(str == null ? '' : str);
    if (!s.length) return 0;
    if (!tracking) return ctx.measureText(s).width;
    var total = 0;
    for (var i = 0; i < s.length; i++) total += ctx.measureText(s.charAt(i)).width;
    return total + tracking * (s.length - 1);
  }

  function drawTracked(ctx, str, x, y, o) {
    var s = String(str == null ? '' : str);
    if (!s.length) return;
    var tracking = o.tracking || 0;
    var align = o.align || 'left';
    ctx.save();
    ctx.font = o.font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (o.alpha != null) ctx.globalAlpha *= o.alpha;
    if (o.shadow) {
      ctx.shadowColor = o.shadowColor || 'rgba(5,8,18,0.8)';
      ctx.shadowBlur = o.shadowBlur == null ? 5 : o.shadowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = o.shadowY == null ? 1.5 : o.shadowY;
    }
    ctx.fillStyle = o.fill || '#fff';
    var w = measureTracked(ctx, s, tracking);
    var startX = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
    if (!tracking) {
      ctx.fillText(s, startX, y);
    } else {
      var cx = startX;
      for (var i = 0; i < s.length; i++) {
        var ch = s.charAt(i);
        ctx.fillText(ch, cx, y);
        cx += ctx.measureText(ch).width + tracking;
      }
    }
    ctx.restore();
  }

  function fitText(ctx, str, maxW, maxSize, minSize, tracking, weight, family, style) {
    var s = String(str == null ? '' : str);
    var size = maxSize;
    ctx.save();
    ctx.font = fontStr(size, weight, style, family);
    var w = measureTracked(ctx, s, tracking);
    while (w > maxW && size > minSize) {
      size = Math.max(minSize, size - 0.5);
      ctx.font = fontStr(size, weight, style, family);
      w = measureTracked(ctx, s, tracking);
    }
    var text = s;
    if (w > maxW) {
      var cut = s;
      var found = false;
      while (cut.length > 1) {
        cut = cut.slice(0, cut.length - 1).replace(/\s+$/, '');
        var cand = cut + '\u2026';
        w = measureTracked(ctx, cand, tracking);
        if (w <= maxW) { text = cand; found = true; break; }
      }
      if (!found) { text = '\u2026'; w = measureTracked(ctx, text, tracking); }
    }
    ctx.restore();
    return { size: size, text: text, width: w };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function notchedRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arc(x + w, y, r, Math.PI, Math.PI / 2, true);
    ctx.lineTo(x + w, y + h - r);
    ctx.arc(x + w, y + h, r, -Math.PI / 2, Math.PI, true);
    ctx.lineTo(x + r, y + h);
    ctx.arc(x, y + h, r, 0, -Math.PI / 2, true);
    ctx.lineTo(x, y + r);
    ctx.arc(x, y, r, Math.PI / 2, 0, true);
    ctx.closePath();
  }

  function diamond(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  }

  function subEllipse(ctx, cx, cy, rx, ry, a0, a1, ccw) {
    if (typeof ctx.ellipse === 'function') {
      ctx.ellipse(cx, cy, rx, ry, 0, a0, a1, !!ccw);
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    ctx.arc(0, 0, 1, a0, a1, !!ccw);
    ctx.restore();
  }

  function sparkPath(ctx, cx, cy, r) {
    var k = r * 0.16;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + k, cy - k, cx + r, cy);
    ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + r);
    ctx.quadraticCurveTo(cx - k, cy + k, cx - r, cy);
    ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - r);
    ctx.closePath();
  }

  function scrimTop(ctx, h, a) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(7,10,23,' + a.toFixed(3) + ')');
    g.addColorStop(0.55, 'rgba(7,10,23,' + (a * 0.58).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(7,10,23,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, h);
  }

  function scrimBottom(ctx, top, a) {
    var g = ctx.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, 'rgba(7,10,23,0)');
    g.addColorStop(0.55, 'rgba(7,10,23,' + (a * 0.6).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(7,10,23,' + a.toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, top, W, H - top);
  }

  function vignette(ctx, strength) {
    var g = ctx.createRadialGradient(640, 372, 230, 640, 372, 790);
    g.addColorStop(0, 'rgba(5,8,18,0)');
    g.addColorStop(0.62, 'rgba(5,8,18,' + (strength * 0.35).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(5,8,18,' + strength.toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function ornamentRule(ctx, cx, y, halfW, o) {
    o = o || {};
    var alpha = o.alpha == null ? 0.6 : o.alpha;
    var color = o.color || C.brass;
    var gap = o.gap == null ? 12 : o.gap;
    var yy = y + 0.5;
    ctx.save();
    ctx.lineWidth = 1;
    var lg = ctx.createLinearGradient(cx - halfW, yy, cx - gap, yy);
    lg.addColorStop(0, withAlpha(color, 0));
    lg.addColorStop(0.5, withAlpha(color, alpha * 0.65));
    lg.addColorStop(1, withAlpha(color, alpha));
    ctx.strokeStyle = lg;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, yy);
    ctx.lineTo(cx - gap, yy);
    ctx.stroke();
    var rg = ctx.createLinearGradient(cx + gap, yy, cx + halfW, yy);
    rg.addColorStop(0, withAlpha(color, alpha));
    rg.addColorStop(0.5, withAlpha(color, alpha * 0.65));
    rg.addColorStop(1, withAlpha(color, 0));
    ctx.strokeStyle = rg;
    ctx.beginPath();
    ctx.moveTo(cx + gap, yy);
    ctx.lineTo(cx + halfW, yy);
    ctx.stroke();
    if (o.diamond !== false) {
      ctx.fillStyle = withAlpha(color, Math.min(1, alpha + 0.15));
      diamond(ctx, cx, yy, o.diamondR || 3.2);
      ctx.fill();
    }
    ctx.restore();
  }

  function keycapWidth(ctx, label, h, fs) {
    var size = fs || Math.round(h * 0.58 * 10) / 10;
    ctx.save();
    ctx.font = fontStr(size, 700, '', FONT_UI);
    var tw = measureTracked(ctx, String(label == null ? '' : label), 0.4);
    ctx.restore();
    var padX = Math.max(6, Math.round(h * 0.32));
    return Math.max(h, tw + padX * 2);
  }

  function drawKeycap(ctx, label, x, cy, o) {
    o = o || {};
    var h = o.h || 20;
    var fs = o.fs || Math.round(h * 0.58 * 10) / 10;
    var tracking = 0.4;
    var text = String(label == null ? '' : label);
    ctx.save();
    ctx.font = fontStr(fs, 700, '', FONT_UI);
    var tw = measureTracked(ctx, text, tracking);
    var padX = Math.max(6, Math.round(h * 0.32));
    var w = Math.max(h, tw + padX * 2);
    var align = o.align || 'left';
    var left = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
    var top = cy - h / 2;
    var rad = Math.min(5, h * 0.24);
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1.5;
    roundRectPath(ctx, left, top, w, h, rad);
    var g = ctx.createLinearGradient(0, top, 0, top + h);
    g.addColorStop(0, '#F7E3B8');
    g.addColorStop(0.55, '#E3C283');
    g.addColorStop(1, '#C39A58');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = 'rgba(0,0,0,0)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    roundRectPath(ctx, left + 0.5, top + 0.5, w - 1, h - 1, Math.min(4.5, h * 0.22));
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,244,214,0.55)';
    ctx.stroke();
    ctx.save();
    roundRectPath(ctx, left + 1, top + 1, w - 2, h * 0.46, Math.min(4, h * 0.2));
    ctx.clip();
    ctx.fillStyle = 'rgba(255,250,235,0.26)';
    ctx.fillRect(left, top, w, h * 0.46);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#241A0C';
    var total = measureTracked(ctx, text, tracking);
    var tx = left + w / 2 - total / 2;
    var base = cy + fs * 0.35 + 0.3;
    if (!tracking) {
      ctx.fillText(text, tx, base);
    } else {
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        ctx.fillText(ch, tx, base);
        tx += ctx.measureText(ch).width + tracking;
      }
    }
    ctx.restore();
    return w;
  }

  function drawHints(ctx, cx, baseline, items, size, alpha) {
    if (!items || !items.length) return;
    size = size || 11.5;
    alpha = alpha == null ? 1 : alpha;
    var keyFont = fontStr(size, 700, '', FONT_UI);
    var labFont = fontStr(size, 400, '', FONT_UI);
    var kT = 0.7, lT = 0.1, gap = 5, sepW = 24;
    var i, widths = [], total = 0;
    for (i = 0; i < items.length; i++) {
      ctx.font = keyFont;
      var kw = measureTracked(ctx, items[i][0], kT);
      ctx.font = labFont;
      var lw = measureTracked(ctx, items[i][1], lT);
      var w = kw + gap + lw;
      widths.push(w);
      total += w;
    }
    total += sepW * (items.length - 1);
    var x = cx - total / 2;
    ctx.save();
    ctx.globalAlpha *= alpha;
    for (i = 0; i < items.length; i++) {
      ctx.font = keyFont;
      var kw2 = measureTracked(ctx, items[i][0], kT);
      drawTracked(ctx, items[i][0], x, baseline, {
        font: keyFont, fill: '#FFDFA6', align: 'left', tracking: kT,
        shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4.5, shadowY: 1.2
      });
      drawTracked(ctx, items[i][1], x + kw2 + gap, baseline, {
        font: labFont, fill: '#DCE1EC', align: 'left', tracking: lT,
        shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4.5, shadowY: 1.2
      });
      x += widths[i];
      if (i < items.length - 1) {
        diamond(ctx, x + sepW / 2, baseline - size * 0.32, 1.7);
        ctx.fillStyle = 'rgba(226,190,120,0.75)';
        ctx.fill();
        x += sepW;
      }
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- icons */

  function icoShield(ctx, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -6.6);
    ctx.lineTo(5.4, -4.6);
    ctx.lineTo(5.4, 0.2);
    ctx.quadraticCurveTo(5.4, 4.4, 0, 6.9);
    ctx.quadraticCurveTo(-5.4, 4.4, -5.4, 0.2);
    ctx.lineTo(-5.4, -4.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(11,18,38,0.72)';
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(2.6, -2.4);
    ctx.lineTo(2.6, 0.1);
    ctx.quadraticCurveTo(2.6, 2.3, 0, 3.7);
    ctx.quadraticCurveTo(-2.6, 2.3, -2.6, 0.1);
    ctx.lineTo(-2.6, -2.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -1.6);
    ctx.lineTo(1.0, 0.4);
    ctx.lineTo(0, 2.4);
    ctx.lineTo(-1.0, 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function icoLantern(ctx, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(0, -6.6, 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3.2, -4.2);
    ctx.lineTo(3.2, -4.2);
    ctx.lineTo(1.9, -5.3);
    ctx.lineTo(-1.9, -5.3);
    ctx.closePath();
    ctx.fill();
    roundRectPath(ctx, -2.9, -3.6, 5.8, 8.2, 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -1.3);
    ctx.quadraticCurveTo(1.7, -0.2, 1.4, 1.2);
    ctx.quadraticCurveTo(1.1, 2.6, 0, 2.9);
    ctx.quadraticCurveTo(-1.1, 2.6, -1.4, 1.2);
    ctx.quadraticCurveTo(-1.7, -0.2, 0, -1.3);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3.4, 5.6);
    ctx.lineTo(3.4, 5.6);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  function icoSpeaker(ctx, color, muted) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-7.4, -2.1);
    ctx.lineTo(-4.0, -2.1);
    ctx.lineTo(-0.4, -5.6);
    ctx.lineTo(-0.4, 5.6);
    ctx.lineTo(-4.0, 2.1);
    ctx.lineTo(-7.4, 2.1);
    ctx.closePath();
    ctx.fill();
    if (!muted) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(-0.2, 0, 3.5, -0.82, 0.82, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-0.2, 0, 6.4, -0.82, 0.82, false);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#FFA894';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(1.7, -4.3);
      ctx.lineTo(7.4, 4.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function icoPause(ctx, color) {
    ctx.save();
    ctx.fillStyle = color;
    roundRectPath(ctx, -3.9, -5.6, 3.0, 11.2, 1.1);
    ctx.fill();
    roundRectPath(ctx, 0.9, -5.6, 3.0, 11.2, 1.1);
    ctx.fill();
    ctx.restore();
  }

  function icoChevrons(ctx, color, alpha) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (alpha != null) ctx.globalAlpha *= alpha;
    var offs = [-3, 2];
    for (var k = 0; k < 2; k++) {
      var dx = offs[k];
      ctx.beginPath();
      ctx.moveTo(dx - 2.2, -4.4);
      ctx.lineTo(dx + 2.4, 0);
      ctx.lineTo(dx - 2.2, 4.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  function icoRestart(ctx, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var r = 5.2, a0 = -0.25;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, Math.PI * 2 - 1.25, false);
    ctx.stroke();
    var px = Math.cos(a0) * r, py = Math.sin(a0) * r;
    var tx = Math.sin(a0), ty = -Math.cos(a0);
    var tipx = px + tx * 2.6, tipy = py + ty * 2.6;
    var phi = 0.62, wl = 3.3;
    var c = Math.cos(phi), s = Math.sin(phi);
    ctx.beginPath();
    ctx.moveTo(tipx - (tx * c - ty * s) * wl, tipy - (ty * c + tx * s) * wl);
    ctx.lineTo(tipx, tipy);
    ctx.lineTo(tipx - (tx * c + ty * s) * wl, tipy - (ty * c - tx * s) * wl);
    ctx.stroke();
    ctx.restore();
  }

  function icoBow(ctx, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, 0, 6.6, 2.30, 3.98, false);
    ctx.stroke();
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-4.4, -4.9);
    ctx.lineTo(-4.4, 4.9);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5.4, 0);
    ctx.lineTo(6.2, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8.2, 0);
    ctx.lineTo(4.8, -2.3);
    ctx.lineTo(5.6, 0);
    ctx.lineTo(4.8, 2.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function icoBell(ctx, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-5.4, 3.8);
    ctx.quadraticCurveTo(-4.2, 2.2, -4.4, -0.4);
    ctx.quadraticCurveTo(-4.6, -5.0, 0, -5.6);
    ctx.quadraticCurveTo(4.6, -5.0, 4.4, -0.4);
    ctx.quadraticCurveTo(4.2, 2.2, 5.4, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -6.8, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 5.3, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawIcon(ctx, name, cx, cy, size, color, muted) {
    var s = size / 16;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    if (name === 'speaker') icoSpeaker(ctx, color, !!muted);
    else if (name === 'restart') icoRestart(ctx, color);
    else if (name === 'shield') icoShield(ctx, color);
    else if (name === 'lantern') icoLantern(ctx, color);
    else if (name === 'pause') icoPause(ctx, color);
    else if (name === 'chevrons') icoChevrons(ctx, color, 1);
    ctx.restore();
  }

  /* ------------------------------------------------------------ components */

  function drawSigil(ctx, cx, cy, r, time, reduced, tint) {
    tint = tint || C.brass;
    var pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 0.9);
    ctx.save();
    ctx.translate(cx, cy);
    var glow = ctx.createRadialGradient(0, -r * 0.05, r * 0.15, 0, -r * 0.05, r * 2.4);
    glow.addColorStop(0, 'rgba(255,186,104,' + (0.20 + 0.10 * pulse).toFixed(3) + ')');
    glow.addColorStop(0.55, 'rgba(255,170,90,' + (0.07 + 0.04 * pulse).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, -r * 0.05, r * 2.4, 0, Math.PI * 2);
    ctx.fill();

    var ccy = r * 0.06, cr = r * 0.86, gap = 0.34;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tint;
    ctx.lineWidth = Math.max(1.3, r * 0.11);
    ctx.beginPath();
    ctx.arc(0, ccy, cr, -Math.PI / 2 + gap, Math.PI * 1.5 - gap, false);
    ctx.stroke();

    var a0 = -Math.PI / 2 + gap, a1 = Math.PI * 1.5 - gap;
    ctx.fillStyle = '#FFF0CC';
    var dotR = Math.max(1, r * 0.075);
    ctx.beginPath();
    ctx.arc(Math.cos(a0) * cr, ccy + Math.sin(a0) * cr, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(Math.cos(a1) * cr, ccy + Math.sin(a1) * cr, dotR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = tint;
    ctx.lineWidth = Math.max(1, r * 0.055);
    ctx.beginPath();
    ctx.moveTo(0, ccy + cr);
    ctx.lineTo(0, r * 1.06);
    ctx.stroke();
    ctx.fillStyle = tint;
    diamond(ctx, 0, r * 1.16, Math.max(1.3, r * 0.10));
    ctx.fill();

    ctx.save();
    ctx.shadowColor = 'rgba(255,178,96,0.9)';
    ctx.shadowBlur = reduced ? 8 : 8 + 4 * pulse;
    ctx.fillStyle = '#FFF2CC';
    sparkPath(ctx, 0, r * 0.10, r * 0.50);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,180,96,0.95)';
    ctx.beginPath();
    ctx.arc(0, r * 0.10, Math.max(1.2, r * 0.12), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawButton(ctx, r, label, o) {
    o = o || {};
    var primary = o.variant !== 'ghost';
    var time = o.time || 0;
    var reduced = !!o.reduced;
    var phase = o.phase || 0;
    var alpha = o.alpha == null ? 1 : o.alpha;
    var pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.5 + phase);
    var rad = o.radius == null ? (primary ? 8 : 8) : o.radius;
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.save();
    if (alpha !== 1) ctx.globalAlpha *= alpha;
    if (primary) {
      ctx.save();
      ctx.shadowColor = 'rgba(255,176,90,' + (0.26 + 0.26 * pulse).toFixed(3) + ')';
      ctx.shadowBlur = reduced ? 18 : 16 + 8 * pulse;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2;
      roundRectPath(ctx, r.x, r.y, r.w, r.h, rad);
      var bg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
      bg.addColorStop(0, '#3A2B20');
      bg.addColorStop(0.55, '#231C22');
      bg.addColorStop(1, '#12131F');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, r.x, r.y, r.w, r.h, rad);
      ctx.clip();
      var sh = ctx.createLinearGradient(0, r.y, 0, r.y + r.h * 0.62);
      sh.addColorStop(0, 'rgba(255,214,150,' + (0.24 + 0.08 * pulse).toFixed(3) + ')');
      sh.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(r.x, r.y, r.w, r.h * 0.62);
      ctx.restore();

      roundRectPath(ctx, r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, rad);
      var bd = ctx.createLinearGradient(r.x, r.y, r.x + r.w * 0.4, r.y + r.h);
      bd.addColorStop(0, '#FFE7B2');
      bd.addColorStop(0.55, '#E3C283');
      bd.addColorStop(1, '#A9854E');
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = bd;
      ctx.stroke();

      roundRectPath(ctx, r.x + 4, r.y + 4, r.w - 8, r.h - 8, Math.max(2, rad - 3));
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,236,196,0.18)';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,230,180,0.85)';
      diamond(ctx, r.x + 17, cy, 2.4);
      ctx.fill();
      diamond(ctx, r.x + r.w - 17, cy, 2.4);
      ctx.fill();
    } else {
      roundRectPath(ctx, r.x, r.y, r.w, r.h, rad);
      ctx.fillStyle = 'rgba(9,14,30,0.58)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(227,194,131,0.40)';
      ctx.stroke();
    }

    var size = o.size || (primary ? 19 : 15.5);
    var tracking = o.tracking == null ? (primary ? 1.8 : 0.4) : o.tracking;
    var weight = o.weight || (primary ? 600 : 500);
    var fnt = fontStr(size, weight, '', FONT_UI);
    ctx.font = fnt;
    var tw = measureTracked(ctx, label, tracking);
    var hasIcon = !!o.icon;
    var box = hasIcon ? (o.iconW || 17) : 0;
    var gap = hasIcon ? 10 : 0;
    var content = tw + (hasIcon ? box + gap : 0);
    var startX = cx - content / 2;
    var textX = startX;
    if (hasIcon) {
      drawIcon(ctx, o.icon, startX + box / 2, cy, box, o.iconColor || (primary ? '#FFE9C0' : '#F2E8D4'), o.iconMuted);
      textX = startX + box + gap;
    }
    var baseY = cy + size * 0.34;
    if (primary) {
      ctx.save();
      ctx.shadowColor = 'rgba(8,5,14,0.78)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 1.6;
      var lg = ctx.createLinearGradient(0, baseY - size * 0.74, 0, baseY + size * 0.2);
      lg.addColorStop(0, '#FFF9E8');
      lg.addColorStop(0.52, '#FFE3AE');
      lg.addColorStop(1, '#E9B972');
      drawTracked(ctx, label, textX, baseY, { font: fnt, fill: lg, align: 'left', tracking: tracking });
      ctx.restore();
    } else {
      drawTracked(ctx, label, textX, baseY, {
        font: fnt, fill: o.fill || '#F2E8D4', align: 'left', tracking: tracking,
        shadow: true, shadowColor: 'rgba(5,8,18,0.85)', shadowBlur: 4, shadowY: 1
      });
    }
    ctx.restore();
  }

  function drawChip(ctx, r, kind, o) {
    o = o || {};
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.save();
    roundRectPath(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fillStyle = 'rgba(8,13,29,0.62)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(232,196,128,0.44)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r.x + 8, r.y + 1.3);
    ctx.lineTo(r.x + r.w - 8, r.y + 1.3);
    ctx.strokeStyle = 'rgba(255,238,200,0.20)';
    ctx.stroke();
    if (kind === 'speaker') {
      drawIcon(ctx, 'speaker', cx, cy + 0.5, 16 * 0.95, o.muted ? '#FFA894' : '#F3D9A4', !!o.muted);
    } else {
      drawIcon(ctx, 'pause', cx, cy + 0.5, 16 * 0.95, '#F3D9A4', false);
    }
    ctx.restore();
  }

  function pillWidth(ctx, label, iconName) {
    ctx.save();
    ctx.font = fontStr(10.5, 700, '', FONT_UI);
    var tw = measureTracked(ctx, label, 1.3);
    ctx.restore();
    return 9 + 15 + 5 + tw + 9;
  }

  function drawPill(ctx, x, y, w, h, icon, label, active) {
    var cy = y + h / 2;
    ctx.save();
    roundRectPath(ctx, x, y, w, h, h / 2);
    if (active) {
      ctx.fillStyle = 'rgba(255,196,104,0.16)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(240,200,128,0.72)';
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(10,15,32,0.48)';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(159,179,217,0.24)';
      ctx.stroke();
    }
    var col = active ? '#FFD58A' : '#9FB3D9';
    var tcol = active ? '#FFEFD2' : '#9FB3D9';
    var ix = x + 9 + 7.5;
    ctx.save();
    ctx.translate(ix, cy);
    ctx.scale(icon === 'bow' ? 0.68 : 0.66, icon === 'bow' ? 0.68 : 0.66);
    if (icon === 'bow') icoBow(ctx, col);
    else icoBell(ctx, col);
    ctx.restore();
    drawTracked(ctx, label, x + 9 + 15 + 5, cy + 3.6, {
      font: fontStr(10.5, 700, '', FONT_UI), fill: tcol, align: 'left', tracking: 1.3,
      shadow: active, shadowColor: 'rgba(255,180,90,0.5)', shadowBlur: 6, shadowY: 0
    });
    ctx.restore();
  }

  function drawMotes(ctx, time, reduced) {
    var t = reduced ? 0 : time;
    ctx.save();
    for (var i = 0; i < 16; i++) {
      var rx = hash1(i * 3.1 + 1.7);
      var ry = hash1(i * 5.3 + 9.2);
      var rr = hash1(i * 7.7 + 4.4);
      var bx = 250 + rx * 780;
      var by = 54 + ry * 186;
      var x = bx + Math.sin(t * 0.22 + i * 1.3) * (10 + rr * 10);
      var y = by + Math.cos(t * 0.31 + i * 0.9) * (5 + rr * 5);
      var tw = reduced ? 0.55 : 0.42 + 0.38 * Math.sin(t * 0.9 + i * 2.1);
      if (tw <= 0.02) continue;
      var rad = 1.0 + rr * 1.9;
      var g = ctx.createRadialGradient(x, y, 0, x, y, rad * 4.2);
      g.addColorStop(0, 'rgba(255,222,160,' + (0.62 * tw).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,222,160,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad * 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,205,' + (0.75 * tw).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, rad * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawVitalRow(ctx, cy, icon, label, val, max, low, time, reduced, gradHi, gradLo) {
    drawIcon(ctx, icon, 36, cy + 0.5, 16 * 0.95, '#E9CE96', false);
    drawTracked(ctx, label, 50, cy + 3.6, {
      font: fontStr(10.5, 700, '', FONT_UI), fill: '#EAD5A8', align: 'left', tracking: 1.6,
      alpha: 0.95, shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4, shadowY: 1.2
    });
    var bx = 126, bw = 120, bh = 7, by = cy - 3.5;
    var ratio = max > 0 ? clamp(val / max, 0, 1) : 0;
    ctx.save();
    roundRectPath(ctx, bx, by, bw, bh, 3.5);
    ctx.fillStyle = 'rgba(6,10,22,0.74)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(227,194,131,0.42)';
    ctx.stroke();
    var fw = Math.max(2, (bw - 2) * ratio);
    ctx.save();
    if (low) {
      ctx.globalAlpha *= reduced ? 0.9 : 0.82 + 0.18 * Math.sin(time * 5);
      ctx.shadowColor = 'rgba(255,110,90,0.55)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 0;
    }
    var g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, gradHi);
    g.addColorStop(1, gradLo);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.rect(bx + 1, by + 1, fw, bh - 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(8,12,24,0.55)';
    ctx.lineWidth = 1;
    for (var k = 1; k <= 3; k++) {
      var tx = bx + bw * (k / 4);
      ctx.beginPath();
      ctx.moveTo(tx, by + 1);
      ctx.lineTo(tx, by + bh - 1);
      ctx.stroke();
    }
    ctx.restore();
    var vs = String(Math.ceil(val));
    drawTracked(ctx, vs, 254, cy + 4.5, {
      font: fontStr(12.5, 700, '', FONT_UI), fill: low ? '#FFC1AD' : '#FFF4DA', align: 'left', tracking: 0.2,
      shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4, shadowY: 1.2
    });
  }

  /* -------------------------------------------------------- title glyphs */

  function stemPath(c, xc, sw, tf, bf) {
    var hw = sw / 2, t = 2.6;
    c.moveTo(xc - hw - t, 0);
    c.lineTo(xc + hw + t, 0);
    c.quadraticCurveTo(xc + hw + t * 0.35, tf * 0.42, xc + hw, tf);
    c.lineTo(xc + hw, 100 - bf);
    c.quadraticCurveTo(xc + hw + t * 0.35, 100 - bf * 0.42, xc + hw + t, 100);
    c.lineTo(xc - hw - t, 100);
    c.quadraticCurveTo(xc - hw - t * 0.35, 100 - bf * 0.42, xc - hw, 100 - bf);
    c.lineTo(xc - hw, tf);
    c.quadraticCurveTo(xc - hw - t * 0.35, tf * 0.42, xc - hw - t, 0);
    c.closePath();
  }

  function polyPath(c, pts) {
    c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  }

  function rectPath(c, x, y, w, h) {
    c.moveTo(x, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.closePath();
  }

  function gH(c) {
    stemPath(c, 18.5, 15, 8.5, 8.5);
    stemPath(c, 63.5, 15, 8.5, 8.5);
    rectPath(c, 10, 49.2, 62, 9.4);
  }

  function gO(c) {
    c.moveTo(87.5, 50);
    subEllipse(c, 44, 50, 43.5, 51.5, 0, Math.PI * 2, false);
    c.moveTo(71.6, 50);
    subEllipse(c, 44, 50, 27.6, 45.6, 0, Math.PI * 2, false);
    c.closePath();
  }

  function gL(c) {
    stemPath(c, 19.5, 15, 8.5, 8.5);
    c.moveTo(9.4, 88.2);
    c.lineTo(55, 88.2);
    c.quadraticCurveTo(64, 88.2, 69.8, 75.6);
    c.lineTo(71.8, 75.6);
    c.lineTo(71.8, 100);
    c.lineTo(9.4, 100);
    c.closePath();
  }

  function gI(c) {
    stemPath(c, 22, 15, 8.5, 8.5);
  }

  function gW(c) {
    polyPath(c, [[15, 0], [31, 0], [52, 100], [39, 100]]);
    polyPath(c, [[44, 100], [51, 100], [66, 0], [61, 0]]);
    polyPath(c, [[60, 0], [76, 0], [92, 100], [80, 100]]);
    polyPath(c, [[85, 100], [92, 100], [108, 0], [103, 0]]);
    rectPath(c, 2, 0, 36, 3.6);
    rectPath(c, 47, 0, 35, 3.6);
    rectPath(c, 86, 0, 32, 3.6);
  }

  function gG(c) {
    var cx = 44, cy = 50, rx = 43.5, ry = 51.5, irx = 27.6, iry = 45.6;
    var a0 = 0.20, a1 = -0.52, TAU = Math.PI * 2;
    c.moveTo(cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry);
    subEllipse(c, cx, cy, rx, ry, a0, a1 + TAU, false);
    c.lineTo(cx + Math.cos(a1) * irx, cy + Math.sin(a1) * iry);
    subEllipse(c, cx, cy, irx, iry, a1, a0, true);
    c.closePath();
    c.moveTo(45, 51.4);
    c.lineTo(80, 51.4);
    c.lineTo(80, 87.2);
    c.quadraticCurveTo(80.4, 94.6, 88.8, 96.4);
    c.lineTo(88.8, 100);
    c.lineTo(56.6, 100);
    c.lineTo(56.6, 96.4);
    c.quadraticCurveTo(64.6, 94.6, 64, 87.2);
    c.lineTo(64, 59.2);
    c.lineTo(45, 59.2);
    c.closePath();
  }

  function gT(c) {
    c.moveTo(0, 0);
    c.lineTo(80, 0);
    c.lineTo(80, 15.5);
    c.quadraticCurveTo(73.5, 15.5, 71.5, 7.4);
    c.lineTo(48.5, 7.4);
    c.lineTo(48.5, 84);
    c.quadraticCurveTo(48.5, 93.5, 58.5, 96.2);
    c.lineTo(58.5, 100);
    c.lineTo(21.5, 100);
    c.lineTo(21.5, 96.2);
    c.quadraticCurveTo(31.5, 93.5, 31.5, 84);
    c.lineTo(31.5, 7.4);
    c.lineTo(8.5, 7.4);
    c.quadraticCurveTo(6.5, 15.5, 0, 15.5);
    c.closePath();
  }

  var GLYPHS = [
    { c: 82, f: gH, r: 'nonzero' },
    { c: 88, f: gO, r: 'evenodd' },
    { c: 72, f: gL, r: 'nonzero' },
    { c: 72, f: gL, r: 'nonzero' },
    { c: 88, f: gO, r: 'evenodd' },
    { c: 118, f: gW, r: 'nonzero' },
    { c: 72, f: gL, r: 'nonzero' },
    { c: 44, f: gI, r: 'nonzero' },
    { c: 90, f: gG, r: 'nonzero' },
    { c: 82, f: gH, r: 'nonzero' },
    { c: 80, f: gT, r: 'nonzero' }
  ];
  var TITLE_GAP = 9;

  function drawTitle(ctx, cx, topY, capH, time, reduced) {
    var scale = capH / 100;
    var i, total = 0;
    for (i = 0; i < GLYPHS.length; i++) total += GLYPHS[i].c;
    total += TITLE_GAP * (GLYPHS.length - 1);
    var x = cx - total * scale / 2;
    for (i = 0; i < GLYPHS.length; i++) {
      var g = GLYPHS[i];
      var breath = reduced ? 0.86 : 0.72 + 0.28 * Math.sin(time * 0.8 + i * 0.42);
      ctx.save();
      ctx.translate(x, topY);
      ctx.scale(scale, scale);
      ctx.globalAlpha = 0.62 * breath;
      ctx.fillStyle = 'rgba(255,180,96,0.55)';
      ctx.shadowColor = 'rgba(255,168,78,0.95)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.beginPath();
      g.f(ctx);
      ctx.fill(g.r);
      ctx.restore();

      ctx.save();
      ctx.translate(x, topY);
      ctx.scale(scale, scale);
      ctx.globalAlpha = 1;
      var grad = ctx.createLinearGradient(0, 0, 0, 100);
      grad.addColorStop(0, '#FFF9E8');
      grad.addColorStop(0.34, '#F9E2AC');
      grad.addColorStop(0.62, '#EFC77F');
      grad.addColorStop(0.85, '#D6A25B');
      grad.addColorStop(1, '#B9823F');
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgba(8,5,14,0.72)';
      ctx.shadowBlur = 9;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;
      ctx.beginPath();
      g.f(ctx);
      ctx.fill(g.r);
      ctx.shadowColor = 'rgba(0,0,0,0)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.beginPath();
      g.f(ctx);
      ctx.fill(g.r);
      ctx.restore();

      x += (g.c + TITLE_GAP) * scale;
    }
    return total * scale;
  }

  /* --------------------------------------------------------------- screens */

  function titleText(ctx, str, cx, baseline, size, tracking, stops, shadow, alpha) {
    var sh = shadow || ['rgba(6,5,12,0.7)', 12, 3];
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.font = fontStr(size, 600, '', FONT_DISPLAY);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    var lg = ctx.createLinearGradient(0, baseline - size * 0.78, 0, baseline + size * 0.16);
    for (var i = 0; i < stops.length; i++) lg.addColorStop(stops[i][0], stops[i][1]);
    ctx.fillStyle = lg;
    ctx.shadowColor = sh[0];
    ctx.shadowBlur = sh[1];
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = sh[2];
    var w = measureTracked(ctx, str, tracking);
    var x = cx - w / 2;
    for (var k = 0; k < str.length; k++) {
      var ch = str.charAt(k);
      ctx.fillText(ch, x, baseline);
      x += ctx.measureText(ch).width + tracking;
    }
    ctx.restore();
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.font = fontStr(size, 600, '', FONT_DISPLAY);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = lg;
    x = cx - w / 2;
    for (var m = 0; m < str.length; m++) {
      var c2 = str.charAt(m);
      ctx.fillText(c2, x, baseline);
      x += ctx.measureText(c2).width + tracking;
    }
    ctx.restore();
  }

  function drawMenu(ctx, s, time, reduced) {
    var muted = !!s.muted;
    scrimTop(ctx, 290, 0.74);
    ctx.save();
    ctx.translate(640, 128);
    ctx.scale(1, 0.268);
    var cloud = ctx.createRadialGradient(0, 0, 40, 0, 0, 560);
    cloud.addColorStop(0, 'rgba(9,13,29,0.58)');
    cloud.addColorStop(0.55, 'rgba(9,13,29,0.34)');
    cloud.addColorStop(1, 'rgba(9,13,29,0)');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.arc(0, 0, 560, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    scrimBottom(ctx, 470, 0.88);
    vignette(ctx, 0.36);
    drawMotes(ctx, time, reduced);
    drawSigil(ctx, 640, 46, 16, time, reduced, C.brass);
    ornamentRule(ctx, 640, 46, 104, { gap: 36, alpha: 0.62, diamond: false });
    drawTracked(ctx, 'A WATCH AT THE EDGE OF NIGHT', 640, 88, {
      font: fontStr(11.5, 700, '', FONT_UI), fill: '#F2DDB0', align: 'center', tracking: 3.6,
      alpha: 0.95, shadow: true, shadowColor: 'rgba(5,8,18,0.9)', shadowBlur: 6, shadowY: 1.6
    });
    drawTitle(ctx, 640, 102, 72, time, reduced);
    drawTracked(ctx, 'Carry the last light through the night.', 640, 208, {
      font: fontStr(17.5, 500, 'italic', FONT_DISPLAY), fill: '#EDE7DA', align: 'center', tracking: 0.4,
      shadow: true, shadowColor: 'rgba(5,8,18,0.88)', shadowBlur: 8, shadowY: 2
    });
    drawButton(ctx, MENU_BEGIN, 'Begin the Watch', { variant: 'primary', size: 19, tracking: 1.8, time: time, reduced: reduced, phase: 0 });

    var keyFont = fontStr(12.5, 400, '', FONT_UI);
    var keyLbl = 'Enter';
    var kw = keycapWidth(ctx, keyLbl, 21, 11.5);
    ctx.font = keyFont;
    var lw = measureTracked(ctx, 'or click to begin', 0.3);
    var total = kw + 9 + lw;
    var gx = 640 - total / 2;
    drawKeycap(ctx, keyLbl, gx, 652, { h: 21, fs: 11.5, align: 'left' });
    drawTracked(ctx, 'or click to begin', gx + kw + 9, 656.6, {
      font: keyFont, fill: '#D9D6CE', align: 'left', tracking: 0.3,
      shadow: true, shadowColor: 'rgba(5,8,18,0.88)', shadowBlur: 5, shadowY: 1.4
    });

    drawHints(ctx, 640, 709, [['WASD', 'Move'], ['J', 'Hold to Attack'], ['Space', 'Dash'], ['E', 'Act'], ['Q', 'Swap'], ['Esc', 'Pause'], ['M', 'Sound']], 11, 0.9);
    drawTracked(ctx, 'An original fable \u00b7 made for Aditya', 28, 709, {
      font: fontStr(11, 400, 'italic', FONT_UI), fill: '#CFC9BE', align: 'left', tracking: 0.2,
      alpha: 0.72, shadow: true, shadowColor: 'rgba(5,8,18,0.85)', shadowBlur: 4, shadowY: 1.2
    });
    drawChip(ctx, SOUND_CHIP, 'speaker', { muted: muted });
  }

  function drawPause(ctx, s, time, reduced) {
    var muted = !!s.muted;
    ctx.save();
    ctx.fillStyle = 'rgba(5,9,20,0.62)';
    ctx.fillRect(0, 0, W, H);
    scrimTop(ctx, 180, 0.5);
    scrimBottom(ctx, 560, 0.65);
    vignette(ctx, 0.55);
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 8;
    notchedRectPath(ctx, 370, 178, 540, 388, 16);
    var bg = ctx.createLinearGradient(0, 178, 0, 566);
    bg.addColorStop(0, 'rgba(20,26,50,0.93)');
    bg.addColorStop(1, 'rgba(9,13,28,0.95)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    notchedRectPath(ctx, 370, 178, 540, 388, 16);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(227,194,131,0.72)';
    ctx.stroke();
    notchedRectPath(ctx, 376, 184, 528, 376, 11);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(227,194,131,0.28)';
    ctx.stroke();

    drawSigil(ctx, 640, 213, 15, time, reduced, C.brass);
    ornamentRule(ctx, 640, 213, 170, { gap: 36, alpha: 0.55, diamond: false });
    drawTracked(ctx, 'THE WATCH STANDS STILL', 640, 248, {
      font: fontStr(12, 700, '', FONT_UI), fill: '#F0D49B', align: 'center', tracking: 3.4,
      shadow: true, shadowColor: 'rgba(5,8,18,0.9)', shadowBlur: 6, shadowY: 1.6
    });
    titleText(ctx, 'Watch Paused', 640, 316, 46, 3.2, [[0, '#FFF6E0'], [0.5, '#FFD98F'], [1, '#E2B269']], ['rgba(6,5,12,0.72)', 12, 3]);
    ornamentRule(ctx, 640, 340, 150, { alpha: 0.7 });
    drawButton(ctx, PAUSE_RESUME, 'Resume', { variant: 'primary', size: 19, tracking: 1.8, time: time, reduced: reduced, phase: 0 });
    drawButton(ctx, PAUSE_RETRY, 'Restart the Watch', { variant: 'ghost', size: 15.5, tracking: 0.4, icon: 'restart', iconW: 16, time: time, reduced: reduced, phase: 1.2 });
    drawButton(ctx, PAUSE_SOUND, muted ? 'Sound: Off' : 'Sound: On', {
      variant: 'ghost', size: 13, tracking: 0.2, icon: 'speaker', iconW: 15,
      iconColor: muted ? '#FFA894' : '#F2E8D4', iconMuted: muted,
      fill: muted ? '#FFD9CE' : '#F2E8D4', time: time, reduced: reduced, phase: 2.4
    });
    drawTracked(ctx, 'Esc resumes \u00b7 M toggles sound', 640, 546, {
      font: fontStr(11.5, 400, '', FONT_UI), fill: '#BDC8E0', align: 'center', tracking: 0.5,
      alpha: 0.9, shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4, shadowY: 1.2
    });
  }

  function drawGameplay(ctx, s, time, reduced) {
    var pl = (s.player && typeof s.player === 'object') ? s.player : {};
    var bk = (s.beacon && typeof s.beacon === 'object') ? s.beacon : {};
    var phase = s.phase;
    var scene = s.scene === 'hollow' ? 'hollow' : 'valley';
    var muted = !!s.muted;

    scrimTop(ctx, 96, 0.72);
    var band = ctx.createLinearGradient(0, 600, 0, H);
    band.addColorStop(0, 'rgba(7,10,23,0)');
    band.addColorStop(0.42, 'rgba(7,10,23,0.34)');
    band.addColorStop(1, 'rgba(7,10,23,0.86)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 600, W, 120);
    vignette(ctx, 0.32);

    /* top-left: sigil, overline, objective */
    drawSigil(ctx, 44, 34, 13, time, reduced, C.brass);
    var over = phase === 'crossing' ? 'THE MOON PATH' : (phase === 'ritual' ? 'THE RITE' : (scene === 'hollow' ? 'THE HOLLOW' : 'THE LAST WATCH'));
    drawTracked(ctx, over, 68, 25, {
      font: fontStr(11.5, 700, '', FONT_UI), fill: '#F0D49B', align: 'left', tracking: 2.6,
      shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 5, shadowY: 1.4
    });
    var obj = (typeof s.objective === 'string') ? s.objective.replace(/^\s+|\s+$/g, '') : '';
    if (!obj) obj = scene === 'hollow' ? 'The hollow waits.' : 'The valley waits.';
    var fit = fitText(ctx, obj, 466, 16.5, 12.5, 0.3, 600, FONT_UI, '');
    drawTracked(ctx, fit.text, 68, 48.5, {
      font: fontStr(fit.size, 600, '', FONT_UI), fill: '#FFF4DA', align: 'left', tracking: 0.3,
      shadow: true, shadowColor: 'rgba(4,6,14,0.92)', shadowBlur: 6, shadowY: 1.6
    });

    /* top-center: wave pips + label */
    var waveN = clamp(Math.round(num(s.wave, 1)), 1, 4);
    var pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.8);
    for (var wi = 0; wi < 4; wi++) {
      var pcx = 640 + (wi - 1.5) * 19, pcy = 18;
      if (wi + 1 < waveN) {
        ctx.fillStyle = 'rgba(217,178,113,0.92)';
        diamond(ctx, pcx, pcy, 3.4);
        ctx.fill();
      } else if (wi + 1 === waveN) {
        ctx.save();
        ctx.shadowColor = 'rgba(255,196,110,' + (0.55 + 0.35 * pulse).toFixed(3) + ')';
        ctx.shadowBlur = reduced ? 7 : 8 + 5 * pulse;
        ctx.fillStyle = '#FFE9B8';
        diamond(ctx, pcx, pcy, 4.4);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#FFF8E0';
        diamond(ctx, pcx, pcy, 1.7);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(8,13,28,0.42)';
        diamond(ctx, pcx, pcy, 3.4);
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = 'rgba(214,178,110,0.52)';
        diamond(ctx, pcx, pcy, 3.4);
        ctx.stroke();
      }
    }
    drawTracked(ctx, 'WAVE ' + waveN + ' OF 4', 640, 38, {
      font: fontStr(12.5, 700, '', FONT_UI), fill: '#F4E6C8', align: 'center', tracking: 2.6,
      shadow: true, shadowColor: 'rgba(4,6,14,0.92)', shadowBlur: 5, shadowY: 1.4
    });
    var rem = Math.max(0, Math.round(num(s.remaining, 0)));
    var cd = Math.max(0, num(s.countdown, 0));
    var sub, subFill = '#C6D2EA';
    if (phase === 'setup') sub = 'BEFORE THE SIEGE';
    else if (phase === 'crossing') sub = 'CROSS THE MOON PATH';
    else if (phase === 'ritual') sub = 'COMPLETE THE RITE';
    else if (phase === 'battle' && cd > 0.001) {
      var cs = Math.max(1, Math.ceil(cd));
      sub = (scene === 'hollow' && waveN === 3) ? 'WARDEN IN ' + cs + 'S' : 'NEXT WAVE IN ' + cs + 'S';
      subFill = '#FFD98F';
    } else sub = rem > 0 ? rem + (rem === 1 ? ' FOE REMAINS' : ' FOES REMAIN') : 'HOLD THE LINE';
    drawTracked(ctx, sub, 640, 54, {
      font: fontStr(10.5, 500, '', FONT_UI), fill: subFill, align: 'center', tracking: 1.3,
      alpha: 0.95, shadow: true, shadowColor: 'rgba(4,6,14,0.92)', shadowBlur: 4.5, shadowY: 1.2
    });

    /* top-right chips */
    drawChip(ctx, SOUND_CHIP, 'speaker', { muted: muted });
    drawChip(ctx, PAUSE_CHIP, 'pause', {});

    /* bottom-left vitals */
    var maxHp = num(pl.maxHp, 100);
    if (maxHp <= 0) maxHp = 100;
    var hp = clamp(num(pl.hp, maxHp), 0, maxHp);
    var hpLow = hp / maxHp < 0.3;
    drawVitalRow(ctx, 683, 'shield', 'VITALITY', hp, maxHp, hpLow, time, reduced, hpLow ? '#FFB09A' : '#FFE7B0', hpLow ? '#FF7A6B' : '#FFC56B');
    var bMax = num(bk.maxHp, 100);
    if (bMax <= 0) bMax = 100;
    var bHp = clamp(num(bk.hp, bMax), 0, bMax);
    var bLow = bHp / bMax < 0.3;
    drawVitalRow(ctx, 703, 'lantern', 'BEACON', bHp, bMax, bLow, time, reduced, bLow ? '#FFB06B' : '#FFF2CC', bLow ? '#FF7A6B' : '#FFB55C');

    /* dash cluster */
    var dashing = num(pl.dash, 0) > 0.001;
    var dcd = Math.max(0, num(pl.dashCD, 0));
    var ready = dashing || dcd <= 0.05;
    var prog = dashing ? 1 : clamp(1 - dcd / DASH_TOTAL, 0, 1);
    var rcx = 298, rcy = 693, rr = 10.5;
    ctx.save();
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(227,194,131,0.26)';
    ctx.beginPath();
    ctx.arc(rcx, rcy, rr, 0, Math.PI * 2);
    ctx.stroke();
    if (prog > 0.0001) {
      ctx.save();
      if (ready) {
        var gp = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 3);
        ctx.shadowColor = 'rgba(123,224,176,0.55)';
        ctx.shadowBlur = reduced ? 5 : 6 + 2 * gp;
        ctx.strokeStyle = C.mint;
      } else {
        ctx.strokeStyle = C.brass;
      }
      ctx.beginPath();
      ctx.arc(rcx, rcy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog, false);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(rcx, rcy);
    ctx.scale(0.78, 0.78);
    icoChevrons(ctx, ready ? '#BFF0D8' : '#EAD5A8', ready ? 0.95 : 0.7);
    ctx.restore();
    drawTracked(ctx, 'DASH', 316, 689, {
      font: fontStr(10.5, 700, '', FONT_UI), fill: '#EAD5A8', align: 'left', tracking: 1.6,
      shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4, shadowY: 1.2
    });
    var dstr = dashing ? 'DASHING' : (dcd > 0.05 ? dcd.toFixed(1) + 's' : 'READY');
    drawTracked(ctx, dstr, 316, 704.5, {
      font: fontStr(10.5, 700, '', FONT_UI), fill: ready ? C.mint : '#D7DFF0', align: 'left', tracking: 1.2,
      shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4, shadowY: 1.2
    });

    /* bottom-right: sparks + build pills */
    var sparks = Math.max(0, Math.round(num(s.sparks, 0)));
    var afford = sparks >= COST_BUILD;
    var cfont = fontStr(17, 700, '', FONT_UI);
    ctx.save();
    ctx.font = cfont;
    var cw = measureTracked(ctx, String(sparks), 0.4);
    ctx.restore();
    var numLeft = 1252 - cw;
    var sPulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(time * 2.4);
    ctx.save();
    if (afford) {
      ctx.shadowColor = 'rgba(255,176,90,0.55)';
      ctx.shadowBlur = reduced ? 8 : 8 + 2 * sPulse;
    } else {
      ctx.shadowColor = 'rgba(4,6,14,0.9)';
      ctx.shadowBlur = 4;
    }
    ctx.shadowOffsetY = 1.4;
    drawTracked(ctx, String(sparks), 1252, 690.5, {
      font: cfont, fill: afford ? '#FFE7B0' : '#C4CEE2', align: 'right', tracking: 0.4
    });
    ctx.restore();
    var lfont = fontStr(10.5, 700, '', FONT_UI);
    ctx.save();
    ctx.font = lfont;
    var labW = measureTracked(ctx, 'SPARKS', 1.9);
    ctx.restore();
    drawTracked(ctx, 'SPARKS', numLeft - 8, 689.5, {
      font: lfont, fill: '#EAD5A8', align: 'right', tracking: 1.9, alpha: 0.92,
      shadow: true, shadowColor: 'rgba(4,6,14,0.9)', shadowBlur: 4, shadowY: 1.2
    });
    var icx = numLeft - 8 - labW - 13;
    ctx.save();
    if (afford) {
      ctx.shadowColor = 'rgba(255,176,90,0.7)';
      ctx.shadowBlur = reduced ? 6 : 8 + 2 * sPulse;
    }
    ctx.fillStyle = afford ? '#FFE3A6' : '#AEBAD2';
    sparkPath(ctx, icx, 684, 6.4);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = afford ? '#FFF8E0' : '#DCE4F3';
    sparkPath(ctx, icx, 684, 2.6);
    ctx.fill();

    var active = s.build === 'bell' ? 'bell' : 'bow';
    var wBell = pillWidth(ctx, 'SLOWING BELL', 'bell');
    var wBow = pillWidth(ctx, 'SUN-BOW', 'bow');
    var ph2 = 21, py2 = 692.5;
    var xRight = 1252;
    var keyW = keycapWidth(ctx, 'Q', 19, 10.5);
    drawKeycap(ctx, 'Q', xRight, py2 + ph2 / 2, { h: 19, fs: 10.5, align: 'right' });
    var bellX = xRight - keyW - 6 - wBell;
    drawPill(ctx, bellX, py2, wBell, ph2, 'bell', 'SLOWING BELL', active === 'bell');
    var bowX = bellX - 6 - wBow;
    drawPill(ctx, bowX, py2, wBow, ph2, 'bow', 'SUN-BOW', active === 'bow');

    /* center-bottom prompt plaque */
    var prompt = (typeof s.prompt === 'string') ? s.prompt.replace(/^\s+|\s+$/g, '') : '';
    var hintsBase = 703;
    if (prompt) {
      var hasKey = /(^|[^A-Za-z])E([^A-Za-z]|$)/.test(prompt) || /\b(press|hold|click)\b/i.test(prompt);
      var wantsE = /\b(build|upgrade|raise|place|kindle|ignite|start|begin|complete|interact|open|use|wake|activate|pay|repair|restore)\b/i.test(prompt);
      var keyE = !hasKey && wantsE && !/\bcosts?\b|gather more|fully raised/i.test(prompt);
      var pfit = fitText(ctx, prompt, keyE ? 456 : 464, 16, 12.5, 0.2, 600, FONT_UI, '');
      var prefix = keyE ? 27 : 18;
      var content = prefix + pfit.width;
      var pw = content + 36;
      var px0 = 640 - pw / 2, py0 = 665, pch = 30, pcy = 680;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 4;
      roundRectPath(ctx, px0, py0, pw, pch, 15);
      var pg = ctx.createLinearGradient(0, py0, 0, py0 + pch);
      pg.addColorStop(0, 'rgba(17,24,46,0.92)');
      pg.addColorStop(1, 'rgba(8,13,29,0.92)');
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.restore();
      roundRectPath(ctx, px0 + 0.6, py0 + 0.6, pw - 1.2, pch - 1.2, 14.5);
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(232,196,128,0.55)';
      ctx.stroke();
      roundRectPath(ctx, px0 + 3.5, py0 + 3.5, pw - 7, pch - 7, 11.5);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,224,170,0.10)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(232,196,128,0.55)';
      diamond(ctx, px0 + 12.5, pcy, 2.2);
      ctx.fill();
      diamond(ctx, px0 + pw - 12.5, pcy, 2.2);
      ctx.fill();
      var startX = 640 - content / 2;
      if (keyE) {
        drawKeycap(ctx, 'E', startX, pcy, { h: 20, fs: 12, align: 'left' });
      } else {
        ctx.save();
        ctx.shadowColor = 'rgba(255,190,100,0.65)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = '#FFD98F';
        sparkPath(ctx, startX + 6.5, pcy, 5.6);
        ctx.fill();
        ctx.restore();
      }
      drawTracked(ctx, pfit.text, startX + prefix, pcy + 5.4, {
        font: fontStr(pfit.size, 600, '', FONT_UI), fill: '#FFF4DA', align: 'left', tracking: 0.2,
        shadow: true, shadowColor: 'rgba(4,6,14,0.92)', shadowBlur: 4.5, shadowY: 1.2
      });
      hintsBase = 710.5;
    }

    var items;
    if (phase === 'setup') items = [['WASD', 'Move'], ['J', 'Hold to Attack'], ['Space', 'Dash'], ['E', 'Act'], ['Q', 'Swap']];
    else if (phase === 'battle') {
      items = [['J', 'Hold to Attack'], ['Space', 'Dash']];
      if (sparks >= COST_BUILD) items.push(['E', 'Build / Upgrade']);
      items.push(['Q', 'Swap']);
    } else if (phase === 'crossing') items = [['WASD', 'Walk the bridge'], ['Space', 'Dash']];
    else if (phase === 'ritual') items = [['E', 'Complete the rite']];
    else items = [['WASD', 'Move'], ['J', 'Hold to Attack'], ['Space', 'Dash']];
    drawHints(ctx, 640, hintsBase, items, 11.5, 0.94);
  }

  function drawSoundGhost(ctx, r, s, time, reduced, phase) {
    var muted = !!s.muted;
    drawButton(ctx, r, muted ? 'Sound: Off' : 'Sound: On', {
      variant: 'ghost', size: 13, tracking: 0.2, icon: 'speaker', iconW: 15,
      iconColor: muted ? '#FFA894' : '#F2E8D4', iconMuted: muted,
      fill: muted ? '#FFD9CE' : '#F2E8D4', time: time, reduced: reduced, phase: phase
    });
  }

  function drawEndDefeat(ctx, s, time, reduced) {
    var scene = s.scene === 'hollow' ? 'hollow' : 'valley';
    ctx.save();
    ctx.fillStyle = 'rgba(8,7,15,0.58)';
    ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(640, 330, 200, 640, 330, 800);
    rg.addColorStop(0, 'rgba(8,7,15,0)');
    rg.addColorStop(1, 'rgba(8,7,15,0.72)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    scrimTop(ctx, 180, 0.72);
    scrimBottom(ctx, 460, 0.86);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.88;
    drawSigil(ctx, 640, 80, 15, time, reduced, '#D8A98F');
    ctx.restore();
    drawTracked(ctx, 'THE LANTERN GUTTERS', 640, 116, {
      font: fontStr(12, 700, '', FONT_UI), fill: '#EDB9A4', align: 'center', tracking: 3.4,
      shadow: true, shadowColor: 'rgba(8,4,8,0.9)', shadowBlur: 6, shadowY: 1.6
    });
    titleText(ctx, 'The Light Fails', 640, 184, 50, 2.4, [[0, '#FFF3E6'], [0.5, '#F5C9AE'], [1, '#DD9378']], ['rgba(8,4,8,0.7)', 14, 3]);
    ornamentRule(ctx, 640, 208, 140, { color: '#D9A98E', alpha: 0.65 });
    drawTracked(ctx, scene === 'hollow' ? 'The hollow falls dark, and the watch breaks.' : 'The beacon dims, and the valley falls quiet.', 640, 244, {
      font: fontStr(16.5, 500, '', FONT_UI), fill: '#F6EDE2', align: 'center', tracking: 0.3,
      shadow: true, shadowColor: 'rgba(8,4,8,0.9)', shadowBlur: 6, shadowY: 1.6
    });
    drawTracked(ctx, 'Take up the light again; nothing is lost.', 640, 272, {
      font: fontStr(13.5, 400, '', FONT_UI), fill: '#C9C2D2', align: 'center', tracking: 0.3,
      shadow: true, shadowColor: 'rgba(8,4,8,0.88)', shadowBlur: 5, shadowY: 1.4
    });
    drawButton(ctx, DEFEAT_RETRY, 'Try the Watch Again', { variant: 'primary', size: 18, tracking: 1.4, time: time, reduced: reduced, phase: 0.4 });
    drawSoundGhost(ctx, DEFEAT_SOUND, s, time, reduced, 1.6);
    drawHints(ctx, 640, 709, [['Enter / E', 'Try again'], ['M', 'Sound']], 11, 0.9);
  }

  function drawEndVictory(ctx, s, time, reduced) {
    ctx.save();
    var tg = ctx.createLinearGradient(0, 0, 0, 300);
    tg.addColorStop(0, 'rgba(7,10,23,0.62)');
    tg.addColorStop(0.5, 'rgba(7,10,23,0.36)');
    tg.addColorStop(1, 'rgba(7,10,23,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(0, 0, W, 300);
    scrimBottom(ctx, 520, 0.86);
    var warm = ctx.createRadialGradient(640, 150, 0, 640, 150, 460);
    warm.addColorStop(0, 'rgba(255,226,170,0.16)');
    warm.addColorStop(1, 'rgba(255,226,170,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);
    vignette(ctx, 0.28);
    ctx.restore();

    drawSigil(ctx, 640, 64, 15, time, reduced, '#FFE0A6');
    ornamentRule(ctx, 640, 64, 150, { gap: 36, alpha: 0.6, diamond: false });
    drawTracked(ctx, 'THE LIGHT IS HOME', 640, 100, {
      font: fontStr(12, 700, '', FONT_UI), fill: '#FFE7B4', align: 'center', tracking: 3.6,
      shadow: true, shadowColor: 'rgba(40,20,10,0.8)', shadowBlur: 6, shadowY: 1.6
    });
    titleText(ctx, 'Dawn Returns', 640, 172, 54, 2.4, [[0, '#FFFDF4'], [0.5, '#FFE9B0'], [1, '#F2C378']], ['rgba(40,20,10,0.55)', 14, 3]);
    ornamentRule(ctx, 640, 196, 150, {});
    drawTracked(ctx, 'The valley wakes, and the keep remembers the sun.', 640, 228, {
      font: fontStr(17, 500, 'italic', FONT_DISPLAY), fill: '#FFF6E4', align: 'center', tracking: 0.4,
      shadow: true, shadowColor: 'rgba(40,20,10,0.8)', shadowBlur: 6, shadowY: 1.6
    });
    drawTracked(ctx, 'You carried the last light through the night.', 640, 250, {
      font: fontStr(13, 400, '', FONT_UI), fill: '#E9D9C2', align: 'center', tracking: 0.3,
      alpha: 0.92, shadow: true, shadowColor: 'rgba(40,20,10,0.78)', shadowBlur: 5, shadowY: 1.4
    });
    drawButton(ctx, VICTORY_REPLAY, 'Walk the Valley Again', { variant: 'primary', size: 18, tracking: 1.4, time: time, reduced: reduced, phase: 0.4 });
    drawSoundGhost(ctx, VICTORY_SOUND, s, time, reduced, 1.6);
    drawHints(ctx, 640, 709, [['Enter', 'Begin a new watch'], ['M', 'Sound']], 11, 0.94);
  }

  /* ------------------------------------------------------------------- api */

  function resetCtx(ctx) {
    try {
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.shadowColor = 'rgba(0,0,0,0)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.lineWidth = 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 10;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.imageSmoothingEnabled = true;
      ctx.fillStyle = '#000';
      ctx.strokeStyle = '#000';
    } catch (e) {}
  }

  HL.hud = function (ctx, s) {
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    if (!s || typeof s !== 'object') s = {};
    var time = num(s.time, 0);
    var reduced = !!s.reduced;
    resetCtx(ctx);
    ctx.save();
    try {
      if (s.menu) drawMenu(ctx, s, time, reduced);
      else if (s.phase === 'victory') drawEndVictory(ctx, s, time, reduced);
      else if (s.phase === 'defeat') drawEndDefeat(ctx, s, time, reduced);
      else if (s.paused) {
        drawGameplay(ctx, s, time, reduced);
        drawPause(ctx, s, time, reduced);
      } else drawGameplay(ctx, s, time, reduced);
    } finally {
      ctx.restore();
    }
  };

  HL.uiAction = function (s, x, y) {
    if (!s || typeof s !== 'object') return null;
    if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return null;
    if (s.menu) {
      if (hit(SOUND_CHIP, x, y)) return 'mute';
      if (hit(MENU_BEGIN, x, y)) return 'start';
      return null;
    }
    if (s.phase === 'victory') {
      if (hit(VICTORY_REPLAY, x, y)) return 'replay';
      if (hit(VICTORY_SOUND, x, y)) return 'mute';
      return null;
    }
    if (s.phase === 'defeat') {
      if (hit(DEFEAT_RETRY, x, y)) return 'retry';
      if (hit(DEFEAT_SOUND, x, y)) return 'mute';
      return null;
    }
    if (s.paused) {
      if (hit(PAUSE_RESUME, x, y)) return 'resume';
      if (hit(PAUSE_RETRY, x, y)) return 'retry';
      if (hit(PAUSE_SOUND, x, y)) return 'mute';
      return null;
    }
    if (hit(SOUND_CHIP, x, y)) return 'mute';
    if (hit(PAUSE_CHIP, x, y)) return 'pause';
    return null;
  };
})(typeof window !== 'undefined' ? window : this);
