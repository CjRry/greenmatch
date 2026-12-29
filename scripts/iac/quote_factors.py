"""Would cost and payback, known once a vendor quotes, improve the model?

    python3 scripts/iac/quote_factors.py local-data/iac
Choose on rolling splits inside 2009-2022, confirm on 2023-2024 and on 2025+.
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
d = factors.table(D, last=2026)
y, FY = d.y.to_numpy(), d.FY.to_numpy()
key = (d.equip + d.FY.astype(str)).to_numpy()
old = FY <= 2022

has = d.cost > 0
lc, ls, lb = np.log(d.cost.where(has)), np.log(d.save), np.log(d.bill.where(d.bill > 0))
fill = lambda s: s.fillna(s[old].median()).to_numpy(float)
z = lambda s: np.column_stack([fill(s), (~has).to_numpy(float)])  # value, and "no cost stated"
# Carry-out rate of the exact measure in earlier years (e.g. fix leaks vs new compressor), relative to its equipment.
ev = d[['FY', 'arc', 'equip', 'y']]
R = pd.read_pickle(f'{D}/RECC.pkl')
R = R[R.IMPSTATUS.isin(['I', 'N'])].assign(FY=lambda x: factors.num(x.FY), arc=factors.num(R.ARC2).map('{:.4f}'.format))
R['v1'] = (R.IMPSTATUS == 'I').astype(float)
h = factors.history(R[['FY', 'arc', 'v1']], ['arc'], 'v1')
m = d[['arc', 'FY']].merge(h, on=['arc', 'FY'], how='left').fillna({'n': 0, 'v': 0})
detail = ((m.v + 20 * .45) / (m.n + 20)).to_numpy()[:, None]

EQ = pd.get_dummies(d.equip).to_numpy(float)
NOW = d[['v_equip_record', 'v_rating', 'f_emp']].to_numpy(float)
C = {
    '投資金額': z(lc), '回本年限': z(lc - ls), '年節省金額': fill(ls)[:, None], '投資占年能源費': z(lc - lb),
    '節省占年能源費': fill(ls - lb)[:, None], '措施細項': detail,
}


def fit(X, rows, l2=5.0):
    mu, sd = X[rows].mean(0), X[rows].std(0) + 1e-9
    Z = np.column_stack([np.ones(rows.sum()), (X[rows] - mu) / sd])
    w, P = np.zeros(Z.shape[1]), np.eye(Z.shape[1]) * l2
    P[0, 0] = 0
    for _ in range(12):
        p = sig(Z @ w)
        w -= np.linalg.solve((Z * (p * (1 - p))[:, None]).T @ Z + P, Z.T @ (p - y[rows]) + P @ w)
    b = w[1:] / sd
    return np.clip(sig(w[0] - b @ mu + X @ b), 1e-6, 1 - 1e-6), w[1:]


def pair(k, yy, s):
    a, w = [], []
    for g in pd.Series(range(len(yy))).groupby(k).groups.values():
        g = np.asarray(g)
        n, q = yy[g].sum(), len(g)
        if 0 < n < q:
            r = pd.Series(s[g]).rank().to_numpy()
            a.append((r[yy[g] == 1].sum() - n * (n + 1) / 2) / (n * (q - n)))
            w.append(n * (q - n))
    return float(np.average(a, weights=w))


def ev_on(names, last, a, b, rows=None):
    s, _ = fit(np.column_stack([EQ, NOW] + [C[n] for n in names]), FY <= last)
    e = (FY >= a) & (FY <= b) & (True if rows is None else rows)
    return pair(key[e], y[e], s[e]), float(-np.mean(y[e] * np.log(s[e]) + (1 - y[e]) * np.log(1 - s[e]))), s


def cv(names):
    r = np.array([ev_on(names, a, a + 1, b)[:2] for a, b in SPLITS])
    return r[:, 0].mean(), r[:, 1]


print('— leak checks —')
print('cost missing/zero by outcome', d.assign(no=~has).groupby(['y', d.FY >= 2023]).no.mean().round(3).to_dict())
g = d[has & old]
print('median cost within the same measure, carried out / not', round(float(np.exp((np.log(g.cost) - np.log(g.cost).groupby(g.arc).transform('median')).groupby(g.y).mean().diff().iloc[-1])), 3))
rnd = lambda c: (c % 100 == 0).mean()
print('share of round costs, carried out', round(rnd(g.cost[g.y == 1]), 3), 'not', round(rnd(g.cost[g.y == 0]), 3))

b_pair, b_loss = cv([])
print('base', round(b_pair, 4), b_loss.mean().round(4))
res = {}
for n in C:
    p, l = cv([n])
    _, w = fit(np.column_stack([EQ, NOW, C[n]]), old)
    res[n] = {'cv_pair': p, 'loss_gain': float((b_loss - l).mean()), 'years': int((l < b_loss).sum()), 'dir': float(w[EQ.shape[1] + 3])}
    print(n, {k: round(v, 4) for k, v in res[n].items()})
chosen, cur = [], b_loss
while len(chosen) < len(C):
    t = {n: cv(chosen + [n])[1] for n in C if n not in chosen}
    ok = {n: (cur - l).mean() for n, l in t.items() if (l < cur).sum() >= 3}
    n = max(ok, key=ok.get) if ok else None
    if n is None or ok[n] < .0002:
        break
    chosen.append(n)
    cur = t[n]
    print('+', n, round(ok[n], 5))

rng, conf = np.random.default_rng(1), {}
SETS = {'現行': [], '＋投資金額': ['投資金額'], '＋回本年限': ['回本年限'], '＋措施細項': ['措施細項'], '選出的組合': chosen}
for lab, a, b in (('2023-2024', 2023, 2024), ('2025+', 2025, 2026)):
    e = (FY >= a) & (FY <= b)
    c = d.CENTER.to_numpy()[e]
    parts = [np.flatnonzero(c == k) for k in np.unique(c)]
    draws = [np.concatenate([parts[k] for k in rng.integers(0, len(parts), len(parts))]) for _ in range(200)]
    s0 = ev_on([], 2022, a, b)[2][e]
    b0 = [pair(key[e][i], y[e][i], s0[i]) for i in draws]
    for n, names in SETS.items():
        p, l, s = ev_on(names, 2022, a, b)
        ci = np.quantile([pair(key[e][i], y[e][i], s[e][i]) - q for i, q in zip(draws, b0)], [.025, .975]).round(4).tolist() if names else None
        conf[f'{lab} {n}'] = {'pair': p, 'loss': l, 'gain_ci': ci}
        print(lab, n, names if n == '選出的組合' else '', round(p, 4), round(l, 4), ci)
# Same exact measure only: does price matter once we know what is being done?
k2 = (d.arc + d.FY.astype(str)).to_numpy()
for lab, a, b in (('2023-2024', 2023, 2024), ('2025+', 2025, 2026)):
    e = (FY >= a) & (FY <= b)
    print('same measure', lab, {n: round(pair(k2[e], y[e], ev_on(v, 2022, a, b)[2][e]), 4) for n, v in SETS.items()})
json.dump({'base_cv_pair': b_pair, 'solo': res, 'chosen': chosen, 'confirm': conf}, open(f'{D}/quote_factors.json', 'w'), ensure_ascii=False, indent=1)
