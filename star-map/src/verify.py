#!/usr/bin/env python3
"""현상금 항로 — 임무 120건 검산.

1) 구조 검사(필드·종류·선택지·id 등)
2) 분포표 (종류 / 성계 / 의뢰 세력 / 긴장 장치 / 턴 구간 × 난이도·보상 곡선)
3) 임무판 모의 굴림: 한 판 30턴에 실제로 몇 건이 뜨는지 (큰 세력 5개 각각)
4) 결과를 ``검산-결과.md`` 로 저장하고 요약을 콘솔에 찍는다.
"""
import json, os, random
from collections import Counter, defaultdict
from statistics import mean

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

TYPES = ["정찰", "방어", "호위", "습격", "외교", "모집", "보급", "반란", "암살", "탐사", "밀수", "배신"]
SYSTEMS = ["벨하르", "세르카", "타르빅", "오르넨", "할라드"]
BIG = ["오등 연방", "철서청", "자치 동맹", "잿불 전선", "은저울 회"]
DEVICES = ["본거지 공백", "동맹 균열", "내부 배신"]

# 임무판 규칙 (설계안)
BOARD_SLOTS = 5
BOARD_LIFE = 7          # 판에 뜬 임무의 유효기간(턴)
INITIAL_OFFSETS = [4, 5, 6, 7, 8]  # 턴 1에 채운 5칸의 만료 시점(턴) — 서로 엇갈리게

# 세력별 성계 개방표 (턴 >= 값 이면 그 성계 임무가 뜬다)
OPEN = {
    "오등 연방": {"벨하르": 1, "타르빅": 4, "세르카": 7, "오르넨": 7, "할라드": 12},
    "철서청":   {"벨하르": 1, "타르빅": 3, "오르넨": 8, "세르카": 8, "할라드": 10},
    "자치 동맹": {"세르카": 1, "타르빅": 4, "오르넨": 7, "할라드": 8, "벨하르": 9},
    "잿불 전선": {"할라드": 1, "타르빅": 3, "세르카": 9, "오르넨": 10, "벨하르": 10},
    "은저울 회": {"오르넨": 1, "타르빅": 4, "세르카": 6, "벨하르": 6, "할라드": 11},
}


def load():
    m = json.load(open(os.path.join(ROOT, 'missions.json'), encoding='utf-8'))
    c = json.load(open(os.path.join(ROOT, 'characters.json'), encoding='utf-8'))
    return m, c


def validate(m, chars):
    errs = []
    ids = set()
    NAMED_NON_PORTRAIT = {'마렌 비르츠', '보렌 카스', '드라사 카밀', '유렌 사', '세민 올렌', '루카 펜', '아젠 피르', '시라 톤', '에론 박', '케든 마르'}
    charnames = {x['이름'] for x in chars} | NAMED_NON_PORTRAIT
    for i, x in enumerate(m):
        tag = x.get('id', f'idx{i}')
        for k in ['id', '제목', '종류', '난이도', '발생 조건', '의뢰 세력', '의뢰인', '목표',
                  '보상', '실패 시 대가', '긴장 장치', '근거', '한 줄 설명', '선택지']:
            if k not in x or x[k] in ('', None):
                errs.append(f'{tag}: 필드 누락 {k}')
        if x['id'] in ids:
            errs.append(f'{tag}: id 중복')
        ids.add(x['id'])
        if x['종류'] not in TYPES:
            errs.append(f'{tag}: 종류 이상 {x["종류"]}')
        if not (1 <= x['난이도'] <= 5):
            errs.append(f'{tag}: 난이도 {x["난이도"]}')
        cond = x['발생 조건']
        if not (isinstance(cond.get('턴'), list) and len(cond['턴']) == 2 and cond['턴'][0] >= 1
                and (cond['턴'][1] is None or cond['턴'][1] >= cond['턴'][0])):
            errs.append(f'{tag}: 턴 범위 이상 {cond.get("턴")}')
        if cond.get('성계') not in SYSTEMS:
            errs.append(f'{tag}: 성계 이상 {cond.get("성계")}')
        if not isinstance(cond.get('세력'), list) or not cond['세력']:
            errs.append(f'{tag}: 세력 조건 이상')
        else:
            for s in cond['세력']:
                if s not in ('전체', '큰 세력') and s not in BIG and s not in {
                        '첫등 연구회', '중계탑 기술자회', '하르 성채 수비대', '할라드 채굴 연맹', '종지기 경비대',
                        '테사 상단', '첫불 교단', '항로 유민 연합', '리가 수리 조합', '켈바스 조합', '뒷물결단',
                        '검은 계곡 밀수상', '회색늪 자치촌', '성좌회', '칼라사 염전 노동단', '베른 광산 계약노동단',
                        '서리 정련 공사', '잿빛 기록원', '오스나 조선 조합', '벨덴 조선 조합'}:
                    errs.append(f'{tag}: 세력 조건 이름 이상 {s}')
        b = x['보상']
        if not set(b.keys()) <= {'자금', '연료', '신뢰', '제독 영입'}:
            errs.append(f'{tag}: 보상 키 이상 {list(b.keys())}')
        if not all(isinstance(b.get(k), int) and b.get(k) > 0 for k in ('자금', '연료', '신뢰')):
            errs.append(f'{tag}: 보상 수치 이상 {b}')
        if '제독 영입' in b and b['제독 영입'] not in charnames:
            errs.append(f'{tag}: 제독 영입 이름이 초상 인물에 없음 {b["제독 영입"]}')
        f = x['실패 시 대가']
        if not isinstance(f.get('설명'), str) or '신뢰' not in f:
            errs.append(f'{tag}: 실패 시 대가 이상')
        if x['긴장 장치'] not in DEVICES + ['없음']:
            errs.append(f'{tag}: 긴장 장치 값 이상 {x["긴장 장치"]}')
        if not (x['근거'].startswith('확인·') or x['근거'].startswith('제안·')):
            errs.append(f'{tag}: 근거 접두어 없음')
        if not (2 <= len(x['선택지']) <= 3):
            errs.append(f'{tag}: 선택지 개수 {len(x["선택지"])}')
        for o in x['선택지']:
            if not o.get('문구') or not isinstance(o.get('결과'), dict) or not o['결과'].get('설명'):
                errs.append(f'{tag}: 선택지 형식 이상')
    for t in TYPES:
        n = sum(1 for x in m if x['종류'] == t)
        if n < 10:
            errs.append(f'종류 {t} 가 {n}건 (10건 미만)')
    return errs


