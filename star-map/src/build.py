#!/usr/bin/env python3
"""part1~4.json 을 합쳐 star-map/missions.json · missions.js 로 내보낸다."""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.dirname(HERE)

FIX = [("넘겄다", "넘겼다")]

missions = []
for i in range(1, 5):
    p = os.path.join(HERE, f'part{i}.json')
    with open(p, encoding='utf-8') as f:
        data = json.load(f)
    missions.extend(data)

raw = json.dumps(missions, ensure_ascii=False, indent=1)
for a, b in FIX:
    raw = raw.replace(a, b)
missions = json.loads(raw)

os.makedirs(OUT_DIR, exist_ok=True)
with open(os.path.join(OUT_DIR, 'missions.json'), 'w', encoding='utf-8') as f:
    f.write(raw + '\n')

with open(os.path.join(OUT_DIR, 'missions.js'), 'w', encoding='utf-8') as f:
    f.write('// 자동 생성 — src/build.py 가 missions.json 에서 만든다. 직접 고치지 말 것.\n')
    f.write('window.STAR_MAP_MISSIONS = ' + json.dumps(missions, ensure_ascii=False) + ';\n')

chars = json.load(open(os.path.join(HERE, 'characters.json'), encoding='utf-8'))
with open(os.path.join(OUT_DIR, 'characters.json'), 'w', encoding='utf-8') as f:
    f.write(json.dumps(chars, ensure_ascii=False, indent=1) + '\n')
with open(os.path.join(OUT_DIR, 'characters.js'), 'w', encoding='utf-8') as f:
    f.write('// 자동 생성 — src/build.py 가 characters.json 에서 만든다.\n')
    f.write('window.STAR_MAP_CHARACTERS = ' + json.dumps(chars, ensure_ascii=False) + ';\n')

print('missions', len(missions), 'characters', len(chars))
