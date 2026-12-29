"""Numbers behind the presentation charts: does the model improve with more data and longer records?

    python3 scripts/iac/evidence.py local-data/iac
Every score is on 2023-2024, which no training run here has seen.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from factors import table  # noqa: E402

D = sys.argv[1]
rng = np.random.default_rng(20261227)
sig = lambda z: 1 / (1 + np.exp(-z))
F = ['v_equip_record', 'v_rating', 'f_emp']
d = table(D)
y = d.y.to_numpy()
te, pool = (d.FY >= 2023).to_numpy(), (d.FY <= 2022).to_numpy()
X = np.column_stack([pd.get_dummies(d.equip).to_numpy(float), d[F].to_numpy(float)])
key = (d.equip + d.FY.astype(str)).to_numpy()


def fit(rows, l2=5.0):
    mu, sd = X[rows].mean(0), X[rows].std(0) + 1e-9
    Z = np.column_stack([np.ones(len(rows)), (X[rows] - mu) / sd])
    w, P = np.zeros(Z.shape[1]), np.eye(Z.shape[1]) * l2
    P[0, 0] = 0
    for _ in range(12):
        p = sig(Z @ w)
        w -= np.linalg.solve((Z * (p * (1 - p))[:, None]).T @ Z + P, Z.T @ (p - y[rows]) + P @ w)
    b = w[1:] / sd
    return sig(w[0] - b @ mu + X @ b)


def within(i, s):
    a, w = [], []
    for g in pd.Series(i).groupby(key[i]).groups.values():
        j = i[np.asarray(g)]
        r = pd.Series(s[j]).rank().to_numpy()
        n, m = y[j].sum(), len(j)
        if 0 < n < m:
            a.append((r[y[j] == 1].sum() - n * (n + 1) / 2) / (n * (m - n)))
            w.append(n * (m - n))
    return float(np.average(a, weights=w))


def loss(i, s):
    return float(-np.mean(y[i] * np.log(s[i]) + (1 - y[i]) * np.log(1 - s[i])))


T, plants = np.flatnonzero(te), d.ID[pool].unique()
by = {k: np.asarray(v) for k, v in d[pool].groupby('ID').groups.items()}
curve = []
for n in (25, 50, 100, 200, 500, 1000, 2000, 4000, len(plants)):
    runs = []
    for _ in range(1 if n == len(plants) else 20):
        s = fit(np.concatenate([by[k] for k in rng.choice(plants, n, replace=False)]))
        runs.append((within(T, s), loss(T, s)))
    r = np.array(runs)
    curve.append({'plants': int(n), 'pair': r[:, 0].mean(), 'lo': np.quantile(r[:, 0], .1), 'hi': np.quantile(r[:, 0], .9), 'loss': r[:, 1].mean()})

# Same final model; test rows grouped by how long the provider's record on that equipment was.
full = fit(np.flatnonzero(pool))
groups = []
for lo, hi in ((0, 9), (10, 49), (50, 99), (100, 10**6)):
    i = T[d.n_eq.to_numpy()[T].astype(int).__ge__(lo) & (d.n_eq.to_numpy()[T] <= hi)]
    cs = d.CENTER.to_numpy()[i]
    parts = [i[cs == c] for c in np.unique(cs)]
    boot = [within(np.concatenate([parts[k] for k in rng.integers(0, len(parts), len(parts))]), full) for _ in range(300)]
    groups.append({'from': lo, 'to': hi, 'rows': len(i), 'centers': len(parts), 'pair': within(i, full), 'ci': [float(q) for q in np.nanquantile(boot, [.025, .975])]})
q = pd.qcut(full[T], 5, labels=False)
calib = [{'p': float(full[T][q == k].mean()), 'y': float(y[T][q == k].mean())} for k in range(5)]
out = {'curve': curve, 'by_record': groups, 'calibration': calib}
print(json.dumps(out, indent=1, default=float))
json.dump(out, open(f'{D}/evidence.json', 'w'), indent=1, default=float)
