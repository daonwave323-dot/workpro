#!/usr/bin/env python3
"""360dp 화면 스크린숏 (360×740, dpr 2). work/workpro/star-map/screens/ 에 저장."""
import os
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
URL = 'file://' + os.path.join(ROOT, 'index.html')
SHOTS = os.path.join(ROOT, 'screens')
os.makedirs(SHOTS, exist_ok=True)


def main():
    errs = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox'])
        ctx = b.new_context(viewport={'width': 360, 'height': 740}, device_scale_factor=2,
                            is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
        pg.goto(URL)
        pg.wait_for_timeout(500)

        # 01 임무판 — 자치 동맹 · 턴 12
        pg.evaluate("window.__SM.goto('자치 동맹', 12, 'board')")
        pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(SHOTS, '01-임무판-360dp.png'))

        # 02 임무 상세 — M004 (노아 켄트 의뢰)
        pg.evaluate("window.__SM.open('M004')")
        pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(SHOTS, '02-임무상세-360dp.png'))
        # 상세 하단(선택지·근거)까지 스크롤
        pg.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(SHOTS, '03-임무상세-하단-360dp.png'))

        # 04 인물 목록 상단 (오등 연방·철서청)
        pg.evaluate("window.__SM.goto('자치 동맹', 12, 'cast')")
        pg.wait_for_timeout(400)
        pg.evaluate("window.scrollTo(0,0)")
        pg.screenshot(path=os.path.join(SHOTS, '04-인물-목록-360dp.png'))
        # 05 인물 — 군소 세력 대표 부근
        pg.evaluate("document.querySelectorAll('.castgroup')[5].scrollIntoView({block:'start'})")
        pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(SHOTS, '05-인물-군소-360dp.png'))
        pg.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        pg.wait_for_timeout(250)
        pg.screenshot(path=os.path.join(SHOTS, '05b-인물-군소-끝-360dp.png'))

        # 06 임무판 — 오등 연방 · 턴 12 (긴장 장치 3건 뜬 판)
        pg.evaluate("window.__SM.goto('오등 연방', 12, 'board')")
        pg.wait_for_timeout(300)
        pg.evaluate("window.scrollTo(0,0)")
        pg.screenshot(path=os.path.join(SHOTS, '06-임무판-오등연방-360dp.png'))

        b.close()
    print('errors:', errs)
    for f in sorted(os.listdir(SHOTS)):
        print(f, os.path.getsize(os.path.join(SHOTS, f)))


if __name__ == '__main__':
    main()
