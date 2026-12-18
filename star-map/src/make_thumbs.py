#!/usr/bin/env python3
"""웹 미리보기용 축소본: downloads 원본 → star-map/portraits/<번호>.jpg (240×320)."""
import json, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
SRC = os.path.join(ROOT, 'downloads', '현상금항로-인물-초상')
DST = os.path.join(ROOT, 'work', 'workpro', 'star-map', 'portraits')
os.makedirs(DST, exist_ok=True)

chars = json.load(open(os.path.join(HERE, 'characters.json'), encoding='utf-8'))
# 이전 전체 해상도 사본이 있으면 치운다(저장소 가볍게)
for fn in os.listdir(DST):
    if fn.endswith('.png'):
        os.remove(os.path.join(DST, fn))
for c in chars:
    im = Image.open(os.path.join(SRC, c['파일명'])).convert('RGB').resize((240, 320), Image.LANCZOS)
    out = os.path.join(DST, f"{c['번호']}.jpg")
    im.save(out, quality=82, optimize=True)
print('thumbs', len(chars), '->', DST)
