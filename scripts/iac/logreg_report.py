"""Builds the A4 logistic-regression training document (HTML, printed to PDF with Chrome) from recommender.json.

    python3 scripts/iac/logreg_report.py local-data/iac/recommender.json out.html
"""
import json
import math
import sys

R = json.load(open(sys.argv[1]))
C, T = R['coef'], R['test']
NAME = dict(air_compressor='空壓機', lighting='照明', boiler='鍋爐', ems='能源管理系統', motor_vfd='馬達／變頻', hvac='空調', pump_fan='泵浦／風機', chiller='冰水主機', heat_pump='熱泵', solar_pv='太陽能')
EMP = R['median']['f_emp']
score = lambda e, same=0.0, overall=0.0: C['intercept'] + C[f'equip:{e}'] + C['v_equip_record'] * same + C['v_rating'] * overall + C['f_emp'] * math.log(EMP)
sig = lambda z: 1 / (1 + math.exp(-z))
pct = lambda v, n=1: f'{v * 100:.{n}f}%'
sgn = lambda v, n=2: f'{v:+.{n}f}'.replace('-', '−')


def table(head, rows, cls=''):
    return f'<table class="{cls}"><thead><tr>' + ''.join(f'<th>{h}</th>' for h in head) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rows) + '</tbody></table>'


def steps(rows):
    return '<ol class="steps">' + ''.join(f'<li><b>{h}</b><span>{b}</span></li>' for h, b in rows) + '</ol>'


def bars():
    rows = sorted(NAME, key=lambda e: -C[f'equip:{e}'])
    out = []
    for i, e in enumerate(rows):
        p, y = sig(score(e)), i * 34
        out.append(f'<text x="150" y="{y + 20}" text-anchor="end">{NAME[e]}</text><rect x="162" y="{y + 5}" width="{p * 800:.1f}" height="20" rx="3" fill="#1f7f52"/>'
                   f'<text x="{162 + p * 800 + 10:.1f}" y="{y + 20}" font-weight="600">{pct(p, 0)}</text><text x="840" y="{y + 20}" text-anchor="end" fill="#5c6e66">{sgn(C[f"equip:{e}"])}</text>')
    return f'<svg viewBox="0 -26 860 {len(rows) * 34 + 28}"><text x="162" y="-8" fill="#5c6e66">估計執行機會</text><text x="840" y="-8" text-anchor="end" fill="#5c6e66">係數</text>{"".join(out)}<line x1="162" x2="162" y1="0" y2="{len(rows) * 34}" stroke="#9fb3a8"/></svg>'


def calibration():
    X, Y = lambda v: 90 + v * 640, lambda v: 330 - v * 380
    grid = ''.join(f'<line x1="90" x2="602" y1="{Y(v)}" y2="{Y(v)}" stroke="#e3e9e5"/><text x="80" y="{Y(v) + 5}" text-anchor="end" fill="#5c6e66">{v * 100:.0f}%</text><text x="{X(v)}" y="354" text-anchor="middle" fill="#5c6e66">{v * 100:.0f}%</text>' for v in (0, .2, .4, .6, .8))
    dots = ''.join(f'<circle cx="{X(b["p"]):.1f}" cy="{Y(b["y"]):.1f}" r="7" fill="#1f7f52" stroke="#fff" stroke-width="2"/>' for b in R['calibration'])
    return (f'<svg viewBox="0 -14 860 398">{grid}<line x1="{X(0)}" y1="{Y(0)}" x2="{X(.8)}" y2="{Y(.8)}" stroke="#9fb3a8" stroke-dasharray="6 5" stroke-width="2"/>{dots}'
            f'<text x="{X(.8) + 12}" y="{Y(.8) + 6}" fill="#5c6e66">虛線：預測與實際相同</text><text x="346" y="380" text-anchor="middle" fill="#5c6e66">模型估計的執行機會</text><text x="90" y="10" fill="#5c6e66">實際執行的比例</text></svg>')


def curve():
    X, Y = lambda z: 430 + z * 85, lambda v: 270 - v * 240
    line = ' '.join(f'{X(k / 10):.1f},{Y(sig(k / 10)):.1f}' for k in range(-40, 41))
    grid = ''.join(f'<line x1="90" x2="770" y1="{Y(v)}" y2="{Y(v)}" stroke="#e3e9e5"/><text x="80" y="{Y(v) + 5}" text-anchor="end" fill="#5c6e66">{v * 100:.0f}%</text>' for v in (0, .5, 1))
    ticks = ''.join(f'<text x="{X(z)}" y="296" text-anchor="middle" fill="#5c6e66">{str(z).replace("-", "−")}</text>' for z in (-4, -2, 0, 2, 4))
    dots = ''.join(f'<circle cx="{X(score(e)):.1f}" cy="{Y(sig(score(e))):.1f}" r="6" fill="#1f7f52" stroke="#fff" stroke-width="2"/><text x="{X(score(e)) + dx:.1f}" y="{Y(sig(score(e))) + dy:.1f}" text-anchor="{a}">{NAME[e]} {pct(sig(score(e)), 0)}</text>'
                   for e, dx, dy, a in (('solar_pv', -12, -8, 'end'), ('air_compressor', 14, 14, 'start')))
    return f'<svg viewBox="0 -4 860 330">{grid}{ticks}<polyline points="{line}" fill="none" stroke="#1f7f52" stroke-width="2.5"/>{dots}<text x="430" y="320" text-anchor="middle" fill="#5c6e66">各因子加總後的 z</text><text x="90" y="10" fill="#5c6e66">執行機會</text></svg>'


