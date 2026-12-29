"""Builds the A4 report (HTML, printed to PDF with Chrome) from the slide charts.

    python3 scripts/iac/report.py docs/recommendation-ai/簡報圖 out.html
"""
import re
import sys

S, OUT = sys.argv[1:3]


def chart(name, top, height):
    """The slide's drawing without its title and footer, which the report writes itself."""
    s = open(f'{S}/{name}.svg').read()
    return re.sub(r'<svg [^>]*?font-family', f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="80 {top} 1780 {height}" font-family', s, count=1)


def steps(rows):
    return '<ol class="steps">' + ''.join(f'<li><b>{h}</b><span>{b}</span></li>' for h, b in rows) + '</ol>'


def table(head, rows):
    return '<table><thead><tr>' + ''.join(f'<th>{h}</th>' for h in head) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in r) + '</tr>' for r in rows) + '</tbody></table>'


html = f"""<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>綠媒 GreenMatch 推薦機制與訓練說明</title><style>
@page {{ size: A4; margin: 18mm 16mm 16mm; @bottom-right {{ content: counter(page) " / " counter(pages); font: 9pt "PingFang TC"; color: #5c6e66; }} }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font: 10.5pt/1.7 "PingFang TC", "Noto Sans TC", sans-serif; color: #13241d; }}
h1 {{ font-size: 25pt; line-height: 1.3; margin: 0 0 2mm; }}
h2 {{ font-size: 16pt; line-height: 1.4; margin: 0 0 3mm; break-after: avoid; }}
h3 {{ font-size: 12pt; margin: 6mm 0 1.5mm; color: #1f7f52; break-after: avoid; }}
p {{ margin: 0 0 3mm; }} .lead {{ font-size: 12pt; color: #33463e; }} .note {{ font-size: 9pt; color: #5c6e66; }}
section {{ break-before: page; }}
.box {{ background: #e3f3ea; border-radius: 2mm; padding: 4mm 5mm; margin: 4mm 0; break-inside: avoid; }} .box p:last-child {{ margin: 0; }}
figure {{ margin: 3mm 0 5mm; break-inside: avoid; }} figure svg {{ width: 100%; display: block; }} figcaption {{ font-weight: 600; margin-bottom: 2mm; }}
table {{ width: 100%; border-collapse: collapse; margin: 2mm 0 4mm; }} tr {{ break-inside: avoid; }}
th, td {{ text-align: left; vertical-align: top; padding: 1.8mm 3mm 1.8mm 0; border-bottom: 1px solid #d8e1dc; }} th {{ font-size: 9pt; color: #5c6e66; }} td:first-child {{ font-weight: 600; white-space: nowrap; }}
.steps {{ list-style: none; counter-reset: s; margin: 2mm 0 4mm; padding: 0; }}
.steps li {{ counter-increment: s; position: relative; padding: 0 0 3.2mm 11mm; break-inside: avoid; }}
.steps li::before {{ content: counter(s); position: absolute; left: 0; top: .3mm; width: 7mm; height: 7mm; border-radius: 50%; background: #1f7f52; color: #fff; text-align: center; line-height: 7mm; font-weight: 600; font-size: 10pt; }}
.steps b {{ display: block; }} .steps span {{ color: #33463e; }}
</style></head><body>

<h1>推薦機制與訓練說明</h1>
<p class="lead">綠媒 GreenMatch・2026 年 12 月 27 日</p>
<div class="box"><p><b>重點</b></p>
<p>平台把工廠的口語需求整理成標準格式，再交給推薦機制，找出 2 家適合的廠商。</p>
<p>推薦模型用美國 37,882 筆節能建議訓練。用沒看過的新資料測試，同樣的設備有 61.5% 的機會排對，亂猜是 50%。</p>
<p>目前還沒有用台灣案件驗證，下一步是累積平台自己的成交結果。</p></div>

<h2 style="margin-top:8mm">一、從需求到推薦</h2>
{steps([
 ('工廠用自己的話描述', '例如：「空壓機有 3 台，都用了十幾年，電費越來越高，夏天冷氣也很耗電。」'),
 ('平台整理成標準需求表', '列出設備、台數、使用年數、問題與改善方向。claude.ai 版本由 Claude 整理，其他版本用規則整理。'),
 ('工廠確認或修改', '確認後才會送出，避免整理錯誤影響推薦。'),
 ('推薦機制找出 2 家廠商', '依設備需求、工廠資料與廠商資料排序，並附上理由。'),
])}
<h3>廠商怎麼排序</h3>
{table(['順序', '比較什麼', '原因'], [
 ['第一', '會不會做第一項設備', '不會做主要設備的廠商，其他條件再好也不該排前面'],
 ['第二', '訓練模型的分數', '看能承作哪些設備，以及提案被執行的機會'],
 ['同分時', '問卷權重', '10 家工廠票選：規模 31.25%、實績 25%、專長 18.75%、評價 12.5%、距離 12.5%'],
])}
<p class="note">目前影響排序的是需要改善的設備，以及工廠的人數、規模、產業與所在地。台數、年數和問題描述不影響排序，主要是讓廠商更快了解現場。</p>

<section><h2>二、訓練步驟</h2>
<p>核心做法是用舊資料學習，再用沒看過的新資料考試。</p>
{steps([
 ('取得資料', '美國能源部 IAC 計畫的工廠節能評估，共 171,530 項建議，記錄了工廠最後有沒有執行。'),
 ('篩選資料', '留下 2009–2024 年、有明確結果、預估能省錢且能對應平台設備的建議，共 45,074 筆。'),
 ('整理因子', '資料沒有廠商，所以用提出建議的大學輔導中心代替。每個因子只看當年度以前的紀錄，避免偷看答案。'),
 ('挑選因子', '測試 11 個因子，並在 2009–2022 年的資料裡做四輪測試。平均有進步，且至少三輪變好才留下，最後留下 3 個。'),
 ('訓練模型', '用 2009–2022 年的 37,882 筆訓練邏輯迴歸。模型反覆調整各因子的比重，讓預測誤差降到最低。'),
 ('用新資料考試', '用沒參與訓練的 2023–2024 年資料，共 7,192 筆、36 個輔導中心。'),
 ('檢查後放進網站', '把執行紀錄打亂後，正確率平均降回 50.8%，表示模型確實靠這些紀錄判斷。最後把訓練好的比重寫進網站。'),
])}
<h3>採用的 3 個因子</h3>
{table(['因子', '意思'], [
 ['同類設備的執行紀錄', '過去提出同類設備的改善，工廠有沒有執行'],
 ['所有提案的執行紀錄', '不分設備，過去的提案整體有沒有被執行'],
 ['工廠員工數', '幫助很小，而且同一案的廠商都相同，幾乎不影響排序'],
])}
<p class="note">設備種類是模型的基本欄位，不列入 11 個因子。</p></section>

<section><h2>三、訓練結果</h2>
<h3>換上對的因子，正確率從 50% 提高到 61.5%</h3>
<figure><figcaption>圖 1　同樣的設備，把有執行的提案排在沒執行前面的機率</figcaption>{chart('2-版本進步', 290, 590)}</figure>
<p>比亂猜高 11.5 個百分點，95% 區間是 6.6 到 15.9，沒有包含 0，不像是運氣。</p>
<h3>訓練資料越多，預測誤差越低</h3>
<figure><figcaption>圖 2　訓練資料量與預測誤差</figcaption>{chart('3-訓練曲線', 235, 720)}</figure>
<p>大約 1,000 次工廠評估後趨緩。再加入同類的美國資料幫助有限，下一步需要台灣案件。</p>
<p class="note">縱軸不從 0 開始。每點為 20 次隨機抽樣的平均，最後一點使用全部資料。</p></section>

<section><h2>四、哪些因子有用</h2>
<p>提案有沒有被執行，比做過幾件更重要。</p>
<figure><figcaption>圖 3　單獨加入每個因子後，比亂猜（50%）多排對幾個百分點</figcaption>{chart('4-因子比較', 240, 700)}</figure>
<p class="note">為 2015–2022 年四輪測試的平均。年用電量單獨有些幫助，但加入執行紀錄後沒有再明顯進步，所以沒有採用。</p>
<h2 style="margin-top:8mm">五、限制與下一步</h2>
{table(['目前的限制', '說明'], [
 ['還沒有台灣驗證', '訓練資料是美國工廠，61.5% 不是台灣廠商推薦的準確率'],
 ['輔導中心不等於廠商', '大學輔導中心提供免費評估，不是收費施工'],
 ['執行紀錄尚未發揮作用', '廠商同類設備滿 10 件結果才列入。平台還沒有廠商達到，目前以平均計算'],
 ['模型不會自動重新訓練', '成交紀錄會自動更新，但因子的比重要手動重新訓練'],
])}
<p><b>下一步：</b>累積台灣工廠的需求、選擇的廠商與執行結果，再用這些資料重新訓練。新版要在沒看過的案件上勝過現行版本，才會更換。</p>
<p class="note">資料來源：美國能源部 IAC／ITAC 資料庫，https://itac.university/download（2026 年 12 月 26 日版本）。完整數字與重新訓練方式請見專案的 docs/recommendation-ai 資料夾。</p></section>
</body></html>"""
open(OUT, 'w').write(html)
