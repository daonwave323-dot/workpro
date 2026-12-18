/* 현상금 항로 — 캔버스 렌더러 (플랫 단색: 남색 바탕 · 앰버 / 경고 적색. 그라데이션·글로우 없음) */
(function () {
  'use strict';
  var BR = window.BR;
  var COL = {
    bg: '#070d1a', starA: '#2b3d63', starB: '#44598a', line: '#16243d',
    pFill: '#1b2c4f', pStroke: '#ffb000', eFill: '#2a1622', eStroke: '#ff5340',
    amber: '#ffb000', amberDim: '#b37d0b', red: '#ff5340', redDim: '#a83a2e', navy: '#070d1a'
  };
  BR.COL = COL;

  /* 함선 실루엣 (로컬 좌표: +x가 앞. 적선은 좌우 반전해 그린다) */
  var SHIPS = {
    player: {
      hull: [[-46, 2], [-40, -10], [-22, -12], [-14, -24], [-2, -24], [2, -12], [22, -10], [44, 0], [40, 10], [-36, 10]],
      extras: [
        [[-34, -10], [-46, -24], [-22, -12]],
        [[24, -4], [54, -4], [54, -2], [24, -2]],
        [[-52, -3], [-46, -3], [-46, 7], [-52, 7]]
      ],
      accents: [[-16, -19, 12, 4], [-28, 3, 30, 2]]
    },
    cutter: {
      hull: [[-38, 3], [-28, -5], [6, -8], [30, -3], [40, 2], [30, 8], [-26, 8]],
      extras: [[[-28, -5], [-40, -18], [-18, -7]], [[28, -4], [44, -4], [44, -2], [28, -2]], [[-44, -1], [-38, -1], [-38, 6], [-44, 6]]],
      accents: [[-10, 2, 20, 2], [-14, -4, 8, 3]]
    },
    miner: {
      hull: [[-42, 2], [-42, -12], [-6, -14], [2, -22], [24, -22], [28, -13], [42, -5], [42, 8], [-42, 10]],
      extras: [
        [[-34, -9], [-22, -9], [-22, -2], [-34, -2]],
        [[-18, -9], [-6, -9], [-6, -2], [-18, -2]],
        [[40, -3], [54, -3], [54, 1], [40, 1]],
        [[-48, -2], [-42, -2], [-42, 6], [-48, 6]]
      ],
      accents: [[-2, -1, 26, 2], [4, -18, 16, 3]]
    },
    frigate: {
      hull: [[-46, 3], [-38, -8], [-10, -11], [0, -23], [14, -23], [18, -11], [42, -4], [46, 2], [36, 9], [-36, 9]],
      extras: [
        [[-34, -8], [-46, -20], [-22, -10]],
        [[2, -23], [2, -32], [6, -32], [6, -23]],
        [[38, -4], [56, -4], [56, -2], [38, -2]],
        [[-52, -2], [-46, -2], [-46, 6], [-52, 6]]
      ],
      accents: [[-14, 2, 26, 2], [4, -19, 8, 3]]
    },
    flagship: {
      hull: [[-50, 4], [-44, -8], [-22, -13], [-12, -26], [4, -26], [8, -14], [28, -12], [46, -6], [52, 2], [44, 10], [-42, 11]],
      extras: [
        [[-30, -10], [-38, -24], [-18, -12]],
        [[16, -12], [24, -26], [28, -12]],
        [[40, -6], [58, -3], [58, -1], [40, -3]],
        [[-56, -2], [-50, -2], [-50, 7], [-56, 7]]
      ],
      accents: [[-16, 3, 30, 2], [-10, -21, 10, 4]]
    },
    boss: {
      hull: [[-56, 4], [-50, -10], [-30, -14], [-22, -28], [-6, -28], [-2, -16], [22, -16], [30, -30], [46, -30], [46, -10], [58, -2], [58, 4], [48, 12], [24, 14], [-44, 14]],
      extras: [
        [[-22, -28], [-22, -38], [-12, -38], [-12, -28]],
        [[30, -30], [30, -40], [42, -40], [42, -30]],
        [[44, -8], [66, -5], [66, -1], [44, -4]],
        [[-30, -6], [-46, -2], [-46, 0], [-30, -2]],
        [[-62, -2], [-56, -2], [-56, 8], [-62, 8]]
      ],
      accents: [[-20, 4, 44, 3], [-14, -22, 16, 4], [16, -22, 8, 4]]
    }
  };

  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  var R = (BR.Renderer = {
    cv: null, ctx: null, dpr: 1, W: 360, H: 240, scale: 1, offY: 0, stars: []
  });

  R.init = function (canvas) {
    R.cv = canvas;
    R.ctx = canvas.getContext('2d');
    R.stars = [];
    var rng = BR.rng(20261219);
    for (var i = 0; i < 96; i++) {
      R.stars.push({ x: rng() * 360, y: -80 + rng() * 400, s: rng() < 0.22 ? 2 : 1, v: 2 + rng() * 7, a: rng() < 0.4 });
    }
    R.resize();
  };

  R.resize = function () {
    var cv = R.cv;
    if (!cv) return;
    var rect = cv.getBoundingClientRect();
    R.W = Math.max(1, rect.width);
    R.H = Math.max(1, rect.height);
    R.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.round(R.W * R.dpr);
    cv.height = Math.round(R.H * R.dpr);
    R.scale = R.W / 360;
    R.offY = (R.H - 240 * R.scale) / 2;
  };

  R.toDesign = function (px, py) { return { x: px / R.scale, y: (py - R.offY) / R.scale }; };
  R.toCss = function (dx, dy) { return { x: dx * R.scale, y: dy * R.scale + R.offY }; };

  R.hitEnemyPart = function (b, dx, dy) {
    var best = null, bd = 22 * 22, e = b.e;
    for (var i = 0; i < e.order.length; i++) {
      var id = e.order[i], p = BR.enemyPartPoint(e, id);
      var d = (p.x - dx) * (p.x - dx) + (p.y - dy) * (p.y - dy);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  };
  R.hitOwnPart = function (b, dx, dy) {
    var best = null, bd = 22 * 22, shift = b.p.charge ? BR.GEO.chargeShift : 0;
    for (var i = 0; i < BR.PART_ORDER.length; i++) {
      var id = BR.PART_ORDER[i], p = BR.playerPartPoint(id, shift);
      var d = (p.x - dx) * (p.x - dx) + (p.y - dy) * (p.y - dy);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  };

  function drawShip(ctx, style, cx, cy, s, dir, fill, stroke) {
    var sh = SHIPS[style] || SHIPS.player, i;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(dir * s, s);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.5 / s;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    poly(ctx, sh.hull); ctx.fill(); ctx.stroke();
    for (i = 0; i < sh.extras.length; i++) { poly(ctx, sh.extras[i]); ctx.fill(); ctx.stroke(); }
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = stroke;
    for (i = 0; i < sh.accents.length; i++) {
      var a = sh.accents[i];
      ctx.fillRect(a[0], a[1], a[2], a[3]);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  R.draw = function (b, ui) {
    var ctx = R.ctx;
    if (!ctx) return;
    var W = R.W, H = R.H, dpr = R.dpr, i, j;
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(dpr * R.scale, 0, 0, dpr * R.scale, 0, dpr * R.offY);

    /* 별 — 점만 */
    for (i = 0; i < R.stars.length; i++) {
      var st = R.stars[i];
      var sx = ((st.x - now * st.v) % 360 + 360) % 360;
      ctx.fillStyle = st.a ? COL.starB : COL.starA;
      ctx.fillRect(sx, st.y, st.s, st.s);
    }
    /* 궤도선 */
    ctx.strokeStyle = COL.line;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(8, 182); ctx.lineTo(352, 182); ctx.stroke();
    ctx.setLineDash([]);

    if (!b) return;

    var e = b.e, p = b.p;
    var t = b.t;
    var shift = p.charge ? BR.GEO.chargeShift : 0;
    var pcx = BR.GEO.px + shift, pcy = BR.GEO.py;
    var bobP = Math.sin(t * 1.7) * 1.5, bobE = Math.sin(t * 1.3 + 1) * 1.5;
    /* 회피 기동: 배가 위로 슬라이드 */
    var dodgeK = 0;
    if (p.dodge.active > 0) dodgeK = Math.sin(Math.min(1, (1 - p.dodge.active / b.build.dodgeTime)) * Math.PI);
    pcy -= dodgeK * 22;
    pcx -= dodgeK * 6;
    /* 피격 흔들림 */
    var shP = p.hitShake > 0 ? Math.sin(t * 93) * p.hitShake * 12 : 0;
    var shE = e.shake > 0 ? Math.sin(t * 87) * e.shake * 14 : 0;
    pcx += shP; pcy += Math.cos(t * 71) * shP * 0.4;
    var ecx = BR.GEO.ex + shE, ecy = BR.GEO.ey + bobE;
    /* 적 도주 준비: 오른쪽으로 빠진다 */
    if (e.flee.charging && b.def.flee) {
      ecx += 12 * (1 - e.flee.t / b.def.flee.time);
    }
    var es = b.def.scale;

    /* 방어막 고리 */
    if (e.shield > 0) {
      ctx.strokeStyle = COL.eStroke;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(ecx, ecy, 58 * es, 27 * es, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (p.shield > 0) {
      ctx.strokeStyle = COL.pStroke;
      ctx.globalAlpha = p.focus ? 0.95 : 0.55;
      ctx.lineWidth = p.focus ? 2.2 : 1.4;
      ctx.beginPath(); ctx.ellipse(pcx, pcy, 58, 26, 0, 0, Math.PI * 2); ctx.stroke();
      if (p.focus) { ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(pcx, pcy, 61, 29, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }

    /* 함선 */
    drawShip(ctx, b.def.style, ecx, ecy, es, -1, COL.eFill, COL.eStroke);
    drawShip(ctx, 'player', pcx, pcy + bobP, 1, 1, COL.pFill, COL.pStroke);

    /* 피격 섬광 (사각형) */
    if (e.hitFlash > 0) { ctx.fillStyle = COL.amber; ctx.globalAlpha = Math.min(0.5, e.hitFlash * 3); ctx.fillRect(ecx - 4, ecy - 12, 8, 8); ctx.globalAlpha = 1; }

    /* 광선 */
    for (i = 0; i < b.beams.length; i++) {
      var bm = b.beams[i];
      var tp = BR.enemyPartPoint(e, bm.target);
      var ox = 120 + shift, oy = 133 + bobP;
      var wdt = 2 + (Math.floor(bm.t * 40) % 2);
      ctx.strokeStyle = COL.amber;
      ctx.lineWidth = wdt + 1.5;
      ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(tp.x, tp.y); ctx.stroke();
      ctx.fillStyle = COL.amber;
      ctx.fillRect(tp.x - 3, tp.y - 3, 6, 6);
      ctx.globalAlpha = 1;
    }

    /* 발사체 */
    for (i = 0; i < b.projectiles.length; i++) {
      var pr = b.projectiles[i];
      var col = pr.side === 'p' ? COL.amber : COL.red;
      ctx.fillStyle = col;
      if (pr.kind === 'shell' || pr.kind === 'bolt' || pr.kind === 'drone') {
        ctx.fillRect(pr.x - 3, pr.y - 1, 6, 2);
        if (pr.kind === 'drone') ctx.fillRect(pr.x - 1, pr.y - 2.5, 2, 5);
      } else if (pr.kind === 'missile') {
        var ang = pr.ang || 0;
        ctx.save(); ctx.translate(pr.x, pr.y); ctx.rotate(ang);
        ctx.fillRect(-5, -1.5, 10, 3);
        ctx.globalAlpha = 0.5; ctx.fillRect(-11, -1, 4, 2); ctx.fillRect(-16, -1, 3, 2);
        ctx.restore(); ctx.globalAlpha = 1;
      } else { /* heavy (전열 소사) */
        var angh = pr.ang || 0;
        ctx.save(); ctx.translate(pr.x, pr.y); ctx.rotate(angh);
        ctx.fillRect(-8, -2.5, 16, 5);
        ctx.strokeStyle = COL.red; ctx.lineWidth = 1.2;
        ctx.strokeRect(-11, -5, 22, 10);
        ctx.restore();
      }
    }

    /* 드론 */
    if (b.droneOn) {
      var dx0 = b.droneXYPos.x, dy0 = b.droneXYPos.y;
      ctx.save(); ctx.translate(dx0, dy0); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = COL.amber; ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
      if (b.droneRepair) {
        var rp = BR.playerPartPoint(b.droneRepair, shift);
        ctx.strokeStyle = COL.amber; ctx.lineWidth = 1; ctx.globalAlpha = 0.8;
        ctx.beginPath(); ctx.moveTo(dx0, dy0); ctx.lineTo(rp.x, rp.y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    /* 파편 */
    for (i = 0; i < b.particles.length; i++) {
      var q = b.particles[i];
      var k = Math.max(0, q.life / q.max);
      ctx.globalAlpha = 0.4 + 0.6 * k;
      ctx.fillStyle = q.color === 'red' ? COL.red : COL.amber;
      var sz = Math.max(1, q.size * (0.5 + k * 0.5));
      ctx.fillRect(q.x - sz / 2, q.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    /* 적 부위 지점 표식 (정지 중) */
    for (i = 0; i < e.order.length; i++) {
      var pid = e.order[i], plt = e.parts[pid], ppt = BR.enemyPartPoint(e, pid);
      var px0 = ppt.x + (ecx - BR.GEO.ex), py0 = ppt.y + (ecy - BR.GEO.ey);
      if (plt.dead) {
        ctx.strokeStyle = COL.redDim; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(px0 - 4, py0 - 4); ctx.lineTo(px0 + 4, py0 + 4);
        ctx.moveTo(px0 + 4, py0 - 4); ctx.lineTo(px0 - 4, py0 + 4); ctx.stroke();
      } else if (b.paused && !b.result) {
        var sel = ui && ui.selWeapon;
        ctx.strokeStyle = COL.amber;
        ctx.globalAlpha = sel ? 0.95 : 0.5;
        ctx.lineWidth = sel ? 1.8 : 1.1;
        ctx.beginPath(); ctx.arc(px0, py0, sel ? 13 : 8.5, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    /* 적 조준 표식 (아군 부위 위 적색 표식) */
    var aimCount = {};
    for (i = 0; i < e.weapons.length; i++) {
      var w = e.weapons[i];
      if (e.parts[w.part].dead || !w.aim) continue;
      aimCount[w.aim] = (aimCount[w.aim] || 0) + 1;
    }
    for (var ap in aimCount) {
      var pp = BR.playerPartPoint(ap, shift);
      var mx = pp.x + (pcx - BR.GEO.px - shift), my = pp.y + (pcy - BR.GEO.ey);
      ctx.fillStyle = COL.red;
      ctx.beginPath();
      ctx.moveTo(mx, my - 17); ctx.lineTo(mx - 5, my - 26); ctx.lineTo(mx + 5, my - 26); ctx.closePath();
      ctx.fill();
      if (aimCount[ap] > 1) {
        ctx.font = 'bold 8px system-ui, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('×' + aimCount[ap], mx + 6, my - 24);
      }
    }
    /* 전열 소사 경고 */
    if (e.volley && e.volley.charging > 0 && e.volley.aim) {
      var vp = BR.playerPartPoint(e.volley.aim, shift);
      var vx = vp.x + (pcx - BR.GEO.px - shift), vy = vp.y + (pcy - BR.GEO.ey);
      var pul = 14 + 3 * Math.sin(t * 9);
      ctx.strokeStyle = COL.red; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(vx, vy, pul, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(vx, vy, pul + 4, 0, Math.PI * 2); ctx.stroke();
    }

    /* 크루 머리 (원형 + 이니셜) */
    for (i = 0; i < BR.CREW_IDS.length; i++) {
      var cid = BR.CREW_IDS[i], cr = p.crew[cid];
      if (cr.down) continue;
      var sp = BR.playerPartPoint(p.station[cid], shift);
      var hx = sp.x + (pcx - BR.GEO.px - shift) + 2, hy = sp.y + (pcy - BR.GEO.ey) + 11;
      ctx.fillStyle = COL.amber;
      ctx.beginPath(); ctx.arc(hx, hy, 6.2, 0, Math.PI * 2); ctx.fill();
      if (ui && ui.selCrew === cid) {
        ctx.strokeStyle = COL.amber; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(hx, hy, 9.5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = COL.navy;
      ctx.font = 'bold 8px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(BR.CREW[cid].initial, hx, hy + 0.5);
    }

    /* 떠오르는 글자 */
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (i = 0; i < b.floats.length; i++) {
      var f = b.floats[i];
      var fa = Math.max(0, Math.min(1, f.life / f.max));
      ctx.globalAlpha = fa;
      ctx.fillStyle = f.color === 'red' ? COL.red : f.color === 'red-dim' ? COL.redDim : f.color === 'amber-dim' ? COL.amberDim : COL.amber;
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    /* 정지 중 테두리 */
    if (b.paused && !b.result) {
      var visTop = -R.offY / R.scale, visH = R.H / R.scale;
      ctx.strokeStyle = COL.amber;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(3, visTop + 3, 354, visH - 6);
    }
  };
})();
