"""Draws the four 1920x1080 slides as SVG from recommender.json and evidence.json.

    python3 scripts/iac/slides.py local-data/iac docs/recommendation-ai/簡報圖

Open each SVG in a browser at 1920x1080 to save it as PNG.
"""
import json
import math
import sys

D, OUT = sys.argv[1:3]
M, V = json.load(open(f'{D}/recommender.json')), json.load(open(f'{D}/evidence.json'))
BG, INK, SOFT, MUTED, LINE, GREY = '#ffffff', '#13241d', '#33463e', '#5c6f66', '#d8e1dc', '#b9c7c0'
BRAND, STRONG, TINT = '#2e9e6a', '#1f7f52', '#e3f3ea'
SRC = '資料：美國能源部 IAC 計畫。以輔導中心代替廠商，尚未用台灣案件驗證。'


def t(x, y, s, size=30, fill=SOFT, w=400, a='start'):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{w}" text-anchor="{a}">{s}</text>'


def slide(name, title, sub, body, foot=SRC):
    open(f'{OUT}/{name}.svg', 'w').write(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080" font-family="PingFang TC, Noto Sans TC, sans-serif">'
        f'<rect width="1920" height="1080" fill="{BG}"/>{t(110, 140, title, 60, INK, 700)}{t(110, 205, sub, 32)}{"".join(body)}{t(110, 1020, foot, 24, MUTED)}</svg>')


pct = lambda x: f'{x * 100:.1f}%'
T = M['test']
rows, tests = M['rows']['train'], M['rows']['test']

# 1. How it works
b, steps = [], [
    ('1 真實紀錄', ['過去的節能提案', '最後有沒有執行', f'訓練 {rows:,} 筆']),
    ('2 找出因子', ['測試 11 個因子', '留下 3 個有幫助的', '最重要：過去執行紀錄']),
    ('3 訓練模型', ['邏輯迴歸', '學每個因子的比重', '算出執行機會']),
    ('4 推薦廠商', ['先看會不會做主要設備', '再比模型分數', '同分看問卷權重']),
]
for i, (h, ls) in enumerate(steps):
    x = 110 + i * 435
    b.append(f'<rect x="{x}" y="310" width="375" height="330" rx="12" fill="{TINT}"/>' + t(x + 30, 380, h, 38, STRONG, 700))
    b += [t(x + 30, 455 + k * 60, s, 31, INK) for k, s in enumerate(ls)]
    if i < 3:
        b.append(f'<path d="M{x + 388} 475h28m-12-12l12 12l-12 12" fill="none" stroke="{MUTED}" stroke-width="4"/>')
b.append(t(110, 750, '怎麼確認它真的學到東西？', 38, INK, 700))
b.append(t(110, 815, f'用 2009–2022 年的資料學習，再用沒看過的 2023–2024 年考試（{tests:,} 筆）。', 32))
b.append(t(110, 870, '每個因子只看當年度以前的紀錄，避免偷看答案。', 32))
slide('1-運作原理', '從過去的提案，學習哪種推薦更可能被執行', '推薦機制的四個步驟', b)

# 2. Versions
b, W, X0 = [], 1180, 560
data = [('只看設備種類', '等於亂猜', T['只看設備種類'], GREY), ('加入件數、規模、距離', '常見的挑選條件', T['設備＋件數、規模、距離'], GREY), ('改用執行紀錄', '採用的模型', T['選出的模型'], BRAND)]
for i, (h, s, m, c) in enumerate(data):
    y, v = 330 + i * 180, m['same_equip']
    b += [t(X0 - 30, y + 45, h, 34, INK, 700, 'end'), t(X0 - 30, y + 88, s, 26, MUTED, 400, 'end'),
          f'<rect x="{X0}" y="{y}" width="{W * v:.0f}" height="100" rx="4" fill="{c}"/>', t(X0 + W * v + 24, y + 66, pct(v), 46, INK, 700)]
b.append(f'<line x1="{X0}" x2="{X0}" y1="300" y2="820" stroke="{GREY}" stroke-width="2"/>')
b.append(f'<line x1="{X0 + W / 2}" x2="{X0 + W / 2}" y1="300" y2="820" stroke="{INK}" stroke-width="2" stroke-dasharray="8 8"/>')
b.append(t(X0 + W / 2, 860, '亂猜 50%', 26, SOFT, 400, 'middle'))
g = M['gain_over_equipment']['same_equip']
b.append(t(110, 930, f'比亂猜高 {g["diff"] * 100:.1f} 個百分點（95% 區間 {g["ci95"][0] * 100:.1f} 到 {g["ci95"][1] * 100:.1f}）', 34, INK, 700))
slide('2-版本進步', f'換上對的因子，排對的機率從 50% 提高到 {pct(T["選出的模型"]["same_equip"])}', '同樣的設備，把「有執行」的提案排在「沒執行」前面的機率', b)

