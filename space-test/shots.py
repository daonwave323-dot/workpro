#!/usr/bin/env python3
"""space-test 360dp 스크린숏 생성 — 헤드리스 Chromium(SwiftShader WebGL).

사용: python3 work/workpro/space-test/shots.py
출력: work/workpro/space-test/shots/01-start-360dp.png …
      360×780 CSS px · device_scale_factor=2 → 720×1560 PNG · 품질 Q3 고정.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
URI = (ROOT / "index.html").as_uri()
OUT = ROOT / "shots"
OUT.mkdir(exist_ok=True)
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
         "--force-color-profile=srgb", "--no-sandbox"]

with sync_playwright() as p:
    b = p.chromium.launch(args=FLAGS)
    ctx = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2)
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URI + "?q=3", timeout=120000)
    pg.wait_for_function("window.__ready === true", timeout=120000)

    def shot(name):
        f = OUT / name
        pg.screenshot(path=str(f), timeout=120000)
        print("saved", f, f.stat().st_size)

    # 01 시작 화면 — 아우렐(바다 행성) 정면, 함선 뒤 추격 시점
    pg.wait_for_timeout(1400)
    shot("01-start-360dp.png")

    # 02 접근 + 부스트 — 같은 행성 쪽으로 실제로 날아가 커지는 순간
    pg.evaluate("window.__space.approach('aurel', 2100, 1.12)")
    pg.wait_for_timeout(500)
    pg.evaluate("window.__space.setThrust(true)")
    pg.wait_for_timeout(2300)
    print("02 pose", pg.evaluate("window.__space.pose()"), pg.evaluate("window.__space.angSize('aurel')"))
    shot("02-approach-boost-360dp.png")
    pg.evaluate("window.__space.setThrust(false)")

    # 03 에테르 — 고리 있는 가스 거성
    pg.evaluate("window.__space.approach('aether', 2100, 0.95)")
    pg.wait_for_timeout(1600)
    shot("03-aether-360dp.png")

    # 04 항성 + 소행성 띠 (보너스)
    pg.evaluate("window.__space.setShipTo(3100, 120, 1000, 0, 0, 0)")
    pg.wait_for_timeout(1600)
    shot("04-sun-360dp.png")

    print("errors:", errs[:3])
    b.close()
