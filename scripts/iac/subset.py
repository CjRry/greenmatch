"""Does training on LESS data make the model better? Evaluation rows are never filtered, so scores are comparable.

    python3 scripts/iac/subset.py local-data/iac
Choose on four rolling splits inside 2009-2022; 2023-2024 is only a confirmation.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import factors  # noqa: E402

D = sys.argv[1]
sig = lambda z: 1 / (1 + np.exp(-z))
F = ['v_equip_record', 'v_rating', 'f_emp']
SPLITS = [(2014, 2016), (2016, 2018), (2018, 2020), (2020, 2022)]


def prepare(window):
    factors.WINDOW = window
    d = factors.table(D)
    X = np.column_stack([pd.get_dummies(d.equip).to_numpy(float), d[F].to_numpy(float)])
    return d, X, d.y.to_numpy(), (d.equip + d.FY.astype(str)).to_numpy()


def fit(X, y, rows, l2=5.0):
    mu, sd = X[rows].mean(0), X[rows].std(0) + 1e-9
    Z = np.column_stack([np.ones(rows.sum()), (X[rows] - mu) / sd])
    w, P = np.zeros(Z.shape[1]), np.eye(Z.shape[1]) * l2
    P[0, 0] = 0
    for _ in range(12):
        p = sig(Z @ w)
        w -= np.linalg.solve((Z * (p * (1 - p))[:, None]).T @ Z + P, Z.T @ (p - y[rows]) + P @ w)
    b = w[1:] / sd
    return sig(w[0] - b @ mu + X @ b)


def pair(key, y, s):
    a, w = [], []
    for g in pd.Series(range(len(y))).groupby(key).groups.values():
        g = np.asarray(g)
        n, m = y[g].sum(), len(g)
        if 0 < n < m:
            r = pd.Series(s[g]).rank().to_numpy()
            a.append((r[y[g] == 1].sum() - n * (n + 1) / 2) / (n * (m - n)))
            w.append(n * (m - n))
    return float(np.average(a, weights=w))


def score(P, keep, last, first_eval, last_eval):
    d, X, y, key = P
    tr = keep(d, last) & (d.FY <= last).to_numpy()
    ev = ((d.FY >= first_eval) & (d.FY <= last_eval)).to_numpy()
    s = np.clip(fit(X, y, tr), 1e-6, 1 - 1e-6)[ev]
    return int(tr.sum()), pair(key[ev], y[ev], s), float(-np.mean(y[ev] * np.log(s) + (1 - y[ev]) * np.log(1 - s))), s


full = prepare(10)
d0 = full[0]
n, c = d0.groupby('ID').y.transform('size').to_numpy(), d0.groupby('ID').y.transform('sum').to_numpy()
recent = lambda k: lambda d, last: (d.FY > last - k).to_numpy()
RULES = {
    '全部資料（現行）': (full, lambda d, last: np.ones(len(d), bool)),
    '只用最近 8 年': (full, recent(8)), '只用最近 5 年': (full, recent(5)), '只用最近 3 年': (full, recent(3)), '只用最近 2 年': (full, recent(2)),
    '只用 200 人以下工廠': (full, lambda d, last: (d.emp < 200).to_numpy()),
    '去掉整廠都未執行的評估': (full, lambda d, last: ~((n >= 3) & (c == 0))),
    '去掉整廠都相同結果的評估': (full, lambda d, last: ~((n >= 3) & ((c == 0) | (c == n)))),
    '只留紀錄滿 10 件的提案': (full, lambda d, last: (d.n_eq >= 10).to_numpy()),
    '執行紀錄只看近 5 年': (prepare(5), lambda d, last: np.ones(len(d), bool)),
    '執行紀錄只看近 3 年': (prepare(3), lambda d, last: np.ones(len(d), bool)),
}
out, preds = [], {}
for name, (P, keep) in RULES.items():
    cv = [score(P, keep, a, a + 1, b)[1:3] for a, b in SPLITS]
    m, p, l, preds[name] = score(P, keep, 2022, 2023, 2024)
    out.append({'rule': name, 'rows': m, 'cv_pair': np.mean([x[0] for x in cv]), 'cv_loss': np.mean([x[1] for x in cv]), 'cv_each': [round(x[1], 4) for x in cv], 'test_pair': p, 'test_loss': l})

# Uncertainty against today's model on 2023-2024, resampling whole centres.
ev = (d0.FY >= 2023).to_numpy()
assert all((P[0].ID.to_numpy() == d0.ID.to_numpy()).all() and (P[2] == full[2]).all() for P, _ in RULES.values())
cen, key, y = d0.CENTER.to_numpy()[ev], full[3][ev], full[2][ev]
parts = [np.flatnonzero(cen == k) for k in np.unique(cen)]
rng = np.random.default_rng(1)
draws = [np.concatenate([parts[k] for k in rng.integers(0, len(parts), len(parts))]) for _ in range(200)]
base = preds['全部資料（現行）']
b0 = [pair(key[i], y[i], base[i]) for i in draws]
for o in out:
    if o['rule'].startswith(('只用最近 5', '執行紀錄')) or o['cv_loss'] == min(x['cv_loss'] for x in out):
        o['gain_ci'] = [round(float(q), 4) for q in np.quantile([pair(key[i], y[i], preds[o['rule']][i]) - b for i, b in zip(draws, b0)], [.025, .975])]
json.dump(out, open(f'{D}/subset.json', 'w'), ensure_ascii=False, indent=1)
for o in out:
    print(o['rule'], o['rows'], *(f'{k}={o[k]:.4f}' for k in ('cv_pair', 'cv_loss', 'test_pair', 'test_loss')), o['cv_each'], o.get('gain_ci', ''))
