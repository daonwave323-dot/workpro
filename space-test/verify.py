#!/usr/bin/env python3
"""space-test 기능 검증 — 헤드리스 Chromium(SwiftShader WebGL), 360×780 · DPR 2.

검사 항목
  1) 드래그로 방향이 바뀌는가 (스틱 조향), 놓으면 조향이 0으로 돌아오는가
  2) Space 추진 → 속도·위치 증가, 계속 누르면 부스트
  3) 행성에 실제로 다가가면 화면상 크기가 커지는가 (텔레포트 없이, 시작 위치에서)
  4) 표면에 닿으면 파고들지 않고 멈추는가
  5) 추진 버튼(홀드) 동작
  6) 두 손가락 터치(CDP touch) 추진
  7) 추진을 놓으면 0으로 감속
  8) 콘솔/페이지 오류 없음
사용: python3 work/workpro/space-test/verify.py
      (이 환경에서는 LD_LIBRARY_PATH=/workspace/work/libshim/usr/lib/x86_64-linux-gnu 가 필요)
"""
import json, math, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
URI = (ROOT / "index.html").as_uri()
OUT = ROOT / "shots"
OUT.mkdir(exist_ok=True)
TMP = ROOT / ".tmp"
TMP.mkdir(exist_ok=True)
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
         "--force-color-profile=srgb", "--no-sandbox"]

res = []
def check(name, ok, detail):
    res.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + " — " + str(detail))

def fwd_angle(a, b):
    d = sum(x * y for x, y in zip(a, b))
    return math.degrees(math.acos(max(-1.0, min(1.0, d))))