same, overall = (15 - 20 * .5) / (20 + 20), (15 - 20 * .5) / (20 + 50)
z0, z1 = score('air_compressor'), score('air_compressor', same, overall)
solar, ems = sig(score('solar_pv')), sig(score('ems'))
g, m, base, old = R['gain_over_equipment']['same_equip'], T['選出的模型'], T['只看設備種類'], T['設備＋件數、規模、距離']
cv0, cv1 = R['cv_base'], R['cv_final']
tr, te = R['rows']['train'], R['rows']['test']

html = f"""<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>綠媒 GreenMatch 邏輯迴歸訓練說明</title><style>
@page {{ size: A4; margin: 18mm 16mm 16mm; @bottom-right {{ content: counter(page) " / " counter(pages); font: 9pt "PingFang TC"; color: #5c6e66; }} }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font: 10.5pt/1.7 "PingFang TC", "Noto Sans TC", sans-serif; color: #13241d; }}
h1 {{ font-size: 25pt; line-height: 1.3; margin: 0 0 2mm; }}
h2 {{ font-size: 16pt; line-height: 1.4; margin: 0 0 3mm; break-after: avoid; }}
h3 {{ font-size: 12pt; margin: 6mm 0 1.5mm; color: #1f7f52; break-after: avoid; }}
p {{ margin: 0 0 3mm; }} .lead {{ font-size: 12pt; color: #33463e; }} .note {{ font-size: 9pt; color: #5c6e66; }}
section {{ break-before: page; }}
.box {{ background: #e3f3ea; border-radius: 2mm; padding: 4mm 5mm; margin: 4mm 0; break-inside: avoid; }} .box p:last-child {{ margin: 0; }}
.formula {{ font: 11.5pt/1.9 Menlo, "PingFang TC", monospace; background: #f1f5f2; border-radius: 2mm; padding: 3mm 5mm; margin: 2mm 0 4mm; break-inside: avoid; }}
figure {{ margin: 3mm 0 4mm; break-inside: avoid; }} svg {{ width: 100%; display: block; font: 15px "PingFang TC", sans-serif; fill: #13241d; }} figcaption {{ font-weight: 600; margin-bottom: 2mm; }}
table {{ width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; }} tr {{ break-inside: avoid; }}
th, td {{ text-align: left; vertical-align: top; padding: 1.6mm 3mm 1.6mm 0; border-bottom: 1px solid #d8e1dc; }} th {{ font-size: 9pt; color: #5c6e66; }} td:first-child {{ font-weight: 600; white-space: nowrap; }}
.steps {{ list-style: none; counter-reset: s; margin: 2mm 0 4mm; padding: 0; }}
.steps li {{ counter-increment: s; position: relative; padding: 0 0 3mm 11mm; break-inside: avoid; }}
.steps li::before {{ content: counter(s); position: absolute; left: 0; top: .3mm; width: 7mm; height: 7mm; border-radius: 50%; background: #1f7f52; color: #fff; text-align: center; line-height: 7mm; font-weight: 600; font-size: 10pt; }}
.steps b {{ display: block; }} .steps span {{ color: #33463e; }}
</style></head><body>

<h1>邏輯迴歸訓練說明</h1>
<p class="lead">綠媒 GreenMatch 廠商推薦模型・2026 年 12 月 29 日整理</p>
<div class="box"><p><b>重點</b></p>
<p>模型用美國工廠的 {tr:,} 筆節能建議訓練，估計「這個提案會不會被工廠執行」。</p>
<p>用沒參與訓練的 {te:,} 筆新資料測試，同樣設備的兩個提案，有 {pct(m['same_equip'])} 的機會排對先後，亂猜是 50%。</p>
<p>問卷權重仍然保留。模型分數相同時，由問卷權重決定先後。</p></div>

<h2 style="margin-top:7mm">一、為什麼用邏輯迴歸</h2>
<p>我們要預測的答案只有兩種：有執行，或沒執行。邏輯迴歸適合這種題目，會算出 0% 到 100% 之間的機會。每個因子加多少分、扣多少分都看得到，也容易向工廠說明。</p>
<h3>計算方式</h3>
<div class="formula">z = 起始值 + 設備係數 + 3.00 × 同類設備紀錄<br>　　+ 1.17 × 整體紀錄 − 0.04 × ln(員工數)<br>執行機會 = 1 ÷ (1 + e<sup>−z</sup>)</div>
<p>先把各因子的分數加總成 z，再換算成機會。z 等於 0 時剛好是 50%，越大機會越高。</p>
<figure><figcaption>圖 1　z 怎麼換算成執行機會</figcaption>{curve()}</figure>
<p class="note">以 {EMP} 人工廠、廠商紀錄為平均值計算。</p>

<section><h2>二、訓練步驟</h2>
{steps([
 ('取得資料', '美國能源部 IAC 計畫的工廠節能評估，共 171,530 項建議，記錄了工廠最後有沒有執行。'),
 ('篩選資料', f'留下 2009–2024 年、有明確結果、預估能省錢，且能對應平台設備的建議，共 {tr + te:,} 筆。'),
 ('設定答案', '有執行記為 1，沒執行記為 0。'),
 ('整理因子', '資料沒有廠商，用提出建議的大學輔導中心代替。紀錄只計算當年度以前的 10 年，避免偷看答案。'),
 ('挑選因子', '在 2009–2022 年的資料裡做四輪測試。因子要平均有進步，且至少三輪變好才留下。'),
 ('訓練係數', f'用 2009–2022 年的 {tr:,} 筆，反覆調整係數，讓預測誤差降到最低。'),
 ('用新資料考試', f'用 2023–2024 年的 {te:,} 筆、{R["centers"]["test"]} 個輔導中心測試。'),
])}
<h3>四輪測試怎麼切</h3>
{table(['輪次', '訓練用', '測試用'], [['第 1 輪', '2009–2014 年', '2015–2016 年'], ['第 2 輪', '2009–2016 年', '2017–2018 年'], ['第 3 輪', '2009–2018 年', '2019–2020 年'], ['第 4 輪', '2009–2020 年', '2021–2022 年']])}
<h3>訓練設定</h3>
{table(['項目', '設定', '用途'], [
 ['誤差指標', '對數損失（log loss）', '猜得越有把握卻猜錯，扣分越重'],
 ['防止過度擬合', 'L2 正則化，強度 5', '避免係數為了配合舊資料而變得太極端'],
 ['求解方法', '牛頓法，更新 12 次', '逐步逼近誤差最低的係數'],
 ['因子處理', '先標準化，算完再換回原單位', '讓不同單位的因子能一起訓練'],
])}</section>

<section><h2>三、選出哪些因子</h2>
<p>設備種類是模型的基本欄位。另外測試 11 個因子，最後留下 3 個，依選入順序排列：</p>
{table(['因子', '加入後誤差降低', '係數', '意思'], [
 ['同類設備紀錄', f'{R["steps"][0][1]:.5f}', sgn(C['v_equip_record']), '過去提出同類設備的改善，被執行的比例比平均高多少'],
 ['整體紀錄', f'{R["steps"][1][1]:.5f}', sgn(C['v_rating']), '所有提案被執行的比例，比平均高多少'],
 ['員工數', f'{R["steps"][2][1]:.5f}', sgn(C['f_emp']), '影響很小，而且同一案的廠商都相同'],
])}
<p>四輪測試的平均誤差，從 {cv0['logloss']:.4f} 降到 {cv1['logloss']:.4f}。因子的單位不同，不能只看係數大小比較重要性。</p>
<h3>設備種類的係數</h3>
<figure><figcaption>圖 2　各設備的估計執行機會（{EMP} 人工廠、紀錄為平均值）</figcaption>{bars()}</figure>
<p class="note">起始值為 {sgn(C['intercept'])}。IAC 沒有熱泵代碼，以「熱能回收」代替；泵浦／風機只對應到「通風」。</p></section>

<section><h2>四、實際算一次</h2>
<p>假設 {EMP} 人的工廠要改善空壓機。甲廠商過去 20 件空壓機提案有 15 件被執行（75%），平台平均是 50%，而且沒有其他設備的紀錄。</p>
{table(['項目', '計算', '結果'], [
 ['同類設備紀錄', '(15 − 20 × 50%) ÷ (20 + 20)', f'{same:.3f}'],
 ['整體紀錄', '(15 − 20 × 50%) ÷ (20 + 50)', f'{overall:.3f}'],
 ['紀錄普通的廠商', f'z = {z0:.2f}', f'執行機會 {pct(sig(z0))}'],
 ['甲廠商', f'z = {z0:.2f} + 3.00 × {same:.3f} + 1.17 × {overall:.3f} = {z1:.2f}', f'執行機會 {pct(sig(z1))}'],
])}
<p>分母多加 20 或 50，是先混入一批「平均表現」的提案，避免只做過幾件的廠商分數忽高忽低。紀錄未滿 10 件時，一律當作平均。</p>
<h3>怎麼變成推薦分數</h3>
<p>每項設備先算「承作程度 × 執行機會」，再取平均。例如需求是太陽能與能源管理系統，廠商兩項都能完整承作，紀錄為平均：</p>
<div class="formula">（{pct(solar)} + {pct(ems)}）÷ 2 = {pct((solar + ems) / 2)}，約 {round((solar + ems) * 50)} 分</div>
<h2 style="margin-top:8mm">五、和問卷權重的關係</h2>
<p>問卷得出的比例沒有被取代，也沒有參與模型訓練。推薦依下列順序比較：</p>
{table(['順序', '比較什麼', '來源'], [['第一', '會不會做第一項設備', '平台規則'], ['第二', '模型分數', '邏輯迴歸訓練'], ['同分時', '問卷權重算出的分數', '10 家工廠的問卷']])}
{table(['問卷權重', '規模', '實績', '專長', '評價', '距離', '合計'], [['票數', 5, 4, 3, 2, 2, 16], ['比例', '31.25%', '25%', '18.75%', '12.5%', '12.5%', '100%']])}
<p class="note">工廠自己選擇權重時，改依工廠的權重排序。新版網站的「適合／不適合」只調整這家工廠的問卷權重，不會改變模型係數。</p></section>

<section><h2>六、測試結果</h2>
{table(['方法', '同樣設備排對的機率', '預測誤差'], [
 ['只看設備種類', pct(base['same_equip']), f"{base['logloss']:.4f}"],
 ['加上件數、規模、距離', pct(old['same_equip']), f"{old['logloss']:.4f}"],
 ['採用的模型', f"<b>{pct(m['same_equip'])}</b>", f"<b>{m['logloss']:.4f}</b>"],
])}
<p>比只看設備種類高 {g['diff'] * 100:.1f} 個百分點，95% 區間是 {g['ci95'][0] * 100:.1f} 到 {g['ci95'][1] * 100:.1f}，沒有包含 0。</p>
<figure><figcaption>圖 3　預測機會與實際結果很接近</figcaption>{calibration()}</figure>
<p class="note">把 {te:,} 筆測試資料依預測機會由低到高分成 5 組，每組約 {R['calibration'][0]['n']:,} 筆。</p>
<h3>另外做的檢查</h3>
{table(['檢查', '結果', '代表什麼'], [
 ['打亂各中心的紀錄', f"20 次平均 {pct(R['check_shuffled_same_equip'][0])}，最高 {pct(R['check_shuffled_same_equip'][1])}", '接近亂猜，表示模型確實靠紀錄判斷'],
 ['假設去年結果還不知道', pct(R['check_lag2']['same_equip']), '成績下降，但仍高於 50%'],
])}</section>

<section><h2>七、限制與下一步</h2>
{table(['目前的限制', '說明'], [
 ['還沒有台灣驗證', f"訓練資料來自美國工廠，{pct(m['same_equip'])} 不是台灣廠商推薦的準確率"],
 ['輔導中心不等於廠商', '大學輔導中心提供免費評估，不是收費施工'],
 ['紀錄尚未發揮作用', '平台還沒有廠商累積到 10 件結果，目前都以平均計算，因此常由問卷權重決定先後'],
 ['係數不會自動更新', '廠商紀錄會隨案件更新，但係數需要手動重新訓練'],
])}
<p><b>下一步：</b>累積台灣工廠的選擇與執行結果，再重新訓練。新版要在沒看過的案件上勝過現行版本，才會更換。</p>
<h3>如何重新訓練</h3>
<p>需要 Python 3、pandas 與 numpy，約 30 秒。訓練資料只存在原專案，請在 greenmatch-main 資料夾執行：</p>
<div class="formula" style="font-size:9.5pt">python3 scripts/iac/train_recommender.py local-data/iac src/data/iacModel.ts</div>
{table(['檔案', '內容'], [
 ['scripts/iac/factors.py', '篩選資料、整理因子'], ['scripts/iac/train_recommender.py', '挑選因子、訓練、測試、輸出係數'],
 ['src/data/iacModel.ts', '網站使用的係數'], ['src/core/domain/recommendModel.ts', '網站計算執行機會的程式'],
])}
<p class="note">2026 年 12 月 29 日重跑一次，係數與測試成績都和網站現用版本相同。資料來源：美國能源部 IAC／ITAC 資料庫，https://itac.university/download（2026 年 12 月 26 日版本）。</p></section>
</body></html>"""
open(sys.argv[2], 'w').write(html)
