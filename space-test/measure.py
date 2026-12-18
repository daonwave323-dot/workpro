#!/usr/bin/env python3
"""space-test 성능 측정 — 헤드리스 Chromium(SwiftShader 소프트웨어 WebGL).

주의: 이 환경에는 폰 GPU가 없다. 여기 수치는 **CPU 소프트웨어 래스터라이저(SwiftShader)**
      에서 잰 값이라 실기기 폰 GPU 성능이 아니다. 실기기 수치는 폰에서 왼쪽 위
      FPS 카운터로 직접 읽어야 한다(그 용도로 넣은 것이 이 카운터다).

측정:
  - 360×780 / 390×844 / 1280×800, DPR(기기 픽셀 비율) 1 · 1.5 · 2 · 3(→2로 상한), 품질 Q3~Q0 고정
  - 6초 창의 평균/최소/최대 rAF 간격 기반 FPS (window.__space.stats())
  - 첫 프레임까지 걸린 시간(loadMs: 스크립트 시작→첫 렌더), DOMContentLoaded
  - 자동 품질 하강(?q 없음): 1.6초 창 평균이 30fps 미만이면 한 단계씩 내려가는지
결과: work/workpro/space-test/measure-results.json
"""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
URI = (ROOT / "index.html").as_uri()
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
         "--force-color-profile=srgb", "--no-sandbox"]

CONFIGS = [
    ("360x780 dsf2 Q3", 360, 780, 2.0, "3"),
    ("360x780 dsf1.5 Q2", 360, 780, 1.5, "2"),
    ("360x780 dsf1 Q1", 360, 780, 1.0, "1"),
    ("360x780 dsf2 Q0", 360, 780, 2.0, "0"),
    ("390x844 dsf3 Q3 (dpr cap 2)", 390, 844, 3.0, "3"),
    ("1280x800 dsf1 Q3", 1280, 800, 1.0, "3"),
]
out = {"note": "headless Chromium SwiftShader (software rasterizer on server CPU) — not phone GPU", "locked": {}, "auto": {}}

with sync_playwright() as p:
    b = p.chromium.launch(args=FLAGS)
    for name, w, h, dsf, q in CONFIGS:
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=dsf)
        pg = ctx.new_page()
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(URI + "?q=" + q, timeout=120000)
        pg.wait_for_function("window.__ready === true", timeout=120000)
        pg.wait_for_timeout(1200)
        pg.evaluate("window.__space.reset()")
        pg.wait_for_timeout(6000)
        st = pg.evaluate("window.__space.stats()")
        nav = pg.evaluate("(()=>{const n=performance.getEntriesByType('navigation')[0]; const p=performance.getEntriesByType('paint'); return {dclMs:Math.round(n.domContentLoadedEventEnd), loadMs:Math.round(n.loadEventEnd), fcpMs: p.length?Math.round(p[0].startTime):null};})()")
        print(name, "| fps avg", st["avg"], "min", st["min"], "max", st["max"], "| dpr", st["dpr"], "buf", st["buffer"],
              "| calls", st["calls"], "tris", st["tris"], "| loadMs", st["loadMs"], nav, "| errs", len(errs))
        out["locked"][name] = {"fpsAvg": st["avg"], "fpsMin": st["min"], "fpsMax": st["max"], "dpr": st["dpr"],
                               "buffer": st["buffer"], "drawCalls": st["calls"], "triangles": st["tris"],
                               "loadMs": st["loadMs"], "nav": nav, "errors": errs}
        ctx.close()

    # 자동 품질 하강
    ctx = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2.0)
    pg = ctx.new_page()
    pg.goto(URI, timeout=120000)
    pg.wait_for_function("window.__ready === true", timeout=120000)
    pg.wait_for_timeout(1000)
    pg.evaluate("window.__space.reset()")
    pg.wait_for_timeout(12000)
    st = pg.evaluate("window.__space.stats()")
    print("AUTO 360x780 dsf2:", "final q", st["quality"], "dpr", st["dpr"], "fps avg", st["avg"], "min", st["min"], "qlog", st["qlog"])
    out["auto"] = {"finalQuality": st["quality"], "dpr": st["dpr"], "fpsAvg": st["avg"], "fpsMin": st["min"], "qlog": st["qlog"]}
    ctx.close()
    b.close()

(ROOT / "measure-results.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print("wrote", ROOT / "measure-results.json")
