"""Wide factor search: which few factors predict best that a proposal gets carried out?

    python3 scripts/iac/search_factors.py local-data/iac
Every history counts earlier fiscal years only. Choose on rolling splits inside 2009-2022, confirm on 2023+.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import factors  # noqa: E402

D = sys.argv[1]
SPLITS = [(2014, 2016), (2016, 2018), (2018, 2020), (2020, 2022)]
sig = lambda z: 1 / (1 + np.exp(-z))
num = factors.num

d = factors.table(D, last=2026)
A, R = pd.read_pickle(f'{D}/ASSESS.pkl'), pd.read_pickle(f'{D}/RECC.pkl')
A = A.assign(FY=num(A.FY), hours=num(A.PRODHOURS), sales=num(A.SALES), area=num(A.PLANT_AREA), ec=num(A.EC_plant_cost), gas=num(A.E2_plant_cost).fillna(0), kw=num(A.ED_plant_usage))
d = d.merge(A[['ID', 'hours', 'sales', 'area', 'ec', 'gas', 'kw']], on='ID', how='left')
FY, y = d.FY.to_numpy(), d.y.to_numpy()
old = FY <= 2022

# Every decided recommendation since 1981, with the facts histories are keyed on.
P = A[['ID', 'CENTER', 'STATE', 'NAICS', 'EMPLOYEES']].copy()
emp, nx = num(P.EMPLOYEES), num(P.NAICS).fillna(0).astype(int).astype(str)
P['tier'], P['ind'] = np.where(emp < 50, 'S', np.where(emp < 200, 'M', 'L')), nx.str[:3]
R = R[R.IMPSTATUS.isin(['I', 'N'])].assign(FY=lambda x: num(x.FY), arc=num(R.ARC2).map('{:.4f}'.format))
R = R[R.arc.str[0] == '2'].merge(P, on='ID')
R['w'] = (R.IMPSTATUS == 'I').astype(float)
R['equip'], R['arc3'] = np.where(R.arc.str.startswith(factors.SOLAR), 'solar_pv', R.arc.str[:4].map(factors.EQUIP)), R.arc.str[:5]
d = d.merge(P[['ID', 'ind']], on='ID').assign(arc3=d.arc.str[:5])


def past(ev, keys, window, col='w'):
    factors.WINDOW = window
    h = factors.history(ev[[*keys, 'FY', col]], keys, col)
    m = d[[*keys, 'FY']].merge(h, on=[*keys, 'FY'], how='left').fillna({'n': 0, 'v': 0})
    return m.n.to_numpy(), m.v.to_numpy()


def excess(keys, window, prior, expect='arc'):
    """How much better than expected for the same measure (or equipment); short records count as average."""
    n, v = past(E, keys, window, 'x_' + expect)
    return np.where(n >= factors.MIN_RECORD, v / (n + prior), 0)


# Expected result of each past recommendation: what everybody achieved on that measure in the 10 years before it.
E = R.reset_index(drop=True)
factors.WINDOW = 10
for name, prior in (('equip', 20), ('arc', 20)):
    h = factors.history(E[[name, 'FY', 'w']], [name], 'w')
    m = E[[name, 'FY']].merge(h, on=[name, 'FY'], how='left').fillna({'n': 0, 'v': 0})
    E['x_' + name] = E.w - ((m.v + prior * .45) / (m.n + prior)).to_numpy()


def rate(keys, window, prior=20):
    n, v = past(E, keys, window)
    return (v + prior * .45) / (n + prior)


same = d.groupby('ID')
log = lambda s: np.log(s.where(s > 0))
C = {
    # The provider: can tell two vendors apart.
    '同設備執行紀錄（現行）': ('V', d.v_equip_record), '整體執行紀錄（現行）': ('V', d.v_rating),
    '同措施執行紀錄': ('V', excess(['CENTER', 'arc'], 10, 10)), '同措施群執行紀錄': ('V', excess(['CENTER', 'arc3'], 10, 20)),
    '整體紀錄，扣除措施難度': ('V', excess(['CENTER'], 10, 50)), '近 3 年整體紀錄，扣除措施難度': ('V', excess(['CENTER'], 3, 30)),
    '近 3 年同設備紀錄，扣除措施難度': ('V', excess(['CENTER', 'equip'], 3, 20)), '同設備紀錄，扣除措施難度': ('V', excess(['CENTER', 'equip'], 10, 20)),
    '同業執行紀錄': ('V', excess(['CENTER', 'ind'], 10, 20)), '同規模執行紀錄': ('V', excess(['CENTER', 'tier'], 10, 30)),
    '同設備經驗件數': ('V', d.v_specialty), '總件數': ('V', d.v_track), '距離': ('V', d.v_distance),
    # What is proposed.
    '措施細項': ('M', rate(['arc'], 10)), '近 3 年措施執行率': ('M', rate(['arc'], 3)), '措施×規模': ('M', rate(['arc', 'tier'], 10)), '措施×產業': ('M', rate(['arc', 'ind'], 10)),
    '年節省金額': ('M', log(d.save)), '投資金額': ('M', log(d.cost)), '回本年限': ('M', log(d.cost) - log(d.save)),
    '節省金額在該廠的排名': ('M', same.save.rank(pct=True)), '該廠同設備建議數': ('M', d.groupby(['ID', 'equip']).y.transform('size')),
    # The factory: the same for every vendor in a case.
    '該廠收到幾項建議': ('F', np.log(same.y.transform('size'))), '員工數（現行）': ('F', d.f_emp), '年營收': ('F', log(d.sales)), '廠房面積': ('F', log(d.area)),
    '年運轉時數': ('F', d.hours.clip(0, 8784)), '年用電量': ('F', d.f_kwh), '平均電價': ('F', log(d.ec / d.kwh).clip(-5, 0)), '能源費占營收': ('F', log(d.bill) - log(d.sales)),
    '天然氣占能源費': ('F', d.gas / d.bill.where(d.bill > 0)), '所在州過去執行率': ('F', rate(['STATE'], 10)), '產業過去執行率': ('F', rate(['ind'], 10)),
}
KIND = {k: v[0] for k, v in C.items()}
clean = lambda s: pd.Series(np.asarray(s, float)).replace([np.inf, -np.inf], np.nan)
C = {k: clean(v[1]).pipe(lambda s: s.fillna(s[old].median())).to_numpy() for k, v in C.items()}
EQ = pd.get_dummies(d.equip).to_numpy(float)
NOW = [k for k in C if '現行' in k]


def fit(X, rows, l2=5.0, steps=7):
    mu, sd = X[rows].mean(0), X[rows].std(0) + 1e-9
    Z = np.column_stack([np.ones(rows.sum()), np.clip((X[rows] - mu) / sd, -6, 6)])
    w, Q = np.zeros(Z.shape[1]), np.eye(Z.shape[1]) * l2
    Q[0, 0] = 0
    for _ in range(steps):
        p = sig(Z @ w)
        w -= np.linalg.solve((Z * (p * (1 - p))[:, None]).T @ Z + Q, Z.T @ (p - y[rows]) + Q @ w)
    return np.clip(sig(w[0] + np.clip((X - mu) / sd, -6, 6) @ w[1:]), 1e-6, 1 - 1e-6), w[1 + EQ.shape[1]:]


design = lambda names: np.column_stack([EQ] + [C[n] for n in names])
loss = lambda e, s: float(-np.mean(y[e] * np.log(s[e]) + (1 - y[e]) * np.log(1 - s[e])))


def cv(names):
    X = design(names)
    return np.array([loss((FY > a) & (FY <= b), fit(X, FY <= a)[0]) for a, b in SPLITS])


def pair(k, yy, s):
    t = pd.DataFrame({'k': k, 'y': yy, 's': s})
    t['r'] = t.groupby('k').s.rank()
    g = t.groupby('k').agg(m=('y', 'size'), n=('y', 'sum'))
    g['r'] = t[t.y == 1].groupby('k').r.sum()
    g = g[(g.n > 0) & (g.n < g.m)]
    return float((g.r - g.n * (g.n + 1) / 2).sum() / (g.n * (g.m - g.n)).sum())


by_equip, by_arc = (d.equip + d.FY.astype(str)).to_numpy(), (d.arc + d.FY.astype(str)).to_numpy()


def cv_pair(names, key):
    X = design(names)
    return float(np.mean([pair(key[e], y[e], fit(X, FY <= a)[0][e]) for a, b in SPLITS for e in [(FY > a) & (FY <= b)]]))


def greedy(pool, start=(), stop=.0003, most=8):
    got, cur, path = list(start), cv(start), []
    while len(got) < most:
        t = {n: cv(got + [n]) for n in pool if n not in got}
        ok = {n: (cur - l).mean() for n, l in t.items() if (l < cur).sum() >= 3}
        n = max(ok, key=ok.get) if ok else None
        if n is None or ok[n] < stop:
            break
        got.append(n)
        cur = t[n]
        path.append((n, round(float(ok[n]), 5)))
    return got, path


b0 = cv([])
solo = {n: {'kind': KIND[n], 'gain': round(float((b0 - cv([n])).mean()), 5), 'same_equip': round(cv_pair([n], by_equip), 4), 'same_measure': round(cv_pair([n], by_arc), 4)} for n in C}
for n, v in sorted(solo.items(), key=lambda k: -k[1]['gain']):
    print(v['kind'], n, v['gain'], v['same_equip'], v['same_measure'])
best, path = greedy([n for n in C if n not in ('投資金額', '回本年限')])  # cost may have been updated after the fact
print('best overall', path)
vend, vpath = greedy([n for n in C if KIND[n] == 'V'], ['措施細項'])
print('best provider factors, measure known', vpath)

SETS = {'現行': NOW, '最佳組合': best, '最佳組合前 3 個': best[:3], '措施細項＋最佳廠商因子': vend}
rng, out = np.random.default_rng(1), {}
for lab, a, b in (('2023-2024', 2023, 2024), ('2025+', 2025, 2026)):
    e = np.flatnonzero((FY >= a) & (FY <= b))
    c = d.CENTER.to_numpy()[e]
    parts = [e[c == k] for k in np.unique(c)]
    draws = [np.concatenate([parts[k] for k in rng.integers(0, len(parts), len(parts))]) for _ in range(300)]
    S = {n: fit(design(v), old)[0] for n, v in SETS.items()}
    for n, s in S.items():
        r = {'same_equip': pair(by_equip[e], y[e], s[e]), 'same_measure': pair(by_arc[e], y[e], s[e]), 'loss': loss(e, s)}
        if n != '現行':
            for m, k in (('same_equip', by_equip), ('same_measure', by_arc)):
                r[m + '_ci'] = np.quantile([pair(k[i], y[i], s[i]) - pair(k[i], y[i], S['現行'][i]) for i in draws], [.025, .975]).round(4).tolist()
        out[f'{lab} {n}'] = r
        print(lab, n, {k: v if isinstance(v, list) else round(v, 4) for k, v in r.items()})
print('weights', dict(zip(best, fit(design(best), old)[1].round(3))))
json.dump({'solo': solo, 'best': path, 'provider': vpath, 'confirm': out}, open(f'{D}/search_factors.json', 'w'), ensure_ascii=False, indent=1)