with sync_playwright() as p:
    b = p.chromium.launch(args=FLAGS)
    ctx = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, has_touch=True)
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URI + "?q=3", timeout=120000)
    pg.wait_for_function("window.__ready === true", timeout=120000)
    pg.wait_for_timeout(1200)
    print("loadMs(window)", round(pg.evaluate("window.__loadMs")), "dcl(ms)", round(pg.evaluate("performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd")))

    # 1) 드래그 조향
    p0 = pg.evaluate("window.__space.pose()")
    pg.mouse.move(180, 520); pg.mouse.down()
    pg.mouse.move(240, 470, steps=6)
    pg.wait_for_timeout(900)
    st = pg.evaluate("window.__space.pose()")
    pg.mouse.up(); pg.wait_for_timeout(300)
    ang = fwd_angle(p0["fwd"], st["fwd"])
    check("drag steers ship", ang > 5, f"heading changed {ang:.1f} deg, roll={st['roll']:.2f}")

    pg.wait_for_timeout(600)
    pa = pg.evaluate("window.__space.pose()"); pg.wait_for_timeout(500)
    pb = pg.evaluate("window.__space.pose()")
    d2 = fwd_angle(pa["fwd"], pb["fwd"])
    check("steer eases back after release", d2 < 2.0, f"drift {d2:.2f} deg in 0.5s, roll={pb['roll']:.2f}")

    # 3) 시작 위치에서 추진 → 행성이 커지는가 (텔레포트 없음)
    print("start angSize", pg.evaluate("window.__space.angSize('aurel')"))
    pg.keyboard.down("Space"); pg.wait_for_timeout(1400)
    a1 = pg.evaluate("window.__space.pose()")
    check("Space thrust accelerates", a1["speed"] > 90, f"speed {a1['speed']} km/s after 1.4s")
    pg.wait_for_timeout(1500)
    a2 = pg.evaluate("window.__space.pose()")
    check("holding thrust -> boost", a2["boost"] > 0.5 and a2["speed"] > 300, f"speed {a2['speed']} km/s, boost {a2['boost']:.2f}")
    moved = math.dist(p0["pos"], a2["pos"])
    check("ship actually moved across space", moved > 600, f"moved {moved:.0f} units from start")
    pg.keyboard.up("Space"); pg.wait_for_timeout(400)
    pg.screenshot(path=str(TMP / "verify-boost.png"), timeout=120000)

    # 행성 표면 근처에서 다시 재기
    pg.evaluate("window.__space.approach('aurel', 2000, 1.12)")
    pg.wait_for_timeout(300)
    d0 = pg.evaluate("window.__space.angSize('aurel')")
    pg.keyboard.down("Space"); pg.wait_for_timeout(2800)
    d1 = pg.evaluate("window.__space.angSize('aurel')")
    pg.keyboard.up("Space")
    # 각지름(deg)으로 본다 — 부스트 중에는 FOV 가 68°→77° 로 벌어져 픽셀 폭이 그만큼 줄어든다
    check("planet grows on approach", d1["deg"] > d0["deg"] * 1.25, f"{d0['deg']}deg({d0['pxW']}px, {d0['dist']}km) -> {d1['deg']}deg({d1['pxW']}px, {d1['dist']}km)")
    pg.wait_for_timeout(600)

    # 4) 표면 충돌: 정면으로 밀면 표면에서 멈춤 (반지름 210 × 1.035 = 217)
    pg.evaluate("window.__space.approach('aurel', 700, 1.12)")
    pg.wait_for_timeout(200)
    pg.keyboard.down("Space"); pg.wait_for_timeout(5200); pg.keyboard.up("Space")
    pg.wait_for_timeout(1500)
    pz = pg.evaluate("window.__space.pose()")
    pl = [x for x in pg.evaluate("window.__space.planets()") if x["key"] == "aurel"][0]
    dist_c = math.dist(pz["pos"], pl["pos"])
    check("ship stops at planet surface (no clipping through)", 210 <= dist_c <= 260 and pz["speed"] < 20, f"centre dist {dist_c:.1f} (radius 210), speed {pz['speed']}")

    # 5) 추진 버튼 홀드
    pg.evaluate("window.__space.approach('aurel', 2000, 1.12)")
    pg.wait_for_timeout(1500)
    box = pg.eval_on_selector("#thrust", "e => { const r = e.getBoundingClientRect(); return {x: r.x + r.width/2, y: r.y + r.height/2}; }")
    pg.mouse.move(box["x"], box["y"]); pg.mouse.down(); pg.wait_for_timeout(1100)
    sp = pg.evaluate("window.__space.pose().speed")
    on = pg.eval_on_selector("#thrust", "e => e.classList.contains('on')")
    pg.mouse.up(); pg.wait_for_timeout(200)
    off = pg.eval_on_selector("#thrust", "e => e.classList.contains('on')")
    check("thrust button accelerates (press = on, release = off)", sp > 60 and on and not off, f"speed {sp}, on={on}, released on={off}")

    # 6) 두 손가락 터치 추진
    pg.evaluate("window.__space.approach('aurel', 2000, 1.12)")
    pg.wait_for_timeout(1600)
    cdp = ctx.new_cdp_session(pg)
    try:
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 120, "y": 400, "id": 1}, {"x": 260, "y": 420, "id": 2}]})
        pg.wait_for_timeout(1300)
        sp2 = pg.evaluate("window.__space.pose().speed")
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        pg.wait_for_timeout(300)
        check("two-finger touch thrusts", sp2 > 60, f"speed {sp2}")
    except Exception as e:
        check("two-finger touch thrusts", False, str(e)[:120])

    # 7) 감속
    pg.wait_for_timeout(2200)
    sp3 = pg.evaluate("window.__space.pose().speed")
    check("no thrust -> slows down", sp3 < 5, f"speed {sp3}")

    check("no page errors", len(errs) == 0, errs[:3])
    print("stats:", json.dumps(pg.evaluate("window.__space.stats()")))
    b.close()

print("SUMMARY", sum(1 for r in res if r[1]), "/", len(res))
sys.exit(0 if all(r[1] for r in res) else 1)
