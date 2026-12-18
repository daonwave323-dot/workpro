#!/usr/bin/env python3
"""미리보기 페이지용 임무판 궤적(preview-data.js)을 만든다.

검산 모의 굴림(임무판 5칸·유효 7턴·시드 1001+i)의 턴별 판을 그대로 저장한다.
"""
import json, os, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

spec = importlib.util.spec_from_file_location('verify', os.path.join(HERE, 'verify.py'))
v = importlib.util.module_from_spec(spec); spec.loader.exec_module(v)

m, chars = v.load()
by_id = {x['id']: x for x in m}

boards = {}
for i, f in enumerate(v.BIG):
    drawn, log = v.simulate(m, f, seed=1001 + i, turns=30, capture=True)
    # log 는 매 턴 그 련 전부 — turn 마다 새로 뜬 임무를 구분하기 위해 col 를 다시 돌린다
    boards[f] = {"opens": v.OPEN[f], "turns": [{"turn": t["turn"], "ids": t["board"]} for t in log]}

with open(os.path.join(ROOT, 'preview-data.js'), 'w', encoding='utf-8') as fp:
    fp.write('// 자동 생성 — src/make_preview_data.py (검산 굴림과 같은 규칙·시드)\n')
    fp.write('window.STAR_MAP_BOARDS = ' + json.dumps(boards, ensure_ascii=False) + ';\n')
print('boards saved', list(boards.keys()))
