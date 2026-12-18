"""현상금 항로 — 자체 시험 (Playwright, 360×740 dp, 터치 흉내).

실행: python3 test/selftest.py
결과: PASS/FAIL 목록과 종료 코드 (실패 시 1). 스크린숏은 screens/에 남는다.
"""
import sys, os, json, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
SHOTS = os.path.join(ROOT, 'screens')
os.makedirs(SHOTS, exist_ok=True)

RESULTS = []
def check(cond, name, detail=''):
    RESULTS.append((bool(cond), name, detail))
    print(('PASS ' if cond else 'FAIL ') + name + (('  — ' + str(detail)) if detail and not cond else ''))

def shot(pg, name):
    pg.screenshot(path=os.path.join(SHOTS, name))

BSTATE = """() => {
  const A = window.__BR.app, b = A.battle, R = A.run;
  if (!b) return null;
  return { paused: b.paused, enemyId: b.enemyId, t: b.t, result: b.result ? b.result.outcome : null,
    fuel: b.p.fuel, hull: b.p.hull, hullMax: b.p.hullMax, shield: b.p.shield,
    station: Object.assign({}, b.p.station),
    targets: b.p.weapons.map(w => [w.id, w.target, w.droneMode]),
    focus: b.p.focus, charge: b.p.charge, autoPaused: b.autoPaused,
    dodge: { cd: b.p.dodge.cd, active: b.p.dodge.active, queued: b.p.dodge.queued },
    retreat: { charging: b.p.retreat.charging, t: b.p.retreat.t },
    leg: R ? R.leg : null, bounty: R ? R.bounty : null, scrap: A.save.scrap, levels: A.save.levels,
    selW: A.selWeapon, selC: A.selCrew, desperate: b.isDesperate ? b.isDesperate() : null };
}"""

def wait_modal(pg, timeout=12000):
    t0 = time.time()
    while (time.time() - t0) * 1000 < timeout:
        vis = pg.evaluate("() => !document.getElementById('modal').classList.contains('hidden') && !!document.querySelector('#modal-card .m-title')")
        if vis:
            return True
        st = pg.evaluate("() => { const b = window.__BR.app.battle; return b ? { paused: b.paused, result: !!b.result } : null; }")
        if st and st['paused'] and not st['result']:
            pg.click('#btn-pause')
        pg.wait_for_timeout(120)
    return False

