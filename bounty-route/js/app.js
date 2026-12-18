/* 현상금 항로 — 화면·입력·저장 (UI) */
(function () {
  'use strict';
  var BR = window.BR;
  window.__BR = BR;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function setText(el, s) { if (el && el.textContent !== s) el.textContent = s; }
  function setW(el, frac) { if (el) el.style.width = Math.max(0, Math.min(100, frac * 100)).toFixed(1) + '%'; }
  function fmtTime(sec) { sec = Math.max(0, Math.round(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m > 0 ? (m + '분 ' + s + '초') : (s + '초'); }

  /* ================= 저장 ================= */
  var SAVE_KEY = 'bounty_route_save_v1';
  function defaultSave() { return { scrap: 0, levels: {}, best: { bounty: 0, clears: 0, runs: 0, bestLeg: 0 }, sound: true, seen: {} }; }
  function loadSave() {
    var d = defaultSave(), k;
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return d;
      var s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        d.scrap = Math.max(0, s.scrap | 0);
        if (s.levels && typeof s.levels === 'object') for (k in s.levels) if (BR.UPGRADE_BY_ID[k]) d.levels[k] = Math.max(0, Math.min(BR.UPGRADE_BY_ID[k].max, s.levels[k] | 0));
        if (s.best) { d.best.bounty = s.best.bounty | 0; d.best.clears = s.best.clears | 0; d.best.runs = s.best.runs | 0; d.best.bestLeg = s.best.bestLeg | 0; }
        d.sound = s.sound !== false;
        if (s.seen && typeof s.seen === 'object') d.seen = s.seen;
      }
    } catch (e) { }
    return d;
  }

  /* ================= 소리 (오실레이터 효과음만) ================= */
  var Snd = {
    ctx: null,
    init: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { } } return; }
      try { var C = window.AudioContext || window.webkitAudioContext; if (C) this.ctx = new C(); } catch (e) { this.ctx = null; }
    },
    tone: function (f0, f1, dur, type, vol) {
      if (!this.ctx || !App.save.sound) return;
      try {
        var c = this.ctx, t = c.currentTime;
        var o = c.createOscillator(), g = c.createGain();
        o.type = type || 'square';
        o.frequency.setValueAtTime(Math.max(20, f0), t);
        if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        g.gain.setValueAtTime(Math.max(0.0001, vol || 0.03), t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        o.connect(g); g.connect(c.destination);
        o.start(t); o.stop(t + dur + 0.02);
      } catch (e) { }
    },
    noise: function (dur, vol, fc) {
      if (!this.ctx || !App.save.sound) return;
      try {
        var c = this.ctx, n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0), i;
        for (i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
        var s = c.createBufferSource(); s.buffer = buf;
        var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = fc || 700;
        var g = c.createGain(); g.gain.value = vol || 0.05;
        s.connect(f); f.connect(g); g.connect(c.destination); s.start();
      } catch (e) { }
    },
    play: function (name) {
      if (!this.ctx || !App.save.sound) return;
      switch (name) {
        case 'ui': this.tone(660, 660, 0.03, 'sine', 0.022); break;
        case 'pause': this.tone(420, 300, 0.07, 'sine', 0.03); break;
        case 'resume': this.tone(300, 520, 0.07, 'sine', 0.03); break;
        case 'fire_auto': this.tone(760, 420, 0.04, 'square', 0.011); break;
        case 'fire_missile': this.tone(220, 520, 0.16, 'sawtooth', 0.02); break;
        case 'beam': this.tone(1200, 600, 0.22, 'sine', 0.028); break;
        case 'fire_drone': this.tone(900, 700, 0.03, 'triangle', 0.011); break;
        case 'efire_gun': this.tone(420, 260, 0.05, 'square', 0.012); break;
        case 'efire_msl': this.tone(180, 380, 0.18, 'sawtooth', 0.019); break;
        case 'heavy': this.tone(140, 60, 0.4, 'sawtooth', 0.045); break;
        case 'hit_e': this.tone(180, 120, 0.04, 'triangle', 0.018); break;
        case 'hit_p': this.tone(120, 70, 0.07, 'triangle', 0.035); this.noise(0.08, 0.025, 500); break;
        case 'hit_shield_e': this.tone(1000, 800, 0.04, 'sine', 0.01); break;
        case 'hit_shield_p': this.tone(900, 700, 0.05, 'sine', 0.018); break;
        case 'miss': this.tone(260, 200, 0.03, 'sine', 0.01); break;
        case 'break_e': this.noise(0.25, 0.05, 900); this.tone(140, 50, 0.25, 'sawtooth', 0.03); break;
        case 'break_p': this.noise(0.3, 0.06, 700); this.tone(110, 40, 0.3, 'sawtooth', 0.04); break;
        case 'boom_e': this.noise(0.5, 0.07, 600); this.tone(90, 35, 0.5, 'sawtooth', 0.045); break;
        case 'boom_p': this.noise(0.6, 0.08, 500); this.tone(80, 30, 0.6, 'sawtooth', 0.045); break;
        case 'alarm': this.tone(520, 520, 0.08, 'square', 0.026); (function (s) { setTimeout(function () { s.tone(400, 400, 0.08, 'square', 0.026); }, 110); })(this); break;
        case 'denied': this.tone(300, 240, 0.08, 'square', 0.026); break;
        case 'dodge': this.tone(340, 620, 0.12, 'sine', 0.026); break;
        case 'crewdown': this.tone(200, 120, 0.2, 'triangle', 0.035); break;
        case 'repair': this.tone(500, 700, 0.05, 'sine', 0.018); break;
        case 'buy': this.tone(700, 900, 0.06, 'sine', 0.03); break;
        default: break;
      }
    }
  };

  /* ================= 상태 ================= */
  var App = {
    save: loadSave(),
    screen: 'title',
    run: null, battle: null,
    selWeapon: null, selCrew: null,
    lastLogVersion: -1,
    pendingResult: null, resultDelay: 0, resultShown: false,
    lastReward: null, lastDefeat: null, victoryData: null, victoryShown: false,
    refitReturn: null, refitCloseLabel: '닫기',
    battleEls: null, battleCount: 0, fixedSeed: null, _ck: {}
  };
  BR.app = App;

  var AUTO_MSG = {
    flee: '자동 정지 — 적이 도주를 시작했다 (추진을 노려라)',
    volley: '자동 정지 — 전열 소사 준비!',
    phase: '자동 정지 — 보스 패턴 변화',
    part: '자동 정지 — 아군 부위 격파!',
    crew: '자동 정지 — 크루 부상!'
  };

  function toast(msg) {
    if (!msg) return;
    var t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    if (App._toastTimer) clearTimeout(App._toastTimer);
    App._toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 1800);
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(App.save)); } catch (e) { } }

  function showScreen(name) {
    App.screen = name;
    ['title', 'map', 'battle'].forEach(function (n) {
      var el = $('scr-' + n);
      if (el) el.classList.toggle('active', n === name);
    });
    if (name === 'battle') requestAnimationFrame(function () { BR.Renderer.resize(); });
  }

  /* ================= 표지 ================= */
  function renderTitle() {
    var s = App.save, lvSum = 0, k;
    for (k in s.levels) lvSum += s.levels[k] || 0;
    $('title-motto').textContent = '“' + BR.COMMANDER.motto + '” — 지휘관 ' + BR.COMMANDER.name;
    $('title-save').innerHTML =
      '함선 「<b>' + BR.SHIP_NAME + '</b>」호 · 크루 셋<br>' +
      '보유 부품 <b>' + s.scrap + '</b> · 개조 <b>' + lvSum + '칸</b> · 최고 현상금 <b>₡' + (s.best.bounty || 0).toLocaleString() + '</b> · 항로 완주 <b>' + (s.best.clears || 0) + '</b>회';
    $('btn-title-sound').textContent = App.save.sound ? '♪ 소리 켜짐' : '♪ 소리 꺼짐';
  }

  /* ================= 항로 지도 ================= */
  function newRun() {
    var build = BR.buildFromLevels(App.save.levels);
    App.run = {
      leg: 0, build: build,
      hull: build.hullMax, fuel: build.fuelMax,
      crewHp: { muk: BR.CREW.muk.hp, eunja: BR.CREW.eunja.hp, bull: BR.CREW.bull.hp },
      bounty: 0, scrapRun: 0, kills: 0, fled: 0, retreated: 0, skipped: 0,
      simTime: 0, realStart: Date.now(), cleared: [null, null, null, null]
    };
    App.victoryShown = false; App.victoryData = null; App.lastReward = null; App.lastDefeat = null;
    App.save.best.runs = (App.save.best.runs || 0) + 1;
    persist();
  }

  function renderMap() {
    var run = App.run, route = BR.ROUTE, i;
    if (!run) { newRun(); run = App.run; }
    $('map-title').textContent = route.name;
    $('map-scrap').textContent = '부품 ' + App.save.scrap;
    $('map-sound').textContent = App.save.sound ? '♪' : '×';
    var strip = '';
    for (i = 0; i < route.legs.length; i++) {
      var cls = 'rstep' + (i < run.leg ? ' done' : i === run.leg ? ' cur' : '') + (i === 3 ? ' boss' : '');
      strip += '<div class="' + cls + '"><b>' + (i + 1) + '</b>' + route.legs[i].title + '</div>';
    }
    $('map-route').innerHTML = strip;
    $('map-status').innerHTML = '선체 <b>' + Math.round(run.hull) + '/' + run.build.hullMax + '</b> · 연료 <b>' + run.fuel + '/' + run.build.fuelMax + '</b> · 현상금 <b>₡' + run.bounty.toLocaleString() + '</b> · 부품 <b>' + App.save.scrap + '</b>';

    var body = '';
    if (run.leg >= route.legs.length) {
      body = '<div class="map-status">항로를 끝까지 뚫었다.</div>';
    } else {
      var leg = route.legs[run.leg], isBossLeg = run.leg === route.legs.length - 1;
      body += '<div class="map-status"><b>' + (run.leg + 1) + '단계 · ' + leg.title + '</b> — 교전을 고르거나, 연료를 내고 우회한다</div>';
      leg.offers.forEach(function (o, idx) {
        var d = BR.ENEMIES[o.enemy];
        var canSkip = !isBossLeg && run.fuel >= run.build.skipFuel;
        var skipLabel = isBossLeg ? '우회 불가' : ('우회 ⛽' + run.build.skipFuel);
        body += '<div class="offer">';
        body += '<button class="offer-main" data-offer="' + idx + '">';
        body += '<span class="offer-name">' + esc(o.label) + ' <span class="offer-tag">' + d.tag + '</span></span>';
        body += '<span class="offer-note">' + esc(o.note) + '</span>';
        body += '<span class="offer-desc">' + esc(d.desc) + '</span>';
        body += '</button>';
        body += '<div class="offer-side">';
        body += '<div class="offer-reward">현상금 <b>₡' + d.bounty + '</b><br>부품 <b>' + d.scrap + '</b></div>';
        body += '<button class="offer-skip' + (canSkip ? '' : ' off') + '" data-skip="' + idx + '">' + skipLabel + '</button>';
        body += '</div></div>';
      });
      body += '<div class="map-status">한수: ' + esc(BR.pickLine('map')) + (isBossLeg ? ' — 보스는 물러설 데가 없다. 돌격이 열려 있다.' : '') + '</div>';
      body += '<div class="map-foot"><button class="btn btn-ghost" id="btn-map-refit">정비·개조 (부품 ' + App.save.scrap + ')</button><button class="btn btn-ghost" id="btn-map-title">표지로</button></div>';
    }
    $('map-body').innerHTML = body;
    var rf = $('btn-map-refit');
    if (rf) rf.onclick = function () { Snd.init(); Snd.play('ui'); openRefit(function () { renderMap(); }, '닫기'); };
    var bt = $('btn-map-title');
    if (bt) bt.onclick = function () { Snd.play('ui'); showScreen('title'); renderTitle(); };
  }

  function skipLeg() {
    var run = App.run, route = BR.ROUTE;
    if (!run || run.leg >= route.legs.length) return;
    if (run.leg === route.legs.length - 1) { toast('보스 항로는 우회할 수 없다 — 물러설 데가 없다'); Snd.play('denied'); return; }
    if (run.fuel < run.build.skipFuel) { toast('연료가 모자라 우회할 수 없다 (필요 ' + run.build.skipFuel + ')'); Snd.play('denied'); return; }
    run.fuel -= run.build.skipFuel;
    run.cleared[run.leg] = 'skip'; run.skipped++;
    run.leg++;
    if (run.leg > (App.save.best.bestLeg || 0)) { App.save.best.bestLeg = run.leg; persist(); }
    Snd.play('dodge');
    toast('우회 — 현상금 0 · 선체 손실 0 · 연료 −' + run.build.skipFuel + ' (남은 연료 ' + run.fuel + ')');
    if (run.leg >= route.legs.length) showVictory(); else renderMap();
  }

  /* ================= 교전 시작 ================= */
  function startBattle(enemyId, offerLabel) {
    var run = App.run;
    if (!run) { newRun(); run = App.run; }
    var seed = App.fixedSeed != null ? (App.fixedSeed + (App.battleCount * 1013)) : (((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 1e9)) >>> 0);
    App.battleCount++;
    var b = new BR.Battle({ enemyId: enemyId, build: run.build, run: run, rng: BR.rng(seed) });
    b.offerLabel = offerLabel || BR.ENEMIES[enemyId].name;
    b.legNo = run.leg + 1;
    b.seed = seed;
    b.onFinish = onBattleFinish;
    App.battle = b;
    App.selWeapon = null; App.selCrew = null;
    App.pendingResult = null; App.resultDelay = 0; App.resultShown = false;
    App.lastLogVersion = -1; App._ck = {}; App._ctlKey = ''; App._fkey = ''; App._ph = '';
    buildBattleDOM();
    showScreen('battle');
    BR.Renderer.resize();
    updatePauseBtn();
    syncBattleUI();
    toast('탭하여 시작 — 정지 중에 명령을 넣는다');
  }

  function buildBattleDOM() {
    var b = App.battle, e = b.e, html = '', i;
    var els = { eChips: {}, oChips: {}, crew: {}, w: {} };
    $('e-name').textContent = e.def.name;
    var wrap = $('e-parts');
    var n = e.order.length;
    var cols = n <= 4 ? n : (n === 5 ? 5 : 3);
    wrap.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
    for (i = 0; i < n; i++) {
      var id = e.order[i], pl = e.parts[id];
      html += '<button class="pchip" data-ep="' + id + '"><span class="nm">' + esc(pl.short) + '</span><span class="hp"><i></i></span><span class="tg"></span></button>';
    }
    wrap.innerHTML = html;
    for (i = 0; i < n; i++) els.eChips[e.order[i]] = wrap.children[i];

    html = '';
    BR.PART_ORDER.forEach(function (pid) {
      html += '<button class="ochip" data-op="' + pid + '"><span class="nm"><span>' + BR.PART_NAME[pid] + '</span><em data-crew="' + pid + '"></em></span><span class="hp"><i></i></span><span class="aimm hidden"></span></button>';
    });
    $('p-parts').innerHTML = html;
    BR.PART_ORDER.forEach(function (pid, idx) { els.oChips[pid] = $('p-parts').children[idx]; });

    html = '';
    BR.CREW_IDS.forEach(function (cid) {
      var c = BR.CREW[cid];
      html += '<button class="ctoken" data-crew="' + cid + '"><span class="ava">' + c.initial + '</span><span class="nm"><b>' + c.name + '</b><span>' + c.role + '</span></span><span class="hrts"></span></button>';
    });
    $('p-crew').innerHTML = html;
    BR.CREW_IDS.forEach(function (cid, idx) { els.crew[cid] = $('p-crew').children[idx]; });

    html = '';
    BR.WEAPONS.forEach(function (w) {
      html += '<div class="wcell" data-w="' + w.id + '" role="button" tabindex="0"><span class="top"><span class="wkey">' + w.letter + '</span><span class="wname">' + w.name + '</span></span><span class="wcd"><i></i></span><span class="wtgt"></span>' + (w.id === 'drone' ? '<span class="wmode" data-wmode="1">공격</span>' : '') + '</div>';
    });
    $('p-weapons').innerHTML = html;
    BR.WEAPONS.forEach(function (w, idx) { els.w[w.id] = $('p-weapons').children[idx]; });
    App.battleEls = els;
    $('own-ship').textContent = BR.SHIP_NAME;
    $('own-cmd').textContent = BR.COMMANDER.name;
  }

  function onBattleFinish(res) {
    App.pendingResult = res;
    App.resultDelay = 0; App.resultShown = false;
    App.selWeapon = null; App.selCrew = null;
    updatePauseBtn();
  }

  /* ================= 명령 처리 ================= */
  function requirePaused() {
    var b = App.battle;
    if (!b || b.result) return false;
    if (!b.paused) { toast('먼저 시간을 멈춰라 — 화면이나 아래 정지 버튼을 탭'); flashPauseBtn(); return false; }
    return true;
  }
  function flashPauseBtn() {
    var btn = $('btn-pause');
    btn.classList.add('flash');
    setTimeout(function () { btn.classList.remove('flash'); }, 240);
  }
  function onPauseToggle() {
    var b = App.battle;
    if (!b || b.result) return;
    Snd.init();
    b.togglePause();
    App.selWeapon = null; App.selCrew = null;
    updatePauseBtn();
  }
  function onCrewTap(cid) {
    if (!requirePaused()) return;
    var b = App.battle, c = b.p.crew[cid];
    if (c.down) { toast(BR.CREW[cid].name + ' 부상 — 이번 교전에서는 움직이지 못한다'); return; }
    App.selCrew = (App.selCrew === cid) ? null : cid;
    App.selWeapon = null;
    Snd.play('ui');
    if (App.selCrew) toast(BR.CREW[cid].name + ' 선택 — 옮길 부위를 탭');
  }
  function onOwnPartTap(partId) {
    if (!requirePaused()) return;
    var b = App.battle;
    if (App.selCrew) {
      var r = b.cmdAssignCrew(App.selCrew, partId);
      toast(r.msg || '');
      App.selCrew = null;
      return;
    }
    var at = b.crewAt(partId);
    if (at) { App.selCrew = at; App.selWeapon = null; Snd.play('ui'); toast(BR.CREW[at].name + ' 선택 — 옮길 부위를 탭'); }
    else toast(BR.PART_NAME[partId] + ' — ' + BR.PART_TRAIT[partId]);
  }
  function onWeaponTap(wid) {
    if (!requirePaused()) return;
    var b = App.battle, w = null, i;
    for (i = 0; i < b.p.weapons.length; i++) if (b.p.weapons[i].id === wid) w = b.p.weapons[i];
    if (!w) return;
    if (b.p.parts.weapon.hp <= 0) { toast('무기 부위가 부서져 무기·드론이 멈췄다'); return; }
    App.selWeapon = (App.selWeapon === wid) ? null : wid;
    App.selCrew = null;
    Snd.play('ui');
    if (App.selWeapon) toast(BR.WEAPON_BY_ID[wid].name + ' 선택 — 적 부위를 탭 (지금 → 적 ' + b.e.parts[w.target].name + ')');
  }
  function onDroneModeTap() {
    if (!requirePaused()) return;
    var r = App.battle.cmdToggleDroneMode();
    toast(r.msg || '');
  }
  function enemyPartTrait(id) {
    var e = App.battle.e;
    for (var i = 0; i < e.def.weapons.length; i++) if (e.def.weapons[i].part === id) return '부수면 적이 쏘지 못한다';
    if (id === 'shield') return '부수면 적 방어막이 꺼진다';
    if (id === 'helm') return '부수면 적 명중·회피가 떨어진다';
    if (id === 'engine') return '부수면 적이 도망가지 못한다';
    return '';
  }
  function onEnemyPartTap(partId) {
    if (!requirePaused()) return;
    var b = App.battle, pl = b.e.parts[partId];
    if (!pl) return;
    if (App.selWeapon) {
      var r = b.cmdSetTarget(App.selWeapon, partId);
      toast(r.msg || '');
      if (r.ok) App.selWeapon = null;
      return;
    }
    toast('적 ' + pl.name + ' — ' + (pl.dead ? '이미 격파됐다' : enemyPartTrait(partId)));
  }
  function onCanvasTap(ev) {
    var b = App.battle;
    if (!b || b.result) return;
    Snd.init();
    if (ev && ev.cancelable) ev.preventDefault();
    var rect = $('cv').getBoundingClientRect();
    var px = (ev.clientX - rect.left), py = (ev.clientY - rect.top);
    var d = BR.Renderer.toDesign(px, py);
    if (b.paused) {
      if (App.selWeapon) {
        var ep = BR.Renderer.hitEnemyPart(b, d.x, d.y);
        if (ep) { onEnemyPartTap(ep); return; }
      } else if (App.selCrew) {
        var op = BR.Renderer.hitOwnPart(b, d.x, d.y);
        if (op) { onOwnPartTap(op); return; }
      } else {
        var ep2 = BR.Renderer.hitEnemyPart(b, d.x, d.y);
        if (ep2) { onEnemyPartTap(ep2); return; }
      }
      onPauseToggle();
    } else {
      onPauseToggle();
    }
  }

  /* ================= 교전 UI 동기화 ================= */
  function updatePauseBtn() {
    var b = App.battle;
    if (!b) return;
    var btn = $('btn-pause'), badge = $('stage-badge');
    if (b.result) { btn.textContent = '교전 종료'; btn.classList.add('running'); badge.classList.add('hidden'); return; }
    if (b.paused) {
      btn.textContent = '▶ 재생'; btn.classList.remove('running');
      badge.classList.remove('hidden'); badge.classList.remove('run');
      badge.textContent = b.autoPaused ? (AUTO_MSG[b.autoPaused] || '정지 — 명령을 넣어라') : (b.started ? '정지 중 — 명령을 넣어라' : '정지 중 — 명령을 넣고 ▶ 재생');
    } else {
      btn.textContent = '❚❚ 정지'; btn.classList.add('running');
      badge.classList.remove('hidden'); badge.classList.add('run');
      badge.textContent = '재생 중 · 탭하면 정지';
    }
  }

  function syncBattleUI() {
    var b = App.battle, els = App.battleEls;
    if (!b || !els) return;
    var p = b.p, e = b.e, run = App.run, i;
    /* HUD */
    setW($('h-hull'), p.hull / p.hullMax);
    setText($('h-hull-n'), String(Math.max(0, Math.ceil(p.hull))));
    $('h-hull').parentNode.classList.toggle('low', p.hull / p.hullMax < 0.3);
    setW($('h-shield'), p.shieldMax ? p.shield / p.shieldMax : 0);
    setText($('h-shield-n'), String(Math.max(0, Math.round(p.shield))));
    var fkey = p.fuel + '/' + p.fuelMax;
    if (App._fkey !== fkey) {
      App._fkey = fkey;
      var fh = '';
      for (i = 0; i < p.fuelMax; i++) fh += '<i class="fdot' + (i < p.fuel ? '' : ' off') + '"></i>';
      $('h-fuel').innerHTML = fh;
    }
    setText($('h-bounty'), run.bounty.toLocaleString());
    setText($('h-node'), b.legNo + '/4');

    /* 적 머리 */
    setW($('e-hull'), e.hull / e.hullMax);
    setW($('e-shield'), e.shieldMax ? e.shield / e.shieldMax : 0);
    var ewSh = $('e-shield');
    while (ewSh && !ewSh.classList.contains('w-eshield')) ewSh = ewSh.parentNode;
    if (ewSh && ewSh !== document.body) ewSh.classList.toggle('hidden', !e.shieldMax);
    if (b.def.phases) {
      var ph = '';
      for (i = 1; i <= 3; i++) ph += '<i class="' + (i <= e.phase ? 'on' : '') + '"></i>';
      if (App._ph !== ph) { App._ph = ph; $('e-phase').innerHTML = ph; }
    } else if (App._ph !== '') { App._ph = ''; $('e-phase').innerHTML = ''; }
    var fe = $('e-flee');
    if (e.flee.charging && b.def.flee) {
      fe.classList.remove('hidden');
      fe.style.setProperty('--fw', Math.round(100 * (1 - e.flee.t / b.def.flee.time)) + '%');
    } else fe.classList.add('hidden');

    /* 적 부위 칩 */
    var tgs = {};
    for (i = 0; i < p.weapons.length; i++) {
      var w = p.weapons[i];
      if (w.id === 'drone' && w.droneMode === 'repair') continue;
      tgs[w.target] = (tgs[w.target] || '') + BR.WEAPON_BY_ID[w.id].letter;
    }
    for (i = 0; i < e.order.length; i++) {
      var eid = e.order[i], epl = e.parts[eid], chip = els.eChips[eid];
      setW(chip.querySelector('.hp i'), epl.dead ? 0 : epl.hp / epl.max);
      chip.classList.toggle('dead', epl.dead);
      var tgEl = chip.querySelector('.tg'), tgStr = tgs[eid] || '';
      if (chip._tg !== tgStr) { chip._tg = tgStr; tgEl.innerHTML = tgStr ? tgStr.split('').map(function (ch) { return '<b>' + ch + '</b>'; }).join('') : ''; }
    }
    els.eChips && $('e-parts').classList.toggle('picking', !!App.selWeapon);

    /* 내 부위 칩 */
    var aimMap = {};
    for (i = 0; i < e.weapons.length; i++) {
      var ew = e.weapons[i];
      if (!e.parts[ew.part].dead && ew.aim) aimMap[ew.aim] = 1;
    }
    var vaim = (e.volley && e.volley.charging > 0) ? e.volley.aim : null;
    for (i = 0; i < BR.PART_ORDER.length; i++) {
      var pid = BR.PART_ORDER[i], pl = p.parts[pid], oc = els.oChips[pid];
      setW(oc.querySelector('.hp i'), Math.max(0, pl.hp) / pl.max);
      oc.classList.toggle('low', pl.hp > 0 && pl.hp / pl.max < 0.34);
      oc.classList.toggle('dead', pl.hp <= 0);
      oc.classList.toggle('place', !!App.selCrew);
      oc.classList.toggle('aim', !!aimMap[pid]);
      oc.classList.toggle('vaim', vaim === pid);
      var am = oc.querySelector('.aimm');
      var amTxt = vaim === pid ? '⚠' : (aimMap[pid] ? '▼' : '');
      if (am._t !== amTxt) { am._t = amTxt; am.textContent = amTxt; am.classList.toggle('hidden', !amTxt); }
      var crewHere = '';
      for (var ci = 0; ci < BR.CREW_IDS.length; ci++) {
        var cid = BR.CREW_IDS[ci];
        if (p.station[cid] === pid) crewHere = p.crew[cid].down ? (BR.CREW[cid].name + '✕') : BR.CREW[cid].name;
      }
      var em = oc.querySelector('em[data-crew]');
      if (em._t !== crewHere) { em._t = crewHere; em.textContent = crewHere; em.classList.toggle('down', crewHere.indexOf('✕') >= 0); }
    }

    /* 크루 토큰 */
    for (i = 0; i < BR.CREW_IDS.length; i++) {
      var cid2 = BR.CREW_IDS[i], cr = p.crew[cid2], tok = els.crew[cid2];
      tok.classList.toggle('sel', App.selCrew === cid2);
      tok.classList.toggle('down', cr.down);
      var hkey = cr.down ? 'x' : String(cr.hp);
      if (tok._hk !== hkey) {
        tok._hk = hkey;
        var on = cr.down ? 0 : Math.ceil(cr.hp / 10), hh = '';
        for (var j = 0; j < 3; j++) hh += '<i class="' + (j < on ? '' : 'off') + '"></i>';
        tok.querySelector('.hrts').innerHTML = hh;
      }
    }

    /* 무기 칸 */
    for (i = 0; i < BR.WEAPONS.length; i++) {
      var wd = BR.WEAPONS[i], w2 = p.weapons[i], cell = els.w[wd.id];
      var deadW = p.parts.weapon.hp <= 0;
      cell.classList.toggle('sel', App.selWeapon === wd.id);
      cell.classList.toggle('dead', deadW);
      var cdBase = wd.id === 'drone' ? wd.cd : wd.cd;
      var frac = deadW ? 0 : 1 - Math.max(0, Math.min(cdBase, w2.cd)) / cdBase;
      setW(cell.querySelector('.wcd i'), w2.id === 'drone' && w2.droneMode === 'repair' ? 1 : frac);
      var tgt;
      if (w2.id === 'drone' && w2.droneMode === 'repair') tgt = '수리 중 · 자동';
      else tgt = '→ 적 ' + (e.parts[w2.target] ? e.parts[w2.target].short : '—');
      var te = cell.querySelector('.wtgt');
      if (te._t !== tgt) { te._t = tgt; te.textContent = tgt; }
      if (w2.id === 'drone') {
        var me = cell.querySelector('.wmode');
        var mt = w2.droneMode === 'repair' ? '수리' : '공격';
        if (me._t !== mt) { me._t = mt; me.textContent = mt; me.classList.toggle('repair', w2.droneMode === 'repair'); }
      }
    }

    /* 명령 버튼들 */
    var costD = b.dodgeFuelCost(), costR = b.build.retreatFuel;
    var dodgeTxt, dodgeCls = '';
    if (p.dodge.queued) { dodgeTxt = '재생하면 발동'; dodgeCls = 'on'; }
    else if (p.dodge.active > 0) { dodgeTxt = '기동 중'; dodgeCls = 'on'; }
    else if (p.dodge.cd > 0) { dodgeTxt = '대기 ' + p.dodge.cd.toFixed(1) + '초'; }
    else { dodgeTxt = '연료 ' + costD; }
    var retCls = '', retTxt;
    if (p.retreat.charging) { retTxt = '이탈 ' + Math.max(0, p.retreat.t).toFixed(1) + '초'; retCls = 'red on'; }
    else if (b.isBoss) { retTxt = '보스 불가'; retCls = 'red off'; }
    else if (p.fuel < costR) { retTxt = '연료 ' + costR + ' 필요'; retCls = 'red off'; }
    else { retTxt = '연료 ' + costR + ' · ' + b.build.retreatTime + '초'; retCls = 'red'; }
    var unlocked = b.isDesperate();
    var chTxt = unlocked ? (p.charge ? 'ON' : '해방') : '잠김';
    var chCls = (p.charge ? 'red on' : (unlocked ? 'red' : 'locked'));
    var ctlKey = [p.focus, p.charge, dodgeTxt, dodgeCls, retTxt, retCls, chTxt, chCls, p.parts.shield.hp > 0, p.parts.engine.hp > 0, p.retreat.charging].join('|');
    if (App._ctlKey !== ctlKey) {
      App._ctlKey = ctlKey;
      var fb = $('btn-focus');
      fb.innerHTML = '방어막 집중<b>' + (p.charge ? '돌격 중' : (p.focus ? 'ON · 재생×2' : 'OFF')) + '</b>';
      fb.className = 'ctl' + (p.focus ? ' on' : '') + ((p.charge || p.parts.shield.hp <= 0) ? ' off' : '');
      var db = $('btn-dodge');
      db.innerHTML = '회피 기동<b>' + dodgeTxt + '</b>';
      db.className = 'ctl ' + dodgeCls + ((p.charge || p.parts.engine.hp <= 0) ? ' off' : '');
      var rb = $('btn-retreat');
      rb.innerHTML = '도주<b>' + retTxt + '</b>';
      rb.className = 'ctl ' + retCls;
      var cb = $('btn-charge');
      cb.innerHTML = '무모한 돌격<b>' + chTxt + '</b>';
      cb.className = 'ctl ' + chCls;
    }
    /* 내 배 상태 줄 */
    var modeTxt = '', modeCls = '';
    if (p.charge) { modeTxt = '무모한 돌격 중 — 회피 0 · 방어막 정지'; modeCls = 'danger'; }
    else if (p.retreat.charging) { modeTxt = '이탈 기동 중'; modeCls = 'danger'; }
    else if (p.focus) { modeTxt = '방어막 집중 — 재생 ×2 · 무기 충전 −30%'; }
    else if (unlocked) { modeTxt = '물러설 데 없음 — 돌격 해방'; modeCls = 'danger'; }
    var om = $('own-mode');
    if (om._t !== modeTxt) { om._t = modeTxt; om.textContent = modeTxt; }
    om.className = 'own-mode ' + modeCls;

    /* 티커 */
    if (App.lastLogVersion !== b.logVersion) {
      App.lastLogVersion = b.logVersion;
      var last = b.log[b.log.length - 1];
      if (last) $('ticker').innerHTML = (last.who ? '<b>' + esc(last.who) + '</b> · ' : '') + esc(last.text);
    }
  }

  /* ================= 결과·정비·결산 ================= */
  function openModal(html) {
    $('modal-card').innerHTML = html;
    $('modal').classList.remove('hidden');
    var tt = $('toast');
    if (tt) tt.classList.add('hidden');
  }
  function closeModal() { $('modal').classList.add('hidden'); }
  function describeCrew(ch) {
    return BR.CREW_IDS.map(function (id) { return BR.CREW[id].name + ' ' + Math.round(ch[id] || 0) + '/' + BR.CREW[id].hp; }).join(' · ');
  }

  function showResultModal() {
    var res = App.pendingResult;
    if (!res) return;
    var out = res.outcome;
    if (out === 'lose') { doDefeat(res); return; }
    if (out === 'retreat') { doRetreat(res); return; }
    doWinLike(res);
  }

  function doWinLike(res) {
    var run = App.run, d = BR.ENEMIES[res.enemyId];
    var win = res.outcome === 'win';
    var bounty = win ? d.bounty : Math.round(d.bounty * 0.5);
    var scrap = win ? d.scrap : Math.max(1, Math.floor(d.scrap * 0.5));
    run.bounty += bounty; run.scrapRun += scrap; App.save.scrap += scrap;
    if (win) run.kills++; else run.fled++;
    run.cleared[run.leg] = res.outcome;
    var rec = win ? BR.applyWinRecovery(run, run.build) : null;
    run.leg++;
    if (run.bounty > (App.save.best.bounty || 0)) App.save.best.bounty = run.bounty;
    if (run.leg > (App.save.best.bestLeg || 0)) App.save.best.bestLeg = run.leg;
    persist();
    App.lastReward = {
      out: res.outcome, d: d, res: res, bounty: bounty, scrap: scrap, rec: rec,
      boss: res.enemyId === 'boss',
      title: win ? ('격파 — ' + d.name + (res.enemyId === 'boss' ? ' · 항로 완료' : '')) : ('적 도주 — ' + d.name)
    };
    renderRewardCard();
  }

  function renderRewardCard() {
    var r = App.lastReward;
    if (!r) return;
    var res = r.res, d = r.d;
    var html = '';
    html += '<div class="m-title">' + esc(r.title) + '</div>';
    html += '<div class="m-line">현상금 <b>+' + r.bounty.toLocaleString() + '₡</b>' + (r.out === 'fled' ? ' (도주 — 절반)' : '') + ' · 부품 <b>+' + r.scrap + '</b> (보유 ' + App.save.scrap + ')</div>';
    html += '<div class="m-cause">' + esc(res.cause) + '</div>';
    html += '<div class="m-line">소요 <b>' + res.t.toFixed(1) + '초</b> · 받은 피해 <b>' + res.hullLost + '</b> · 남은 선체 <b>' + res.hull + '/' + res.hullMax + '</b> · 연료 <b>' + res.fuel + '</b></div>';
    if (r.rec) html += '<div class="m-line">정비: 선체 <b>' + r.rec.before.hull + '→' + r.rec.after.hull + '</b> · 연료 <b>' + r.rec.before.fuel + '→' + r.rec.after.fuel + '</b> · 크루 <b>' + describeCrew(r.rec.after.crewHp) + '</b></div>';
    else html += '<div class="m-line">도주 — 보상 절반 · 정비 없음 · 선체 <b>' + res.hull + '/' + res.hullMax + '</b> · 연료 <b>' + res.fuel + '</b></div>';
    if (res.crewDown.length) html += '<div class="m-line">부상: <b>' + res.crewDown.map(function (c) { return BR.CREW[c].name; }).join(', ') + '</b></div>';
    html += '<div class="m-btns"><button class="btn btn-primary" id="m-next">' + (r.boss ? '정비·개조 → 항로 결산' : '정비·개조 → 다음 노드') + '</button></div>';
    openModal(html);
    $('m-next').onclick = function () {
      Snd.play('ui');
      openRefit(function () {
        closeModal();
        if (App.run.leg >= 4) showVictory(); else { showScreen('map'); renderMap(); }
      }, App.run.leg >= 4 ? '항로 결산 →' : '다음 노드로 →');
    };
  }

  function doRetreat(res) {
    var run = App.run;
    run.cleared[run.leg] = 'retreat'; run.retreated++;
    run.leg++;
    if (run.leg > (App.save.best.bestLeg || 0)) App.save.best.bestLeg = run.leg;
    persist();
    var html = '';
    html += '<div class="m-title">교전 회피 — 도주</div>';
    html += '<div class="m-cause">' + esc(res.cause) + '</div>';
    html += '<div class="m-line">현상금 <b>0</b> · 부품 <b>0</b> · 연료 <b>' + res.fuel + '</b> · 선체 <b>' + res.hull + '/' + res.hullMax + '</b></div>';
    html += '<div class="m-line">한수: ' + esc(BR.pickLine('retreatStart')) + '</div>';
    html += '<div class="m-btns"><button class="btn btn-primary" id="m-r-next">' + (run.leg >= 4 ? '항로 결산 →' : '다음 노드로 →') + '</button></div>';
    openModal(html);
    $('m-r-next').onclick = function () {
      Snd.play('ui'); closeModal();
      if (run.leg >= 4) showVictory(); else { showScreen('map'); renderMap(); }
    };
  }

  function doDefeat(res) {
    var run = App.run;
    var loss = Math.min(App.save.scrap, Math.ceil(run.scrapRun / 2));
    App.save.scrap -= loss;
    persist();
    App.lastDefeat = {
      res: res, loss: loss,
      snap: { leg: run.leg, kills: run.kills, bounty: run.bounty, scrapRun: run.scrapRun, fuel: run.fuel }
    };
    renderDefeat();
  }
  function renderDefeat() {
    var L = App.lastDefeat;
    if (!L) return;
    var res = L.res, s = L.snap;
    var html = '';
    html += '<div class="m-title">선체 침몰 — 항로 실패</div>';
    html += '<div class="m-cause red">' + esc(res.cause) + '</div>';
    html += '<div class="m-line">도달 <b>' + (s.leg + 1) + '/4</b> 노드 · 격파 <b>' + s.kills + '</b> · 현상금 <b>₡' + s.bounty.toLocaleString() + '</b></div>';
    html += '<div class="m-line">부품: 이번 판 <b>+' + s.scrapRun + '</b> → 절반 규칙 <b>−' + L.loss + '</b> → 보유 <b>' + App.save.scrap + '</b></div>';
    html += '<div class="m-line">한수: ' + esc(BR.pickLine('lose')) + ' 개조와 부품은 남는다.</div>';
    html += '<div class="m-btns"><button class="btn btn-primary" id="m-d-again">다시 출항</button><button class="btn btn-ghost" id="m-d-refit">정비·개조</button><button class="btn btn-ghost" id="m-d-title">표지로</button></div>';
    openModal(html);
    $('m-d-again').onclick = function () { Snd.play('ui'); closeModal(); newRun(); showScreen('map'); renderMap(); };
    $('m-d-title').onclick = function () { Snd.play('ui'); closeModal(); showScreen('title'); renderTitle(); };
    $('m-d-refit').onclick = function () { Snd.play('ui'); openRefit(function () { renderDefeat(); }, '닫기'); };
  }

  function showVictory() {
    var run = App.run;
    if (!run) return;
    if (!App.victoryShown) {
      App.victoryShown = true;
      App.save.best.clears = (App.save.best.clears || 0) + 1;
      if (run.bounty > (App.save.best.bounty || 0)) App.save.best.bounty = run.bounty;
      persist();
      App.victoryData = {
        real: Math.round((Date.now() - run.realStart) / 1000), sim: Math.round(run.simTime),
        bounty: run.bounty, kills: run.kills, fled: run.fled, skipped: run.skipped, retreated: run.retreated,
        hull: run.hull, hullMax: run.build.hullMax, fuel: run.fuel, crewHp: Object.assign({}, run.crewHp),
        scrap: App.save.scrap
      };
    }
    renderVictory();
  }
  function renderVictory() {
    var v = App.victoryData;
    if (!v) return;
    var html = '';
    html += '<div class="m-title">항로 완료</div>';
    html += '<div class="m-sub">' + esc(BR.ROUTE.name) + ' — 보스 순양함 격파</div>';
    html += '<div class="m-cause">' + esc(BR.pickLine('winBoss')) + '</div>';
    html += '<div class="m-line">획득 현상금 <b>₡' + v.bounty.toLocaleString() + '</b> · 격파 <b>' + v.kills + '</b> · 적 도주 <b>' + v.fled + '</b> · 우회 <b>' + v.skipped + '</b> · 내 도주 <b>' + v.retreated + '</b></div>';
    html += '<div class="m-line">걸린 시간 <b>' + fmtTime(v.real) + '</b> (교전 ' + v.sim + '초) · 남은 선체 <b>' + v.hull + '/' + v.hullMax + '</b> · 연료 <b>' + v.fuel + '</b></div>';
    html += '<div class="m-line">크루 <b>' + describeCrew(v.crewHp) + '</b> · 보유 부품 <b>' + App.save.scrap + '</b></div>';
    html += '<div class="m-btns"><button class="btn btn-primary" id="m-v-again">새 항로 출항</button><button class="btn btn-ghost" id="m-v-refit">정비·개조</button><button class="btn btn-ghost" id="m-v-title">표지로</button></div>';
    openModal(html);
    $('m-v-again').onclick = function () { Snd.play('ui'); closeModal(); newRun(); showScreen('map'); renderMap(); };
    $('m-v-title').onclick = function () { Snd.play('ui'); closeModal(); showScreen('title'); renderTitle(); };
    $('m-v-refit').onclick = function () { Snd.play('ui'); openRefit(function () { renderVictory(); }, '닫기'); };
  }

  function openRefit(onClose, closeLabel) {
    App.refitReturn = onClose || null;
    App.refitCloseLabel = closeLabel || '닫기';
    renderRefit();
  }
  function renderRefit() {
    var s = App.save, html = '', i;
    html += '<div class="m-title">정비·개조</div>';
    html += '<div class="m-line">보유 부품 <b>' + s.scrap + '</b> — 판에서 번 부품은 <b>영구</b>. 죽으면 그 판에서 번 양의 절반만 사라진다.</div>';
    html += '<div class="m-line">한수: ' + esc(BR.LINES.refit[0]) + '</div>';
    BR.UPGRADES.forEach(function (u) {
      var lv = s.levels[u.id] || 0;
      var maxed = lv >= u.max;
      var cost = maxed ? 0 : u.costs[lv];
      var can = !maxed && s.scrap >= cost;
      html += '<div class="upg"><div class="upg-info"><div class="upg-name">' + u.name + '</div><div class="upg-desc">' + u.desc + '</div><div class="upg-pips">';
      for (i = 0; i < u.max; i++) html += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
      html += '</div></div><button class="upg-buy" data-buy="' + u.id + '"' + (can ? '' : ' disabled') + '>' + (maxed ? '최대' : '부품 ' + cost) + '</button></div>';
    });
    html += '<div class="m-btns"><button class="btn btn-primary" id="m-refit-close">' + esc(App.refitCloseLabel) + '</button></div>';
    openModal(html);
    var btns = $('modal-card').querySelectorAll('[data-buy]');
    for (i = 0; i < btns.length; i++) btns[i].onclick = function () { buyUpgrade(this.getAttribute('data-buy')); };
    $('m-refit-close').onclick = function () {
      Snd.play('ui');
      var cb = App.refitReturn; App.refitReturn = null;
      closeModal();
      if (cb) cb();
    };
  }
  function buyUpgrade(id) {
    var s = App.save, u = BR.UPGRADE_BY_ID[id];
    if (!u) return;
    var lv = s.levels[id] || 0;
    if (lv >= u.max) return;
    var cost = u.costs[lv];
    if (s.scrap < cost) { toast('부품이 모자란다'); Snd.play('denied'); return; }
    s.scrap -= cost; s.levels[id] = lv + 1;
    if (App.run) {
      var oldMax = App.run.build.hullMax;
      App.run.build = BR.buildFromLevels(s.levels);
      if (id === 'hull') App.run.hull = Math.min(App.run.build.hullMax, App.run.hull + (App.run.build.hullMax - oldMax));
    }
    persist();
    Snd.play('buy');
    renderRefit();
  }

  function openHelp(closeCb) {
    var b = App.battle;
    if (b && !b.result && !b.paused) { b.pause(); updatePauseBtn(); }
    Snd.play('ui');
    var html = '';
    html += '<div class="m-title">규칙 — 한 눈에</div>';
    html += '<div class="m-help">';
    html += '<b>시간</b> · 탭(정지 버튼·화면) = 정지 ↔ 재생. 명령은 정지 중에만.<br>';
    html += '<b>크루</b> · 크루 이름 탭 → 부위 탭. 그 부위 성능↑, 그 부위가 맞으면 크루도 다친다.<br>';
    html += '묵(기관장) 부위 수리·추진이면 선체 회복 / 은자(조타수) 조타면 회피 +20%p·회피 연료 0 / 불똥(포술수) 무기면 연사·명중↑<br>';
    html += '<b>무기</b> · 무기 칸 탭 → 적 부위 탭. A 연사포(B·C·D보다 빠름) · B 미사일(장전 길고 부위 집중) · C 광선(방어막 무시) · D 드론(공격/수리 전환)<br>';
    html += '<b>적 부위</b> · 추진 격파=도주 불가 · 무기 격파=사격 정지 · 방어 격파=방어막 꺼짐 · 조타 격파=명중·회피↓<br>';
    html += '<b>방어막 집중</b> · 재생 ×2, 대신 무기 충전 −30%<br>';
    html += '<b>회피 기동</b> · 재생하면 발동, 적탄 72% 회피. 연료 1 (은자가 조타에 있으면 0)<br>';
    html += '<b>도주</b> · 연료 3, 2.4초 버티면 교전 포기 → 현상금 0, 선체 손실 멈춤 (보스 불가)<br>';
    html += '<b>우회</b> · 지도에서 연료 2로 교전 자체를 건너뛴다 — 현상금 0, 선체 손실 0<br>';
    html += '<b>무모한 돌격</b> · 연료 0이거나 보스전일 때만 해방. 연사 +40%·피해 +25%, 대신 회피 0·방어막 정지<br>';
    html += '<b>부품</b> · 개조에 쓰는 영구 재화. 죽으면 그 판에서 번 양의 절반만 사라진다.';
    html += '</div><div class="m-btns"><button class="btn btn-primary" id="m-help-close">닫기</button></div>';
    openModal(html);
    $('m-help-close').onclick = function () { Snd.play('ui'); closeModal(); if (closeCb) closeCb(); };
  }

  /* ================= 프레임 루프 ================= */
  var lastTs = 0, acc = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    var dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    if (App.screen !== 'battle' || !App.battle) return;
    var b = App.battle;
    if (b.pendingEvents.length) {
      var evs = b.pendingEvents.splice(0);
      for (var i = 0; i < evs.length; i++) {
        if (evs[i] === 'autopause') { updatePauseBtn(); continue; }
        Snd.play(evs[i]);
      }
    }
    if (!b.result) {
      if (!b.paused) {
        acc += dt;
        var steps = 0;
        while (acc >= 1 / 60 && steps < 6) {
          b.step(1 / 60);
          App.run.simTime += 1 / 60;
          acc -= 1 / 60; steps++;
        }
        if (steps === 6) acc = 0;
        if (b.result) acc = 0;
      }
    } else {
      b.stepCosmetic(dt);
      App.resultDelay += dt;
      if (!App.resultShown && App.resultDelay > 0.9) { App.resultShown = true; showResultModal(); }
    }
    BR.Renderer.draw(b, { selWeapon: App.selWeapon, selCrew: App.selCrew });
    syncBattleUI();
  }

  /* ================= 초기화·입력 연결 ================= */
  function init() {
    BR.Renderer.init($('cv'));
    window.addEventListener('resize', function () { BR.Renderer.resize(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && App.battle && !App.battle.paused && !App.battle.result) {
        App.battle.pause(); updatePauseBtn();
      }
    });

    $('btn-launch').onclick = function () { Snd.init(); Snd.play('ui'); newRun(); showScreen('map'); renderMap(); };
    $('btn-title-refit').onclick = function () { Snd.init(); Snd.play('ui'); openRefit(function () { renderTitle(); }, '닫기'); };
    $('btn-title-help').onclick = function () { Snd.init(); openHelp(); };
    $('btn-title-sound').onclick = function () { App.save.sound = !App.save.sound; persist(); Snd.init(); if (App.save.sound) Snd.play('ui'); renderTitle(); };
    $('map-sound').onclick = function () { App.save.sound = !App.save.sound; persist(); Snd.init(); renderMap(); };

    $('map-body').addEventListener('click', function (ev) {
      var t = ev.target.closest ? ev.target.closest('[data-offer],[data-skip]') : null;
      if (!t) return;
      Snd.init();
      if (t.hasAttribute('data-offer')) {
        var idx = +t.getAttribute('data-offer');
        var o = BR.ROUTE.legs[App.run.leg].offers[idx];
        Snd.play('ui');
        startBattle(o.enemy, o.label);
      } else if (t.hasAttribute('data-skip')) {
        skipLeg();
      }
    });

    $('btn-pause').onclick = onPauseToggle;
    $('btn-help').onclick = function (ev) { ev.stopPropagation(); openHelp(); };
    $('cv').addEventListener('pointerdown', onCanvasTap);

    $('e-parts').addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-ep]') : null;
      if (el) onEnemyPartTap(el.getAttribute('data-ep'));
    });
    $('p-parts').addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-op]') : null;
      if (el) onOwnPartTap(el.getAttribute('data-op'));
    });
    $('p-crew').addEventListener('click', function (ev) {
      var el = ev.target.closest ? ev.target.closest('[data-crew]') : null;
      if (el) onCrewTap(el.getAttribute('data-crew'));
    });
    $('p-weapons').addEventListener('click', function (ev) {
      var md = ev.target.closest ? ev.target.closest('[data-wmode]') : null;
      if (md) { ev.stopPropagation(); onDroneModeTap(); return; }
      var el = ev.target.closest ? ev.target.closest('[data-w]') : null;
      if (el) onWeaponTap(el.getAttribute('data-w'));
    });

    $('btn-focus').onclick = function () { if (!requirePaused()) return; var r = App.battle.cmdToggleFocus(); toast(r.msg || ''); };
    $('btn-dodge').onclick = function () { if (!requirePaused()) return; var r = App.battle.cmdQueueDodge(); toast(r.msg || ''); };
    $('btn-retreat').onclick = function () { if (!requirePaused()) return; var r = App.battle.cmdStartRetreat(); toast(r.msg || ''); if (r.ok) updatePauseBtn(); };
    $('btn-charge').onclick = function () { if (!requirePaused()) return; var r = App.battle.cmdToggleCharge(); toast(r.msg || ''); };

    renderTitle();
    requestAnimationFrame(frame);
  }

  BR.ui = {
    newRun: newRun, renderMap: renderMap, startBattle: startBattle, showVictory: showVictory,
    skipLeg: skipLeg, openRefit: openRefit, renderRefit: renderRefit,
    showResultModal: showResultModal, updatePauseBtn: updatePauseBtn,
    onCrewTap: onCrewTap, onOwnPartTap: onOwnPartTap, onWeaponTap: onWeaponTap, onEnemyPartTap: onEnemyPartTap,
    onDroneModeTap: onDroneModeTap, onPauseToggle: onPauseToggle, skipLeg: skipLeg
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
