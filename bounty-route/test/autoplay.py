"""현상금 항로 — UI 자동 플레이 (진짜 탭으로 항로 완주/패배까지; 벽시계 판 길이 실측).

사람처럼: 재생 중 0.7초쯤 지켜보다 정지 버튼을 눌러 멈추고, DOM 칩을 탭해 명령을 넣고, 다시 재생.
사용: python3 test/autoplay.py [max_runs] [naive(0/1)]
"""
import sys, os, json, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
SHOTS = os.path.join(ROOT, 'screens')
os.makedirs(SHOTS, exist_ok=True)
BOT = os.path.join(ROOT, 'test', 'bot.js')

STATE_JS = """() => {
  const A = window.__BR.app, b = A.battle, R = A.run;
  if (!b) return { screen: A.screen, leg: R ? R.leg : null };
  const e = b.e, p = b.p;
  const eAlive = {}; e.order.forEach(id => eAlive[id] = !e.parts[id].dead);
  const eShort = {}; e.order.forEach(id => eShort[id] = e.parts[id].short);
  return {
    screen: A.screen, paused: b.paused, result: b.result ? b.result.outcome : null, t: b.t,
    enemy: b.enemyId, leg: R ? R.leg : null, hull: p.hull, hullMax: p.hullMax, fuel: p.fuel,
    shield: p.shield, eHull: e.hull, eShield: e.shield, phase: e.phase,
    station: Object.assign({}, p.station),
    crewDown: { muk: p.crew.muk.down, eunja: p.crew.eunja.down, bull: p.crew.bull.down },
    targets: p.weapons.map(w => [w.id, w.target, w.droneMode]),
    focus: p.focus, charge: p.charge, desperate: b.isDesperate(),
    dodge: { cd: p.dodge.cd, queued: p.dodge.queued, active: p.dodge.active },
    retreat: { charging: p.retreat.charging, t: p.retreat.t },
    eAlive: eAlive, eShort: eShort, autoPaused: b.autoPaused,
    scrap: A.save.scrap, levelSum: Object.values(A.save.levels).reduce((a, c) => a + c, 0)
  };
}"""
PLAN_JS = "() => window.BRBOT.plan(window.__BR.app.battle, window.__BR_AUTO_OPTS || {})"
MODAL_VIS = "() => !document.getElementById('modal').classList.contains('hidden') && !!document.querySelector('#modal-card .m-title')"

BUY_ORDER = ['hull', 'shield', 'auto', 'missile', 'fuel', 'plating', 'beam', 'drone', 'aim', 'repair']

def wait_modal(pg, timeout=15000):
    t0 = time.time()
    while (time.time() - t0) * 1000 < timeout:
        if pg.evaluate(MODAL_VIS):
            return True
        st = pg.evaluate("() => { const b = window.__BR.app.battle; return b ? { paused: b.paused, result: !!b.result } : { paused: false, result: false }; }")
        if st['paused'] and not st['result']:
            pg.click('#btn-pause')
        pg.wait_for_timeout(90)
    return False

def act(pg, plan, s):
    for cid in ('muk', 'eunja', 'bull'):
        tgt = plan['crew'].get(cid)
        if tgt and s['station'].get(cid) != tgt:
            pg.click('.ctoken[data-crew="%s"]' % cid)
            pg.click('.ochip[data-op="%s"]' % tgt)
    for (wid, cur, mode) in s['targets']:
        tgt = plan['targets'].get(wid)
        if tgt and cur != tgt and s['eAlive'].get(tgt):
            pg.click('.wcell[data-w="%s"]' % wid)
            pg.click('.pchip[data-ep="%s"]' % tgt)
    for (wid, cur, mode) in s['targets']:
        if wid == 'drone' and mode != plan['droneMode']:
            pg.click('[data-wmode]')
    if plan['focus'] != s['focus'] and s['eAlive'] and s['targets']:
        pg.click('#btn-focus')
    if plan['charge'] != s['charge'] and s['desperate']:
        pg.click('#btn-charge')
    if plan['dodge'] and not s['dodge']['queued']:
        pg.click('#btn-dodge')
    if plan.get('retreat') and not s['retreat']['charging']:
        pg.click('#btn-retreat')

def buy_all(pg):
    bought = []
    for _ in range(20):
        cand = pg.evaluate("() => Array.from(document.querySelectorAll('.upg-buy:not(:disabled)')).map(b => b.getAttribute('data-buy'))")
        if not cand:
            break
        pick = None
        for pref in BUY_ORDER:
            if pref in cand:
                pick = pref; break
        if pick is None:
            pick = cand[0]
        pg.click('.upg-buy[data-buy="%s"]' % pick)
        pg.wait_for_timeout(40)
        bought.append(pick)
    return bought

