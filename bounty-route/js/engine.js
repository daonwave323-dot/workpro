/* 현상금 항로 — 전투 엔진 (화면과 분리된 순수 시뮬레이션. 설계 좌표 360×240) */
(function () {
  'use strict';
  var BR = window.BR;
  var CREW_IDS = BR.CREW_IDS;
  var PART_ORDER = BR.PART_ORDER;
  var PNAME = BR.PART_NAME;
  var AIM_W = { engine: 0.16, helm: 0.18, weapon: 0.34, shield: 0.32 };

  BR.DESIGN_W = 360;
  BR.DESIGN_H = 240;
  BR.GEO = { px: 72, py: 136, ex: 288, ey: 136, chargeShift: 26 };

  /* ---------------- 좌표 (설계 좌표계) ---------------- */
  BR.playerPartPoint = function (id, shift) {
    var dx = shift || 0;
    if (id === 'engine') return { x: 42 + dx, y: 140 };
    if (id === 'helm') return { x: 68 + dx, y: 122 };
    if (id === 'weapon') return { x: 96 + dx, y: 129 };
    return { x: 106 + dx, y: 138 };
  };

  BR.enemyPartPoint = function (e, id) {
    var def = e.def, cx = BR.GEO.ex, cy = BR.GEO.ey, s = def.scale, m, p;
    if (def.id === 'boss') {
      m = { gunF: [-44, 2], gunL: [-22, -8], msl: [8, -14], shield: [-16, 6], helm: [22, -13], engine: [44, 4] };
      p = m[id] || [0, 0];
      return { x: cx + p[0], y: cy + p[1] };
    }
    if (def.id === 'flagship') {
      m = { gun: [-30, -8], msl: [0, -15], shield: [-42, 3], helm: [14, -12], engine: [34, 3] };
      p = m[id] || [0, 0];
      return { x: cx + p[0] * s, y: cy + p[1] * s };
    }
    m = { engine: [34, 3], helm: [-2, -13], weapon: [-26, -7], shield: [-44, 2] };
    p = m[id] || [0, 0];
    return { x: cx + p[0] * s, y: cy + p[1] * s };
  };

  /* ---------------- 영구 개조 → 아군 능력치 ---------------- */
  BR.buildFromLevels = function (levels) {
    var base = BR.PLAYER_BASE;
    function L(id) { return (levels && levels[id]) || 0; }
    var pm = 1 + 0.15 * L('plating');
    return {
      levels: levels || {},
      hullMax: base.hull + 14 * L('hull'),
      shieldMax: base.shield + 4 * L('shield'),
      fuelMax: base.fuel + L('fuel'),
      parts: {
        engine: Math.round(base.parts.engine * pm), helm: Math.round(base.parts.helm * pm),
        weapon: Math.round(base.parts.weapon * pm), shield: Math.round(base.parts.shield * pm)
      },
      dmg: { auto: 1 + 0.18 * L('auto'), missile: 1 + 0.22 * L('missile'), beam: 1 + 0.22 * L('beam'), drone: 1 + 0.25 * L('drone') },
      accBonus: 0.06 * L('aim'),
      winRepair: 10 * L('repair'),
      shieldRegen: base.shieldRegen, baseEvade: base.baseEvade,
      dodgeCd: base.dodgeCd, dodgeTime: base.dodgeTime, dodgeMiss: base.dodgeMiss,
      focusWeaponSlow: base.focusWeaponSlow, focusRegenMult: base.focusRegenMult,
      shieldDelay: base.shieldDelay,
      retreatFuel: base.retreatFuel, retreatTime: base.retreatTime, skipFuel: base.skipFuel,
      chargeSpeed: base.chargeSpeed, chargeDmg: base.chargeDmg, chargeEnemyAcc: base.chargeEnemyAcc
    };
  };

  /* ---------------- 전투 ---------------- */
  function Battle(opts) {
    this.enemyId = opts.enemyId;
    this.def = BR.ENEMIES[opts.enemyId];
    this.build = opts.build;
    this.run = opts.run || { hull: this.build.hullMax, fuel: this.build.fuelMax, crewHp: null };
    this.rng = opts.rng || Math.random;
    this.isBoss = this.enemyId === 'boss';
    this.t = 0;
    this.paused = true;
    this.started = false;
    this.result = null;
    this.log = [];
    this.logVersion = 0;
    this.pendingEvents = [];
    this.floats = [];
    this.particles = [];
    this.projectiles = [];
    this.beams = [];
    this.autoPaused = null;
    this.lastSay = '';
    this.pauseCount = 0;
    this.fxT = 0;

    this.stats = {
      hullDealtBy: {}, incomingBy: {}, enemyAbsorb: 0, playerAbsorb: 0, hullLost: 0,
      enemyShots: 0, enemyShotsAtBreak: 0, enemyShotsAfterBreak: 0, weaponBrokenT: null,
      playerShots: 0, playerHits: 0, dodges: 0, volleys: 0, breaks: [], playerBreaks: [], revives: 0
    };

    this.initPlayer(opts);
    this.initEnemy(opts);
    for (var wi = 0; wi < this.p.weapons.length; wi++) this.ensureTarget(this.p.weapons[wi], true);
    this.log.push({ t: 0, who: '한수', text: BR.pickLine('battleStart', this.rng) });
    this.logVersion++;
  }

  Battle.prototype.initPlayer = function (opts) {
    var b = this.build, run = this.run, parts = {}, crew = {}, k, id;
    for (k = 0; k < PART_ORDER.length; k++) {
      var key = PART_ORDER[k];
      parts[key] = { hp: b.parts[key], max: b.parts[key] };
    }
    for (k = 0; k < CREW_IDS.length; k++) {
      id = CREW_IDS[k];
      var max = BR.CREW[id].hp;
      var hp = (run.crewHp && run.crewHp[id] != null) ? run.crewHp[id] : max;
      hp = Math.max(1, Math.round(hp));
      crew[id] = { hp: hp, max: max, down: false };
    }
    this.p = {
      hullMax: b.hullMax, hull: Math.min(b.hullMax, run.hull != null ? run.hull : b.hullMax),
      shieldMax: b.shieldMax, shield: b.shieldMax, shieldDelay: 0,
      fuel: run.fuel != null ? run.fuel : b.fuelMax, fuelMax: b.fuelMax,
      parts: parts, crew: crew,
      station: { muk: 'engine', eunja: 'helm', bull: 'weapon' },
      focus: false, charge: false, chargeUnlocked: false,
      dodge: { cd: 0, active: 0, queued: false },
      retreat: { charging: false, t: 0 },
      weapons: BR.WEAPONS.map(function (w, i) {
        return { id: w.id, cd: [0.4, 1.6, 2.0, 0.5][i], target: w.target, droneMode: 'attack' };
      }),
      hitShake: 0
    };
    this.droneOn = false;
    this.droneXYPos = { x: 60, y: 100 };
    this.droneRepair = null;
  };

  Battle.prototype.initEnemy = function (opts) {
    var d = this.def, self = this;
    var e = {
      id: d.id, def: d, hullMax: d.hull, hull: d.hull,
      shieldMax: d.shield, shield: d.shield, shieldRegen: d.shieldRegen, shieldDelay: 0,
      parts: {}, order: d.parts.order.slice(),
      weapons: d.weapons.map(function (w, i) {
        var o = {}; for (var kk in w) o[kk] = w[kk];
        o.cdBase = w.cd; o.cd = 0.5 + i * 0.9 + self.rng() * 0.6; o.aim = null;
        return o;
      }),
      phase: 1, aimTimer: 2.4 + this.rng() * 1.2,
      flee: { charging: false, t: 0, done: false, denied: false },
      volley: d.phases ? { cd: d.phases.p2.volley.cd - 3.0, charging: 0, aim: null } : null,
      hitFlash: 0, shake: 0
    };
    for (var i = 0; i < e.order.length; i++) {
      var pid = e.order[i];
      var nm = (d.parts.names && d.parts.names[pid]) || PNAME[pid] || pid;
      var sh = (d.parts.shorts && d.parts.shorts[pid]) || nm;
      e.parts[pid] = { id: pid, name: nm, short: sh, hp: d.parts.hp[pid], max: d.parts.hp[pid], dead: false };
    }
    for (i = 0; i < e.weapons.length; i++) e.weapons[i].aim = this.pickAim();
    this.e = e;
  };

  /* ---------------- 크루/부위 도우미 ---------------- */
  Battle.prototype.crewOn = function (partId, crewId) {
    var c = this.p.crew[crewId];
    return (!c.down && this.p.station[crewId] === partId) ? crewId : null;
  };
  Battle.prototype.crewAt = function (partId) {
    for (var i = 0; i < CREW_IDS.length; i++) {
      var id = CREW_IDS[i], c = this.p.crew[id];
      if (!c.down && this.p.station[id] === partId) return id;
    }
    return null;
  };
  Battle.prototype.isDesperate = function () {
    return this.isBoss || this.p.fuel <= 0;
  };
  Battle.prototype.dodgeFuelCost = function () {
    return this.crewOn('helm', 'eunja') ? 0 : 1;
  };
  Battle.prototype.playerEvade = function () {
    var p = this.p;
    if (p.charge) return 0;
    if (p.parts.helm.hp <= 0) return 0;
    var ev = this.build.baseEvade;
    if (this.crewOn('helm', 'eunja')) ev += 0.20;
    else if (this.crewAt('helm')) ev += 0.03;
    return ev;
  };
  Battle.prototype.shieldRegenRate = function () {
    var p = this.p;
    if (p.parts.shield.hp <= 0) return 0;
    if (p.charge) return 0;
    var r = this.build.shieldRegen;
    if (this.crewAt('shield')) r *= 1.15;
    if (p.focus) r *= this.build.focusRegenMult;
    return r;
  };
  Battle.prototype.weaponChargeMult = function () {
    var p = this.p, m = 1;
    if (p.parts.weapon.hp <= 0) return 0;
    if (p.focus) m *= this.build.focusWeaponSlow;
    if (p.charge) m *= this.build.chargeSpeed;
    if (this.crewOn('weapon', 'bull')) m *= 1.25;
    else if (this.crewAt('weapon')) m *= 1.05;
    return m;
  };
  Battle.prototype.weaponDmg = function (def) {
    return def.dmg * this.build.dmg[def.id] * (this.p.charge ? this.build.chargeDmg : 1);
  };
  Battle.prototype.playerAcc = function (def) {
    if (def.id === 'beam') return 1;
    var a = def.acc + this.build.accBonus;
    if (this.crewOn('weapon', 'bull')) a += 0.12;
    return Math.min(0.99, a);
  };
  Battle.prototype.pickAim = function () {
    var p = this.p, sum = 0, cand = [], i, k, w;
    for (i = 0; i < PART_ORDER.length; i++) {
      k = PART_ORDER[i];
      if (p.parts[k].hp > 0) { w = AIM_W[k]; cand.push([k, w]); sum += w; }
    }
    if (!cand.length) return 'shield';
    var r = this.rng() * sum;
    for (i = 0; i < cand.length; i++) { r -= cand[i][1]; if (r <= 0) return cand[i][0]; }
    return cand[0][0];
  };
  Battle.prototype.firstAliveEnemyPart = function () {
    var e = this.e, prio = ['shield', 'gunL', 'gunF', 'gun', 'msl', 'weapon', 'helm', 'engine'], i;
    for (i = 0; i < prio.length; i++) { if (e.parts[prio[i]] && !e.parts[prio[i]].dead) return prio[i]; }
    for (i = 0; i < e.order.length; i++) { if (!e.parts[e.order[i]].dead) return e.order[i]; }
    return null;
  };
  Battle.prototype.ensureTarget = function (w, silent) {
    var e = this.e, t = e.parts[w.target];
    if (t && !t.dead) return;
    var alt = null, i, pid;
    for (i = 0; i < this.def.weapons.length; i++) {
      pid = this.def.weapons[i].part;
      if (e.parts[pid] && !e.parts[pid].dead) { alt = pid; break; }
    }
    if (!alt) alt = this.firstAliveEnemyPart();
    if (alt && alt !== w.target) {
      w.target = alt;
      if (!silent) this.addLog('대상 자동 변경 → 적 ' + e.parts[alt].name, '');
    }
  };
  Battle.prototype.enemyWeaponName = function (wId) {
    if (wId === 'volley') return '전열 소사';
    for (var i = 0; i < this.def.weapons.length; i++) if (this.def.weapons[i].id === wId) return this.def.weapons[i].name;
    return wId;
  };
  Battle.prototype.enemyEvade = function () {
    return this.e.parts.helm.dead ? 0 : this.def.evade;
  };

  /* ---------------- 기록/연출 ---------------- */
  Battle.prototype.addLog = function (text, who) {
    this.log.push({ t: +this.t.toFixed(1), text: text, who: who || '' });
    if (this.log.length > 24) this.log.shift();
    this.logVersion++;
  };
  Battle.prototype.say = function (who, text) {
    if (!text) return;
    this.lastSay = who + ': ' + text;
    this.addLog(text, who);
  };
  Battle.prototype.emit = function (name) { this.pendingEvents.push(name); };
  Battle.prototype.floatAt = function (x, y, text, color) {
    this.floats.push({ x: x, y: y, text: text, color: color || 'amber', life: 0.7, max: 0.7 });
    if (this.floats.length > 24) this.floats.shift();
  };
  Battle.prototype.spark = function (x, y, color, n) {
    n = n || 5;
    for (var i = 0; i < n; i++) {
      var a = this.rng() * Math.PI * 2, v = 24 + this.rng() * 70;
      this.particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + this.rng() * 0.2, max: 0.45, size: 1.5 + this.rng() * 2, color: color });
    }
    if (this.particles.length > 90) this.particles.splice(0, this.particles.length - 90);
  };
  Battle.prototype.autoPause = function (reason) {
    if (this.result) return;
    this.paused = true;
    this.autoPaused = reason;
    this.emit('autopause');
  };

  /* ---------------- 정지/재생 ---------------- */
  Battle.prototype.togglePause = function () {
    if (this.result) return;
    this.paused = !this.paused;
    if (!this.paused) { this.started = true; this.autoPaused = null; this.pauseCount++; this.emit('resume'); }
    else { this.emit('pause'); }
  };
  Battle.prototype.resume = function () { if (this.paused && !this.result) this.togglePause(); };
  Battle.prototype.pause = function () { if (!this.paused && !this.result) this.togglePause(); };

  /* ---------------- 명령 (정지 중에만 UI가 호출) ---------------- */
  Battle.prototype.cmdAssignCrew = function (crewId, partId) {
    var c = this.p.crew[crewId];
    if (!c || !this.p.parts[partId]) return { ok: false, msg: '없는 대상' };
    if (c.down) return { ok: false, msg: BR.CREW[crewId].name + ' 부상 — 이번 교전에선 움직이지 못한다' };
    if (this.p.station[crewId] === partId) return { ok: true, msg: BR.CREW[crewId].name + ' → ' + PNAME[partId] + ' (그대로)' };
    this.p.station[crewId] = partId;
    this.emit('ui');
    return { ok: true, msg: BR.CREW[crewId].name + ' → ' + PNAME[partId] };
  };
  Battle.prototype.cmdSetTarget = function (weaponId, partId) {
    var w = null, i;
    for (i = 0; i < this.p.weapons.length; i++) if (this.p.weapons[i].id === weaponId) w = this.p.weapons[i];
    var pl = this.e.parts[partId];
    if (!w || !pl) return { ok: false, msg: '없는 대상' };
    if (pl.dead) return { ok: false, msg: '적 ' + pl.name + ' 부위는 이미 격파됐다' };
    w.target = partId;
    this.emit('ui');
    return { ok: true, msg: BR.WEAPON_BY_ID[weaponId].name + ' → 적 ' + pl.name };
  };
  Battle.prototype.cmdToggleDroneMode = function () {
    if (this.p.parts.weapon.hp <= 0) return { ok: false, msg: '무기 부위가 부서져 드론이 멈췄다' };
    var w = null, i;
    for (i = 0; i < this.p.weapons.length; i++) if (this.p.weapons[i].id === 'drone') w = this.p.weapons[i];
    w.droneMode = w.droneMode === 'attack' ? 'repair' : 'attack';
    this.emit('ui');
    return { ok: true, msg: w.droneMode === 'repair' ? '드론 → 수리 모드' : '드론 → 공격 모드' };
  };
  Battle.prototype.cmdToggleFocus = function () {
    var p = this.p;
    if (p.charge) return { ok: false, msg: '돌격 중에는 방어막을 못 모은다' };
    if (p.parts.shield.hp <= 0) return { ok: false, msg: '방어 부위가 부서져 방어막이 없다' };
    p.focus = !p.focus;
    this.say('한수', BR.pickLine(p.focus ? 'focus' : 'unfocus', this.rng));
    this.emit('ui');
    return { ok: true, msg: p.focus ? '방어막 집중 ON — 재생 ×2 · 무기 충전 −30%' : '방어막 집중 OFF' };
  };
  Battle.prototype.cmdQueueDodge = function () {
    var p = this.p;
    if (p.charge) return { ok: false, msg: '돌격 중에는 회피하지 않는다' };
    if (p.parts.engine.hp <= 0) return { ok: false, msg: '추진 부위가 부서져 회피 기동 불가' };
    if (p.dodge.cd > 0) return { ok: false, msg: '회피 기동 재사용까지 ' + p.dodge.cd.toFixed(1) + '초' };
    var cost = this.dodgeFuelCost();
    if (p.fuel < cost) return { ok: false, msg: '연료가 없다' };
    if (p.dodge.queued) { p.dodge.queued = false; return { ok: true, msg: '회피 취소' }; }
    p.dodge.queued = true;
    this.say('한수', BR.pickLine('dodge', this.rng));
    this.emit('ui');
    return { ok: true, msg: '회피 준비 — 재생하면 발동 (연료 ' + cost + ')' };
  };
  Battle.prototype.cmdStartRetreat = function () {
    var p = this.p;
    if (this.isBoss) return { ok: false, msg: '보스는 놓아주지 않는다 — 도주 불가' };
    if (p.retreat.charging) return { ok: false, msg: '이미 이탈 중' };
    if (p.parts.engine.hp <= 0) return { ok: false, msg: '추진 부위가 부서져 도주 불가' };
    var cost = this.build.retreatFuel;
    if (p.fuel < cost) return { ok: false, msg: '연료 ' + cost + ' 필요 (남은 연료 ' + p.fuel + ')' };
    p.fuel -= cost;
    p.retreat.charging = true; p.retreat.t = this.build.retreatTime;
    p.dodge.queued = false;
    this.say('한수', BR.pickLine('retreatStart', this.rng));
    this.addLog('이탈 기동 — ' + this.build.retreatTime.toFixed(1) + '초 버틴다 (연료 ' + cost + ')', '');
    this.emit('alarm');
    return { ok: true, msg: '이탈 기동 시작 — 재생하면 ' + this.build.retreatTime.toFixed(1) + '초 뒤 도주' };
  };
  Battle.prototype.cmdToggleCharge = function () {
    var p = this.p;
    if (!this.isDesperate()) return { ok: false, msg: '아직 물러설 데가 있다 — 돌격은 연료 0 또는 보스전에서 열린다' };
    if (p.retreat.charging) return { ok: false, msg: '이탈 중에는 돌격할 수 없다' };
    p.charge = !p.charge;
    if (p.charge) { p.focus = false; p.dodge.queued = false; }
    this.say('한수', BR.pickLine(p.charge ? 'chargeOn' : 'chargeOff', this.rng));
    this.emit('ui');
    return { ok: true, msg: p.charge ? '무모한 돌격 ON — 연사 +40% · 피해 +25% · 회피 0 · 방어막 정지' : '돌격 해제' };
  };

  /* ---------------- 시뮬레이션 한 스텝 ---------------- */
  Battle.prototype.step = function (dt) {
    if (this.paused) return;
    if (this.result) { this.stepCosmetic(dt); return; }
    dt = Math.min(dt, 0.05);
    this.t += dt;
    this.updatePlayer(dt);
    if (this.result) return;
    this.updateEnemy(dt);
    if (this.result) return;
    this.updateProjectiles(dt);
    this.updateBeams(dt);
    this.updateDrones(dt);
    this.decayFx(dt);
    this.checkEnd();
  };
  Battle.prototype.stepCosmetic = function (dt) {
    dt = Math.min(dt, 0.05);
    this.fxT += dt;
    this.decayFx(dt);
  };
  Battle.prototype.decayFx = function (dt) {
    var i, f;
    for (i = this.floats.length - 1; i >= 0; i--) { f = this.floats[i]; f.life -= dt; f.y -= 18 * dt; if (f.life <= 0) this.floats.splice(i, 1); }
    for (i = this.particles.length - 1; i >= 0; i--) { f = this.particles[i]; f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 40 * dt; if (f.life <= 0) this.particles.splice(i, 1); }
    if (this.p.hitShake > 0) this.p.hitShake = Math.max(0, this.p.hitShake - dt);
    if (this.e.hitFlash > 0) this.e.hitFlash = Math.max(0, this.e.hitFlash - dt);
    if (this.e.shake > 0) this.e.shake = Math.max(0, this.e.shake - dt);
  };

  Battle.prototype.updatePlayer = function (dt) {
    var p = this.p, b = this.build, i, w, def;
    if (p.shieldDelay > 0) p.shieldDelay = Math.max(0, p.shieldDelay - dt);
    if (p.shieldDelay <= 0 && p.shield < p.shieldMax) p.shield = Math.min(p.shieldMax, p.shield + this.shieldRegenRate() * dt);

    if (p.dodge.cd > 0) p.dodge.cd = Math.max(0, p.dodge.cd - dt);
    if (p.dodge.active > 0) p.dodge.active = Math.max(0, p.dodge.active - dt);
    if (p.dodge.queued) {
      p.dodge.queued = false;
      var cost = this.dodgeFuelCost();
      if (p.dodge.cd <= 0 && p.parts.engine.hp > 0 && !p.charge && p.fuel >= cost) {
        p.fuel -= cost;
        p.dodge.active = b.dodgeTime;
        p.dodge.cd = b.dodgeCd;
        this.stats.dodges++;
        this.emit('dodge');
        this.say('eunja', cost === 0 ? BR.CREW.eunja.quotes.dodgeFree : BR.CREW.eunja.quotes.dodge);
      }
    }

    /* 묵 — 기관장: 있는 부위 수리, 추진에 있으면 선체도 */
    var muk = p.crew.muk;
    if (!muk.down) {
      var st = p.station.muk, part = p.parts[st];
      if (part) {
        if (part.hp > 0 && part.hp < part.max) {
          part.hp = Math.min(part.max, part.hp + 2.0 * dt);
        } else if (part.hp <= 0) {
          part.hp = Math.min(part.max, part.hp + 1.2 * dt);
          if (part.hp > 0) {
            this.say('muk', '…붙였다.');
            this.addLog('묵이 ' + PNAME[st] + ' 부위를 다시 붙였다', '');
            this.emit('repair');
          }
        }
      }
      if (st === 'engine' && p.hull < p.hullMax) p.hull = Math.min(p.hullMax, p.hull + 0.7 * dt);
    }

    /* 이탈 기동 */
    if (p.retreat.charging) {
      if (p.parts.engine.hp <= 0) {
        p.retreat.charging = false;
        this.addLog('이탈 실패 — 추진을 잃었다', '');
        this.emit('alarm');
      } else {
        p.retreat.t -= dt;
        if (p.retreat.t <= 0) { this.finish('retreat'); return; }
      }
    }

    /* 무기 3종 (드론 제외) */
    var cmul = this.weaponChargeMult();
    if (cmul > 0) {
      for (i = 0; i < p.weapons.length; i++) {
        w = p.weapons[i];
        if (w.id === 'drone') continue;
        def = BR.WEAPON_BY_ID[w.id];
        this.ensureTarget(w);
        if (w.cd > 0) w.cd -= dt * cmul;
        if (w.cd <= 0) { w.cd = def.cd; this.firePlayerWeapon(w, def); }
      }
    }
  };

  Battle.prototype.firePlayerWeapon = function (w, def) {
    var e = this.e, tl = e.parts[w.target];
    if (!tl) return;
    var shift = this.p.charge ? BR.GEO.chargeShift : 0;
    var from = { x: 120 + shift, y: 133 };
    var to = BR.enemyPartPoint(e, w.target);
    var dmg = this.weaponDmg(def);
    var jx = (this.rng() - 0.5) * 10, jy = (this.rng() - 0.5) * 8;
    if (def.kind === 'beam') {
      this.beams.push({ target: w.target, t: 0.9, dps: dmg / 0.9, tickAcc: 0.15 });
      this.stats.playerShots++;
      this.floatAt(to.x + 2, to.y - 14, '−' + Math.round(dmg), 'amber');
      this.emit('beam');
    } else {
      this.projectiles.push({
        side: 'p', w: w.id, kind: def.kind, x: from.x, y: from.y,
        to: { x: to.x + jx, y: to.y + jy }, speed: def.speed, dmg: dmg,
        acc: this.playerAcc(def), target: w.target
      });
      this.stats.playerShots++;
      this.emit('fire_' + w.id);
    }
  };

  Battle.prototype.droneXY = function () {
    var p = this.p, dw = null, t = this.t, i, pt;
    for (i = 0; i < p.weapons.length; i++) if (p.weapons[i].id === 'drone') dw = p.weapons[i];
    if (dw.droneMode === 'attack') {
      var tid = dw.target && this.e.parts[dw.target] && !this.e.parts[dw.target].dead ? dw.target : this.firstAliveEnemyPart();
      pt = BR.enemyPartPoint(this.e, tid || this.e.order[0]);
      return { x: pt.x + 20 + Math.sin(t * 2.4) * 5, y: pt.y - 22 + Math.cos(t * 1.9) * 5 };
    }
    var cx = BR.GEO.px + (p.charge ? BR.GEO.chargeShift : 0);
    return { x: cx - 4 + Math.cos(t * 2.2) * 12, y: BR.GEO.py - 30 + Math.sin(t * 2.2) * 5 };
  };

  Battle.prototype.updateDrones = function (dt) {
    var p = this.p, i, dw = null;
    for (i = 0; i < p.weapons.length; i++) if (p.weapons[i].id === 'drone') dw = p.weapons[i];
    if (p.parts.weapon.hp <= 0) { this.droneOn = false; return; }
    this.droneOn = true;
    var def = BR.WEAPON_BY_ID.drone;
    this.droneXYPos = this.droneXY();
    if (dw.droneMode === 'attack') {
      this.ensureTarget(dw);
      var rate = this.crewOn('weapon', 'bull') ? 1.2 : (this.crewAt('weapon') ? 1.05 : 1);
      var cm = rate * (p.focus ? this.build.focusWeaponSlow : 1) * (p.charge ? this.build.chargeSpeed : 1);
      dw.cd -= dt * cm;
      if (dw.cd <= 0) {
        dw.cd = def.cd;
        var to = BR.enemyPartPoint(this.e, dw.target);
        var jx = (this.rng() - 0.5) * 8, jy = (this.rng() - 0.5) * 8;
        this.projectiles.push({
          side: 'p', w: 'drone', kind: 'bolt', x: this.droneXYPos.x, y: this.droneXYPos.y,
          to: { x: to.x + jx, y: to.y + jy }, speed: def.speed,
          dmg: def.dmg * this.build.dmg.drone * (p.charge ? this.build.chargeDmg : 1),
          acc: this.playerAcc(def), target: dw.target
        });
        this.stats.playerShots++;
        this.emit('fire_drone');
      }
    } else {
      var best = null, bestScore = 0, k, pl, sc;
      for (i = 0; i < PART_ORDER.length; i++) {
        k = PART_ORDER[i]; pl = p.parts[k];
        if (pl.hp >= pl.max) continue;
        sc = (pl.max - pl.hp) + (pl.hp <= 0 ? 1000 : 0);
        if (sc > bestScore) { bestScore = sc; best = k; }
      }
      this.droneRepair = best;
      if (best) {
        pl = p.parts[best];
        var wasDead = pl.hp <= 0;
        pl.hp = Math.min(pl.max, pl.hp + 2.6 * this.build.dmg.drone * dt);
        if (wasDead && pl.hp > 0) { this.addLog('드론이 ' + PNAME[best] + ' 부위를 임시 복구', ''); this.emit('repair'); }
      }
    }
  };

  Battle.prototype.updateEnemy = function (dt) {
    var e = this.e, p = this.p, d = this.def, i, w, pw;
    if (e.shieldDelay > 0) e.shieldDelay = Math.max(0, e.shieldDelay - dt);
    if (!e.parts.shield.dead && e.shieldDelay <= 0) e.shield = Math.min(e.shieldMax, e.shield + e.shieldRegen * dt);

    /* 보스 페이즈 */
    if (d.phases) {
      var ratio = e.hull / e.hullMax, ph = 1;
      if (ratio <= d.phases.p3.at) ph = 3; else if (ratio <= d.phases.p2.at) ph = 2;
      if (ph > e.phase) { e.phase = ph; this.onPhase(ph); }
    }

    /* 도주 */
    if (d.flee && !e.flee.done) {
      var wantFlee = e.hull > 0 && e.hull / e.hullMax <= d.flee.at;
      if (!e.flee.charging && wantFlee) {
        if (e.parts.engine.dead) {
          if (!e.flee.denied) { e.flee.denied = true; this.say('한수', BR.pickLine('enemyFleeBlocked', this.rng)); this.emit('denied'); }
        } else {
          e.flee.charging = true; e.flee.t = d.flee.time;
          this.say('한수', BR.pickLine('enemyFlee', this.rng));
          this.addLog('적이 도주를 시작했다 — 추진을 노려라', '');
          this.autoPause('flee'); this.emit('alarm');
        }
      } else if (e.flee.charging) {
        if (e.parts.engine.dead) {
          e.flee.charging = false;
          this.say('한수', BR.pickLine('enemyFleeBlocked', this.rng));
          this.emit('denied');
        } else {
          e.flee.t -= dt;
          if (e.flee.t <= 0) { e.flee.done = true; this.finish('fled'); return; }
        }
      }
    }

    /* 조준 갱신 */
    e.aimTimer -= dt;
    if (e.aimTimer <= 0) {
      e.aimTimer = 4.2 + this.rng() * 2.2;
      var changed = false;
      for (i = 0; i < e.weapons.length; i++) {
        w = e.weapons[i];
        if (e.parts[w.part] && !e.parts[w.part].dead) {
          var a = this.pickAim();
          if (a !== w.aim) changed = true;
          w.aim = a;
        }
      }
      if (p.charge || p.chargeUnlocked) { /* noop */ }
      if (changed) this.logAims();
    }

    /* 전열 소사 (보스 2페이즈부터) */
    if (d.phases && e.volley && e.phase >= 2) {
      var v = e.volley;
      if (v.charging > 0) {
        v.charging -= dt;
        if (v.charging <= 0) { v.charging = 0; this.fireVolley(); }
      } else {
        v.cd -= dt;
        if (v.cd <= 0) {
          v.charging = d.phases.p2.volley.telegraph;
          v.aim = this.pickAim();
          v.cd = e.phase >= 3 ? d.phases.p3.volleyCd : d.phases.p2.volley.cd;
          this.say('한수', BR.pickLine('volley', this.rng));
          this.addLog('⚠ 적 전열 소사 준비 — ' + v.charging.toFixed(1) + '초', '');
          this.autoPause('volley'); this.emit('alarm');
        }
      }
    }

    /* 손상된 부위 자체 복구 + 격파된 부위 긴급 복구 (7.5초 뒤 30%로 되살아난다) */
    for (i = 0; i < e.order.length; i++) {
      var pp = e.parts[e.order[i]];
      if (!pp.dead) {
        if (pp.hp < pp.max && this.t - (pp.hitT == null ? -99 : pp.hitT) > 4.5) pp.hp = Math.min(pp.max, pp.hp + 1.2 * dt);
      } else if (e.hull > 0) {
        pp.reviveT -= dt;
        if (pp.reviveT <= 0) {
          pp.dead = false; pp.hp = Math.round(pp.max * 0.3); pp.hitT = this.t;
          this.stats.revives = (this.stats.revives || 0) + 1;
          this.addLog('적이 ' + pp.name + ' 부위를 복구했다', '');
          this.emit('repair');
          for (var wi = 0; wi < e.weapons.length; wi++) {
            if (e.weapons[wi].part === pp.id) { e.weapons[wi].cd = Math.max(e.weapons[wi].cd, 0.8); if (!e.weapons[wi].aim) e.weapons[wi].aim = this.pickAim(); }
          }
        }
      }
    }

    /* 무기 */
    var cdSpeed = (d.phases && e.phase >= 3) ? d.phases.p3.cdSpeed : 1;
    var accMult = (e.parts.helm.dead ? 0.62 : 1) * (p.charge ? 1 + this.build.chargeEnemyAcc : 1);
    for (i = 0; i < e.weapons.length; i++) {
      w = e.weapons[i]; pw = e.parts[w.part];
      if (!pw || pw.dead) continue;
      w.cd -= dt * cdSpeed;
      if (w.cd <= 0) {
        w.cd = w.cdBase;
        if (!w.aim || p.parts[w.aim].hp <= 0) w.aim = this.pickAim();
        this.fireEnemyWeapon(w, accMult);
      }
    }
  };

  Battle.prototype.logAims = function () {
    var e = this.e, names = {}, list = [], i;
    for (i = 0; i < e.weapons.length; i++) {
      var w = e.weapons[i];
      if (!e.parts[w.part].dead && w.aim) names[w.aim] = 1;
    }
    for (var k in names) list.push(PNAME[k]);
    if (list.length) this.addLog('적 조준 → 우리 ' + list.join('·'), '');
  };

  Battle.prototype.onPhase = function (ph) {
    var d = this.def, e = this.e;
    if (ph === 2) {
      if (e.volley) e.volley.cd = 1.8;
      this.addLog('보스 2페이즈 — 전열 소사가 날아온다', '한수');
      this.say('한수', BR.pickLine('phase', this.rng));
    } else if (ph === 3) {
      if (e.volley) e.volley.cd = Math.min(e.volley.cd, 2.4);
      this.addLog('보스 3페이즈 — 장갑 붕괴: 모든 피해 ×1.4', '한수');
      this.say('한수', BR.pickLine('phase', this.rng));
    }
    this.autoPause('phase');
    this.emit('alarm');
  };

  Battle.prototype.fireVolley = function () {
    var e = this.e, d = this.def, v = e.volley, cfg = d.phases.p2.volley;
    var aim = (v.aim && this.p.parts[v.aim].hp > 0) ? v.aim : this.pickAim();
    v.aim = aim;
    var to = BR.playerPartPoint(aim, this.p.charge ? BR.GEO.chargeShift : 0);
    this.projectiles.push({ side: 'e', w: 'volley', kind: 'heavy', x: BR.GEO.ex - 34, y: 136, to: { x: to.x, y: to.y }, speed: cfg.speed, dmg: cfg.dmg, acc: 1.0, target: aim });
    this.stats.enemyShots++; this.stats.volleys++;
    if (this.stats.weaponBrokenT != null) this.stats.enemyShotsAfterBreak++;
    this.addLog('전열 소사 발사!', '');
    this.emit('heavy');
  };

  Battle.prototype.fireEnemyWeapon = function (w, accMult) {
    var e = this.e, p = this.p, from0 = BR.enemyPartPoint(e, w.part);
    var aim = w.aim;
    var to = BR.playerPartPoint(aim, p.charge ? BR.GEO.chargeShift : 0);
    var jx = (this.rng() - 0.5) * 10, jy = (this.rng() - 0.5) * 10;
    this.projectiles.push({
      side: 'e', w: w.id, kind: w.kind, x: from0.x - 8, y: from0.y + (w.kind === 'drone' ? (this.rng() - 0.5) * 18 : 0),
      to: { x: to.x + jx, y: to.y + jy }, speed: w.speed, dmg: w.dmg,
      acc: Math.min(0.99, w.acc * accMult), target: aim
    });
    this.stats.enemyShots++;
    if (this.stats.weaponBrokenT != null) this.stats.enemyShotsAfterBreak++;
    this.emit(w.kind === 'missile' ? 'efire_msl' : 'efire_gun');
  };

  Battle.prototype.updateProjectiles = function (dt) {
    var arr = this.projectiles, i, pr, dx, dy, dist, stepv;
    for (i = arr.length - 1; i >= 0; i--) {
      pr = arr[i];
      dx = pr.to.x - pr.x; dy = pr.to.y - pr.y;
      dist = Math.sqrt(dx * dx + dy * dy);
      stepv = pr.speed * dt;
      if (dist <= stepv + 0.5) { arr.splice(i, 1); this.resolveHit(pr); }
      else { pr.x += dx / dist * stepv; pr.y += dy / dist * stepv; pr.ang = Math.atan2(dy, dx); }
    }
  };

  Battle.prototype.resolveHit = function (pr) {
    var e = this.e, p = this.p;
    if (pr.side === 'p') {
      var pl = e.parts[pr.target];
      if (pl && pl.dead) {
        var alt = this.firstAliveEnemyPart();
        if (alt) pr.target = alt;
      }
      var evade = this.enemyEvade();
      if (this.rng() > pr.acc - evade) {
        this.floatAt(pr.to.x, pr.to.y - 8, '빗나감', 'red-dim');
        this.emit('miss');
        return;
      }
      this.stats.playerHits++;
      this.damageEnemy(pr.dmg, pr.target, pr.kind, pr.w, pr.to);
    } else {
      if (p.dodge.active > 0 && this.rng() < this.build.dodgeMiss) {
        this.floatAt(pr.to.x, pr.to.y - 12, '회피', 'amber');
        this.emit('miss');
        return;
      }
      var evade2 = this.playerEvade();
      if (pr.acc < 0.999 && this.rng() > pr.acc - evade2) {
        this.floatAt(pr.to.x, pr.to.y - 12, '빗나감', 'red-dim');
        this.emit('miss');
        return;
      }
      this.damagePlayer(pr.dmg, pr.target, pr.kind, pr.w);
    }
  };

  Battle.prototype.damageEnemy = function (dmg, partId, kind, wId, at) {
    var e = this.e, d = this.def;
    var p3 = (d.phases && e.phase >= 3) ? d.phases.p3.dmgMult : 1;
    var rem = dmg;
    if (kind !== 'beam' && !e.parts.shield.dead && e.shield > 0) {
      var ab = Math.min(e.shield, rem);
      e.shield -= ab; rem -= ab; e.shieldDelay = 2.2;
      this.stats.enemyAbsorb += ab;
      if (rem <= 0.001) {
        e.hitFlash = 0.1;
        this.emit('hit_shield_e');
        if (at && kind === 'missile') this.floatAt(at.x, at.y - 10, '방어막', 'red-dim');
        return;
      }
    }
    var pl = e.parts[partId], hullDmg;
    if (pl && !pl.dead) {
      var partMul = (kind === 'missile' ? 1.15 : 1) * p3;
      var hullMul = (kind === 'missile' ? 0.36 : 0.46) * p3;
      pl.hitT = this.t;
      pl.hp -= rem * partMul;
      hullDmg = rem * hullMul;
      e.hull -= hullDmg;
      this.stats.hullDealtBy[wId] = (this.stats.hullDealtBy[wId] || 0) + hullDmg;
      e.hitFlash = 0.12;
      if (at) { this.spark(at.x, at.y, kind === 'missile' ? 'red' : 'amber', kind === 'missile' ? 7 : 3); }
      if (kind === 'missile' && at) this.floatAt(at.x, at.y - 14, '−' + Math.round(rem), 'amber');
      this.emit('hit_e');
      if (pl.hp <= 0) {
        pl.hp = 0; pl.dead = true; pl.reviveT = 7.5;
        var bonus = 8 * p3;
        e.hull -= bonus;
        this.stats.hullDealtBy[wId] += bonus;
        this.onEnemyPartBroken(partId);
      }
    } else {
      hullDmg = rem * 0.72 * p3;
      e.hull -= hullDmg;
      this.stats.hullDealtBy[wId] = (this.stats.hullDealtBy[wId] || 0) + hullDmg;
      if (at) this.spark(at.x, at.y, 'amber', 3);
      this.emit('hit_e');
    }
  };

  Battle.prototype.onEnemyPartBroken = function (partId) {
    var e = this.e, pl = e.parts[partId], i, isW = false;
    this.stats.breaks.push({ part: partId, name: pl.name, t: +this.t.toFixed(1) });
    for (i = 0; i < this.def.weapons.length; i++) if (this.def.weapons[i].part === partId) isW = true;
    if (isW && this.stats.weaponBrokenT == null) {
      this.stats.weaponBrokenT = this.t;
      this.stats.enemyShotsAtBreak = this.stats.enemyShots - (this.stats._inflightEnemy || 0);
      this.stats.enemyShotsAfterBreak = 0;
    }
    if (partId === 'shield') { e.shield = 0; }
    if (partId === 'engine') { e.flee.denied = false; e.flee.charging = false; }
    this.addLog('적 ' + pl.name + ' 격파!', '');
    if (!this.p.crew.bull.down) this.say('bull', BR.CREW.bull.quotes.fire);
    this.emit('break_e');
    var pt = BR.enemyPartPoint(e, partId);
    this.spark(pt.x, pt.y, 'red', 12);
    e.shake = 0.25;
  };

  Battle.prototype.damagePlayer = function (dmg, partId, kind, wId) {
    var p = this.p, i;
    var wname = this.enemyWeaponName(wId);
    this.stats.incomingBy[wname] = (this.stats.incomingBy[wname] || 0) + dmg;
    var rem = dmg;
    if (p.shield > 0) {
      var ab = Math.min(p.shield, rem);
      p.shield -= ab; rem -= ab;
      this.stats.playerAbsorb += ab;
      p.shieldDelay = this.build.shieldDelay;
      if (rem <= 0.001) {
        p.hitShake = 0.12;
        this.emit('hit_shield_p');
        if (kind === 'missile' || kind === 'heavy') {
          var pt0 = BR.playerPartPoint(partId, p.charge ? BR.GEO.chargeShift : 0);
          this.floatAt(pt0.x + 4, pt0.y - 14, '방어', 'amber-dim');
        }
        return;
      }
    }
    var pl = p.parts[partId];
    var pt = BR.playerPartPoint(partId, p.charge ? BR.GEO.chargeShift : 0);
    if (pl && pl.hp > 0) {
      var mul = kind === 'heavy' ? 1.25 : 1;
      pl.hp -= rem * mul;
      p.hull -= rem * 0.5; this.stats.hullLost += rem * 0.5;
      for (i = 0; i < CREW_IDS.length; i++) {
        var cid = CREW_IDS[i], c = p.crew[cid];
        if (!c.down && p.station[cid] === partId) {
          c.hp -= rem * 0.55;
          if (c.hp <= 0) {
            c.hp = 0; c.down = true;
            this.addLog(BR.CREW[cid].name + ' 부상 — 이번 교전 이탈', '');
            this.say(cid, BR.CREW[cid].quotes.down);
            this.autoPause('crew'); this.emit('crewdown');
          }
        }
      }
      if (pl.hp <= 0) { pl.hp = 0; this.onPlayerPartBroken(partId); }
    } else {
      p.hull -= rem * 0.75; this.stats.hullLost += rem * 0.75;
    }
    p.hitShake = 0.2;
    this.spark(pt.x, pt.y, 'red', kind === 'heavy' ? 10 : 4);
    if (kind === 'missile' || kind === 'heavy') this.floatAt(pt.x + 4, pt.y - 14, '−' + Math.round(rem), 'red');
    this.emit('hit_p');
  };

  Battle.prototype.onPlayerPartBroken = function (partId) {
    var p = this.p;
    if (partId === 'shield') p.shield = 0;
    if (partId === 'engine') { p.dodge.active = 0; p.dodge.queued = false; }
    this.stats.playerBreaks.push({ part: partId, t: +this.t.toFixed(1) });
    this.addLog('우리 ' + PNAME[partId] + ' 부위 격파!', '');
    this.say('한수', BR.pickLine('partBroken', this.rng));
    this.autoPause('part'); this.emit('break_p');
    var pt = BR.playerPartPoint(partId, p.charge ? BR.GEO.chargeShift : 0);
    this.spark(pt.x, pt.y, 'amber', 12);
    p.hitShake = 0.3;
  };

  Battle.prototype.updateBeams = function (dt) {
    for (var i = this.beams.length - 1; i >= 0; i--) {
      var b = this.beams[i];
      b.t -= dt; b.tickAcc += dt;
      while (b.tickAcc >= 0.15) {
        b.tickAcc -= 0.15;
        this.damageEnemy(b.dps * 0.15, b.target, 'beam', 'beam', null);
        this.emit('beam_tick');
      }
      if (b.t <= 0) this.beams.splice(i, 1);
    }
  };

  Battle.prototype.checkEnd = function () {
    if (this.result) return;
    if (this.e.hull <= 0) { this.e.hull = 0; this.finish('win'); return; }
    if (this.p.hull <= 0) { this.p.hull = 0; this.finish('lose'); return; }
  };

  Battle.prototype.finish = function (outcome) {
    if (this.result) return;
    this.paused = true;
    var st = this.stats, p = this.p, i, id;
    var res = {
      outcome: outcome, enemyId: this.enemyId, enemyName: this.def.name,
      t: +this.t.toFixed(1),
      hull: Math.max(0, Math.round(p.hull)), hullMax: p.hullMax,
      hullLost: Math.round(st.hullLost), fuel: p.fuel,
      crewHp: {}, crewDown: [],
      breaks: st.breaks.slice(), playerBreaks: st.playerBreaks.slice(),
      cause: this.buildCause(outcome),
      stats: {
        enemyShots: st.enemyShots, enemyShotsAtBreak: st.enemyShotsAtBreak, enemyShotsAfterBreak: st.enemyShotsAfterBreak,
        playerShots: st.playerShots, playerHits: st.playerHits, dodges: st.dodges, volleys: st.volleys,
        enemyAbsorb: Math.round(st.enemyAbsorb), playerAbsorb: Math.round(st.playerAbsorb),
        hullDealtBy: st.hullDealtBy, incomingBy: st.incomingBy
      }
    };
    for (i = 0; i < CREW_IDS.length; i++) {
      id = CREW_IDS[i];
      res.crewHp[id] = Math.max(0, Math.round(p.crew[id].hp));
      if (p.crew[id].down) res.crewDown.push(id);
    }
    if (outcome === 'win') this.say('한수', BR.pickLine(this.isBoss ? 'winBoss' : 'win', this.rng));
    else if (outcome === 'lose') this.say('한수', BR.pickLine('lose', this.rng));
    else if (outcome === 'fled') this.say('한수', BR.pickLine('fled', this.rng));
    else if (outcome === 'retreat') this.say('한수', BR.pickLine('retreatDone', this.rng));
    res.lines = [this.lastSay];
    this.run.hull = res.hull; this.run.fuel = p.fuel; this.run.crewHp = res.crewHp;
    this.result = res;
    this.emit(outcome === 'lose' ? 'boom_p' : 'boom_e');
    if (this.onFinish) this.onFinish(res);
  };

  Battle.prototype.buildCause = function (outcome) {
    var st = this.stats, p = this.p;
    function top(obj) {
      var k = '-', v = 0, sum = 0, a;
      for (a in obj) { sum += obj[a]; if (obj[a] > v) { v = obj[a]; k = a; } }
      return { k: k, share: sum ? Math.round(v / sum * 100) : 0 };
    }
    if (outcome === 'lose') {
      var t1 = top(st.incomingBy), bits = [];
      bits.push(p.parts.shield.hp <= 0 ? '방어 부위가 부서져 방어막이 꺼진 뒤, ' : '방어막이 뚫린 뒤, ');
      bits.push(t1.k + '가 들어온 피해의 ' + t1.share + '%');
      if (p.parts.weapon.hp <= 0) bits.push(' · 무기 부위도 잃었다');
      bits.push(' · 선체 손실 ' + Math.round(st.hullLost));
      return bits.join('') + '.';
    }
    if (outcome === 'fled') return '적이 도망쳤다 — 추진을 부수지 못해 현상금은 절반만 받는다.';
    if (outcome === 'retreat') return '연료를 써서 교전을 피했다 — 현상금 없음, 손실은 지금 선체에서 멈췄다.';
    var topW = top(st.hullDealtBy), b2 = [];
    if (st.breaks.length) b2.push(st.breaks[0].t.toFixed(1) + '초에 적 ' + st.breaks[0].name + ' 격파');
    if (st.weaponBrokenT != null) b2.push('적 사격 ' + st.enemyShotsAtBreak + '발 → ' + st.enemyShotsAfterBreak + '발');
    if (topW.k !== '-') b2.push(BR.WNAME[topW.k] + '가 선체 피해의 ' + topW.share + '%');
    if (st.volleys) b2.push('전열 소사 ' + st.volleys + '회 받음');
    if (!b2.length) b2.push('적 선체를 부쉈다');
    return b2.join(' · ') + '.';
  };

  /* ---------------- 승리 후 정비 (전투 밖) ---------------- */
  BR.applyWinRecovery = function (run, build) {
    var before = { hull: run.hull, fuel: run.fuel, crewHp: {} }, id, max;
    for (var i = 0; i < CREW_IDS.length; i++) before.crewHp[CREW_IDS[i]] = Math.round(run.crewHp[CREW_IDS[i]] || 0);
    run.hull = Math.min(build.hullMax, run.hull + 12 + build.winRepair);
    run.fuel = Math.min(build.fuelMax, run.fuel + 2);
    for (i = 0; i < CREW_IDS.length; i++) {
      id = CREW_IDS[i]; max = BR.CREW[id].hp;
      var hp = run.crewHp[id] || 0;
      run.crewHp[id] = Math.min(max, Math.max(hp, Math.round(max * 0.6)) + 6);
    }
    return { before: before, after: { hull: run.hull, fuel: run.fuel, crewHp: Object.assign({}, run.crewHp) } };
  };

  BR.Battle = Battle;
})();
