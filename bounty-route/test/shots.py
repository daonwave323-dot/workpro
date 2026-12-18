"""현상금 항로 — 화면별 스크린숏 (360×740 dp, dpr 2)."""
import sys, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
SHOTS = os.path.join(ROOT, 'screens')
os.makedirs(SHOTS, exist_ok=True)

def main():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
        pg.goto(URL)
        pg.wait_for_timeout(300)
        pg.evaluate("window.__BR.app.fixedSeed = 12345")
        pg.click('#btn-launch')
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '02-map.png'))
        # 호위함이 있는 2단계까지는 못 가므로 1단계 초계정으로 시작
        pg.click('.offer-main[data-offer="0"]')
        pg.wait_for_timeout(350)
        pg.screenshot(path=os.path.join(SHOTS, '03-battle-paused.png'))
        # 무기 선택 상태
        pg.click('.wcell[data-w="missile"]')
        pg.wait_for_timeout(150)
        pg.screenshot(path=os.path.join(SHOTS, '04-battle-selecting.png'))
        # 적 방어 칩 탭 → 미사일 대상 지정
        pg.click('.pchip[data-ep="shield"]')
        pg.wait_for_timeout(150)
        # 재생 → 1.5초 진행 → 정지
        pg.click('#btn-pause')
        pg.wait_for_timeout(1300)
        pg.screenshot(path=os.path.join(SHOTS, '05-battle-running.png'))
        pg.click('#btn-pause')
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '06-battle-paused-after.png'))
        print('errors:', errors)
        b.close()

if __name__ == '__main__':
    main()