def eligible(x, faction, turn):
    cond = x['발생 조건']
    lo, hi = cond['턴']
    if turn < lo or (hi is not None and turn > hi):
        return False
    if turn < OPEN[faction][cond['성계']]:
        return False
    s = cond['세력']
    if '전체' in s:
        return True
    if '큰 세력' in s and faction in BIG:
        return True
    return faction in s


def simulate(m, faction, seed, turns=30, capture=False):
    rng = random.Random(seed)
    seen = set()
    board = []  # (mission, expire_turn)
    log = []
    for t in range(1, turns + 1):
        board = [(x, e) for (x, e) in board if e > t]
        # 빈 칸 채우기
        while len(board) < BOARD_SLOTS:
            pool = [x for x in m if x['id'] not in seen and eligible(x, faction, t)]
            if not pool:
                break
            x = rng.choice(pool)
            seen.add(x['id'])
            if t == 1 and len(board) < len(INITIAL_OFFSETS):
                e = INITIAL_OFFSETS[len(board)]
            else:
                e = t + BOARD_LIFE
            board.append((x, e))
        if capture:
            log.append({"turn": t, "board": [x['id'] for x, _ in board],
                        "new": [x['id'] for x in m if x['id'] in seen][:0]})
    drawn = [x for x in m if x['id'] in seen]
    return drawn, log


def tables(m):
    out = {}
    out['type'] = Counter(x['종류'] for x in m)
    out['system'] = Counter(x['발생 조건']['성계'] for x in m)
    out['issuer'] = Counter(x['의뢰 세력'] for x in m)
    out['device'] = Counter(x['긴장 장치'] for x in m)
    # 의뢰 세력 × 성계
    isx = defaultdict(Counter)
    for x in m:
        isx[x['의뢰 세력']][x['발생 조건']['성계']] += 1
    out['issuer_system'] = isx
    # 성계 × 종류
    sxt = defaultdict(Counter)
    for x in m:
        sxt[x['발생 조건']['성계']][x['종류']] += 1
    out['system_type'] = sxt
    # 의뢰 세력 × 종류
    ixt = defaultdict(Counter)
    for x in m:
        ixt[x['의뢰 세력']][x['종류']] += 1
    out['issuer_type'] = ixt
    # 난이도별 보상
    by_d = defaultdict(list)
    for x in m:
        by_d[x['난이도']].append(x['보상'])
    out['by_diff'] = by_d
    # 턴 구간별 (시작 턴 기준)
    def band(x):
        lo = x['발생 조건']['턴'][0]
        if lo <= 5:
            return 'Ⅰ 초반 (1~5턴 개시)'
        if lo <= 12:
            return 'Ⅱ 중반 (6~12턴 개시)'
        if lo <= 21:
            return 'Ⅲ 후반 (13~21턴 개시)'
        return 'Ⅳ 종반 (22턴~ 개시)'
    by_b = defaultdict(list)
    for x in m:
        by_b[band(x)].append(x)
    out['by_band'] = by_b
    return out


