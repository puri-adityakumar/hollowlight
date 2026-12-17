(function () {
  'use strict';
  var HL = (window.HL = window.HL || {});
  if (!HL.ready) HL.ready = [];

  var MASTER = 0.85, LOOKAHEAD = 0.26, TICK_MS = 65, MAX_VOICES = 12;
  var ctx = null, built = false, failed = false, timer = null;
  var dry, outGain, comp, revIn, revOut, windBus, musicBus, sfxBus;
  var windHiSrc, windLoSrc, windHi, windLo, windHiG, windLoG;
  var lfoHiA, lfoHiB, lfoLo, padLfoW, padLfoD, padLfoN;
  var noiseBuf = null, pluckCache = {}, pads = null, srcOff = 0;
  var st = { muted: false, paused: false, reduced: false };
  var lastSilent = true, lastSig = '';
  var mode = 'dusk', scene = 'valley', bossActive = false, def = null, step = 0.32;
  var phraseIdx = 0, evIdx = 0, phraseStart = 0, pulseNext = 0, nextGustAt = 0, gustLvl = 0.18;
  var cueLast = {}, sfxActive = 0, cueAlt = 0, cuePanFlip = 1;
  var bossHoldUntil = 0, lastResumeTry = -10, seed = 0x51f15e, rnd = prng(seed);
  var perfNow = function () {
    return (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;
  };

  function prng(s) {
    var a = s >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------- synthesis primitives ---------------- */

  function route(node, dest, pan, rev) {
    var out = node;
    if (pan && ctx.createStereoPanner) {
      var p = ctx.createStereoPanner();
      p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      out.connect(p);
      out = p;
    }
    out.connect(dest || sfxBus);
    if (rev > 0) {
      var sg = ctx.createGain();
      sg.gain.value = rev;
      out.connect(sg);
      sg.connect(revIn);
    }
  }

  function sfxOsc(t, type, f0, f1, dur, peak, opt) {
    opt = opt || {};
    var o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(18, f0), t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + dur * (opt.sweep || 1));
    var node = o;
    if (opt.lp) {
      var fl = ctx.createBiquadFilter();
      fl.type = 'lowpass';
      fl.frequency.setValueAtTime(opt.lp, t);
      fl.Q.value = opt.q || 0.7;
      node.connect(fl);
      node = fl;
    }
    var g = ctx.createGain();
    var a = Math.max(0.001, opt.attack == null ? 0.004 : opt.attack);
    var pk = Math.max(0.0003, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pk, t + a);
    if (opt.hold) g.gain.setValueAtTime(pk, t + Math.min(dur * 0.6, a + opt.hold));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g);
    route(g, opt.dest || sfxBus, opt.pan || 0, opt.rev == null ? 0.25 : opt.rev);
    o.start(t);
    o.stop(t + dur + 0.04);
    o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) {} };
    return g;
  }

  function sfxNoise(t, dur, type, f0, f1, q, peak, opt) {
    opt = opt || {};
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var fl = ctx.createBiquadFilter();
    fl.type = type || 'bandpass';
    fl.Q.value = q == null ? 0.8 : q;
    fl.frequency.setValueAtTime(Math.max(30, f0), t);
    if (f1 && f1 !== f0) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur * (opt.sweep || 1));
    var g = ctx.createGain();
    var a = Math.max(0.002, opt.attack == null ? dur * 0.15 : opt.attack);
    var pk = Math.max(0.0003, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pk, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl);
    fl.connect(g);
    route(g, opt.dest || sfxBus, opt.pan || 0, opt.rev == null ? 0.25 : opt.rev);
    srcOff = (srcOff + 0.37) % 1;
    src.start(t, 0.02 + srcOff * (noiseBuf.duration - 0.12));
    src.stop(t + dur + 0.04);
    src.onended = function () { try { src.disconnect(); fl.disconnect(); g.disconnect(); } catch (e) {} };
  }

  function bellTone(t, freq, dur, peak, ratios, decs, opt) {
    opt = opt || {};
    var n = opt.red && ratios.length > 2 ? 2 : ratios.length;
    for (var i = 0; i < n; i++) {
      var p = peak * (i === 0 ? 1 : 0.5 / Math.pow(1 + i * 0.55, 1.2));
      var d = Math.min(dur * 1.25, dur * decs[i]) + 0.06;
      sfxOsc(t, 'sine', freq * ratios[i], freq * ratios[i], d, p, {
        attack: i === 0 ? (opt.attack || 0.004) : 0.006,
        pan: opt.pan || 0, dest: opt.dest, rev: opt.rev == null ? 0.45 : opt.rev
      });
    }
  }

  function pluck(t, midi, vel, dur, pan, dest, rev, opt) {
    opt = opt || {};
    var freq = 440 * Math.pow(2, (midi - 69) / 12);
    var buf = pluckBuffer(midi);
    dur = Math.max(0.15, Math.min(dur, buf.duration - 0.03));
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime((opt.lp || 2600) + vel * 3200, t);
    lp.Q.value = 0.5;
    var g = ctx.createGain();
    var pk = Math.max(0.0004, vel * 0.46);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(pk, t + 0.006);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, pk * 0.38), t + dur * 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(lp);
    lp.connect(g);
    route(g, dest || musicBus, pan || 0, rev == null ? 0.4 : rev);
    src.start(t);
    src.stop(t + dur + 0.04);
    if (opt.halo) {
      sfxOsc(t + 0.015, 'sine', freq, freq, Math.min(1.7, dur), pk * 0.2, {
        attack: 0.06, pan: pan || 0, dest: dest || musicBus, rev: (rev == null ? 0.4 : rev) * 1.3
      });
    }
    src.onended = function () { try { src.disconnect(); lp.disconnect(); g.disconnect(); } catch (e) {} };
  }

  /* ---------------- buffers ---------------- */

  function makeNoise(dur, sd) {
    var sr = ctx.sampleRate, len = Math.floor(sr * dur), buf = ctx.createBuffer(2, len, sr), r = prng(sd);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c);
      for (var i = 0; i < len; i++) d[i] = r() * 2 - 1;
    }
    return buf;
  }

  function makeIR(dur, sd) {
    var sr = ctx.sampleRate, len = Math.floor(sr * dur), buf = ctx.createBuffer(2, len, sr), r = prng(sd);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c), lp = 0;
      for (var i = 0; i < len; i++) {
        var u = i / len, w = r() * 2 - 1;
        lp += (w - lp) * 0.35;
        d[i] = lp * Math.pow(1 - u, 2.6) * (i < len * 0.012 ? i / (len * 0.012) : 1);
      }
    }
    return buf;
  }

  function pluckBuffer(midi) {
    if (pluckCache[midi]) return pluckCache[midi];
    var sr = ctx.sampleRate;
    var freq = 440 * Math.pow(2, (midi - 69) / 12);
    var dur = Math.min(3.4, Math.max(1.6, 3.7 - (midi - 38) * 0.032));
    var len = Math.floor(sr * dur);
    var buf = ctx.createBuffer(1, len, sr), data = buf.getChannelData(0);
    var N = Math.max(2, Math.round(sr / freq - 0.5));
    var ring = new Float32Array(N), r = prng(midi * 7919 + 17);
    var lp = 0, mean = 0, i;
    for (i = 0; i < N; i++) {
      lp += (r() * 2 - 1 - lp) * 0.55;
      ring[i] = lp;
      mean += lp;
    }
    mean /= N;
    for (i = 0; i < N; i++) ring[i] -= mean;
    var fb = Math.pow(0.0012, 1 / (freq * dur));
    var idx = 0;
    for (i = 0; i < len; i++) {
      var cur = ring[idx], nxt = ring[(idx + 1) % N];
      data[i] = cur;
      ring[idx] = (cur + nxt) * 0.5 * fb;
      idx = (idx + 1) % N;
    }
    var peak = 0;
    for (i = 0; i < len; i++) { var av = Math.abs(data[i]); if (av > peak) peak = av; }
    var norm = peak > 0 ? 0.9 / peak : 1, fadeN = Math.floor(sr * 0.05);
    for (i = 0; i < len; i++) {
      var fade = i > len - fadeN ? (len - i) / fadeN : (i < 64 ? i / 64 : 1);
      data[i] *= norm * fade;
    }
    pluckCache[midi] = buf;
    return buf;
  }

  /* ---------------- persistent graph ---------------- */

  function lfo(freq, depth, target) {
    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    var g = ctx.createGain();
    g.gain.value = depth;
    o.connect(g);
    g.connect(target);
    o.start();
    return { osc: o, depth: g, base: depth };
  }

  function setLfoDepth(l, depth) {
    if (l && ctx) l.depth.gain.setTargetAtTime(depth, ctx.currentTime, 0.8);
  }

  function buildGraph() {
    dry = ctx.createGain();
    dry.gain.value = 1;
    outGain = ctx.createGain();
    outGain.gain.value = 0;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -11;
    comp.knee.value = 9;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;
    dry.connect(outGain);
    outGain.connect(comp);
    comp.connect(ctx.destination);

    windBus = ctx.createGain();
    windBus.gain.value = 0.58;
    windBus.connect(dry);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.62;
    musicBus.connect(dry);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1.06;
    sfxBus.connect(dry);

    revIn = ctx.createGain();
    revIn.gain.value = 1;
    var conv = ctx.createConvolver();
    conv.buffer = makeIR(2.6, 0x1a2b3c);
    revOut = ctx.createGain();
    revOut.gain.value = 0.85;
    revIn.connect(conv);
    conv.connect(revOut);
    revOut.connect(dry);
  }

  function buildWind() {
    windHiSrc = ctx.createBufferSource();
    windHiSrc.buffer = noiseBuf;
    windHiSrc.loop = true;
    windHi = ctx.createBiquadFilter();
    windHi.type = 'bandpass';
    windHi.frequency.value = 1150;
    windHi.Q.value = 0.75;
    windHiG = ctx.createGain();
    windHiG.gain.value = 0.29;
    windHiSrc.connect(windHi);
    windHi.connect(windHiG);
    windHiG.connect(windBus);
    var hs = ctx.createGain();
    hs.gain.value = 0.55;
    windHiG.connect(hs);
    hs.connect(revIn);

    windLoSrc = ctx.createBufferSource();
    windLoSrc.buffer = noiseBuf;
    windLoSrc.loop = true;
    windLo = ctx.createBiquadFilter();
    windLo.type = 'lowpass';
    windLo.frequency.value = 250;
    windLo.Q.value = 0.6;
    windLoG = ctx.createGain();
    windLoG.gain.value = 0.3;
    windLoSrc.connect(windLo);
    windLo.connect(windLoG);
    windLoG.connect(windBus);
    var ls = ctx.createGain();
    ls.gain.value = 0.22;
    windLoG.connect(ls);
    ls.connect(revIn);

    lfoHiA = lfo(0.068, 360, windHi.frequency);
    lfoHiB = lfo(0.113, 130, windHi.frequency);
    lfoLo = lfo(0.045, 80, windLo.frequency);
    windHiSrc.start(0, 0.2);
    windLoSrc.start(0, 2.1);
  }

  function padFamily(notes, cutoff) {
    var f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    f.Q.value = 0.5;
    var g = ctx.createGain();
    g.gain.value = 0;
    f.connect(g);
    g.connect(musicBus);
    var sg = ctx.createGain();
    sg.gain.value = 0.4;
    g.connect(sg);
    sg.connect(revIn);
    for (var i = 0; i < notes.length; i++) {
      var fr = 440 * Math.pow(2, (notes[i] - 69) / 12);
      var o1 = ctx.createOscillator();
      o1.type = 'triangle';
      o1.frequency.value = fr;
      o1.detune.value = -5;
      var g1 = ctx.createGain();
      g1.gain.value = 0.085;
      o1.connect(g1);
      g1.connect(f);
      o1.start();
      var o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = fr;
      o2.detune.value = 6;
      var g2 = ctx.createGain();
      g2.gain.value = 0.06;
      o2.connect(g2);
      g2.connect(f);
      o2.start();
    }
    return { filter: f, gain: g };
  }

  function buildPads() {
    pads = {
      warm: padFamily([50, 57, 64, 69], 1000),
      night: padFamily([38, 50, 51, 56, 57, 63], 620),
      dawn: padFamily([50, 54, 57, 62, 66, 69], 1500)
    };
    padLfoW = lfo(0.052, 110, pads.warm.filter.frequency);
    padLfoN = lfo(0.041, 45, pads.night.filter.frequency);
    padLfoD = lfo(0.047, 90, pads.dawn.filter.frequency);
  }

  function init() {
    if (built || failed) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { failed = true; return; }
      ctx = new AC();
      rnd = prng(seed);
      buildGraph();
      noiseBuf = makeNoise(4.0, 0x7f4a7c15);
      buildWind();
      buildPads();
      built = true;
      if (ctx.addEventListener) {
        ctx.addEventListener('statechange', function () {
          if (ctx.state === 'running') { lastSig = ''; nextGustAt = 0; }
        });
      }
      timer = setInterval(tick, TICK_MS);
    } catch (e) {
      failed = true;
      ctx = null;
      built = false;
      if (timer) { clearInterval(timer); timer = null; }
    }
  }

  /* ---------------- music ---------------- */

  var PHRASES = {
    dusk: { step: 0.32, phrases: [
      { len: 16, notes: [[0, 69, .55], [1, 74, .46], [2, 72, .42], [3, 71, .4], [4, 69, .44], [5.5, 67, .36], [6.5, 65, .38], [8, 64, .36], [9, 65, .34], [10, 69, .42], [11.5, 67, .32], [12.5, 62, .38], [14, 64, .3]] },
      { len: 16, notes: [[0, 62, .5], [1, 65, .4], [2, 69, .46], [3, 72, .42], [4, 74, .46], [5.5, 72, .38], [6.5, 69, .38], [8, 67, .34], [9, 64, .36], [10, 67, .34], [11.5, 69, .4], [13, 65, .32], [14.5, 62, .34]] }
    ] },
    night: { step: 0.72, phrases: [
      { len: 16, notes: [[0, 50, .5], [0.06, 63, .22], [1.7, 75, .1], [3, 57, .26], [4.4, 56, .2], [6.2, 51, .24], [8, 62, .24], [8.06, 63, .18], [9.4, 68, .16], [10.5, 56, .2], [12.2, 69, .15], [13.8, 51, .2]] },
      { len: 16, notes: [[0, 45, .44], [0.05, 56, .18], [2.2, 63, .2], [4, 57, .24], [4.06, 58, .18], [6.5, 50, .24], [8.2, 56, .2], [9.8, 63, .18], [11.5, 51, .2]] }
    ] },
    crossing: { step: 0.58, phrases: [
      { len: 12, notes: [[0, 69, .4], [1, 74, .42], [2, 76, .38], [3, 78, .4], [4.5, 81, .36], [6, 78, .32], [7.5, 76, .3], [9, 74, .34], [10.2, 81, .26]] },
      { len: 12, notes: [[0, 74, .38], [1.2, 78, .36], [2.4, 81, .38], [3.6, 86, .3], [5, 83, .3], [6.5, 81, .32], [8, 78, .28], [9.5, 76, .28]] }
    ] },
    ritual: { step: 0.4, phrases: [
      { len: 16, notes: [[0, 50, .5], [0.5, 57, .4], [1, 62, .44], [1.5, 66, .42], [2, 69, .44], [2.5, 74, .42], [3.5, 78, .4], [4.5, 81, .38], [6, 74, .36], [7, 78, .34], [8.5, 81, .36], [10, 86, .32], [11.5, 81, .3], [13, 78, .3], [14.5, 74, .3]] },
      { len: 16, notes: [[0, 62, .44], [0.8, 66, .4], [1.6, 69, .42], [2.4, 74, .42], [3.2, 78, .4], [4.4, 81, .38], [5.6, 86, .34], [7.2, 81, .32], [8.8, 78, .3], [10.4, 74, .32], [12, 69, .3], [13.6, 78, .32]] }
    ] },
    dawn: { step: 0.3, phrases: [
      { len: 16, notes: [[0, 62, .5], [1, 69, .46], [2, 66, .44], [3, 69, .42], [4, 74, .48], [5.5, 76, .4], [6.5, 78, .42], [7.5, 74, .4], [8.5, 71, .38], [9.5, 69, .4], [11, 66, .38], [12, 69, .34], [13.5, 74, .42], [15, 78, .34]] },
      { len: 16, notes: [[0, 74, .5], [1, 78, .44], [2, 81, .46], [3, 78, .4], [4, 76, .42], [5, 74, .4], [6.5, 71, .36], [7.5, 69, .38], [9, 66, .38], [10, 69, .4], [11.5, 74, .42], [13, 78, .4], [14.5, 86, .3]] }
    ] },
    defeat: { step: 0.9, phrases: [
      { len: 10, notes: [[0, 62, .44], [1, 60, .38], [2, 58, .34], [3.2, 57, .3], [5, 50, .32], [6.5, 45, .26]] }
    ] }
  };

  var PADMIX = {
    dusk: { warm: .5, night: 0, dawn: 0 },
    night: { warm: .06, night: .42, dawn: 0 },
    crossing: { warm: .16, night: .04, dawn: .42 },
    ritual: { warm: .22, night: 0, dawn: .5 },
    dawn: { warm: .04, night: 0, dawn: .6 },
    defeat: { warm: 0, night: .3, dawn: 0 }
  };

  function applyTargets(red) {
    var now = ctx.currentTime;
    var mix = PADMIX[mode] || PADMIX.dusk;
    pads.warm.gain.gain.setTargetAtTime(mix.warm, now, 1.2);
    pads.night.gain.gain.setTargetAtTime(mix.night, now, 1.2);
    pads.dawn.gain.gain.setTargetAtTime(mix.dawn, now, 1.2);
    var hollow = scene === 'hollow';
    var cold = mode === 'night' || mode === 'defeat';
    var bright = mode === 'dawn' || mode === 'crossing' || mode === 'ritual';
    windHi.frequency.setTargetAtTime(hollow ? 760 : (cold ? 900 : 1200), now, 1.4);
    windLo.frequency.setTargetAtTime(hollow ? 165 : 250, now, 1.4);
    windHiG.gain.setTargetAtTime(hollow ? 0.25 : (bright ? 0.33 : 0.29), now, 1.4);
    windLoG.gain.setTargetAtTime(hollow ? 0.44 : 0.3, now, 1.4);
    setLfoDepth(lfoHiA, red ? 70 : 360);
    setLfoDepth(lfoHiB, red ? 25 : 130);
    setLfoDepth(lfoLo, red ? 20 : 80);
    setLfoDepth(padLfoW, red ? 20 : 110);
    setLfoDepth(padLfoN, red ? 10 : 45);
    setLfoDepth(padLfoD, red ? 18 : 90);
    gustLvl = hollow ? 0.17 : (cold ? 0.13 : 0.18);
  }

  function setMode(m, sc, boss, red) {
    mode = m;
    scene = sc;
    bossActive = boss;
    def = PHRASES[m] || PHRASES.dusk;
    step = def.step;
    phraseIdx = 0;
    evIdx = 0;
    phraseStart = ctx.currentTime + 0.12;
    pulseNext = 0;
    nextGustAt = ctx.currentTime + 1.6 + rnd() * 2.4;
    applyTargets(red);
  }

  function modeFor(s) {
    var phase = s.phase || 'setup';
    var night = +s.night || 0, dawn = +s.dawn || 0;
    if (phase === 'defeat') return 'defeat';
    if (phase === 'victory' || dawn >= 0.14) return 'dawn';
    if (phase === 'ritual') return 'ritual';
    if (phase === 'crossing') return 'crossing';
    if (night >= 0.55) return 'night';
    return 'dusk';
  }

  function playMusicPluck(t, nt, pan) {
    var midi = nt[1], vel = nt[2] * (st.reduced ? 0.86 : 1);
    var buf = pluckBuffer(midi);
    var dur = Math.min(buf.duration - 0.05, 2.2 + (72 - Math.min(72, midi)) * 0.03);
    var halo = vel >= 0.38 && midi >= 62 && (mode === 'dawn' || mode === 'crossing' || mode === 'ritual' || (mode === 'dusk' && vel >= 0.44));
    if (mode === 'night') pan *= 0.45;
    pluck(t + (rnd() - 0.5) * 0.014, midi, vel, dur, pan, musicBus,
      mode === 'night' ? 0.62 : (mode === 'dawn' ? 0.5 : 0.42),
      { lp: mode === 'night' ? 1700 : 2600, halo: halo });
  }

  function heartbeat(t) {
    sfxOsc(t, 'sine', 78, 42, 0.24, 0.34, { attack: 0.012, dest: musicBus, rev: 0.16 });
    sfxOsc(t + 0.26, 'sine', 66, 38, 0.21, 0.22, { attack: 0.012, dest: musicBus, rev: 0.14 });
    sfxNoise(t, 0.08, 'lowpass', 420, 160, 0.7, 0.1, { attack: 0.006, dest: musicBus, rev: 0.1 });
  }

  function gust(t, lvl, pan) {
    var dur = 3.2 + rnd() * 1.6;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.1;
    var f0 = 420 + rnd() * 180, f1 = 900 + rnd() * 500;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.45);
    f.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, lvl), t + dur * 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    route(g, windBus, pan, 0.7);
    src.start(t, 0.05 + rnd() * 2.5);
    src.stop(t + dur + 0.05);
    src.onended = function () { try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (e) {} };
  }

  function tick() {
    if (!ctx || !built || ctx.state !== 'running' || st.muted || st.paused) return;
    var now = ctx.currentTime, horizon = now + LOOKAHEAD, g = 0;
    if (!def) def = PHRASES.dusk;
    var cur = def.phrases[phraseIdx];
    if (phraseStart + cur.len * step < now - 0.2) { phraseStart = now + 0.08; evIdx = 0; }
    while (g++ < 16) {
      var ph = def.phrases[phraseIdx];
      var end = phraseStart + ph.len * step;
      while (evIdx < ph.notes.length) {
        var nt = ph.notes[evIdx];
        var when = phraseStart + nt[0] * step;
        if (when >= horizon) break;
        if (when > now - 0.03 && !(st.reduced && nt[2] < 0.19)) {
          playMusicPluck(when, nt, (rnd() * 2 - 1) * 0.34);
        }
        evIdx++;
      }
      if (evIdx >= ph.notes.length && end < horizon) {
        phraseStart = end;
        phraseIdx = (phraseIdx + 1) % def.phrases.length;
        evIdx = 0;
        continue;
      }
      break;
    }
    if (mode === 'night' && bossActive && !st.reduced) {
      if (!pulseNext || pulseNext < now - 0.3) pulseNext = now + 0.1;
      while (pulseNext < horizon) { heartbeat(pulseNext); pulseNext += 1.05; }
    } else pulseNext = 0;
    if (!st.reduced && mode !== 'defeat' && now >= nextGustAt) {
      nextGustAt = now + 4.6 + rnd() * 4.2;
      gust(now + 0.08, gustLvl * (0.8 + rnd() * 0.4), rnd() * 1.4 - 0.7);
    }
  }

  /* ---------------- cues ---------------- */

  var CUES = {
    swing: function (t, red, pan) {
      sfxNoise(t, 0.2, 'bandpass', 640, 2900, 1.3, 0.86, { sweep: 0.45, attack: 0.045, rev: 0.14, pan: pan * 0.6 });
      sfxNoise(t + 0.02, 0.13, 'bandpass', 240, 820, 1.0, 0.4, { sweep: 0.7, attack: 0.035, rev: 0.08, pan: pan * 0.6 });
      sfxOsc(t + 0.01, 'sine', 760, 190, 0.2, 0.15, { attack: 0.04, rev: 0.2, pan: -pan * 0.4 });
    },
    hit: function (t, red, pan) {
      sfxOsc(t, 'triangle', 172, 60, 0.16, 0.6, { attack: 0.003, rev: 0.08, pan: pan * 0.3 });
      sfxNoise(t, 0.095, 'bandpass', 2100, 1000, 0.9, 0.58, { sweep: 0.85, attack: 0.002, rev: 0.12 });
      if (!red) sfxOsc(t, 'sine', 330, 175, 0.06, 0.18, { attack: 0.002, rev: 0.05 });
    },
    dash: function (t, red, pan) {
      sfxNoise(t, 0.28, 'bandpass', 520, 3000, 0.9, 0.76, { sweep: 0.55, attack: 0.07, rev: 0.22, pan: pan });
      sfxOsc(t, 'sine', 320, 780, 0.24, 0.22, { attack: 0.06, rev: 0.3, pan: pan });
      sfxNoise(t, 0.1, 'highpass', 3200, 4400, 0.7, 0.3, { attack: 0.03, rev: 0.18, pan: -pan * 0.5 });
    },
    chime: function (t, red, pan, n) {
      var sets = [[81, 86], [83, 88], [78, 85], [76, 83]];
      var pair = sets[(n || 0) % sets.length];
      bellTone(t, 440 * Math.pow(2, (pair[0] - 69) / 12), 0.46, 0.27, [1, 2.005, 3.01], [1, 0.5, 0.3], { rev: 0.45, pan: pan * 0.5, red: red });
      if (!red) {
        bellTone(t + 0.075, 440 * Math.pow(2, (pair[1] - 69) / 12), 0.54, 0.21, [1, 2.005, 3.01], [1, 0.5, 0.3], { rev: 0.5, pan: -pan * 0.5, red: red });
        sfxNoise(t, 0.16, 'highpass', 5200, 6500, 0.7, 0.1, { attack: 0.03, rev: 0.3, pan: pan * 0.6 });
      }
    },
    build: function (t, red, pan) {
      sfxOsc(t, 'triangle', 156, 84, 0.16, 0.58, { attack: 0.003, rev: 0.14 });
      sfxNoise(t, 0.065, 'bandpass', 1250, 620, 1.2, 0.4, { attack: 0.002, rev: 0.1 });
      pluck(t + 0.07, 62, 0.62, 0.95, pan * 0.5, sfxBus, 0.4, { lp: 3600 });
      pluck(t + 0.16, 69, 0.56, 1.05, -pan * 0.5, sfxBus, 0.45, { lp: 3800 });
    },
    bow: function (t, red, pan, n) {
      var midi = (n || 0) % 2 ? 78 : 74;
      pluck(t, midi, 0.72, 0.46, pan * 0.5, sfxBus, 0.25, { lp: 4600 });
      sfxNoise(t, 0.065, 'highpass', 2800, 2000, 0.7, 0.44, { attack: 0.002, rev: 0.12 });
      sfxOsc(t, 'sine', 980, 520, 0.085, 0.22, { attack: 0.002, rev: 0.1 });
    },
    bell: function (t, red, pan) {
      bellTone(t, 392, 1.2, 0.38, [0.5, 1, 2.0, 2.76, 4.1, 5.43], [1.12, 1.0, 0.72, 0.55, 0.38, 0.28], { rev: 0.5, red: red });
      sfxOsc(t, 'sine', 98, 92, 0.6, 0.2, { attack: 0.01, rev: 0.3 });
      sfxNoise(t, 0.06, 'bandpass', 1800, 900, 1.1, 0.24, { attack: 0.002, rev: 0.2 });
    },
    damage: function (t, red, pan) {
      sfxOsc(t, 'sawtooth', 150, 56, 0.3, 0.4, { attack: 0.004, rev: 0.2, lp: 430 });
      sfxOsc(t, 'triangle', 104, 78, 0.28, 0.4, { attack: 0.004, rev: 0.18 });
      sfxNoise(t, 0.16, 'lowpass', 900, 240, 0.7, 0.52, { attack: 0.004, rev: 0.2 });
      if (!red) sfxOsc(t + 0.02, 'sine', 233, 220, 0.24, 0.16, { attack: 0.006, rev: 0.25 });
    },
    kill: function (t, red, pan) {
      sfxOsc(t, 'triangle', 560, 170, 0.18, 0.42, { attack: 0.003, rev: 0.25 });
      sfxNoise(t + 0.01, 0.22, 'highpass', 3200, 5200, 0.7, 0.2, { attack: 0.02, rev: 0.3, pan: pan * 0.6 });
      if (!red) sfxOsc(t + 0.06, 'sine', 900, 1320, 0.18, 0.17, { attack: 0.01, rev: 0.35 });
    },
    wave: function (t, red, pan) {
      sfxOsc(t, 'sawtooth', 146.8, 146.8, 0.72, 0.3, { attack: 0.07, hold: 0.16, rev: 0.4, lp: 720 });
      sfxOsc(t + 0.27, 'sawtooth', 220, 220, 0.74, 0.26, { attack: 0.07, hold: 0.16, rev: 0.45, lp: 820 });
      sfxOsc(t, 'sine', 73.4, 73.4, 0.9, 0.2, { attack: 0.06, hold: 0.2, rev: 0.2 });
      if (!red) sfxOsc(t + 0.01, 'triangle', 293.7, 293.7, 0.66, 0.09, { attack: 0.08, hold: 0.14, rev: 0.4 });
    },
    gate: function (t, red, pan) {
      var notes = red ? [62, 69, 74, 81] : [62, 69, 74, 78, 81];
      for (var i = 0; i < notes.length; i++) pluck(t + i * 0.105, notes[i], 0.6 + i * 0.02, 1.6, (i % 2 ? 0.3 : -0.3), sfxBus, 0.55, { lp: 3800 });
      sfxNoise(t, 0.9, 'bandpass', 720, 2700, 0.8, 0.3, { attack: 0.3, rev: 0.5 });
      bellTone(t + 0.44, 587.3, 0.95, 0.22, [1, 2.0, 3.0], [1, 0.5, 0.3], { rev: 0.55, red: red });
    },
    boss: function (t, red, pan) {
      sfxOsc(t, 'sawtooth', 55, 38, 1.35, 0.42, { attack: 0.05, hold: 0.35, rev: 0.4, lp: 300 });
      sfxOsc(t + 0.03, 'sawtooth', 82.4, 55, 1.2, 0.26, { attack: 0.06, hold: 0.3, rev: 0.4, lp: 360 });
      sfxOsc(t, 'sine', 49, 31, 1.1, 0.48, { attack: 0.03, hold: 0.2, rev: 0.15 });
      sfxNoise(t, 1.25, 'bandpass', 190, 88, 1.4, 0.42, { attack: 0.12, rev: 0.45 });
      bellTone(t + 0.12, 146.8, 1.5, 0.2, [0.5, 1, 1.06, 2.1], [1, 1, 0.9, 0.5], { rev: 0.5, red: red });
      if (!red) sfxNoise(t + 0.55, 0.5, 'bandpass', 520, 220, 1.2, 0.2, { attack: 0.1, rev: 0.4 });
    },
    death: function (t, red, pan) {
      var notes = [62, 60, 58, 57];
      for (var i = 0; i < notes.length; i++) pluck(t + i * (i === 3 ? 0.34 : 0.27), notes[i], 0.72 - i * 0.07, 2.3, (i % 2 ? 0.25 : -0.25), sfxBus, 0.6, { lp: 2800 });
      sfxOsc(t, 'triangle', 73.4, 55, 2.15, 0.3, { attack: 0.16, hold: 0.5, rev: 0.3, lp: 320 });
      sfxNoise(t, 1.9, 'lowpass', 480, 160, 0.6, 0.22, { attack: 0.35, rev: 0.4 });
    },
    dawn: function (t, red, pan) {
      var notes = red ? [50, 57, 62, 66, 69, 74, 78] : [62, 69, 74, 78, 81, 86, 90, 93, 98];
      pluck(t, 50, 0.82, 2.6, -0.15, sfxBus, 0.55, { lp: 3000, halo: true });
      pluck(t + 0.09, 57, 0.74, 2.5, 0.2, sfxBus, 0.55, { lp: 3200, halo: true });
      for (var i = 0; i < notes.length; i++) pluck(t + 0.12 + i * 0.1, notes[i], 0.68 + Math.min(0.16, i * 0.02), 2.4, (i % 2 ? 0.32 : -0.32), sfxBus, 0.6, { lp: 3900, halo: true });
      bellTone(t + 0.26, 587.3, 1.9, 0.2, [1, 2.0, 3.0], [1, 0.55, 0.3], { rev: 0.6, red: red, pan: -0.25 });
      if (!red) bellTone(t + 0.34, 740, 1.9, 0.18, [1, 2.0, 3.0], [1, 0.55, 0.3], { rev: 0.6, pan: 0.25 });
      bellTone(t + 0.42, 880, 1.8, 0.16, [1, 2.0], [1, 0.5], { rev: 0.6, red: red });
      sfxNoise(t, 2.0, 'bandpass', 640, 3000, 0.7, 0.3, { attack: 0.45, rev: 0.6 });
      sfxOsc(t, 'sine', 146.8, 146.8, 2.2, 0.24, { attack: 0.22, hold: 0.6, rev: 0.3 });
      sfxOsc(t, 'sine', 220, 220, 2.2, 0.18, { attack: 0.26, hold: 0.5, rev: 0.3 });
      sfxOsc(t, 'triangle', 293.7, 293.7, 1.8, 0.13, { attack: 0.3, hold: 0.4, rev: 0.35 });
    },
    danger: function (t, red, pan) {
      bellTone(t, 174.6, 0.5, 0.3, [0.5, 1, 1.06, 2.0, 3.0], [0.9, 1, 0.9, 0.55, 0.32], { rev: 0.38, red: red });
      bellTone(t + 0.19, 174.6, 0.56, 0.24, [0.5, 1, 1.06, 2.0, 3.0], [0.9, 1, 0.9, 0.55, 0.32], { rev: 0.4, red: red });
      sfxOsc(t, 'sine', 95, 60, 0.24, 0.32, { attack: 0.01, rev: 0.12 });
      sfxNoise(t, 0.16, 'bandpass', 700, 320, 1.3, 0.22, { attack: 0.02, rev: 0.2 });
    },
    start: function (t, red, pan) {
      pluck(t, 62, 0.78, 1.5, -0.2, sfxBus, 0.5, { halo: true });
      pluck(t + 0.12, 69, 0.72, 1.7, 0.2, sfxBus, 0.5, { halo: true });
      bellTone(t + 0.06, 587.3, 0.9, 0.14, [1, 2.0], [1, 0.5], { rev: 0.55 });
      sfxOsc(t, 'sine', 196, 196, 0.7, 0.18, { attack: 0.12, rev: 0.35 });
      sfxNoise(t, 0.8, 'bandpass', 700, 2000, 0.8, 0.24, { attack: 0.28, rev: 0.4 });
    }
  };

  var ALIASES = { resource: 'chime', spark: 'chime', shot: 'bow', hurt: 'damage', warn: 'danger', alert: 'danger', tower: 'build', victory: 'dawn', win: 'dawn' };
  var GAPS = { swing: 0.045, hit: 0.035, dash: 0.09, chime: 0.055, build: 0.09, bow: 0.045, bell: 0.18, damage: 0.09, kill: 0.055, wave: 0.35, gate: 0.35, boss: 0.6, death: 0.6, dawn: 0.8, danger: 0.25, start: 0.25 };
  var DURS = { swing: 0.2, hit: 0.2, dash: 0.3, chime: 0.7, build: 0.9, bow: 0.5, bell: 1.4, damage: 0.4, kill: 0.4, wave: 1.05, gate: 1.7, boss: 2.2, death: 2.6, dawn: 3.2, danger: 0.9, start: 1.8 };

  /* ---------------- public surface ---------------- */

  function applyTransport() {
    var silent = st.muted || st.paused;
    if (silent === lastSilent) return;
    lastSilent = silent;
    var t = ctx.currentTime, gn = outGain.gain;
    try {
      if (gn.cancelAndHoldAtTime) gn.cancelAndHoldAtTime(t);
      else gn.cancelScheduledValues(t);
    } catch (e) {}
    gn.setTargetAtTime(silent ? 0 : MASTER, t, silent ? 0.028 : 0.07);
    if (!silent) { lastSig = ''; nextGustAt = 0; }
  }

  function tryResume() {
    if (!ctx) return;
    var t = perfNow();
    if (t - lastResumeTry < 0.5) return;
    lastResumeTry = t;
    try {
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function start() {
    try {
      if (!ctx && !failed) init();
      if (!ctx) return;
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      }
      if (ctx.state === 'running') { lastSig = ''; nextGustAt = 0; lastResumeTry = perfNow(); }
    } catch (e) {}
  }

  function sync(s) {
    if (!s || typeof s !== 'object') return;
    st.muted = !!s.muted;
    st.paused = !!s.paused;
    st.reduced = !!s.reduced;
    if (!ctx || !built) return;
    applyTransport();
    if (st.muted || st.paused) return;
    if (ctx.state !== 'running') { tryResume(); return; }
    var m = modeFor(s);
    var sc = s.scene === 'hollow' ? 'hollow' : 'valley';
    var phase = s.phase || '';
    if (phase === 'setup' || phase === 'victory' || phase === 'defeat' || sc === 'valley') bossHoldUntil = 0;
    var boss = false;
    if (m === 'night') {
      boss = bossHoldUntil > perfNow();
      if (!boss && phase === 'battle' && sc === 'hollow') {
        if ((+s.wave || 0) >= 4) boss = true;
        else if (s.enemies && s.enemies.length) {
          for (var i = 0; i < s.enemies.length; i++) {
            if (s.enemies[i] && s.enemies[i].kind === 'warden') { boss = true; break; }
          }
        }
      }
    }
    var sig = m + '|' + sc + '|' + (boss ? 1 : 0) + '|' + (st.reduced ? 1 : 0);
    if (sig !== lastSig) { lastSig = sig; setMode(m, sc, boss, st.reduced); }
    if (lastSilent) { lastSilent = false; }
  }

  function cue(name, s) {
    try {
      if (!ctx || !built || failed) return false;
      if (st.muted || st.paused || (s && (s.muted || s.paused))) return false;
      if (ctx.state !== 'running') { tryResume(); if (ctx.state !== 'running') return false; }
      var fn = CUES[name];
      if (!fn) {
        var al = ALIASES[name];
        if (al) { name = al; fn = CUES[al]; }
      }
      if (!fn || sfxActive >= MAX_VOICES) return false;
      var t = ctx.currentTime;
      if (t - (cueLast[name] || -9) < (GAPS[name] || 0.05)) return false;
      cueLast[name] = t;
      var red = st.reduced || !!(s && s.reduced);
      cueAlt++;
      cuePanFlip = -cuePanFlip;
      if (name === 'boss') { bossHoldUntil = perfNow() + 16; lastSig = ''; }
      sfxActive++;
      setTimeout(function () { sfxActive = Math.max(0, sfxActive - 1); }, (DURS[name] || 0.6) * 1000 + 150);
      try {
        fn(t + 0.005, red, cuePanFlip * 0.28, cueAlt, s);
      } catch (e) {
        sfxActive = Math.max(0, sfxActive - 1);
        return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  HL.audio = Object.assign(HL.audio || {}, { start: start, sync: sync, cue: cue });
})();