def autoplay(max_runs=3, naive=False):
    opts = {'naive': True} if naive else {}
    report = {'runs': [], 'battles': [], 'total_wall': 0}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.goto(URL)
        pg.wait_for_timeout(300)
        pg.add_script_tag(path=BOT)
        pg.evaluate("(o) => { window.__BR_AUTO_OPTS = o; }", opts)
        t_all = time.time()
        pg.click('#btn-launch'); pg.wait_for_timeout(180)
        shots_done = set()
        for run_no in range(1, max_runs + 1):
            run_info = {'no': run_no, 't0': time.time(), 'outcome': None, 'legs': []}
            while True:
                st = pg.evaluate(STATE_JS)
                if st['screen'] == 'map':
                    leg = st['leg']
                    pick = [0, 1, 1, 0][min(leg, 3)]
                    pg.click('.offer-main[data-offer="%d"]' % pick)
                    pg.wait_for_timeout(160)
                    st = pg.evaluate(STATE_JS)
                # ---- battle ----
                enemy = st['enemy']
                b_start = time.time(); decisions = 0
                if enemy not in shots_done:
                    pg.wait_for_timeout(120)
                    pg.screenshot(path=os.path.join(SHOTS, 'auto-battle-%s.png' % enemy))
                    shots_done.add(enemy)
                safety = time.time()
                while True:
                    s = pg.evaluate(STATE_JS)
                    if s['result']:
                        break
                    if not s['paused']:
                        pg.wait_for_timeout(700)
                        s = pg.evaluate(STATE_JS)
                        if s['result'] or s['paused']:
                            continue
                        pg.click('#btn-pause')   # 사람처럼 잠깐 보고 멈춘다
                        continue
                    # paused → plan + act
                    plan = pg.evaluate(PLAN_JS)
                    decisions += 1
                    act(pg, plan, s)
                    if time.time() - safety > 200:
                        raise RuntimeError('battle stuck')
                    pg.click('#btn-pause')   # 재생
                b_end = time.time()
                ok = wait_modal(pg, 20000)
                if not ok:
                    raise RuntimeError('modal timeout after battle (enemy=%s)' % enemy)
                title = pg.inner_text('#modal-card .m-title')
                s = pg.evaluate(STATE_JS)
                bt = {'run': run_no, 'enemy': enemy, 'title': title, 'sim_t': round(b_end - b_start - 0.0, 1), 'wall_s': round(b_end - b_start, 1),
                      'decisions': decisions, 'hull': round(st['hull']), 'phase': st['phase']}
                simt = pg.evaluate("() => window.__BR.app.battle ? +window.__BR.app.battle.t.toFixed(1) : null")
                bt['sim_t'] = simt
                report['battles'].append(bt)
                run_info['legs'].append(bt)
                print('  [run %d] %-14s sim %.1fs wall %.1fs 결정 %d | %s' % (run_no, enemy, bt['sim_t'] or -1, bt['wall_s'], decisions, title))
                pg.screenshot(path=os.path.join(SHOTS, 'auto-modal-%s.png' % ('defeat' if '침몰' in title else 'victory' if '항로 완료' == title.strip() else enemy)))

                if '선체 침몰' in title:
                    run_info['outcome'] = 'lose'
                    bought = []
                    if pg.query_selector('#m-d-refit'):
                        pg.click('#m-d-refit'); pg.wait_for_timeout(120)
                        bought = buy_all(pg)
                        pg.click('#m-refit-close'); pg.wait_for_timeout(120)
                    run_info['bought'] = bought
                    pg.click('#m-d-again'); pg.wait_for_timeout(180)
                    break
                if title.strip() == '항로 완료':
                    run_info['outcome'] = 'clear'
                    pg.screenshot(path=os.path.join(SHOTS, 'auto-victory.png'))
                    pg.click('#m-v-again'); pg.wait_for_timeout(180)
                    break
                if '교전 회피' in title:
                    pg.click('#m-r-next'); pg.wait_for_timeout(180)
                    continue
                # reward card
                pg.click('#m-next'); pg.wait_for_timeout(150)
                bought = buy_all(pg)
                run_info.setdefault('bought', []).extend(bought)
                close_btn = pg.inner_text('#m-refit-close')
                pg.click('#m-refit-close'); pg.wait_for_timeout(180)
                if pg.evaluate(MODAL_VIS):
                    t2 = pg.inner_text('#modal-card .m-title')
                    if t2.strip() == '항로 완료':
                        run_info['outcome'] = 'clear'
                        pg.screenshot(path=os.path.join(SHOTS, 'auto-victory.png'))
                        pg.click('#m-v-again'); pg.wait_for_timeout(180)
                        break
                    # e.g. defeat? unlikely
            run_info['wall'] = round(time.time() - run_info['t0'], 1)
            report['runs'].append(run_info)
            print('  run %d -> %s · wall %.0fs · bought %s' % (run_no, run_info['outcome'], run_info['wall'], run_info.get('bought')))
        report['total_wall'] = round(time.time() - t_all, 1)
        report['errors'] = errors
        browser.close()
    return report

if __name__ == '__main__':
    max_runs = int(sys.argv[1]) if len(sys.argv) > 1 else 3
    naive = bool(int(sys.argv[2])) if len(sys.argv) > 2 else False
    rep = autoplay(max_runs, naive)
    print('\n===== 자동 플레이 요약 (naive=%s) =====' % naive)
    for r in rep['runs']:
        print(' run %d: %s, wall %.0fs, legs: %s' % (r['no'], r['outcome'], r['wall'], [(b['enemy'], b.get('sim_t'), b['wall_s']) for b in r['legs']]))
    print(' total wall %.0fs · errors %s' % (rep['total_wall'], rep['errors']))
    json.dump(rep, open(os.path.join(ROOT, 'test', 'autoplay_report.json'), 'w'), ensure_ascii=False, indent=1)
