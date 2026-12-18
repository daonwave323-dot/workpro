/* 밸런스·자동 시험용 봇 — 정지 중에 명령을 계산한다.
   BRBOT.plan(b, opts) = 무엇을 할지 (순수 계산)
   BRBOT.decide(b, opts) = plan을 엔진 명령으로 바로 넣는다 (시뮬레이션용)
   UI 자동 플레이(autoplay.py)는 plan을 받아 실제 DOM 탭으로 같은 명령을 넣는다. */
(function () {
  var BOT = window.BRBOT = {
    plan: function (b, opts) {
      opts = opts || {};
      var p = b.p, e = b.e, i;
      function eAlive(id) { return e.parts[id] && !e.parts[id].dead; }
      var out = { retreat: false, crew: {}, targets: {}, droneMode: 'attack', focus: false, charge: p.charge, dodge: false };
      var wParts = e.def.weapons.map(function (w) { return w.part; });
      var fleeing = e.flee.charging || (e.def.flee && e.hull / e.hullMax <= e.def.flee.at && !e.parts.engine.dead);
      out.crew = { muk: p.station.muk, eunja: p.station.eunja, bull: p.station.bull };

      if (p.retreat.charging) return out;

      /* 도주 판단 (옵션) */
      if (opts.retreatHull && !b.isBoss && !e.flee.charging && p.hull / p.hullMax < opts.retreatHull &&
        p.parts.engine.hp > 0 && p.fuel >= b.build.retreatFuel) {
        out.retreat = true; return out;
      }

      /* 크루 */
      var parts = p.parts, worst = null, worstScore = 0;
      BR.PART_ORDER.forEach(function (id) {
        var pl = parts[id]; if (pl.hp >= pl.max * 0.55) return;
        var sc = (pl.max - pl.hp) / pl.max + (pl.hp <= 0 ? 2 : 0);
        if (id === 'weapon') sc += 0.3;
        if (sc > worstScore) { worstScore = sc; worst = id; }
      });
      var mukTo;
      if (p.hull / p.hullMax < 0.42 && parts.engine.hp > 0) mukTo = 'engine';
      else if (worst) mukTo = worst;
      else mukTo = 'engine';
      if (!p.crew.muk.down) out.crew.muk = mukTo;
      if (!p.crew.eunja.down) out.crew.eunja = parts.helm.hp > 0 ? 'helm' : 'shield';
      if (!p.crew.bull.down) out.crew.bull = parts.weapon.hp > 0 ? 'weapon' : 'shield';

      /* 무기 대상 */
      var shieldUp = eAlive('shield'), primaryW = null;
      for (i = 0; i < wParts.length; i++) if (eAlive(wParts[i])) { primaryW = wParts[i]; break; }
      var secondary = shieldUp ? 'shield' : (eAlive('helm') ? 'helm' : (eAlive('engine') ? 'engine' : primaryW));
      var tAuto = (fleeing && eAlive('engine')) ? 'engine' : (primaryW || secondary);
      var tMissile = (fleeing && eAlive('engine')) ? 'engine' : secondary;
      var tBeam = (shieldUp && e.shield > 2 && !fleeing) ? 'shield' : (primaryW || secondary);
      var tDrone = (fleeing && eAlive('engine')) ? 'engine' : (primaryW || secondary);
      out.targets = { auto: tAuto, missile: tMissile, beam: tBeam, drone: tDrone };
      if (opts.naive) out.targets = { auto: tAuto, missile: tAuto, beam: tAuto, drone: tAuto };

      /* 드론 모드 */
      var anyDead = BR.PART_ORDER.some(function (id) { return parts[id].hp <= 0; });
      out.droneMode = (!opts.naive && (anyDead || (p.hull / p.hullMax < 0.4 && worst))) ? 'repair' : 'attack';

      /* 방어막 집중 */
      var wantFocus = false;
      if (!p.charge && !opts.naive) {
        if (e.volley && e.volley.charging > 0 && e.volley.charging <= 1.1) wantFocus = true;
        if (p.hull / p.hullMax < 0.45) wantFocus = true;
      }
      out.focus = wantFocus && parts.shield.hp > 0;

      /* 무모한 돌격 */
      if (b.isDesperate() && !opts.naive) {
        var wantCharge;
        if (b.isBoss) wantCharge = (e.phase >= (opts.chargePhase || 3)) ? (p.hull / p.hullMax > (opts.chargeMinHull || 0.45)) : false;
        else wantCharge = (p.hull / p.hullMax > 0.15);
        out.charge = wantCharge;
      }

      /* 회피 기동 */
      if (!opts.naive && p.dodge.cd <= 0 && parts.engine.hp > 0 && !p.charge && p.fuel >= b.dodgeFuelCost() && !p.dodge.queued) {
        var danger = false;
        if (e.volley && e.volley.charging > 0 && e.volley.charging <= 0.5) danger = true;
        for (i = 0; i < b.projectiles.length; i++) {
          var pr = b.projectiles[i];
          if (pr.side !== 'e') continue;
          var d2 = Math.hypot(pr.to.x - pr.x, pr.to.y - pr.y);
          if (d2 < pr.speed * 0.4) danger = true;
        }
        if (danger && (p.hull / p.hullMax < (opts.dodgeMinHull != null ? opts.dodgeMinHull : 0.9))) out.dodge = true;
      }
      return out;
    },
    decide: function (b, opts) {
      var pl = this.plan(b, opts), p = b.p, e = b.e, calls = 0, k;
      if (pl.retreat) { if (b.cmdStartRetreat().ok) calls++; return calls; }
      for (k in pl.crew) if (p.station[k] !== pl.crew[k]) { b.cmdAssignCrew(k, pl.crew[k]); calls++; }
      for (var wi = 0; wi < p.weapons.length; wi++) {
        var w = p.weapons[wi], tgt = pl.targets[w.id];
        if (tgt && w.target !== tgt && e.parts[tgt] && !e.parts[tgt].dead && !(e.parts[w.target] && e.parts[w.target].dead)) { b.cmdSetTarget(w.id, tgt); calls++; }
      }
      for (wi = 0; wi < p.weapons.length; wi++) {
        var w2 = p.weapons[wi];
        if (w2.id === 'drone' && w2.droneMode !== pl.droneMode) { if (b.cmdToggleDroneMode().ok) calls++; }
      }
      if (pl.focus !== p.focus && p.parts.shield.hp > 0) { if (b.cmdToggleFocus().ok) calls++; }
      if (p.charge !== pl.charge) { if (b.cmdToggleCharge().ok) calls++; }
      if (pl.dodge && !p.dodge.queued) { if (b.cmdQueueDodge().ok) calls++; }
      return calls;
    }
  };
})();
