"""현상금 항로 — 밸런스 시뮬레이션 (봇이 엔진을 직접 돌린다; 렌더 없음).

사용: python3 test/sim.py [n_seeds] [levels_json]
"""
import sys, os, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
BOT = os.path.join(ROOT, 'test', 'bot.js')

SIM_JS = r"""
(args) => {
  const BR = window.__BR;
  const out = [];
  for (const seed of args.seeds) {
    const levels = args.levels || {};
    const build = BR.buildFromLevels(levels);
    const run = { hull: build.hullMax, fuel: build.fuelMax, crewHp: { muk: 30, eunja: 30, bull: 30 } };
    const log = { seed: seed, nodes: [], bounty: 0, scrap: 0, result: null };
    let leg = 0;
    while (leg < 4) {
      const offers = BR.ROUTE.legs[leg].offers;
      const pick = args.picks[leg];
      const enemyId = offers[Math.min(pick, offers.length - 1)].enemy;
      const b = new BR.Battle({ enemyId: enemyId, build: build, run: run, rng: BR.rng(seed + leg * 7919) });
      let guard = 0, decisions = 0;
      while (!b.result && guard < 60 * 240) {
        if (b.paused) { window.BRBOT.decide(b, args.bot || {}); decisions++; b.resume(); }
        b.step(1 / 60); guard++;
      }
      const res = b.result;
      if (!res) { log.nodes.push({ leg: leg, enemy: enemyId, outcome: 'timeout', t: b.t }); log.result = 'timeout'; break; }
      const d = BR.ENEMIES[enemyId];
      log.nodes.push({ leg: leg, enemy: enemyId, outcome: res.outcome, t: +b.t.toFixed(1), hull: res.hull, hullMax: res.hullMax, hullLost: res.hullLost, fuel: res.fuel, decisions: decisions, cause: res.cause, breaks: res.breaks.length });
      if (res.outcome === 'lose') { log.result = 'lose'; break; }
      if (res.outcome === 'win') { log.bounty += d.bounty; log.scrap += d.scrap; BR.applyWinRecovery(run, build); }
      else if (res.outcome === 'fled') { log.bounty += Math.round(d.bounty * 0.5); log.scrap += Math.max(1, Math.floor(d.scrap * 0.5)); }
      else if (res.outcome === 'retreat') { /* no reward */ }
      leg++;
    }
    if (log.result == null) log.result = 'clear';
    log.hullEnd = Math.round(run.hull); log.fuelEnd = run.fuel;
    log.simT = +log.nodes.reduce((a, n) => a + (n.t || 0), 0).toFixed(1);
    log.decisions = log.nodes.reduce((a, n) => a + (n.decisions || 0), 0);
    out.push(log);
  }
  return out;
}
"""

def run_sim(n=30, levels=None, picks=(0, 1, 1, 0), bot=None, verbose=True):
    levels = levels or {}
    bot = bot or {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': 360, 'height': 740})
        pg.goto(URL)
        pg.wait_for_timeout(200)
        pg.add_script_tag(path=BOT)
        seeds = [1000 + i * 37 for i in range(n)]
        res = pg.evaluate(SIM_JS, {'seeds': seeds, 'levels': levels, 'picks': list(picks), 'bot': bot})
        b.close()
    if verbose:
        clears = sum(1 for r in res if r['result'] == 'clear')
        loses = sum(1 for r in res if r['result'] == 'lose')
        timeouts = sum(1 for r in res if r['result'] == 'timeout')
        node_stats = {}
        for r in res:
            for nd in r['nodes']:
                k = nd['enemy']
                node_stats.setdefault(k, []).append(nd)
        print(f"seeds={n} picks={picks} levels={levels} bot={bot}")
        print(f"  결과: 완주 {clears} / 패배 {loses} / 타임아웃 {timeouts}")
        for en, arr in node_stats.items():
            outs = {}
            for a in arr:
                outs[a['outcome']] = outs.get(a['outcome'], 0) + 1
            ts = [a['t'] for a in arr if a.get('t') is not None]
            hl = [a.get('hullLost', 0) for a in arr]
            print(f"  {en:9s} n={len(arr):3d} {outs} t_avg={sum(ts)/max(1,len(ts)):.1f}s t_max={max(ts) if ts else 0:.1f}s hullLost_avg={sum(hl)/max(1,len(hl)):.1f}")
        sims = [r['simT'] for r in res if r['result'] == 'clear']
        if sims:
            print(f"  완주 시 교전 simT avg={sum(sims)/len(sims):.1f}s min={min(sims):.1f} max={max(sims):.1f}")
        print(f"  전체 평균 교전 시간 {sum(r['simT'] for r in res)/len(res):.1f}s · 평균 결정 수 {sum(r['decisions'] for r in res)/len(res):.0f}")
        print(f"  현상금 avg={sum(r['bounty'] for r in res)/len(res):.0f} · 부품 avg={sum(r['scrap'] for r in res)/len(res):.1f}")
    return res

if __name__ == '__main__':
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    levels = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
    picks = tuple(json.loads(sys.argv[3])) if len(sys.argv) > 3 else (0, 1, 1, 0)
    bot = json.loads(sys.argv[4]) if len(sys.argv) > 4 else {}
    run_sim(n, levels, picks, bot)
