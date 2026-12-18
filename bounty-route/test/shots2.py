"""현상금 항로 — 적선별 화면 스크린숏 (360×740 dp, dpr 2). debug로 해당 단계에서 바로 교전을 연다."""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
SHOTS = os.path.join(ROOT, 'screens')

def jump(pg, leg, offer):
    pg.evaluate("""([leg, offer]) => {
      const A = window.__BR.app; const BR = window.__BR;
      if (!A.run) { window.__BR.ui.newRun(); }
      A.run.leg = leg; A.run.hull = A.run.build.hullMax; A.run.fuel = A.run.build.fuelMax;
      window.__BR.ui.renderMap();
      document.querySelectorAll('#map-body .offer-main')[offer].click();
    }""", [leg, offer])
    pg.wait_for_timeout(300)

def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(URL); pg.wait_for_timeout(300)
        pg.evaluate("window.__BR.app.fixedSeed = 777; window.__BR.app.save.scrap = 12; localStorage.setItem('bounty_route_save_v1', JSON.stringify(window.__BR.app.save));")
        pg.screenshot(path=os.path.join(SHOTS, 'x01-title-scrap.png'))
        # 표지 → 규칙 보기
        pg.click('#btn-title-help'); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'x02-help.png'))
        pg.click('#m-help-close'); pg.wait_for_timeout(150)
        pg.click('#btn-title-refit'); pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, 'x03-title-refit.png'))
        pg.click('#m-refit-close'); pg.wait_for_timeout(150)
        pg.click('#btn-launch'); pg.wait_for_timeout(200)
        # 채굴선 (1단계 두 번째)
        jump(pg, 0, 1)
        pg.screenshot(path=os.path.join(SHOTS, 'x04-miner-paused.png'))
        pg.click('#btn-pause'); pg.wait_for_timeout(2200)
        pg.screenshot(path=os.path.join(SHOTS, 'x05-miner-running.png'))
        pg.click('#btn-pause'); pg.wait_for_timeout(120)
        # 무기 선택 → 대상 찍기 상태
        pg.click('.wcell[data-w="beam"]'); pg.wait_for_timeout(80)
        pg.screenshot(path=os.path.join(SHOTS, 'x06-miner-picking.png'))
        pg.click('.pchip[data-ep="weapon"]'); pg.wait_for_timeout(80)
        # 크루 선택 상태
        pg.click('.ctoken[data-crew="muk"]'); pg.wait_for_timeout(80)
        pg.screenshot(path=os.path.join(SHOTS, 'x07-crew-placing.png'))
        # 호위함
        jump(pg, 1, 1)
        pg.screenshot(path=os.path.join(SHOTS, 'x08-frigate-paused.png'))
        pg.click('#btn-pause'); pg.wait_for_timeout(2600)
        pg.screenshot(path=os.path.join(SHOTS, 'x09-frigate-running.png'))
        pg.click('#btn-pause'); pg.wait_for_timeout(120)
        # 해적 기함
        jump(pg, 2, 1)
        pg.screenshot(path=os.path.join(SHOTS, 'x10-flagship-paused.png'))
        pg.click('#btn-pause'); pg.wait_for_timeout(2400)
        pg.screenshot(path=os.path.join(SHOTS, 'x11-flagship-running.png'))
        pg.click('#btn-pause'); pg.wait_for_timeout(120)
        print('errors:', errors)
        b.close()

if __name__ == '__main__':
    main()
