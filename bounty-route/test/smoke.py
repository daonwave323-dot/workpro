"""현상금 항로 — 스모크 테스트: 파일 열기 → 콘솔 오류 확인 → 표지 스크린숏."""
import sys, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(ROOT, 'index.html')
SHOTS = os.path.join(ROOT, 'screens')
os.makedirs(SHOTS, exist_ok=True)

def run():
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errors.append('console.' + m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
        pg.goto(URL)
        pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(SHOTS, '01-title.png'))
        print('title ok; errors:', errors)
        b.close()
    return errors

if __name__ == '__main__':
    errs = run()
    sys.exit(1 if errs else 0)