def main():
    m, chars = load()
    errs = validate(m, chars)
    T = tables(m)
    sims = {}
    for i, f in enumerate(BIG):
        drawn, _ = simulate(m, f, seed=1001 + i, turns=30, capture=True)
        devs = Counter(x['긴장 장치'] for x in drawn if x['긴장 장치'] != '없음')
        counts = []
        all3 = 0
        NSEED = 300
        for sd in range(NSEED):
            dr, _ = simulate(m, f, seed=sd, turns=30)
            counts.append(len(dr))
            dv = Counter(x['긴장 장치'] for x in dr if x['긴장 장치'] != '없음')
            if all(dv.get(d, 0) > 0 for d in DEVICES):
                all3 += 1
        sims[f] = {"count": len(drawn), "devices": dict(devs),
                   "min": min(counts), "max": max(counts),
                   "all3_pct": round(100 * all3 / NSEED),
                   "ids": sorted(x['id'] for x in drawn)}
    # 60턴(무제한 판) 참고 — 300개 시드 평균
    long_run = {}
    for i, f in enumerate(BIG):
        arr = [len(simulate(m, f, seed=3000 + sd, turns=60)[0]) for sd in range(50)]
        long_run[f] = round(mean(arr))
    lines = []
    lines.append('# 임무 120건 검산 결과')
    lines.append('')
    lines.append(f'- 원본: `missions.json` ({len(m)}건) · `characters.json` ({len(chars)}명)')
    lines.append(f'- 구조 검사 오류: **{len(errs)}건**' + ('' if not errs else ''))
    if errs:
        for e in errs[:30]:
            lines.append(f'  - {e}')
    lines.append('')
    lines.append('## 1. 종류 분포 (12종 × 10건)')
    lines.append('')
    lines.append('| 종류 | ' + ' | '.join(TYPES) + ' | 합계 |')
    lines.append('|---|' + '---|' * (len(TYPES) + 1))
    lines.append('| 건수 | ' + ' | '.join(str(T['type'][t]) for t in TYPES) + f' | {sum(T["type"].values())} |')
    lines.append('')
    lines.append('## 2. 성계 분포')
    lines.append('')
    lines.append('| 성계 | ' + ' | '.join(SYSTEMS) + ' | 합계 |')
    lines.append('|---|' + '---|' * (len(SYSTEMS) + 1))
    lines.append('| 건수 | ' + ' | '.join(str(T['system'][s]) for s in SYSTEMS) + f' | {sum(T["system"].values())} |')
    lines.append('')
    lines.append('## 3. 의뢰 세력 × 성계 (누가 어느 성계에서 무엇을 주는가)')
    order = BIG + sorted(k for k in T['issuer'] if k not in BIG)
    lines.append('| 의뢰 세력 | ' + ' | '.join(SYSTEMS) + ' | 합계 |')
    lines.append('|---|' + '---|' * (len(SYSTEMS) + 1))
    for k in order:
        row = T['issuer_system'][k]
        lines.append(f'| {k} | ' + ' | '.join(str(row.get(s, 0)) for s in SYSTEMS) + f' | {sum(row.values())} |')
    lines.append('')
    lines.append('### 의뢰 세력 × 종류')
    lines.append('')
    lines.append('| 의뢰 세력 | ' + ' | '.join(TYPES) + ' | 합계 |')
    lines.append('|---|' + '---|' * (len(TYPES) + 1))
    for k in order:
        row = T['issuer_type'][k]
        lines.append(f'| {k} | ' + ' | '.join(str(row.get(t, 0)) for t in TYPES) + f' | {sum(row.values())} |')
    lines.append('')
    lines.append('### 성계 × 종류')
    lines.append('')
    lines.append('| 성계 | ' + ' | '.join(TYPES) + ' | 합계 |')
    lines.append('|---|' + '---|' * (len(TYPES) + 1))
    for s in SYSTEMS:
        row = T['system_type'][s]
        lines.append(f'| {s} | ' + ' | '.join(str(row.get(t, 0)) for t in TYPES) + f' | {sum(row.values())} |')
    lines.append('')
    lines.append('## 4. 긴장 장치')
    lines.append('')
    lines.append('| 장치 | 건수 | 해당 id |')
    lines.append('|---|---|---|')
    for d in DEVICES + ['없음']:
        ids = [x['id'] for x in m if x['긴장 장치'] == d]
        lines.append(f'| {d} | {len(ids)} | ' + (', '.join(ids) if d != '없음' else '—') + ' |')
    lines.append('')
    lines.append('장치별 종류 분포:')
    for d in DEVICES:
        c = Counter(x['종류'] for x in m if x['긴장 장치'] == d)
        lines.append(f'- **{d}**: ' + ', '.join(f'{k} {v}' for k, v in c.most_common()))
    lines.append('')
    lines.append('## 5. 난이도·보상 곡선')
    lines.append('')
    lines.append('| 난이도 | 건수 | 자금 평균(범위) | 연료 평균(범위) | 신뢰 평균(범위) | 제독 영입 |')
    lines.append('|---|---|---|---|---|---|')
    for d in range(1, 6):
        arr = T['by_diff'][d]
        g = [x['자금'] for x in arr]; f = [x['연료'] for x in arr]; s = [x['신뢰'] for x in arr]
        rec = [x['제독 영입'] for x in arr if '제독 영입' in x]
        lines.append(f'| {d} | {len(arr)} | {round(mean(g)):,} ({min(g):,}~{max(g):,}) | {mean(f):.1f} ({min(f)}~{max(f)}) | {mean(s):.1f} ({min(s)}~{max(s)}) | {len(rec)}건 |')
    lines.append('')
    lines.append('턴 구간(첫 등장 턴 기준)별:')
    lines.append('')
    lines.append('| 구간 | 건수 | 난이도 평균 | 자금 평균 | 연료 평균 | 신뢰 평균 |')
    lines.append('|---|---|---|---|---|---|')
    band_order = ['Ⅰ 초반 (1~5턴 개시)', 'Ⅱ 중반 (6~12턴 개시)', 'Ⅲ 후반 (13~21턴 개시)', 'Ⅳ 종반 (22턴~ 개시)']
    for b in band_order:
        arr = T['by_band'][b]
        lines.append(f'| {b} | {len(arr)} | {mean(x["난이도"] for x in arr):.2f} | {round(mean(x["보상"]["자금"] for x in arr)):,} | {mean(x["보상"]["연료"] for x in arr):.1f} | {mean(x["보상"]["신뢰"] for x in arr):.1f} |')
    lines.append('')
    lines.append('## 6. 임무판 모의 굴림 — 한 판 30턴에 실제로 뜨는 임무 수')
    lines.append('')
    lines.append(f'임무판 규칙(설계안): 칸 {BOARD_SLOTS}개 · 임무 유효기간 {BOARD_LIFE}턴 · 한 번 뜬 임무는 그 판에서 다시 안 뜸 ·')
    lines.append('턴 1에 5칸을 채우고, 이후 만료된 칸만 조건(턴 범위·개방 성계·세력 자격)에 맞는 미등장 임무로 채운다.')
    lines.append('')
    lines.append('| 플레이 세력 | 30턴 등장 건수 (300회 범위) | 대표 굴림의 긴장 장치 (본거지 공백 / 동맹 균열 / 내부 배신) | 300회 중 세 장치 모두 등장 | 60턴 등장(50회 평균) |')
    lines.append('|---|---|---|---|---|')
    for f in BIG:
        d = sims[f]['devices']
        lines.append(f"| {f} | **{sims[f]['min']}~{sims[f]['max']}건** | {d.get('본거지 공백', 0)} / {d.get('동맹 균열', 0)} / {d.get('내부 배신', 0)} | {sims[f]['all3_pct']}% | {long_run[f]}건 |")
    lines.append('')
    lines.append('판정: ' + ('**모두 20~30건 안에 들어옴**' if all(20 <= sims[f]['min'] and sims[f]['max'] <= 30 for f in BIG) else '**일부 세력이 20~30건 밖**')
                 + ' · 대표 굴림은 시드 1001+i 로 한 번씩 돌린 것.')
    lines.append('')
    lines.append('대표 굴림에 뜬 임무 id:')
    for f in BIG:
        lines.append(f"- {f} ({sims[f]['count']}건): " + ', '.join(sims[f]['ids']))
    lines.append('')
    out = os.path.join(ROOT, '검산-결과.md')
    open(out, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print('\n'.join(lines[:8]))
    print('--- sims ---')
    for f in BIG:
        print(f, sims[f]['min'], sims[f]['max'], sims[f]['all3_pct'], sims[f]['devices'], '| 60턴:', long_run[f])
    print('saved', out, 'errors', len(errs))
    if errs:
        print('\n'.join(errs[:40]))


if __name__ == '__main__':
    main()