# 3. Learning curve
b, C = [], V['curve']
L, R, top, bot, lo, hi = 230, 1700, 320, 840, 0.63, 0.71
xs = lambda n: L + (R - L) * (math.log(n) - math.log(25)) / (math.log(C[-1]['plants']) - math.log(25))
ys = lambda v: bot - (bot - top) * (v - lo) / (hi - lo)
for v in (0.64, 0.66, 0.68, 0.70):
    b += [f'<line x1="{L}" x2="{R}" y1="{ys(v):.0f}" y2="{ys(v):.0f}" stroke="{LINE}" stroke-width="2"/>', t(L - 20, ys(v) + 9, f'{v:.2f}', 26, MUTED, 400, 'end')]
for c in C:
    if c['plants'] in (25, 100, 500, 2000, C[-1]['plants']):
        b.append(t(xs(c['plants']), bot + 45, f"{c['plants']:,}", 26, MUTED, 400, 'middle'))
b.append(t((L + R) / 2, bot + 95, '用來訓練的工廠評估數', 28, SOFT, 400, 'middle'))
ref = T['只看設備種類']['logloss']
b += [f'<line x1="{L}" x2="{R}" y1="{ys(ref):.0f}" y2="{ys(ref):.0f}" stroke="{INK}" stroke-width="2" stroke-dasharray="8 8"/>', t(R, ys(ref) - 16, f'只看設備種類 {ref:.3f}', 28, SOFT, 400, 'end')]
b.append(f'<polyline fill="none" stroke="{BRAND}" stroke-width="6" stroke-linejoin="round" points="{" ".join(f"{xs(c["plants"]):.0f},{ys(c["loss"]):.0f}" for c in C)}"/>')
b += [f'<circle cx="{xs(c["plants"]):.0f}" cy="{ys(c["loss"]):.0f}" r="10" fill="{BRAND}" stroke="{BG}" stroke-width="3"/>' for c in C]
b += [t(xs(25) + 26, ys(C[0]['loss']) - 24, f"{C[0]['loss']:.3f}", 34, INK, 700), t(R + 24, ys(C[-1]['loss']) + 12, f"{C[-1]['loss']:.3f}", 34, INK, 700)]
b.append(t(L, top - 40, '預測誤差（越低越好）', 28, SOFT))
slide('3-訓練曲線', '訓練資料越多，預測誤差越低', '約 1,000 家後趨緩：再加同類資料幫助有限，下一步需要台灣案件', b, SRC + ' 每點為 20 次隨機抽樣平均（最後一點為全部資料）。縱軸不從 0 開始。')

# 4. Factors
b, S = [], sorted(M['solo'].items(), key=lambda k: -k[1]['same_equip'])
used = {k for k, _ in M['steps']}
RENAME = {'整體執行紀錄': '過去所有提案的執行紀錄', '同設備執行紀錄': '同類設備的執行紀錄'}
for i, (k, m) in enumerate(S):
    y, v, on = 270 + i * 60, (m['same_equip'] - 0.5) * 100, k in used
    b += [t(610, y + 31, RENAME.get(k, k), 30, INK, 700 if on else 400, 'end'),
          f'<rect x="640" y="{y}" width="{max(3, v * 95):.0f}" height="42" rx="4" fill="{BRAND if on else GREY}"/>', t(640 + max(3, v * 95) + 18, y + 32, f'+{v + 1e-6:.1f}', 30, INK, 700 if on else 400)]
b += [f'<line x1="640" x2="640" y1="255" y2="925" stroke="{GREY}" stroke-width="2"/>',
      f'<rect x="1240" y="560" width="30" height="30" rx="4" fill="{BRAND}"/>', t(1285, 586, '採用', 30), f'<rect x="1240" y="615" width="30" height="30" rx="4" fill="{GREY}"/>', t(1285, 641, '未採用', 30),
      t(1240, 735, '員工數幫助很小，且同一案的', 28, MUTED), t(1240, 775, '廠商都相同，幾乎不影響排序。', 28, MUTED)]
slide('4-因子比較', '提案有沒有被執行，比做過幾件更重要', '單獨加入每個因子後，比亂猜（50%）多排對幾個百分點', b, SRC + ' 為 2015–2022 年四段測試的平均。')
