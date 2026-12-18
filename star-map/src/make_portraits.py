#!/usr/bin/env python3
"""현상금 항로 — 인물 초상 생성 드라이버.

usage: python3 make_portraits.py 01 02 ...   (번호 또는 'all')
- characters.json 의 prompt 앞에 공통 화풍 문구를 붙여 `images` 명령으로 새로 그린다.
- downloads/현상금항로-인물-초상/<파일명> 에 저장하고 장변 1024로 줄인다.
- work/workpro/star-map/portraits/ 에 웹용 사본을 둔다.
"""
import json, os, subprocess, sys, time
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
OUT_DIR = os.path.join(ROOT, 'downloads', '현상금항로-인물-초상')
WEB_DIR = os.path.join(ROOT, 'work', 'workpro', 'star-map', 'portraits')
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(WEB_DIR, exist_ok=True)

STYLE = ("Flat vector illustration, half-body portrait of an original fictional character, "
         "not based on any existing franchise or existing character, centered, solid single flat color background, "
         "flat solid color fills only, hard-edged shapes, no gradients, no glow, no lighting effects, no texture, "
         "bold clean silhouette readable at small size, vertical 3:4 framing, no text, no watermark, no letters, no logos.")


def run_one(ch, force=False):
    dst = os.path.join(OUT_DIR, ch['파일명'])
    if os.path.exists(dst) and not force:
        print('skip', ch['번호'], ch['이름'])
        return
    prompt = STYLE + ' ' + ch['prompt']
    t0 = time.time()
    r = subprocess.run(['images', prompt, '--out', dst], capture_output=True, text=True)
    ok = r.returncode == 0 and os.path.exists(dst)
    if not ok:
        print('FAIL', ch['번호'], ch['이름'], r.stdout[-300:], r.stderr[-300:])
        return
    im = Image.open(dst)
    w, h = im.size
    if max(w, h) > 1024:
        s = 1024 / max(w, h)
        im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
    im = im.convert('RGB')
    im.save(dst, optimize=True)
    im.save(os.path.join(WEB_DIR, ch['파일명']), optimize=True)
    print(f"done {ch['번호']} {ch['이름']} {im.size} {time.time()-t0:.1f}s")


def main():
    chars = json.load(open(os.path.join(HERE, 'characters.json'), encoding='utf-8'))
    args = sys.argv[1:]
    if not args or args[0] == 'all':
        sel = chars
    else:
        sel = [c for c in chars if c['번호'] in args]
    for ch in sel:
        run_one(ch)


if __name__ == '__main__':
    main()
