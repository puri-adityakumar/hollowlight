(function (root) {
  'use strict';

  var HL = root.HL = root.HL || {};

  var WALK = { x0: 46, x1: 1234, y0: 422, y1: 654 };
  var BEACON = { x: 640, y: 532 };
  var EXIT = { x: 1190, y: 490 };
  var EXIT_BAND = 66;
  var EXIT_X = 1160;
  var SOCKETS = [[330, 475], [417, 604], [862, 604], [949, 475]];
  var SOCKET_RANGE = 92;
  var BEACON_RANGE = 112;
  var RITUAL_RANGE = 140;
  var COST = { build: 3, upgrade: 4 };
  var MAX_LEVEL = 2;
  var START_SPARKS = 6;
  var VALLEY_BEACON_HP = 100;
  var HOLLOW_BEACON_HP = 120;
  var HOLLOW_MIN_SPARKS = 8;
  var RITUAL_TIME = 3.4;
  var WARN_TIME = 0.65;
  var DEADZONE = 0.12;

  var PLAYER = {
    maxHp: 100,
    speedX: 252,
    speedY: 176,
    atkCd: 0.34,
    reachX: 118,
    reachY: 64,
    dashTime: 0.2,
    dashCd: 0.72,
    dashVx: 830,
    dashVy: 600,
    dashInvuln: 0.28,
    invuln: 1.0,
    swingTime: 0.28,
    hitTime: 0.34
  };
  var COMBO_WINDOW = 0.72;
  var COMBO_DMG = [22, 22, 36];
  var COMBO_KNOCK = [11, 11, 30];
  var SLOW_SPEED = 0.48;
  var SLOW_WIND = 0.7;

  var WISP = { valley: [1138, 646], hollow: [1152, 638] };

  var TOWER = {
    bow: { name: 'Sun-bow', levels: [
      { dmg: 15, cd: 0.95, range: 318, flight: 0.3, radius: 0, slow: 0 },
      { dmg: 21, cd: 0.78, range: 362, flight: 0.26, radius: 0, slow: 0 }
    ] },
    bell: { name: 'Slowing Bell', levels: [
      { dmg: 6, cd: 2.5, range: 256, flight: 0.5, radius: 84, slow: 2.8 },
      { dmg: 9, cd: 2.15, range: 298, flight: 0.46, radius: 106, slow: 3.4 }
    ] }
  };

  var ENEMY = {
    hound: {
      hp: 56, speed: 112, wind: 0.72, recover: 0.62, dmgB: 8, dmgP: 14,
      stride: 10.5, eliteHp: 1.35, eliteDmg: 1.22, eliteSpeed: 1.06
    },
    moth: {
      hp: 26, speed: 158, wind: 0.56, recover: 0.55, dmgB: 5, dmgP: 9,
      stride: 13, cool: 0.55, hover: 66, eliteHp: 1.3, eliteDmg: 1.2, eliteSpeed: 1.08
    },
    warden: {
      hp: 1700, speed: 50, stride: 3.4,
      anchorX: 512, anchorY: 548, enterX: 246, enterY: 562,
      slamWind: 1.15, slamRecover: 1.05, slamDmgB: 16, slamDmgP: 20, slamRadius: 150, slamRangeB: 215,
      sweepWind: 0.94, sweepRecover: 1.28, sweepDmgP: 20, sweepRange: 430, sweepHalf: 46,
      broodWind: 1.0, broodDmgP: 16, broodRadius: 142, broodHeal: 0,
      readyPause: 0.45, cyclePause: 0.55
    }
  };

  var WAVE_HP = { 1: 1.0, 2: 1.1, 3: 1.16, 4: 1.0 };
  var WAVES = {
    1: [
      { t: 0.7, kind: 'hound', side: -1, y: 520 },
      { t: 1.6, kind: 'moth', side: 1, y: 478 },
      { t: 2.6, kind: 'hound', side: 1, y: 592 },
      { t: 3.7, kind: 'moth', side: -1, y: 462 },
      { t: 4.8, kind: 'hound', side: -1, y: 606 },
      { t: 5.8, kind: 'moth', side: 1, y: 548 },
      { t: 6.8, kind: 'hound', side: 1, y: 518 },
      { t: 7.8, kind: 'moth', side: -1, y: 566 },
      { t: 9.0, kind: 'hound', side: -1, y: 546 },
      { t: 10.3, kind: 'moth', side: 1, y: 602 },
      { t: 11.4, kind: 'hound', side: -1, y: 574 },
      { t: 12.4, kind: 'moth', side: 1, y: 512 },
      { t: 13.3, kind: 'hound', side: 1, y: 596 },
      { t: 14.2, kind: 'moth', side: -1, y: 468 },
      { t: 15.2, kind: 'hound', side: -1, y: 540 },
      { t: 16.1, kind: 'moth', side: 1, y: 574 },
      { t: 17.0, kind: 'hound', side: 1, y: 508 },
      { t: 18.0, kind: 'moth', side: -1, y: 592 },
      { t: 18.9, kind: 'hound', side: -1, y: 522 },
      { t: 19.8, kind: 'moth', side: 1, y: 466 },
      { t: 20.7, kind: 'hound', side: 1, y: 586 },
      { t: 21.6, kind: 'moth', side: -1, y: 550 },
      { t: 22.5, kind: 'hound', side: -1, y: 604 }
    ],
    2: [
      { t: 0.6, kind: 'hound', side: 1, y: 520 },
      { t: 1.5, kind: 'moth', side: -1, y: 472 },
      { t: 2.4, kind: 'hound', side: -1, y: 596 },
      { t: 3.3, kind: 'hound', side: 1, y: 552, elite: true },
      { t: 4.1, kind: 'moth', side: 1, y: 508 },
      { t: 4.9, kind: 'moth', side: -1, y: 590 },
      { t: 5.8, kind: 'hound', side: -1, y: 518 },
      { t: 6.7, kind: 'moth', side: 1, y: 462 },
      { t: 7.5, kind: 'hound', side: 1, y: 608 },
      { t: 8.2, kind: 'moth', side: -1, y: 540 },
      { t: 9.1, kind: 'hound', side: -1, y: 566, elite: true },
      { t: 9.9, kind: 'moth', side: 1, y: 576 },
      { t: 10.8, kind: 'hound', side: 1, y: 538 },
      { t: 11.7, kind: 'hound', side: -1, y: 574 },
      { t: 12.5, kind: 'moth', side: -1, y: 502 },
      { t: 13.4, kind: 'hound', side: 1, y: 570, elite: true },
      { t: 14.3, kind: 'moth', side: 1, y: 548 },
      { t: 15.2, kind: 'hound', side: -1, y: 598 },
      { t: 16.1, kind: 'moth', side: -1, y: 466 },
      { t: 17.0, kind: 'hound', side: 1, y: 540, elite: true },
      { t: 17.9, kind: 'moth', side: 1, y: 590 },
      { t: 18.8, kind: 'hound', side: -1, y: 522 },
      { t: 19.7, kind: 'moth', side: -1, y: 556 },
      { t: 20.6, kind: 'hound', side: 1, y: 600, elite: true },
      { t: 21.5, kind: 'moth', side: 1, y: 474 },
      { t: 22.4, kind: 'hound', side: -1, y: 544 },
      { t: 23.3, kind: 'moth', side: -1, y: 584 },
      { t: 24.2, kind: 'hound', side: 1, y: 556 }
    ],
    3: [
      { t: 0.7, kind: 'hound', side: -1, y: 514 },
      { t: 1.5, kind: 'moth', side: 1, y: 476 },
      { t: 2.3, kind: 'hound', side: 1, y: 594 },
      { t: 3.2, kind: 'moth', side: -1, y: 462 },
      { t: 4.0, kind: 'hound', side: -1, y: 602, elite: true },
      { t: 4.8, kind: 'moth', side: 1, y: 548 },
      { t: 5.6, kind: 'moth', side: -1, y: 578 },
      { t: 6.4, kind: 'hound', side: 1, y: 524 },
      { t: 7.2, kind: 'moth', side: 1, y: 602 },
      { t: 8.0, kind: 'hound', side: -1, y: 548 },
      { t: 8.7, kind: 'moth', side: -1, y: 520 },
      { t: 9.5, kind: 'hound', side: 1, y: 570, elite: true },
      { t: 10.3, kind: 'moth', side: 1, y: 466 },
      { t: 11.1, kind: 'hound', side: 1, y: 584 },
      { t: 11.9, kind: 'moth', side: -1, y: 542 },
      { t: 12.7, kind: 'hound', side: -1, y: 576, elite: true },
      { t: 13.5, kind: 'moth', side: 1, y: 498 },
      { t: 14.3, kind: 'hound', side: 1, y: 608 },
      { t: 15.1, kind: 'moth', side: -1, y: 460 },
      { t: 15.9, kind: 'hound', side: -1, y: 528 },
      { t: 16.7, kind: 'moth', side: 1, y: 580 },
      { t: 17.5, kind: 'hound', side: 1, y: 550, elite: true },
      { t: 18.3, kind: 'moth', side: -1, y: 510 },
      { t: 19.1, kind: 'hound', side: -1, y: 606 },
      { t: 19.9, kind: 'moth', side: 1, y: 470 },
      { t: 20.7, kind: 'hound', side: 1, y: 536 },
      { t: 21.5, kind: 'moth', side: -1, y: 574 },
      { t: 22.3, kind: 'hound', side: -1, y: 558, elite: true },
      { t: 23.1, kind: 'moth', side: 1, y: 526 },
      { t: 23.9, kind: 'hound', side: 1, y: 594 }
    ],
    4: [
      { t: 1.0, kind: 'warden', side: -1, y: 562 }
    ]
  };
  var WAVE_GAP = { 1: 12, 3: 12 };

  var FX_DECAY = {
    slash: 1 / 0.26,
    dash: 1 / 0.3,
    spark: 1 / 0.5,
    hurt: 1 / 0.42,
    kill: 1 / 0.55,
    build: 1 / 0.75,
    bell: 1 / 0.62,
    ritual: 1 / 1.1,
    warn: 1 / WARN_TIME
  };

  function num(v, d) {
    return (typeof v === 'number' && isFinite(v)) ? v : d;
  }

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function rnd(s) {
    var x = s._rng | 0;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    s._rng = x | 0;
    return ((s._rng >>> 0) % 100000) / 100000;
  }

  function pushEvent(s, name) {
    if (!s.events) s.events = [];
    s.events.push(name);
    if (s.events.length > 64) s.events.shift();
  }

  function emitFx(s, kind, x, y, life) {
    if (!s.fx) s.fx = [];
    s.fx.push({ kind: kind, x: x, y: y, life: life == null ? 1 : life });
    if (s.fx.length > 90) s.fx.shift();
  }

  function makePlayer(x, y) {
    return {
      x: x, y: y, face: 1, hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      dash: 0, dashCD: 0, swing: 0, hit: 0, invuln: 0,
      moving: false, stride: 0
    };
  }

  function makeSockets() {
    var arr = [];
    for (var i = 0; i < SOCKETS.length; i++) {
      arr.push({ x: SOCKETS[i][0], y: SOCKETS[i][1], kind: null, level: 0, flash: 0 });
    }
    return arr;
  }

  function snapshotSockets(sockets) {
    var arr = [];
    for (var i = 0; i < sockets.length; i++) arr.push({ kind: sockets[i].kind, level: sockets[i].level });
    return arr;
  }

  function makeBeacon(scene) {
    return scene === 'hollow'
      ? { x: BEACON.x, y: BEACON.y, hp: HOLLOW_BEACON_HP, maxHp: HOLLOW_BEACON_HP }
      : { x: BEACON.x, y: BEACON.y, hp: VALLEY_BEACON_HP, maxHp: VALLEY_BEACON_HP };
  }

  function nearSocket(s) {
    var p = s.player, best = -1, bestD = SOCKET_RANGE;
    for (var i = 0; i < s.sockets.length; i++) {
      var so = s.sockets[i];
      var d = dist(p.x, p.y, so.x, so.y);
      if (d <= bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function nearestInReach(s, finisher) {
    var p = s.player, best = null, bestScore = Infinity;
    var rx = PLAYER.reachX + (finisher ? 12 : 0);
    var ry = PLAYER.reachY + (finisher ? 5 : 0);
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e._dead) continue;
      var ex = e.kind === 'warden' ? 26 : 0;
      var ey = e.kind === 'warden' ? 12 : 0;
      var dx = e.x - p.x, dy = e.y - p.y;
      if (Math.abs(dx) > rx + ex || Math.abs(dy) > ry + ey) continue;
      var wy = dy * 1.9;
      var score = dx * dx + wy * wy;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function countAround(s, e, radius) {
    var n = 0;
    for (var i = 0; i < s.enemies.length; i++) {
      var o = s.enemies[i];
      if (o._dead) continue;
      if (dist(o.x, o.y, e.x, e.y) <= radius) n++;
    }
    return n;
  }

  function pickTowerTarget(s, so, lv, kind) {
    var best = null, bestScore = -Infinity;
    var range = lv.range + (kind === 'bell' ? 14 : 0);
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e._dead) continue;
      var dSocket = dist(e.x, e.y, so.x, so.y);
      if (dSocket > range + (e.kind === 'warden' ? 40 : 0)) continue;
      var dB = dist(e.x, e.y, s.beacon.x, s.beacon.y) + (e.kind === 'warden' ? 20 : 0);
      var score;
      if (kind === 'bell') score = countAround(s, e, lv.radius + 26) * 1000 - dB;
      else score = -dB - dSocket * 0.22;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  function findEnemyById(s, id) {
    for (var i = 0; i < s.enemies.length; i++) {
      var e = s.enemies[i];
      if (e.id === id && !e._dead) return e;
    }
    return null;
  }

  function cleanupDead(s) {
    if (!s.enemies.length) return;
    var out = [];
    for (var i = 0; i < s.enemies.length; i++) if (!s.enemies[i]._dead) out.push(s.enemies[i]);
    s.enemies = out;
  }

  function clampEnemyPos(e) {
    e.x = clamp(e.x, 34, 1246);
    e.y = clamp(e.y, WALK.y0 + 6, WALK.y1 - 6);
  }

  function dealDamage(s, e, amount, fromBow, fromPlayer) {
    if (!e || e._dead) return;
    var dmg = amount;
    if (e.slow > 0) dmg *= fromBow ? 1.2 : 1.15;
    if (e._mode === 'recover') dmg *= 1.25;
    e.hp -= dmg;
    e.hit = 1;
    if (e.kind === 'warden' && e.hp > 0) {
      var r = e.hp / e.maxHp;
      if (e._broodStage === 0 && r <= 0.66) { e._broodStage = 1; e._broodPending = true; }
      else if (e._broodStage === 1 && r <= 0.33) { e._broodStage = 2; e._broodPending = true; }
    }
    if (e.hp <= 0) killEnemy(s, e, true);
  }

  function killEnemy(s, e, drop) {
    if (e._dead) return;
    e._dead = true;
    e.hp = 0;
    emitFx(s, 'kill', e.x, e.y - (e.kind === 'moth' ? 22 : 10));
    if (drop) {
      var n = e.kind === 'warden' ? 3 : 1;
      for (var i = 0; i < n; i++) {
        s.pickups.push({
          x: clamp(e.x + (rnd(s) * 2 - 1) * 16, WALK.x0, WALK.x1),
          y: clamp(e.y + (rnd(s) * 2 - 1) * 10, WALK.y0 + 4, WALK.y1 - 4),
          kind: 'spark'
        });
      }
    }
    pushEvent(s, 'kill');
    if (e.kind === 'warden' && !s._wardenDown) {
      s._wardenDown = true;
      s._pending = [];
      var rest = s.enemies.slice();
      for (var j = 0; j < rest.length; j++) {
        var o = rest[j];
        if (o !== e && !o._dead) killEnemy(s, o, true);
      }
      enterRitual(s);
    }
  }

  function enterRitual(s) {
    s.phase = 'ritual';
    s._waveState = 'done';
    s._pending = [];
    s.shots = [];
    s._ritualStarted = false;
    s._ritualT = 0;
    s._ritualPulse = 0;
    s._waveT = 0;
    s._combo = 0;
    s.wave = 4;
    s.countdown = 0;
    clearHint(s);
    cleanupDead(s);
    s.remaining = 0;
    emitFx(s, 'ritual', s.beacon.x, s.beacon.y - 18);
    pushEvent(s, 'chime');
    updateObjective(s);
  }

  function hurtPlayer(s, amount, dir, knock) {
    var p = s.player;
    if (s.phase !== 'battle' || p.hp <= 0) return;
    if (p.invuln > 0 || p.dash > 0) return;
    p.hp -= amount;
    if (p.hp < 0) p.hp = 0;
    p.hit = 1;
    p.invuln = PLAYER.invuln;
    p.x = clamp(p.x + dir * knock, WALK.x0, WALK.x1);
    emitFx(s, 'hurt', p.x, p.y - 40);
    pushEvent(s, 'damage');
    if (p.hp <= 0) defeat(s, 'player');
  }

  function hurtBeacon(s, amount) {
    if (s.phase !== 'battle') return;
    var b = s.beacon;
    b.hp -= amount;
    if (b.hp < 0) b.hp = 0;
    emitFx(s, 'hurt', b.x, b.y - 52);
    pushEvent(s, 'damage');
    if (b.hp <= 0) defeat(s, 'beacon');
  }

  function defeat(s, cause) {
    if (s.phase === 'defeat') return;
    s.phase = 'defeat';
    s._defeatCause = cause;
    s._waveState = 'halted';
    s.countdown = 0;
    clearHint(s);
    s._pending = [];
    s._combo = 0;
    s.player.moving = false;
    pushEvent(s, 'death');
    updateObjective(s);
  }

  function spawnEnemy(s, pg) {
    var kind = pg.kind;
    var e = {
      id: s._nextId++, kind: kind, x: pg.x, y: pg.y,
      face: pg.side >= 0 ? -1 : 1, hp: 0, maxHp: 0,
      stride: rnd(s) * 6.28, windup: 0, hit: 0, slow: 0, attack: 0
    };
    if (kind === 'hound') {
      var c = ENEMY.hound;
      var mul = (pg.hpMul || 1) * (pg.elite ? c.eliteHp : 1);
      e.maxHp = Math.round(c.hp * mul);
      e.hp = e.maxHp;
      e._speedMul = pg.elite ? c.eliteSpeed : 1;
      e._dmgMul = pg.elite ? c.eliteDmg : 1;
      e._mode = 'approach';
      e._t = 0;
      e._target = 'beacon';
      e._elite = !!pg.elite;
    } else if (kind === 'moth') {
      var c2 = ENEMY.moth;
      var mul2 = (pg.hpMul || 1) * (pg.elite ? c2.eliteHp : 1);
      e.maxHp = Math.round(c2.hp * mul2);
      e.hp = e.maxHp;
      e._speedMul = pg.elite ? c2.eliteSpeed : 1;
      e._dmgMul = pg.elite ? c2.eliteDmg : 1;
      e._mode = 'approach';
      e._t = 0;
      e._cd = 0.3 + rnd(s) * 0.4;
      e._target = 'beacon';
      e._side = pg.side >= 0 ? 1 : -1;
      e._elite = !!pg.elite;
      e.y = clamp(e.y, WALK.y0 + 16, WALK.y1 - 16);
    } else if (kind === 'warden') {
      var c3 = ENEMY.warden;
      e.maxHp = c3.hp;
      e.hp = e.maxHp;
      e._mode = 'enter';
      e._t = 0;
      e._next = 'slam';
      e._broodStage = 0;
      e._broodPending = false;
      e._sweepDir = 1;
      e._elite = false;
    }
    e.x = clamp(e.x, 34, 1246);
    e.y = clamp(e.y, WALK.y0 + 6, WALK.y1 - 6);
    s.enemies.push(e);
    emitFx(s, 'spark', e.x, e.y - 6);
    if (kind === 'warden') pushEvent(s, 'boss');
    return e;
  }

  function beginWave(s, n) {
    s.wave = n;
    s._waveState = 'active';
    s._waveT = 0;
    s._pending = [];
    s.countdown = 0;
    clearHint(s);
    var list = WAVES[n];
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      var px = it.kind === 'warden' ? ENEMY.warden.enterX : (it.side < 0 ? 66 : 1214);
      s._pending.push({
        delay: it.t, kind: it.kind, x: px, y: it.y, side: it.side,
        elite: !!it.elite, hpMul: WAVE_HP[n] || 1, warned: false, spawned: false
      });
    }
    pushEvent(s, 'wave');
    updateObjective(s);
  }

  function startCrossing(s) {
    s.phase = 'crossing';
    s._waveState = 'done';
    s._pending = [];
    s.remaining = 0;
    s.countdown = 0;
    clearHint(s);
    s._valleyTowers = snapshotSockets(s.sockets);
    pushEvent(s, 'gate');
    emitFx(s, 'ritual', EXIT.x, EXIT.y - 8);
    updateObjective(s);
  }

  function enterHollow(s) {
    var i, pk;
    for (i = 0; i < s.pickups.length; i++) {
      pk = s.pickups[i];
      if (pk.kind === 'spark') s.sparks += 1;
    }
    s.scene = 'hollow';
    s.phase = 'setup';
    s.wave = 3;
    s._waveState = 'idle';
    s._waveT = 0;
    s._pending = [];
    s._interT = 0;
    s._nextWave = 3;
    s._wardenDown = false;
    s.night = 0.86;
    s.dawn = 0;
    s.sparks = Math.max(HOLLOW_MIN_SPARKS, s.sparks + 2);
    s.sockets = makeSockets();
    s._towerCD = [0, 0, 0, 0];
    s.beacon = makeBeacon('hollow');
    s.enemies = [];
    s.shots = [];
    s.fx = [];
    s.pickups = [{ x: WISP.hollow[0], y: WISP.hollow[1], kind: 'wisp' }];
    var p = s.player;
    p.x = 148; p.y = 566; p.face = 1;
    p.hp = Math.min(p.maxHp, p.hp + 25);
    p.moving = false; p.swing = 0; p.dash = 0; p.hit = 0;
    p.invuln = 0.4; p.dashCD = 0;
    s._dashVx = 0; s._dashVy = 0;
    s._combo = 0; s._comboT = 0; s._atkT = 0; s._attackPrev = false; s._interLock = 0;
    s._rng = 0x3c6ef37;
    s.countdown = 0;
    clearHint(s);
    s._cp = { scene: 'hollow', sparks: s.sparks, beaconHp: HOLLOW_BEACON_HP, wave: 3, night: 0.86 };
    pushEvent(s, 'gate');
    updateObjective(s);
  }

  function finishVictory(s) {
    s.phase = 'victory';
    s.scene = 'valley';
    s.night = 0;
    s.dawn = 1;
    s.countdown = 0;
    clearHint(s);
    s._ritualStarted = false;
    s._waveState = 'done';
    s._pending = [];
    s.enemies = [];
    s.shots = [];
    s.fx = [];
    s.beacon = makeBeacon('valley');
    var i, src = s._valleyTowers;
    s.sockets = makeSockets();
    if (src) {
      for (i = 0; i < s.sockets.length && i < src.length; i++) {
        s.sockets[i].kind = src[i].kind;
        s.sockets[i].level = src[i].level;
        s.sockets[i].flash = 1;
      }
    }
    s._towerCD = [0, 0, 0, 0];
    var p = s.player;
    p.x = 596; p.y = 574; p.face = 1;
    p.hp = p.maxHp;
    p.moving = false; p.swing = 0; p.dash = 0; p.hit = 0; p.invuln = 0.5; p.dashCD = 0;
    s._dashVx = 0; s._dashVy = 0;
    s._combo = 0; s._comboT = 0; s._atkT = 0; s._attackPrev = false;
    s.pickups = [];
    emitFx(s, 'ritual', BEACON.x, BEACON.y - 20);
    emitFx(s, 'spark', BEACON.x, BEACON.y - 70);
    pushEvent(s, 'dawn');
    pushEvent(s, 'chime');
    updateObjective(s);
  }

  function socketPrompt(s, i) {
    var so = s.sockets[i];
    var name = so.kind === 'bell' ? 'Slowing Bell' : 'Sun-bow';
    if (!so.kind) {
      var cur = s.build === 'bell' ? 'Slowing Bell' : 'Sun-bow';
      var other = s.build === 'bell' ? 'Bow' : 'Bell';
      if (s.sparks >= COST.build) return 'E — Build ' + cur + ' · 3 sparks   Q — swap to ' + other;
      return cur + ' costs 3 sparks — gather more from fallen shades';
    }
    if (so.level < MAX_LEVEL) {
      if (s.sparks >= COST.upgrade) return 'E — Upgrade ' + name + ' to Lv 2 · 4 sparks';
      return name + ' Lv 1 — Lv 2 upgrade costs 4 sparks';
    }
    return name + ' Lv 2 — fully raised';
  }

  function setHint(s, text) {
    s._hint = text;
    s._hintT = 1.5;
  }

  function clearHint(s) {
    s._hint = '';
    s._hintT = 0;
  }

  function interactHint(s, ph) {
    var p = s.player;
    if (ph === 'battle') return 'Move closer to a socket to build or upgrade';
    var dSock = Infinity;
    for (var i = 0; i < s.sockets.length; i++) {
      var so = s.sockets[i];
      var d = dist(p.x, p.y, so.x, so.y);
      if (d < dSock) dSock = d;
    }
    var dB = dist(p.x, p.y, s.beacon.x, s.beacon.y);
    if (dB <= dSock) return 'Move closer to the beacon to begin';
    return 'Move closer to the socket to build';
  }

  function updateObjective(s) {
    var o;
    switch (s.phase) {
      case 'defeat': o = 'The light has fallen.'; break;
      case 'victory': o = 'Dawn has returned to the valley.'; break;
      case 'ritual':
        o = s._ritualStarted ? 'The light climbs the roots — hold fast.' : 'The Warden is fallen. Wake the last light at the root.';
        break;
      case 'crossing': o = 'The moon bridge is lit. Cross to the far right.'; break;
      case 'setup':
        o = s.scene === 'hollow' ? 'Rebuild your defense, then begin the last stand at the root.' : 'Raise your defenses, then begin the watch at the beacon.';
        break;
      case 'battle':
        if (s.scene === 'valley') {
          if (s._waveState === 'inter') o = 'First wave broken — second wave in ' + Math.max(1, Math.ceil(s._interT)) + ' s. Gather sparks.';
          else if (s.wave >= 2) o = 'Hold the beacon against the second wave.';
          else o = 'Hold the beacon against the first wave.';
        } else {
          if (s._waveState === 'inter') o = 'The assault breaks — the Warden wakes in ' + Math.max(1, Math.ceil(s._interT)) + ' s.';
          else if (s.wave >= 4) o = 'The Warden wakes. Break it before the root falls.';
          else o = 'Hold the root against the night assault.';
        }
        break;
      default: o = '';
    }
    s.objective = o;
  }

  function updatePrompt(s) {
    var p = s.player, ph = s.phase;
    if (ph === 'defeat') { s.prompt = 'Enter — retry the watch'; return; }
    if (ph === 'victory') { s.prompt = 'Enter — begin again'; return; }
    if (s._hintT > 0 && s._hint) { s.prompt = s._hint; return; }
    if (ph === 'crossing') {
      s.prompt = p.x >= 1080 ? 'Step onto the moon bridge →' : 'Follow the lit bridge to the far right →';
      return;
    }
    if (ph === 'ritual') {
      var dr = dist(p.x, p.y, s.beacon.x, s.beacon.y);
      if (!s._ritualStarted) s.prompt = dr <= BEACON_RANGE ? 'E — Wake the last light' : 'Return to the root — E';
      else s.prompt = dr <= RITUAL_RANGE ? 'Stay at the root — let the light climb' : 'Stand at the root to wake the light';
      return;
    }
    if (ph === 'setup' || ph === 'battle') {
      var si = nearSocket(s);
      if (si >= 0) { s.prompt = socketPrompt(s, si); return; }
      if (ph === 'setup') {
        if (dist(p.x, p.y, s.beacon.x, s.beacon.y) <= BEACON_RANGE) s.prompt = 'E — Begin the watch   Q — swap build';
        else s.prompt = 'E — build at a socket · E at the beacon starts the watch · Q — swap';
        return;
      }
      if (s._waveState === 'inter') { s.prompt = 'Gather sparks · E — build or upgrade at a socket · Q — swap'; return; }
      s.prompt = 'J — slash nearest · Space — dash through blows';
      return;
    }
    s.prompt = '';
  }

  function doInteract(s) {
    var p = s.player, ph = s.phase;
    if (ph === 'ritual') {
      if (!s._ritualStarted) {
        if (dist(p.x, p.y, s.beacon.x, s.beacon.y) <= BEACON_RANGE) {
          s._ritualStarted = true;
          s._ritualT = 0;
          s._ritualPulse = 0.3;
          emitFx(s, 'ritual', s.beacon.x, s.beacon.y - 20);
          pushEvent(s, 'chime');
          clearHint(s);
          updateObjective(s);
          return true;
        }
        setHint(s, 'Move closer to the root — E');
        return false;
      }
      if (dist(p.x, p.y, s.beacon.x, s.beacon.y) > RITUAL_RANGE) setHint(s, 'Return to the root — let the light climb');
      return false;
    }
    if (ph !== 'setup' && ph !== 'battle') return false;
    var si = nearSocket(s);
    if (si >= 0) {
      var so = s.sockets[si];
      var sname = so.kind === 'bell' ? 'Slowing Bell' : 'Sun-bow';
      if (!so.kind) {
        if (s.sparks < COST.build) { setHint(s, 'Need 3 sparks — fell shades drop sparks'); return false; }
        s.sparks -= COST.build;
        so.kind = s.build;
        so.level = 1;
        so.flash = 1;
        s._towerCD[si] = 0;
        emitFx(s, 'build', so.x, so.y - 6);
        pushEvent(s, 'build');
        clearHint(s);
        return true;
      }
      if (so.level < MAX_LEVEL) {
        if (s.sparks < COST.upgrade) { setHint(s, sname + ' Lv 2 needs 4 sparks'); return false; }
        s.sparks -= COST.upgrade;
        so.level += 1;
        so.flash = 1;
        emitFx(s, 'build', so.x, so.y - 6);
        pushEvent(s, 'build');
        clearHint(s);
        return true;
      }
      setHint(s, sname + ' is fully raised');
      return false;
    }
    if (ph === 'setup' && dist(p.x, p.y, s.beacon.x, s.beacon.y) <= BEACON_RANGE) {
      s.phase = 'battle';
      s._wardenDown = false;
      beginWave(s, s.scene === 'valley' ? 1 : 3);
      emitFx(s, 'spark', s.beacon.x, s.beacon.y - 64);
      clearHint(s);
      return true;
    }
    setHint(s, interactHint(s, ph));
    return false;
  }

  function doWhiff(s) {
    var p = s.player;
    p.swing = 1;
    p.moving = false;
    s._atkT = 0.24;
    emitFx(s, 'slash', p.x + p.face * 56, p.y - 36);
    pushEvent(s, 'swing');
  }

  function doSwing(s, tgt) {
    var p = s.player;
    var fin = s._combo >= 2;
    if (tgt) {
      if (tgt.x > p.x + 2) p.face = 1;
      else if (tgt.x < p.x - 2) p.face = -1;
    }
    p.swing = 1;
    p.moving = false;
    s._atkT = PLAYER.atkCd + (fin ? 0.05 : 0);
    emitFx(s, 'slash', p.x + p.face * 56, p.y - 36);
    pushEvent(s, 'swing');
    var rx = PLAYER.reachX + (fin ? 12 : 0);
    var ry = PLAYER.reachY + (fin ? 5 : 0);
    var dmg = fin ? COMBO_DMG[2] : COMBO_DMG[0];
    var knock = fin ? COMBO_KNOCK[2] : COMBO_KNOCK[0];
    var hitAny = false;
    var list = s.enemies.slice();
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e._dead) continue;
      var dx = e.x - p.x, dy = e.y - p.y;
      var ex = e.kind === 'warden' ? 26 : 0;
      var ey = e.kind === 'warden' ? 12 : 0;
      if (Math.abs(dx) <= rx + ex && Math.abs(dy) <= ry + ey) {
        hitAny = true;
        if (e.kind !== 'warden') {
          var dir = dx >= 0 ? 1 : -1;
          e.x = clamp(e.x + dir * knock, 40, 1240);
          if (e.kind === 'hound') e.y = clamp(e.y + (e.y >= p.y ? 5 : -5), WALK.y0 + 8, WALK.y1 - 8);
        }
        dealDamage(s, e, dmg, false, true);
      }
    }
    if (hitAny) {
      pushEvent(s, 'hit');
      s._combo = fin ? 0 : s._combo + 1;
      s._comboT = COMBO_WINDOW;
    }
  }

  function updatePlayer(s, inp, dt, ix, iy) {
    var p = s.player;
    var ph = s.phase;

    if (inp.swap && ph !== 'defeat' && ph !== 'victory') {
      s.build = s.build === 'bow' ? 'bell' : 'bow';
      emitFx(s, 'spark', p.x, p.y - 70);
      pushEvent(s, 'chime');
    }

    if (inp.dash && p.dash <= 0 && p.dashCD <= 0 && ph !== 'defeat') {
      var dxm = ix, dym = iy;
      var dm = Math.sqrt(dxm * dxm + dym * dym);
      if (dm < 0.2) { dxm = p.face; dym = 0; dm = 1; }
      s._dashVx = (dxm / dm) * PLAYER.dashVx;
      s._dashVy = (dym / dm) * PLAYER.dashVy;
      if (Math.abs(dxm) > 0.25) p.face = dxm > 0 ? 1 : -1;
      p.dash = 1;
      p.dashCD = PLAYER.dashCd;
      p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
      p.swing = 0;
      p.moving = false;
      emitFx(s, 'dash', p.x, p.y - 36);
      pushEvent(s, 'dash');
    }

    if (p.dash > 0) {
      p.x = clamp(p.x + s._dashVx * dt, WALK.x0, WALK.x1);
      p.y = clamp(p.y + s._dashVy * dt, WALK.y0, WALK.y1);
      p.dash = Math.max(0, p.dash - dt / PLAYER.dashTime);
      p.moving = false;
      if (p.dash <= 0) { s._dashVx = 0; s._dashVy = 0; }
    } else if (ph !== 'defeat') {
      if (ix !== 0 || iy !== 0) {
        var sp = p.swing > 0.1 ? 0.42 : 1;
        p.x = clamp(p.x + ix * PLAYER.speedX * sp * dt, WALK.x0, WALK.x1);
        p.y = clamp(p.y + iy * PLAYER.speedY * sp * dt, WALK.y0, WALK.y1);
        if (ix > 0.2) p.face = 1;
        else if (ix < -0.2) p.face = -1;
        p.moving = true;
        p.stride += dt * 10.5 * Math.min(1, Math.sqrt(ix * ix + iy * iy));
      } else {
        p.moving = false;
      }
    } else {
      p.moving = false;
    }

    s._interLock = Math.max(0, (s._interLock || 0) - dt);
    if (inp.interact && ph !== 'defeat' && ph !== 'victory' && s._interLock <= 0) {
      if (doInteract(s)) { s._interLock = 0.14; clearHint(s); }
    }

    var wantAtk = !!inp.attack;
    var fresh = wantAtk && !s._attackPrev;
    s._atkT = Math.max(0, (s._atkT || 0) - dt);
    s._comboT = Math.max(0, (s._comboT || 0) - dt);
    if (s._comboT <= 0 && s._combo > 0) s._combo = 0;
    if (ph !== 'defeat' && p.dash <= 0 && s._atkT <= 0 && wantAtk) {
      var fin = s._combo >= 2;
      var tgt = nearestInReach(s, fin);
      if (tgt) doSwing(s, tgt);
      else if (fresh) doWhiff(s);
    }
  }

  function updateHound(s, e, dt) {
    var c = ENEMY.hound, p = s.player, b = s.beacon;
    var slowed = e.slow > 0;
    var spd = c.speed * (e._speedMul || 1) * (slowed ? SLOW_SPEED : 1);
    var windRate = slowed ? SLOW_WIND : 1;

    if (e._mode === 'recover') {
      e._t -= dt;
      e.windup = Math.max(0, e.windup - dt * 5);
      if (e._t <= 0) { e._mode = 'approach'; e._t = 0; }
      e.stride += dt * 1.5;
      return;
    }
    if (e._mode === 'windup') {
      e.windup = Math.min(1, e.windup + dt / c.wind * windRate);
      if (e.windup >= 1) {
        e.windup = 0;
        e.attack = 1;
        e._mode = 'recover';
        e._t = c.recover;
        pushEvent(s, 'swing');
        if (e._target === 'player') {
          var pdx = p.x - e.x, pdy = p.y - e.y;
          if (Math.abs(pdx) <= 78 && Math.abs(pdy) <= 50) {
            hurtPlayer(s, c.dmgP * (e._dmgMul || 1), pdx >= 0 ? 1 : -1, 72);
          }
        } else {
          var bdx = b.x - e.x, bdy = b.y - e.y;
          if (Math.abs(bdx) <= 84 && Math.abs(bdy) <= 52) {
            hurtBeacon(s, c.dmgB * (e._dmgMul || 1));
          }
        }
      }
      return;
    }
    // approach
    var dxp = p.x - e.x, dyp = p.y - e.y;
    var wP = Math.sqrt(dxp * dxp + dyp * dyp * 2.56);
    var target = (p.hp > 0 && wP < 124) ? 'player' : 'beacon';
    var tx = target === 'player' ? p.x : b.x;
    var ty = target === 'player' ? p.y : b.y;
    var dx = tx - e.x, dy = ty - e.y;
    if (Math.abs(dx) > 2) e.face = dx > 0 ? 1 : -1;
    var inRange = target === 'player'
      ? (Math.abs(dx) <= 58 && Math.abs(dy) <= 32)
      : (Math.abs(dx) <= 58 && Math.abs(dy) <= 34);
    if (inRange) {
      e._mode = 'windup';
      e.windup = 0;
      e._target = target;
      return;
    }
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > 0.001) {
      var step = Math.min(d, spd * dt);
      e.x += (dx / d) * step;
      e.y += (dy / d) * step * 0.72;
    }
    e.stride += dt * c.stride * (spd / c.speed);
    clampEnemyPos(e);
  }

  function updateMoth(s, e, dt) {
    var c = ENEMY.moth, p = s.player, b = s.beacon;
    var slowed = e.slow > 0;
    var spd = c.speed * (e._speedMul || 1) * (slowed ? SLOW_SPEED : 1);
    var windRate = slowed ? SLOW_WIND : 1;
    e.stride += dt * c.stride * 0.8;

    if (e._mode === 'windup') {
      e.windup = Math.min(1, e.windup + dt / c.wind * windRate);
      if (e.windup >= 1) {
        e.windup = 0;
        e.attack = 1;
        e._mode = 'recover';
        e._t = c.recover;
        pushEvent(s, 'swing');
        if (e._target === 'player') {
          var pdx = p.x - e.x, pdy = p.y - e.y;
          if (Math.abs(pdx) <= 78 && Math.abs(pdy) <= 44) {
            hurtPlayer(s, c.dmgP * (e._dmgMul || 1), pdx >= 0 ? 1 : -1, 44);
          }
        } else {
          var bdx = b.x - e.x, bdy = b.y - e.y;
          if (Math.abs(bdx) <= 92 && Math.abs(bdy) <= 50) {
            hurtBeacon(s, c.dmgB * (e._dmgMul || 1));
          }
        }
      }
      return;
    }
    if (e._mode === 'recover') {
      e._t -= dt;
      if (e._t <= 0) { e._mode = 'approach'; e._cd = c.cool; }
      return;
    }
    var dxp = p.x - e.x, dyp = p.y - e.y;
    var target = (p.hp > 0 && Math.sqrt(dxp * dxp + dyp * dyp) < 128) ? 'player' : 'beacon';
    var tx = target === 'player' ? p.x : b.x;
    var ty = target === 'player' ? p.y : b.y;
    var side = e._side || (e.x >= tx ? 1 : -1);
    e._side = side;
    var hx = clamp(tx + side * c.hover, WALK.x0 + 20, WALK.x1 - 20);
    var hy = clamp(ty - 20 + Math.sin(e.stride * 0.7 + e.id * 1.7) * 16, WALK.y0 + 16, WALK.y1 - 16);
    var dx = hx - e.x, dy = hy - e.y, d = Math.sqrt(dx * dx + dy * dy);
    if (Math.abs(e.x - tx) > 4) e.face = tx >= e.x ? 1 : -1;
    var nearX = Math.abs(e.x - tx) <= (target === 'player' ? 70 : 84);
    var nearY = Math.abs(e.y - ty) <= 44;
    if (e._cd > 0) e._cd -= dt;
    if (nearX && nearY && e._cd <= 0) {
      e._mode = 'windup';
      e.windup = 0;
      e._target = target;
      e.face = tx >= e.x ? 1 : -1;
      return;
    }
    if (d > 3) {
      var step = Math.min(d, spd * dt);
      e.x += (dx / d) * step;
      e.y += (dy / d) * step * 0.85;
    }
    clampEnemyPos(e);
  }

  function spawnBrood(s, w, n) {
    for (var i = 0; i < n; i++) {
      var px = clamp(w.x + (i === 0 ? -92 : 92), 60, 1220);
      var py = clamp(w.y + (i === 0 ? -74 : 44), WALK.y0 + 20, WALK.y1 - 12);
      s._pending.push({
        delay: 0.42 + i * 0.12, kind: 'moth', x: px, y: py, side: i === 0 ? -1 : 1,
        elite: false, hpMul: 1.25, warned: false, spawned: false
      });
    }
  }

  function updateWarden(s, e, dt) {
    var c = ENEMY.warden, p = s.player, b = s.beacon;
    var slowed = e.slow > 0;
    var windRate = slowed ? 0.78 : 1;
    var spd = c.speed * (slowed ? 0.5 : 1);
    var dxp = p.x - e.x;
    if (Math.abs(dxp) > 4) e.face = dxp > 0 ? 1 : -1;

    if (e._mode === 'enter' || e._mode === 'advance') {
      var ax = c.anchorX, ay = c.anchorY;
      var dx = ax - e.x, dy = ay - e.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d <= 8) {
        e.x = ax; e.y = ay;
        e._mode = 'ready';
        e._t = c.readyPause;
      } else {
        var step = Math.min(d, spd * dt * (e._mode === 'enter' ? 1.3 : 1));
        e.x += (dx / d) * step;
        e.y += (dy / d) * step * 0.72;
        e.stride += dt * c.stride * 1.8;
      }
      clampEnemyPos(e);
      return;
    }
    if (e._mode === 'ready') {
      e._t -= dt;
      if (e._t <= 0) {
        if (e._broodPending) {
          e._broodPending = false;
          e._mode = 'broodWind';
          e.windup = 0;
          return;
        }
        if (e._next === 'sweep' && p.hp > 0 && Math.abs(p.x - e.x) <= c.sweepRange && Math.abs(p.y - e.y) <= 120) {
          e._mode = 'sweepWind';
          e.windup = 0;
          e._sweepDir = p.x >= e.x ? 1 : -1;
          e._next = 'slam';
        } else {
          e._mode = 'slamWind';
          e.windup = 0;
          e._next = 'sweep';
        }
      }
      return;
    }
    if (e._mode === 'recover') {
      e._t -= dt;
      if (e._t <= 0) {
        e._mode = 'ready';
        e._t = c.cyclePause;
      }
      return;
    }
    if (e._mode === 'slamWind' || e._mode === 'sweepWind' || e._mode === 'broodWind') {
      var wt = e._mode === 'slamWind' ? c.slamWind : (e._mode === 'sweepWind' ? c.sweepWind : c.broodWind);
      e.windup = Math.min(1, e.windup + dt / wt * windRate);
      e.stride += dt * 1.4;
      if (e.windup < 1) return;
      var mode = e._mode;
      e.windup = 0;
      e.attack = 1;
      if (mode === 'slamWind') {
        pushEvent(s, 'swing');
        if (dist(e.x, e.y, b.x, b.y) <= c.slamRangeB) hurtBeacon(s, c.slamDmgB);
        var wd = Math.sqrt((p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y) * 1.5625);
        if (wd <= c.slamRadius) hurtPlayer(s, c.slamDmgP, p.x >= e.x ? 1 : -1, 130);
        emitFx(s, 'warn', e.x, e.y - 4, 0.8);
        e._mode = 'recover';
        e._t = c.slamRecover;
      } else if (mode === 'sweepWind') {
        pushEvent(s, 'swing');
        var dirx = e._sweepDir || 1;
        var along = (p.x - e.x) * dirx;
        if (along >= -18 && along <= c.sweepRange && Math.abs(p.y - e.y) <= c.sweepHalf) {
          hurtPlayer(s, c.sweepDmgP, dirx, 150);
        }
        emitFx(s, 'slash', e.x + dirx * 120, e.y - 16, 1);
        e._mode = 'recover';
        e._t = c.sweepRecover;
      } else {
        pushEvent(s, 'boss');
        var bd = Math.sqrt((p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y) * 1.5625);
        if (bd <= c.broodRadius) hurtPlayer(s, c.broodDmgP, p.x >= e.x ? 1 : -1, 120);
        emitFx(s, 'warn', e.x, e.y - 4, 0.8);
        spawnBrood(s, e, 2);
        e._mode = 'recover';
        e._t = 0.9;
      }
    }
  }

  function updateEnemies(s, dt) {
    if (s.phase !== 'battle') return;
    var list = s.enemies.slice();
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e._dead) continue;
      if (e.slow > 0) e.slow = Math.max(0, e.slow - dt);
      e.hit = Math.max(0, e.hit - dt / 0.24);
      e.attack = Math.max(0, e.attack - dt / 0.3);
      if (e.kind === 'hound') updateHound(s, e, dt);
      else if (e.kind === 'moth') updateMoth(s, e, dt);
      else if (e.kind === 'warden') updateWarden(s, e, dt);
      if (s.phase !== 'battle') break;
    }
    cleanupDead(s);
  }

  function updateWave(s, dt) {
    if (s.phase !== 'battle') return;
    if (s._waveState === 'inter') {
      s._interT -= dt;
      if (s._interT <= 0) beginWave(s, s._nextWave);
      return;
    }
    if (s._waveState !== 'active') return;
    s._waveT += dt;
    for (var i = 0; i < s._pending.length; i++) {
      var pg = s._pending[i];
      pg.delay -= dt;
      if (!pg.warned && pg.delay <= WARN_TIME) {
        pg.warned = true;
        emitFx(s, 'warn', pg.x, Math.min(pg.y, WALK.y1 - 8));
      }
      if (pg.delay <= 0 && !pg.spawned) {
        pg.spawned = true;
        spawnEnemy(s, pg);
        if (s.phase !== 'battle') break;
      }
    }
    if (s._pending.length) {
      var out = [];
      for (var j = 0; j < s._pending.length; j++) if (!s._pending[j].spawned) out.push(s._pending[j]);
      s._pending = out;
    }
    cleanupDead(s);
    if (s.phase !== 'battle') return;
    if (s._pending.length === 0 && s.enemies.length === 0) {
      if (s.wave === 1 || s.wave === 3) {
        s._waveState = 'inter';
        s._interT = WAVE_GAP[s.wave] || 12;
        s.countdown = Math.max(0, s._interT);
        s._nextWave = s.wave + 1;
        var p = s.player;
        if (p.hp > 0) p.hp = Math.min(p.maxHp, p.hp + 12);
        emitFx(s, 'spark', s.beacon.x, s.beacon.y - 56);
        pushEvent(s, 'chime');
        updateObjective(s);
      } else if (s.wave === 2) {
        startCrossing(s);
      } else if (s.wave === 4) {
        enterRitual(s);
      }
    }
  }

  function updateTowers(s, dt) {
    for (var i = 0; i < s.sockets.length; i++) {
      var so = s.sockets[i];
      so.flash = Math.max(0, so.flash - dt / 0.7);
      s._towerCD[i] = Math.max(0, (s._towerCD[i] || 0) - dt);
    }
    if (s.phase !== 'battle') return;
    for (var k = 0; k < s.sockets.length; k++) {
      var sock = s.sockets[k];
      if (!sock.kind || s._towerCD[k] > 0) continue;
      var tc = TOWER[sock.kind], lv = tc.levels[sock.level - 1];
      var tgt = pickTowerTarget(s, sock, lv, sock.kind);
      if (!tgt) continue;
      s._towerCD[k] = lv.cd;
      if (sock.kind === 'bow') {
        var sx = sock.x, sy = sock.y - 48;
        s.shots.push({
          x: sx, y: sy, tx: tgt.x, ty: tgt.y, kind: 'arrow', life: 1,
          _sx: sx, _sy: sy, _target: tgt.id, _dmg: lv.dmg, _flight: lv.flight,
          _level: sock.level, _radius: 0, _slow: 0
        });
        emitFx(s, 'spark', sx + (tgt.x >= sock.x ? 12 : -12), sy - 6, 0.7);
        pushEvent(s, 'bow');
      } else {
        var bx = sock.x, by = sock.y - 54;
        s.shots.push({
          x: bx, y: by, tx: tgt.x, ty: tgt.y, kind: 'bell', life: 1,
          _sx: bx, _sy: by, _target: tgt.id, _dmg: lv.dmg, _flight: lv.flight,
          _level: sock.level, _radius: lv.radius, _slow: lv.slow
        });
        pushEvent(s, 'chime');
      }
    }
  }

  function updateShots(s, dt) {
    if (!s.shots.length) return;
    var out = [];
    for (var i = 0; i < s.shots.length; i++) {
      var sh = s.shots[i];
      sh.life -= dt / sh._flight;
      var tgt = findEnemyById(s, sh._target);
      if (tgt) { sh.tx = tgt.x; sh.ty = tgt.y; }
      if (sh.life > 0) {
        var k = 1 - sh.life;
        sh.x = sh._sx + (sh.tx - sh._sx) * k;
        sh.y = sh._sy + (sh.ty - sh._sy) * k;
        out.push(sh);
        continue;
      }
      if (sh.kind === 'arrow') {
        if (tgt) dealDamage(s, tgt, sh._dmg, true, false);
      } else if (sh.kind === 'bell') {
        emitFx(s, 'bell', sh.tx, sh.ty - 4);
        pushEvent(s, 'bell');
        var list = s.enemies.slice();
        for (var j = 0; j < list.length; j++) {
          var o = list[j];
          if (o._dead) continue;
          var rr = sh._radius + (o.kind === 'warden' ? 34 : 6);
          if (dist(o.x, o.y, sh.tx, sh.ty) <= rr) {
            var slowT = sh._slow * (o.kind === 'warden' ? 0.55 : 1);
            if (slowT > o.slow) o.slow = slowT;
            o.hit = Math.max(o.hit, 0.5);
            dealDamage(s, o, sh._dmg, true, false);
          }
        }
        cleanupDead(s);
      }
    }
    s.shots = out;
    if (s.shots.length > 48) s.shots.splice(0, s.shots.length - 48);
  }

  function updatePickups(s, dt) {
    var p = s.player;
    if (!s.pickups.length) return;
    var out = [];
    for (var i = 0; i < s.pickups.length; i++) {
      var pk = s.pickups[i];
      var dx = p.x - pk.x, dy = p.y - pk.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (pk.kind === 'spark') {
        if (d < 120 && d > 0.01) {
          var pull = Math.min(d, (150 + (120 - d) * 4.5) * dt);
          pk.x += (dx / d) * pull;
          pk.y += (dy / d) * pull;
          dx = p.x - pk.x; dy = p.y - pk.y; d = Math.sqrt(dx * dx + dy * dy);
        }
        if (d <= 26) {
          s.sparks += 1;
          emitFx(s, 'spark', pk.x, pk.y - 8);
          pushEvent(s, 'chime');
          continue;
        }
      } else if (pk.kind === 'wisp') {
        if (d <= 34) {
          s.sparks += 2;
          p.hp = Math.min(p.maxHp, p.hp + 30);
          emitFx(s, 'ritual', pk.x, pk.y - 10);
          emitFx(s, 'spark', pk.x, pk.y - 10);
          pushEvent(s, 'chime');
          continue;
        }
      }
      out.push(pk);
    }
    s.pickups = out;
  }

  function updateFx(s, dt) {
    if (!s.fx.length) return;
    var out = [];
    for (var i = 0; i < s.fx.length; i++) {
      var f = s.fx[i];
      f.life -= dt * (FX_DECAY[f.kind] || 1.5);
      if (f.life > 0) out.push(f);
    }
    s.fx = out;
  }

  function updateNight(s, dt) {
    var p = s.player;
    if (s.phase === 'victory') { s.night = 0; s.dawn = 1; return; }
    if (s.phase === 'defeat') return;
    if (s.phase === 'ritual') {
      if (s._ritualStarted) return;
      var dn = clamp((1 - s.night), -0.12 * dt, 0.12 * dt);
      s.night = clamp(s.night + dn, 0, 1);
      return;
    }
    var target;
    if (s.scene === 'hollow') {
      if (s.phase === 'setup') target = 0.88;
      else if (s.wave === 3) target = 0.88 + 0.06 * clamp(s._waveT / 22, 0, 1);
      else if (s._waveState === 'inter') target = 0.95;
      else target = 0.95 + 0.05 * clamp(s._waveT / 18, 0, 1);
    } else {
      if (s.phase === 'setup') target = 0.05;
      else if (s.phase === 'crossing') target = 0.70 + 0.13 * clamp((p.x - 640) / 540, 0, 1);
      else if (s.wave === 1) target = 0.12 + 0.24 * clamp(s._waveT / 20, 0, 1);
      else if (s._waveState === 'inter') target = 0.40;
      else target = 0.40 + 0.28 * clamp(s._waveT / 24, 0, 1);
    }
    var maxStep = 0.12 * dt;
    var diff = clamp(target - s.night, -maxStep, maxStep);
    s.night = clamp(s.night + diff, 0, 1);
  }

  function updateRitual(s, dt) {
    if (s.phase !== 'ritual' || !s._ritualStarted) return;
    var p = s.player;
    if (dist(p.x, p.y, s.beacon.x, s.beacon.y) <= RITUAL_RANGE) {
      s._ritualT += dt;
      s._ritualPulse -= dt;
      if (s._ritualPulse <= 0) {
        s._ritualPulse = 0.42;
        emitFx(s, 'ritual', s.beacon.x + (rnd(s) * 2 - 1) * 44, s.beacon.y - 14 + (rnd(s) * 2 - 1) * 24);
      }
    }
    var prog = clamp(s._ritualT / RITUAL_TIME, 0, 1);
    s.dawn = prog;
    s.night = 1 - prog;
    if (s._ritualT >= RITUAL_TIME) finishVictory(s);
  }

  function create() {
    var s = {};
    s.time = 0;
    s.scene = 'valley';
    s.phase = 'setup';
    s.wave = 1;
    s.night = 0.05;
    s.dawn = 0;
    s.remaining = 0;
    s.sparks = START_SPARKS;
    s.build = 'bow';
    s.objective = '';
    s.prompt = '';
    s.player = makePlayer(552, 578);
    s.player.invuln = 0.6;
    s.beacon = makeBeacon('valley');
    s.sockets = makeSockets();
    s.enemies = [];
    s.shots = [];
    s.pickups = [{ x: WISP.valley[0], y: WISP.valley[1], kind: 'wisp' }];
    s.fx = [];
    s.events = [];
    s.menu = false;
    s.paused = false;
    s.muted = false;
    s.reduced = false;
    s._cp = { scene: 'valley', sparks: START_SPARKS, beaconHp: VALLEY_BEACON_HP, wave: 1, night: 0.05 };
    s._valleyTowers = null;
    s._rng = 0x1f3d5b7;
    s._nextId = 1;
    s._towerCD = [0, 0, 0, 0];
    s._pending = [];
    s._waveState = 'idle';
    s._waveT = 0;
    s._interT = 0;
    s.countdown = 0;
    s._hint = '';
    s._hintT = 0;
    s._nextWave = 1;
    s._wardenDown = false;
    s._attackPrev = false;
    s._interLock = 0;
    s._combo = 0;
    s._comboT = 0;
    s._atkT = 0;
    s._dashVx = 0;
    s._dashVy = 0;
    s._ritualStarted = false;
    s._ritualT = 0;
    s._ritualPulse = 0;
    s._defeatCause = null;
    updateObjective(s);
    updatePrompt(s);
    return s;
  }

  function resetToCheckpoint(s) {
    var cp = s._cp || { scene: 'valley', sparks: START_SPARKS, beaconHp: VALLEY_BEACON_HP, wave: 1, night: 0.05 };
    var keepMenu = !!s.menu, keepPaused = !!s.paused, keepMuted = !!s.muted, keepReduced = !!s.reduced;
    var keepBuild = s.build === 'bell' ? 'bell' : 'bow';
    var keepTime = num(s.time, 0);
    s.time = keepTime;
    s.scene = cp.scene;
    s.phase = 'setup';
    s.wave = cp.wave;
    s.night = cp.night;
    s.dawn = 0;
    s.sparks = cp.sparks;
    s.build = keepBuild;
    s.menu = keepMenu;
    s.paused = keepPaused;
    s.muted = keepMuted;
    s.reduced = keepReduced;
    s.beacon = { x: BEACON.x, y: BEACON.y, hp: cp.beaconHp, maxHp: cp.scene === 'hollow' ? HOLLOW_BEACON_HP : VALLEY_BEACON_HP };
    s.player = makePlayer(cp.scene === 'hollow' ? 148 : 552, cp.scene === 'hollow' ? 566 : 578);
    s.player.invuln = 0.5;
    s.sockets = makeSockets();
    s.enemies = [];
    s.shots = [];
    s.fx = [];
    s.events = [];
    var w = cp.scene === 'hollow' ? WISP.hollow : WISP.valley;
    s.pickups = [{ x: w[0], y: w[1], kind: 'wisp' }];
    s._towerCD = [0, 0, 0, 0];
    s._pending = [];
    s._waveState = 'idle';
    s._waveT = 0;
    s._interT = 0;
    s.countdown = 0;
    s._hint = '';
    s._hintT = 0;
    s._nextWave = cp.wave;
    s._wardenDown = false;
    s._attackPrev = false;
    s._interLock = 0;
    s._combo = 0;
    s._comboT = 0;
    s._atkT = 0;
    s._dashVx = 0;
    s._dashVy = 0;
    s._ritualStarted = false;
    s._ritualT = 0;
    s._ritualPulse = 0;
    s._rng = cp.scene === 'hollow' ? 0x3c6ef37 : 0x1f3d5b7;
    s._nextId = 1;
    s._defeatCause = null;
    s.remaining = 0;
    if (cp.scene === 'valley') s._valleyTowers = null;
    updateObjective(s);
    updatePrompt(s);
    return s;
  }

  function step(s, input, dt) {
    if (!s || typeof s !== 'object') return s;
    if (typeof input === 'number' && typeof dt === 'object' && dt !== null) {
      var swapped = input; input = dt; dt = swapped;
    }
    if (s.paused || s.menu) return s;
    dt = num(dt, 0);
    if (dt <= 0) return s;
    if (dt > 0.05) dt = 0.05;
    var inp = input || {};

    s.time = num(s.time, 0) + dt;
    if (s._hintT > 0) s._hintT = Math.max(0, s._hintT - dt);

    var ix = clamp(num(inp.x, 0), -1, 1);
    var iy = clamp(num(inp.y, 0), -1, 1);
    if (Math.abs(ix) < DEADZONE) ix = 0;
    if (Math.abs(iy) < DEADZONE) iy = 0;
    var mag = Math.sqrt(ix * ix + iy * iy);
    if (mag > 1) { ix /= mag; iy /= mag; }

    if (s.phase === 'defeat') {
      var p0 = s.player;
      p0.hit = Math.max(0, p0.hit - dt / PLAYER.hitTime);
      p0.swing = Math.max(0, p0.swing - dt / PLAYER.swingTime);
      p0.invuln = Math.max(0, p0.invuln - dt);
      p0.dashCD = Math.max(0, p0.dashCD - dt);
      for (var q = 0; q < s.sockets.length; q++) s.sockets[q].flash = Math.max(0, s.sockets[q].flash - dt / 0.7);
      for (var m = 0; m < s.enemies.length; m++) {
        var en = s.enemies[m];
        en.hit = Math.max(0, en.hit - dt / 0.24);
        en.windup = Math.max(0, en.windup - dt * 2.4);
        en.attack = Math.max(0, en.attack - dt / 0.3);
      }
      updateFx(s, dt);
      updatePrompt(s);
      return s;
    }

    updatePlayer(s, inp, dt, ix, iy);

    if (s.phase === 'crossing') {
      var pc = s.player;
      if (pc.x >= EXIT_X && Math.abs(pc.y - EXIT.y) <= EXIT_BAND) enterHollow(s);
    }

    if (s.phase === 'battle') updateEnemies(s, dt);
    if (s.phase === 'battle') updateWave(s, dt);
    updateTowers(s, dt);
    updateShots(s, dt);
    updatePickups(s, dt);
    updateRitual(s, dt);

    var p = s.player;
    p.hit = Math.max(0, p.hit - dt / PLAYER.hitTime);
    p.swing = Math.max(0, p.swing - dt / PLAYER.swingTime);
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCD = Math.max(0, p.dashCD - dt);
    for (var k = 0; k < s.sockets.length; k++) s.sockets[k].flash = Math.max(0, s.sockets[k].flash - dt / 0.7);
    if (s.phase === 'battle') {
      for (var d = 0; d < s.enemies.length; d++) {
        var ed = s.enemies[d];
        ed.hit = Math.max(0, ed.hit - dt / 0.24);
        ed.attack = Math.max(0, ed.attack - dt / 0.3);
      }
      cleanupDead(s);
    }

    s.remaining = s.enemies.length + s._pending.length;
    s.countdown = (s.phase === 'battle' && s._waveState === 'inter') ? Math.max(0, s._interT) : 0;

    updateFx(s, dt);
    updateNight(s, dt);
    updateObjective(s);
    updatePrompt(s);
    s._attackPrev = !!inp.attack;
    return s;
  }

  function retry(s) {
    if (!s || typeof s !== 'object') return s;
    return resetToCheckpoint(s);
  }

  HL.create = create;
  HL.step = step;
  HL.retry = retry;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
