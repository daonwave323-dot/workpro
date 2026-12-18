#!/usr/bin/env python3
"""현상금 항로 — 인물 초상 콘택트시트 (한 장, 1024×1000, 7명×4줄 = 28명)."""
import json, os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', '..'))
SRC = os.path.join(ROOT, 'downloads', '현상금항로-인물-초상')
OUT = os.path.join(ROOT, 'downloads', '현상금항로-인물-콘택트시트.png')
FONT = '/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf'

BG = (14, 21, 35)
CARD = (26, 36, 54)
TXT = (232, 237, 245)
SUB = (150, 165, 185)
SYSTEM_COLOR = {
    '벨하르': (96, 130, 168),
    '세르카': (47, 143, 134),
    '타르빅': (168, 90, 62),
    '오르넨': (176, 138, 62),
    '할라드': (112, 160, 190),
}

W = 1024
M = 12
GAP = 6
COLS = 7
CW = (W - 2 * M - GAP * (COLS - 1)) // COLS       # 137
PH = round(CW * 4 / 3)                             # 183
LH = 42
RH = PH + LH
HEAD = 66
FOOT = 22
ROWS = 4
H = HEAD + ROWS * RH + (ROWS - 1) * 8 + FOOT

d = ImageDraw.Draw(Image.new('RGB', (W, H), BG))
sheet = Image.new('RGB', (W, H), BG)
d = ImageDraw.Draw(sheet)

f_title = ImageFont.truetype(FONT, 20)
f_sub = ImageFont.truetype(FONT, 11)
f_name = ImageFont.truetype(FONT, 13)
f_role = ImageFont.truetype(FONT, 10)

d.text((M, 12), '현상금 항로 — 인물 초상 28인 콘택트시트', font=f_title, fill=TXT, stroke_width=1, stroke_fill=TXT)
d.text((M, 40), '전부 새로 그린 오리지널 · 플랫 단색 · 성계별 색 계열 · 원작 고유명사·캐릭터 0건', font=f_sub, fill=SUB)
d.line((M, 60, W - M, 60), fill=(50, 66, 92), width=1)

chars = json.load(open(os.path.join(HERE, 'characters.json'), encoding='utf-8'))
for i, c in enumerate(chars):
    r, col = divmod(i, COLS)
    x = M + col * (CW + GAP)
    y = HEAD + r * (RH + 8)
    d.rectangle((x, y, x + CW - 1, y + RH - 1), fill=CARD)
    im = Image.open(os.path.join(SRC, c['파일명'])).convert('RGB').resize((CW, PH), Image.LANCZOS)
    sheet.paste(im, (x, y))
    # 성계 색 칩
    sysc = SYSTEM_COLOR[c['성계']]
    d.rectangle((x + 4, y + 4, x + 10, y + 18), fill=sysc)
    d.rectangle((x + 3, y + PH + 10, x + 9, y + PH + 26), fill=sysc)
    d.text((x + 13, y + PH + 3), c['번호'] + ' ' + c['이름'], font=f_name, fill=TXT, stroke_width=0)
    d.text((x + 13, y + PH + 22), c['세력'] + ' · ' + c['직함'].split('(')[0], font=f_role, fill=SUB)

d.text((M, H - FOOT + 2), '성계 색 칩: ■벨하르 강철청회  ■세르카 청록  ■타르빅 잿빛홍토  ■오르넨 황동금  ■할라드 서리백청', font=f_role, fill=SUB)
sheet.save(OUT, optimize=True)
print('saved', OUT, sheet.size)