def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        errors, reqs = [], []
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append('console.error: ' + m.text) if m.type == 'error' else None)
        pg.on('request', lambda r: reqs.append(r.url))
        pg.goto(URL)
        pg.wait_for_timeout(300)
        pg.evaluate("window.__BR.app.fixedSeed = 424242")
        B = lambda: pg.evaluate(BSTATE)

        # ---------- T1 표지 ----------
        check(pg.is_visible('#scr-title') and pg.is_visible('#btn-launch'), 'T1 표지 표시')
        shot(pg, 's01-title.png')

        # ---------- T2 지도 ----------
        pg.click('#btn-launch')
        pg.wait_for_timeout(150)
        st = pg.evaluate("() => ({ screen: window.__BR.app.screen, offers: document.querySelectorAll('#map-body .offer-main').length, steps: document.querySelectorAll('#map-route .rstep').length, leg: window.__BR.app.run.leg, b: window.__BR.app.battle })")
        check(st['screen'] == 'map' and st['offers'] == 2 and st['steps'] == 4 and st['leg'] == 0 and st['b'] is None, 'T2 지도: 항로 4칸·의뢰 2개, 전투 없음', st)
        shot(pg, 's02-map.png')

        # ---------- T3 교전 시작 (정지 상태) ----------
        pg.click('.offer-main[data-offer="0"]')
        pg.wait_for_timeout(250)
        s = B()
        check(s and s['paused'] is True and s['enemyId'] == 'cutter' and s['t'] == 0, 'T3 교전 시작: 정지 상태로 열림', s)
        check(pg.is_visible('#stage-badge') and '정지' in pg.inner_text('#stage-badge'), 'T3b 정지 배지 표시', pg.inner_text('#stage-badge'))
        shot(pg, 's03-battle-paused.png')

        # ---------- T4 재생 중에는 명령이 안 먹는다 ----------
        pg.click('#btn-pause')  # 재생
        pg.wait_for_timeout(120)
        s = B()
        check(s['paused'] is False, 'T4 재생 시작', s['paused'])
        st_before = s['station'].copy(); tg_before = [t[:2] for t in s['targets']]
        pg.click('.ctoken[data-crew="eunja"]')
        pg.click('.wcell[data-w="missile"]')
        pg.click('.pchip[data-ep="helm"]')
        pg.wait_for_timeout(80)
        s = B()
        check(s['station'] == st_before and [t[:2] for t in s['targets']] == tg_before and s['selW'] is None and s['selC'] is None,
              'T4 재생 중 크루 이동·무기 대상 클릭은 무시됨', (s['station'], s['targets'], s['selW'], s['selC']))
        check(not pg.is_hidden('#toast') and '멈춰' in pg.inner_text('#toast'), 'T4b 정지 안내 토스트', pg.inner_text('#toast'))

        # ---------- T5 정지 중 명령이 반영된다 ----------
        pg.click('#btn-pause')  # 정지
        pg.wait_for_timeout(120)
        s = B(); t_hold = s['t']
        pg.wait_for_timeout(400)
        s2 = B()
        check(s2['paused'] is True and abs(s2['t'] - t_hold) < 1e-6, 'T5 정지 중에는 시간이 흐르지 않음', (t_hold, s2['t']))
        pg.click('.ctoken[data-crew="eunja"]')
        s = B(); check(s['selC'] == 'eunja', 'T5b 크루 선택', s['selC'])
        pg.click('.ochip[data-op="shield"]')
        s = B(); check(s['station']['eunja'] == 'shield' and s['selC'] is None, 'T5c 은자 → 방어 부위 이동', s['station'])
        pg.click('.wcell[data-w="missile"]')
        s = B(); check(s['selW'] == 'missile', 'T5d 미사일 선택', s['selW'])
        pg.click('.pchip[data-ep="helm"]')
        s = B()
        miss = [t for t in s['targets'] if t[0] == 'missile'][0]
        check(miss[1] == 'helm' and s['selW'] is None, 'T5e 미사일 대상 → 적 조타', miss)

        # 드론 모드 전환
        pg.click('[data-wmode]')
        s = B(); dmode = [t for t in s['targets'] if t[0] == 'drone'][0][2]
        check(dmode == 'repair', 'T5f 드론 수리 모드 전환', dmode)
        shot(pg, 's04-battle-commands.png')
        pg.click('[data-wmode]')
        s = B(); check([t for t in s['targets'] if t[0] == 'drone'][0][2] == 'attack', 'T5g 드론 공격 모드 복귀')

        # 방어막 집중
        pg.click('#btn-focus')
        s = B(); check(s['focus'] is True, 'T5h 방어막 집중 ON', s['focus'])
        pg.click('#btn-focus')
        s = B(); check(s['focus'] is False, 'T5i 방어막 집중 OFF', s['focus'])

        # 회피 기동 (은자가 방어에 있으므로 연료 1)
        fuel0 = s['fuel']
        pg.click('#btn-dodge')
        s = B(); check(s['dodge']['queued'] is True, 'T5j 회피 기동 예약', s['dodge'])
        pg.click('#btn-pause')   # 재생 → 발동
        pg.wait_for_timeout(260)
        pg.click('#btn-pause')   # 다시 정지
        pg.wait_for_timeout(60)
        s = B()
        check(s['fuel'] == fuel0 - 1 and s['dodge']['cd'] > 0, 'T5k 회피 기동 발동: 연료 1 소모·쿨타임 시작', (s['fuel'], fuel0, s['dodge']))
        # 은자를 조타로 되돌리면 회피 연료 0
        pg.click('.ctoken[data-crew="eunja"]'); pg.click('.ochip[data-op="helm"]')
        s = B(); check(s['station']['eunja'] == 'helm', 'T5l 은자 → 조타 복귀')

        # ---------- T6 엔진 규칙 (순수 시뮬레이션) ----------
        r = pg.evaluate("""() => {
          const BR = window.__BR, out = {};
          const baseRun = () => ({ hull: 100, fuel: 5, crewHp: { muk: 30, eunja: 30, bull: 30 } });
          const mk = (enemy, seed) => new BR.Battle({ enemyId: enemy, build: BR.buildFromLevels({}), run: baseRun(), rng: BR.rng(seed || 777) });
          const run = (b, sec) => { const n = Math.round(sec * 60); for (let i = 0; i < n && !b.result; i++) { if (b.paused) b.paused = false; b.step(1 / 60); } };

          // (a) 적 무기 격파 → 사격 정지, 7.5초 뒤 30% 복구
          let b = mk('frigate', 101); b.paused = false;
          b.e.parts.weapon.hp = 1; b.damageEnemy(50, 'weapon', 'beam', 'beam', null);
          out.aDead = b.e.parts.weapon.dead;
          let s0 = b.stats.enemyShots; b.p.parts.weapon.hp = 0; // 아군 무기 끔(적 hull 유지)
          run(b, 3.0);
          out.aShotsWhileDead = b.stats.enemyShots - s0;
          out.aStillDead3s = b.e.parts.weapon.dead;
          run(b, 5.0);
          out.aRevived = !b.e.parts.weapon.dead;
          out.aReviveHp = b.e.parts.weapon.hp;
          out.aMax = b.e.parts.weapon.max;
          s0 = b.stats.enemyShots; run(b, 2.0); out.aShotsAfterRevive = b.stats.enemyShots - s0;

          // (b) 적 추진 격파 → 도주 불가 / 추진 살아있으면 도주함
          b = mk('cutter', 102); b.paused = false; b.p.parts.weapon.hp = 0;
          b.e.hull = 24; b.e.parts.engine.hp = 1; b.damageEnemy(4, 'engine', 'beam', 'beam', null);
          out.bEngineDead = b.e.parts.engine.dead;
          run(b, 6.0);
          out.bResultWithDeadEngine = b.result ? b.result.outcome : null;
          out.bDenied = b.e.flee.denied;
          b = mk('cutter', 103); b.paused = false; b.p.parts.weapon.hp = 0; b.e.hull = 20;
          run(b, 6.0);
          out.bResultWithAliveEngine = b.result ? b.result.outcome : null;

          // (c) 적 방어 격파 → 방어막 0 · 재생 정지
          b = mk('frigate', 104); b.paused = false; b.p.parts.weapon.hp = 0; b.e.shield = 25;
          b.e.parts.shield.hp = 1; b.damageEnemy(50, 'shield', 'beam', 'beam', null);
          out.cShieldAfterBreak = b.e.shield;
          run(b, 2.0);
          out.cShieldLater = b.e.shield;

          // (d) 적 조타 격파 → 적 회피 0
          b = mk('frigate', 105);
          out.dEvadeBefore = b.enemyEvade();
          b.e.parts.helm.hp = 1; b.damageEnemy(50, 'helm', 'beam', 'beam', null);
          out.dEvadeAfter = b.enemyEvade();

          // (e) 아군 추진 격파 → 회피 불가
          b = mk('frigate', 106); b.p.parts.engine.hp = 0;
          out.eDodgeCmd = b.cmdQueueDodge().ok;

          // (f) 아군 무기 격파 → 충전 0 · 발사 정지
          b = mk('frigate', 107); b.paused = false; b.p.parts.weapon.hp = 0;
          out.fChargeMult = b.weaponChargeMult();
          let ps = b.stats.playerShots; run(b, 1.5);
          out.fShots = b.stats.playerShots - ps;
          out.fDroneOn = b.droneOn;

          // (g) 크루가 있는 부위가 맞으면 크루도 다친다
          b = mk('frigate', 108);
          b.p.shield = 0; const bh = b.p.crew.bull.hp, ph = b.p.parts.weapon.hp, hull0 = b.p.hull;
          b.damagePlayer(20, 'weapon', 'shell', 'gun');
          out.gCrewHpDrop = bh - b.p.crew.bull.hp;
          out.gPartHpDrop = ph - b.p.parts.weapon.hp;
          out.gHullDrop = hull0 - b.p.hull;

          // (h) 묵(기관장) 수리
          b = mk('frigate', 109); b.paused = false; b.p.parts.weapon.hp = 0; // 적 사격 피해 방지용 아님(적은 계속 쏨) — 대신 시간만 재
          b = mk('frigate', 110); b.paused = false; b.p.parts.weapon.hp = 0;
          b.p.station.muk = 'engine'; b.p.parts.engine.hp = 10; b.e.hull = 9999; b.e.hullMax = 9999;
          b.p.hull = 50; const ehp = b.p.parts.engine.hp, hh0 = b.p.hull;
          run(b, 2.0);
          out.hEngineRepair = +(b.p.parts.engine.hp - ehp).toFixed(1);
          out.hHullRepair = +(b.p.hull - hh0).toFixed(1);

          // (i) 아군 부위 격파 → 자동 정지
          b = mk('frigate', 111); b.paused = false; b.p.parts.weapon.hp = 0;
          b.p.shield = 0; b.p.parts.shield.hp = 1; b.damagePlayer(30, 'shield', 'shell', 'gun');
          out.iShieldDead = b.p.parts.shield.hp;
          out.iAutoPaused = b.autoPaused; out.iPaused = b.paused;

          // (j) 방어막 집중 → 재생 ×2
          b = mk('frigate', 112);
          out.jRegenBase = b.shieldRegenRate();
          out.jChargeMultBase = b.weaponChargeMult();
          b.cmdToggleFocus();
          out.jRegenFocus = b.shieldRegenRate();
          out.jChargeMultFocus = b.weaponChargeMult();

          // (k) 무모한 돌격: 연료 있으면 잠김, 연료 0 / 보스면 해방
          b = mk('frigate', 113);
          out.kBlockedWithFuel = b.cmdToggleCharge().ok;
          b.p.fuel = 0; out.kDesperate = b.isDesperate();
          out.kOkAtZeroFuel = b.cmdToggleCharge().ok; out.kChargeOn = b.p.charge;
          out.kChargeDmg = b.weaponDmg(BR.WEAPON_BY_ID.auto);
          b.p.charge = false; out.kDmgBase = b.weaponDmg(BR.WEAPON_BY_ID.auto);
          out.kChargeMult = b.weaponChargeMult();
          b.p.charge = true; out.kChargeMult2 = b.weaponChargeMult();
          b.p.charge = false;
          b.commands = null;
          b.p.fuel = 5;
          let bb = mk('boss', 114);
          out.kBossDesperate = bb.isDesperate();
          out.kBossChargeOk = bb.cmdToggleCharge().ok;

          // (l) 도주: 평시 가능(연료 3, 2.4초) / 보스 불가
          b = mk('frigate', 115); b.paused = false; b.p.parts.weapon.hp = 0; b.e.hull = 9999; b.e.hullMax = 9999;
          const rr = b.cmdStartRetreat();
          out.lRetreatOk = rr.ok; out.lFuelAfter = b.p.fuel;
          run(b, 2.6);
          out.lOutcome = b.result ? b.result.outcome : null;
          bb = mk('boss', 116);
          out.lBossRetreatOk = bb.cmdStartRetreat().ok;
          out.lRetreatNeedsFuel = (() => { let b3 = mk('frigate', 117); b3.p.fuel = 2; return b3.cmdStartRetreat().ok; })();

          // (m) 보스 3페이즈
          b = mk('boss', 118); b.paused = false;
          out.mPhase0 = b.e.phase;
          b.e.hull = b.e.hullMax * 0.60; run(b, 0.05);
          out.mPhase2 = b.e.phase; out.mAutoPausePhase = b.autoPaused;
          b.paused = false; b.e.hull = b.e.hullMax * 0.30; run(b, 0.05);
          out.mPhase3 = b.e.phase;
          out.mParts = b.e.order.length;

          // (n) 적 조준이 드러나 있다
          b = mk('frigate', 119);
          out.nAim = b.e.weapons.map(w => w.aim);
          out.nAimValid = b.e.weapons.every(w => BR.PART_ORDER.indexOf(w.aim) >= 0);

          // (o) 적 도주 중 추진 격파 → 도주 취소
          b = mk('cutter', 120); b.paused = false; b.p.parts.weapon.hp = 0; b.e.hull = 20;
          run(b, 0.5); // 도주 시작 대기
          out.oCharging = b.e.flee.charging;
          b.e.parts.engine.hp = 1; b.damageEnemy(4, 'engine', 'beam', 'beam', null);
          run(b, 0.1);
          out.oCanceled = !b.e.flee.charging && !b.result;
          return out;
        }""")
        check(r['aDead'] is True and r['aShotsWhileDead'] == 0 and r['aStillDead3s'] is True, 'T6a 적 무기 격파 → 적 사격 정지', r['aShotsWhileDead'])
        check(r['aRevived'] and abs(r['aReviveHp'] / r['aMax'] - 0.3) < 0.02 and r['aShotsAfterRevive'] > 0, 'T6a2 적 무기 7.5초 뒤 30% 복구 후 재사격', (r['aRevived'], r['aReviveHp'], r['aMax'], r['aShotsAfterRevive']))
        check(r['bEngineDead'] and r['bResultWithDeadEngine'] is None and r['bDenied'] is True, 'T6b 적 추진 격파 → 도주 불가', (r['bResultWithDeadEngine'], r['bDenied']))
        check(r['bResultWithAliveEngine'] == 'fled', 'T6b2 적 추진 생존 시 도주함', r['bResultWithAliveEngine'])
        check(r['cShieldAfterBreak'] == 0 and r['cShieldLater'] == 0, 'T6c 적 방어 격파 → 방어막 0·재생 정지', (r['cShieldAfterBreak'], r['cShieldLater']))
        check(r['dEvadeBefore'] > 0 and r['dEvadeAfter'] == 0, 'T6d 적 조타 격파 → 적 회피 0', (r['dEvadeBefore'], r['dEvadeAfter']))
        check(r['eDodgeCmd'] is False, 'T6e 아군 추진 격파 → 회피 불가', r['eDodgeCmd'])
        check(r['fChargeMult'] == 0 and r['fShots'] == 0 and r['fDroneOn'] is False, 'T6f 아군 무기 격파 → 무기·드론 정지', r)
        check(r['gCrewHpDrop'] > 5 and r['gPartHpDrop'] == 20 and r['gHullDrop'] == 10, 'T6g 부위 피격 시 크루도 다친다', (r['gCrewHpDrop'], r['gPartHpDrop'], r['gHullDrop']))
        check(3.0 < r['hEngineRepair'] < 5.0 and 1.0 < r['hHullRepair'] < 1.8, 'T6h 묵: 있는 부위 수리 + 추진이면 선체 회복', (r['hEngineRepair'], r['hHullRepair']))
        check(r['iShieldDead'] == 0 and r['iAutoPaused'] == 'part' and r['iPaused'] is True, 'T6i 아군 부위 격파 → 자동 정지', r)
        check(abs(r['jRegenFocus'] / r['jRegenBase'] - 2.0) < 0.01 and abs(r['jChargeMultFocus'] / r['jChargeMultBase'] - 0.70) < 0.01, 'T6j 방어막 집중: 재생 ×2 · 무기 충전 −30%', (r['jRegenBase'], r['jRegenFocus'], r['jChargeMultBase'], r['jChargeMultFocus']))
        check(r['kBlockedWithFuel'] is False and r['kDesperate'] is True and r['kOkAtZeroFuel'] is True and r['kChargeOn'] is True, 'T6k 돌격: 연료 있으면 잠김, 연료 0이면 해방', r)
        check(abs(r['kChargeDmg'] / r['kDmgBase'] - 1.25) < 0.01 and abs(r['kChargeMult2'] / r['kChargeMult'] - 1.40) < 0.01, 'T6k2 돌격: 피해 +25% · 연사 +40%', (r['kChargeDmg'], r['kDmgBase'], r['kChargeMult'], r['kChargeMult2']))
        check(r['kBossDesperate'] is True and r['kBossChargeOk'] is True, 'T6k3 보스전은 물러설 데 없음 → 돌격 해방', r)
        check(r['lRetreatOk'] is True and r['lFuelAfter'] == 2 and r['lOutcome'] == 'retreat', 'T6l 도주: 연료 3 · 2.4초 → 교전 회피', r)
        check(r['lBossRetreatOk'] is False and r['lRetreatNeedsFuel'] is False, 'T6l2 도주 불가: 보스 / 연료 부족', (r['lBossRetreatOk'], r['lRetreatNeedsFuel']))
        check(r['mPhase0'] == 1 and r['mPhase2'] == 2 and r['mAutoPausePhase'] == 'phase' and r['mPhase3'] == 3 and r['mParts'] == 6, 'T6m 보스 3페이즈 전환 + 자동 정지 + 부위 6', r)
        check(r['nAimValid'] and len(r['nAim']) == 2, 'T6n 적 조준이 부위로 드러나 있다', r['nAim'])
        check(r['oCharging'] is True and r['oCanceled'] is True, 'T6o 도주 중 추진 격파 → 도주 취소', r)

        # ---------- T7 패배 경로 (UI) ----------
        pg.evaluate("() => { const A = window.__BR.app; A.run.scrapRun = 5; A.save.scrap = 5; }")
        pg.evaluate("""() => { const b = window.__BR.app.battle; if (!b.paused) b.pause(); b.p.hull = 0.5; b.p.shield = 0; b.damagePlayer(9, 'shield', 'shell', 'gun'); b.checkEnd(); }""")
        pg.wait_for_timeout(1400)
        check(pg.is_visible('#modal') and '선체 침몰' in pg.inner_text('#modal-card'), 'T7 패배 → 결산 모달(선체 침몰)', pg.inner_text('#modal-card')[:60])
        txt = pg.inner_text('#modal-card')
        sc = pg.evaluate("() => window.__BR.app.save.scrap")
        check(sc == 2 and '−3' in txt and '이번 판 +5' in txt.replace(' ', ' '), 'T7b 패배: 번 부품 5의 절반(3) 소실 → 2 보존', (sc, txt[:120]))
        shot(pg, 's05-defeat.png')
        pg.click('#m-d-again')
        pg.wait_for_timeout(150)
        st = pg.evaluate("() => ({ screen: window.__BR.app.screen, leg: window.__BR.app.run.leg, hull: window.__BR.app.run.hull })")
        check(st['screen'] == 'map' and st['leg'] == 0 and st['hull'] == st['hull'] if isinstance(st, dict) else False, 'T7c 다시 출항 → 1단계부터', st)

        # ---------- T8 승리 → 보상 → 개조 → 다음 노드 ----------
        pg.click('.offer-main[data-offer="0"]')
        pg.wait_for_timeout(200)
        pg.evaluate("() => { const b = window.__BR.app.battle; b.e.hull = 1; b.e.parts.shield.hp = 0; b.e.shield = 0; b.p.parts.weapon.hp = 99; }")
        pg.click('#btn-pause')  # 재생
        ok = wait_modal(pg, 12000)
        check(ok, 'T8 보상 모달 표시', ok)
        title = pg.inner_text('#modal-card .m-title')
        check('격파 — 초계정' in title, 'T8 승리 → 보상 모달', title)
        txt = pg.inner_text('#modal-card')
        check('+120' in txt and '+2' in txt, 'T8b 현상금 +120 · 부품 +2', txt[:140])
        shot(pg, 's06-reward.png')
        pg.click('#m-next')
        pg.wait_for_timeout(150)
        check('정비·개조' in pg.inner_text('#modal-card .m-title'), 'T8c 개조 화면 진입')
        shot(pg, 's07-refit.png')
        scrap_before = pg.evaluate("() => window.__BR.app.save.scrap")
        pg.click('[data-buy="hull"]')
        pg.wait_for_timeout(100)
        lv = pg.evaluate("() => ({ levels: window.__BR.app.save.levels, scrap: window.__BR.app.save.scrap })")
        check(lv['levels'].get('hull') == 1 and lv['scrap'] == scrap_before - 2, 'T8d 장갑판 개조 구매 → 부품 2 소모', (scrap_before, lv))
        pg.click('#m-refit-close')
        pg.wait_for_timeout(150)
        st = pg.evaluate("() => ({ screen: window.__BR.app.screen, leg: window.__BR.app.run.leg, hull: window.__BR.app.run.hull, hullMax: window.__BR.app.run.build.hullMax, fuel: window.__BR.app.run.fuel, donestep: !!document.querySelector('#map-route .rstep.done') })")
        check(st['screen'] == 'map' and st['leg'] == 1 and st['donestep'] is True and st['hullMax'] == 114, 'T8e 다음 노드 → 지도(2단계), 장갑판 반영', st)

        # ---------- T9 우회 ----------
        fuel0 = pg.evaluate("() => window.__BR.app.run.fuel")
        pg.click('.offer-skip[data-skip="1"]')
        pg.wait_for_timeout(120)
        st = pg.evaluate("() => ({ leg: window.__BR.app.run.leg, fuel: window.__BR.app.run.fuel, bounty: window.__BR.app.run.bounty, skipped: window.__BR.app.run.skipped })")
        check(st['leg'] == 2 and st['fuel'] == fuel0 - 2 and st['skipped'] == 1 and st['bounty'] == 120, 'T9 우회: 연료 −2 · 현상금 0 · 다음 단계', st)
        pg.evaluate("() => { window.__BR.app.run.fuel = 1; }")
        pg.evaluate("() => window.__BR.ui.renderMap()")
        pg.click('.offer-skip[data-skip="0"]')
        pg.wait_for_timeout(80)
        st2 = pg.evaluate("() => ({ leg: window.__BR.app.run.leg, fuel: window.__BR.app.run.fuel })")
        check(st2['leg'] == 2 and st2['fuel'] == 1, 'T9b 연료 부족 시 우회 거부', st2)
        pg.evaluate("() => { window.__BR.app.run.fuel = 5; window.__BR.app.save.scrap = 0; }")
        shot(pg, 's08-map-later.png')

        # ---------- T10 도주 (UI) ----------
        pg.evaluate("() => window.__BR.ui.renderMap()")
        pg.click('.offer-main[data-offer="0"]')   # 해적 호위함
        pg.wait_for_timeout(200)
        s = B(); check(s['enemyId'] == 'frigate', 'T10 해적 호위함 교전 시작', s['enemyId'])
        fuel0 = s['fuel']
        pg.click('#btn-retreat')
        pg.wait_for_timeout(80)
        s = B()
        check(s['retreat']['charging'] is True and s['fuel'] == fuel0 - 3, 'T10b 도주 명령: 연료 3 소모·이탈 기동', (s['retreat'], s['fuel'], fuel0))
        shot(pg, 's09-retreat-charging.png')
        pg.click('#btn-pause')
        ok = wait_modal(pg, 12000)
        check(ok, 'T10c 도주 완료 모달 표시', ok)
        title = pg.inner_text('#modal-card .m-title')
        check('교전 회피' in title, 'T10c 도주 완료 → 교전 회피 모달', title)
        txt = pg.inner_text('#modal-card')
        check('현상금 0' in txt and '부품 0' in txt, 'T10d 도주 보상 0 (현상금·부품)', txt[:140])
        shot(pg, 's10-retreat.png')
        pg.click('#m-r-next')
        pg.wait_for_timeout(150)
        st = pg.evaluate("() => ({ screen: window.__BR.app.screen, leg: window.__BR.app.run.leg, bounty: window.__BR.app.run.bounty, retreated: window.__BR.app.run.retreated })")
        check(st['screen'] == 'map' and st['leg'] == 3 and st['retreated'] == 1 and st['bounty'] == 120, 'T10e 도주 후 다음 노드(보스)로', st)

        # ---------- T11 보스: 우회 불가·돌격 해방·3페이즈 ----------
        st = pg.evaluate("() => document.querySelectorAll('.offer-skip.off').length")
        check(st == 1, 'T11 보스 단계 우회 버튼 잠김', st)
        shot(pg, 's11-map-boss.png')
        pg.click('.offer-main[data-offer="0"]')
        pg.wait_for_timeout(250)
        s = B()
        check(s['enemyId'] == 'boss' and s['desperate'] is True, 'T11b 보스 교전: 물러설 데 없음 상태', s['desperate'])
        chips = pg.evaluate("() => document.querySelectorAll('#e-parts .pchip').length")
        check(chips == 6, 'T11c 보스 부위 6칸', chips)
        shot(pg, 's12-boss-paused.png')
        pg.click('#btn-charge')
        pg.wait_for_timeout(80)
        s = B(); check(s['charge'] is True, 'T11d 무모한 돌격 해방·발동', s['charge'])
        shot(pg, 's13-boss-charge.png')
        pg.evaluate("() => { const b = window.__BR.app.battle; b.e.hull = b.e.hullMax * 0.60; b.e.parts.shield.hp = 0; }")
        pg.click('#btn-pause')   # 재생 → 페이즈 2 → 자동 정지
        pg.wait_for_timeout(400)
        s = B(); ph = pg.evaluate("() => window.__BR.app.battle.e.phase")
        check(ph == 2 and s['paused'] is True and s['autoPaused'] == 'phase', 'T11e 보스 2페이즈 → 자동 정지', (ph, s['autoPaused']))
        check('자동 정지' in pg.inner_text('#stage-badge'), 'T11f 자동 정지 배지 문구', pg.inner_text('#stage-badge'))
        # 전열 소사 예고(강제로 충전 상태) → 화면 표시
        pg.evaluate("() => { const b = window.__BR.app.battle; b.e.volley.cd = 0.01; }")
        pg.click('#btn-pause'); pg.wait_for_timeout(200)
        s = B()
        vol = pg.evaluate("() => { const b = window.__BR.app.battle; return { ch: b.e.volley.charging, aim: b.e.volley.aim, paused: b.paused, auto: b.autoPaused }; }")
        check(vol['ch'] > 0 and vol['auto'] == 'volley' and vol['paused'] is True, 'T11g 전열 소사 예고 → 자동 정지', vol)
        shot(pg, 's14-boss-volley.png')

        # ---------- T12 보스 격파 → 항로 완료 ----------
        pg.evaluate("() => { const b = window.__BR.app.battle; b.p.charge = false; b.e.volley.charging = 0; b.e.hull = 2; b.p.hull = 60; }")
        pg.click('#btn-pause')
        ok = wait_modal(pg, 12000)
        check(ok, 'T12 보스 격파 모달 표시', ok)
        title = pg.inner_text('#modal-card .m-title')
        check('격파 — 보스 순양함' in title and '항로 완료' in title, 'T12 보스 격파 모달', title)
        pg.click('#m-next')
        pg.wait_for_timeout(120)
        pg.click('#m-refit-close')   # '항로 결산 →'
        pg.wait_for_timeout(120)
        title = pg.inner_text('#modal-card .m-title')
        txt = pg.inner_text('#modal-card')
        check('항로 완료' in title, 'T12b 항로 완료 결산', title)
        check('현상금' in txt and '걸린 시간' in txt, 'T12c 결산에 현상금·소요 시간', txt[:160])
        st = pg.evaluate("() => ({ clears: window.__BR.app.save.best.clears, bounty: window.__BR.app.save.best.bounty })")
        check(st['clears'] == 1, 'T12d 완주 기록 저장', st)
        shot(pg, 's15-victory.png')
        pg.click('#m-v-again')
        pg.wait_for_timeout(150)
        st = pg.evaluate("() => ({ screen: window.__BR.app.screen, leg: window.__BR.app.run.leg, scrap: window.__BR.app.save.scrap, levels: window.__BR.app.save.levels })")
        check(st['screen'] == 'map' and st['leg'] == 0 and st['levels'].get('hull') == 1, 'T12e 새 항로 출항(개조 유지)', st)

        # ---------- T13 새로고침·저장 ----------
        pg.reload()
        pg.wait_for_timeout(300)
        st = pg.evaluate("() => ({ screen: window.__BR.app.screen, lv: window.__BR.app.save.levels, title: document.getElementById('title-save').textContent })")
        check(st['screen'] == 'title' and st['lv'].get('hull') == 1 and '보유 부품' in st['title'], 'T13 새로고침 → 표지, 저장(개조) 유지', st)

        # ---------- T14 외부 요청 없음 / 오류 없음 ----------
        ext = [u for u in reqs if not u.startswith('file://')]
        check(len(ext) == 0, 'T14 외부 네트워크 요청 0 (오프라인 동작)', ext[:5])
        check(len(errors) == 0, 'T15 콘솔·페이지 오류 0', errors[:5])

        browser.close()

    fails = [r for r in RESULTS if not r[0]]
    print('\n===== 결과: %d/%d PASS, %d FAIL =====' % (len(RESULTS) - len(fails), len(RESULTS), len(fails)))
    for ok, name, detail in RESULTS:
        if not ok:
            print('  FAIL', name, '—', detail)
    return 1 if fails else 0

if __name__ == '__main__':
    sys.exit(main())
