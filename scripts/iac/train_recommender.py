"""Trains the model behind GreenMatch's vendor ranking and writes it to src/data/iacModel.ts.

    python3 scripts/iac/train_recommender.py local-data/iac [src/data/iacModel.ts]

Question: if this provider proposes this kind of equipment to this factory, will the factory carry it out?
1. Pick factors on four rolling year splits inside 2009-2022. 2. Refit on 2009-2022 and score 2023-2024.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from factors import MIN_RECORD, table  # noqa: E402

D = sys.argv[1]
rng = np.random.default_rng(20261227)
sig = lambda z: 1 / (1 + np.exp(-z))
SPLITS = [(2014, 2016), (2016, 2018), (2018, 2020), (2020, 2022)]
LABEL = {
    'industry': '產業', 'f_emp': '員工數', 'f_kwh': '年用電量', 'size_equip': '設備×規模', 'v_equip_record': '同設備執行紀錄',
    'v_rating': '整體執行紀錄', 'v_specialty': '同設備經驗件數', 'v_track': '總件數', 'v_industry': '同業件數', 'v_scale': '同規模比例', 'v_distance': '距離',
}


def block(d, name):
    if name == 'industry':
        return pd.get_dummies(d.industry).to_numpy(float)
    if name == 'size_equip':
        return pd.get_dummies(d.equip + d.tier).to_numpy(float)
    return d[[name]].to_numpy(float)


def design(d, names):
    return np.column_stack([pd.get_dummies(d.equip).to_numpy(float)] + [block(d, n) for n in names])


def fit(X, y, rows, l2=5.0):
    """Ridge logistic regression, Newton steps. Returns intercept, weights on the raw scale."""
    mu, sd = X[rows].mean(0), X[rows].std(0) + 1e-9
    Z = np.column_stack([np.ones(rows.sum()), (X[rows] - mu) / sd])
    w, P = np.zeros(Z.shape[1]), np.eye(Z.shape[1]) * l2
    P[0, 0] = 0
    for _ in range(12):
        p = sig(Z @ w)
        w -= np.linalg.solve((Z * (p * (1 - p))[:, None]).T @ Z + P, Z.T @ (p - y[rows]) + P @ w)
    b = w[1:] / sd
    return w[0] - b @ mu, b


def auc(y, s):
    r = pd.Series(s).rank().to_numpy()
    n = y.sum()
    return (r[y == 1].sum() - n * (n + 1) / 2) / (n * (len(y) - n))


def within(g, y, s):
    """Share of (carried out, not carried out) pairs ordered correctly inside each group."""
    a, w = [], []
    for i in pd.Series(range(len(y))).groupby(np.asarray(g)).groups.values():
        i = np.asarray(i)
        n = y[i].sum()
        if 0 < n < len(i):
            a.append(auc(y[i], s[i]))
            w.append(n * (len(i) - n))
    return float(np.average(a, weights=w))


def metrics(d, y, rows, p):
    e, yy, pp = d[rows], y[rows], p[rows]
    return {
        'same_equip': within(e.equip + e.FY.astype(str), yy, pp),
        'same_plant': within(e.ID, yy, pp),
        'auc': float(auc(yy, pp)),
        'logloss': float(-np.mean(yy * np.log(pp) + (1 - yy) * np.log(1 - pp))),
    }


def cv(d, names, y):
    X, out = design(d, names), []
    for a, b in SPLITS:
        b0, w = fit(X, y, (d.FY <= a).to_numpy())
        out.append(metrics(d, y, ((d.FY > a) & (d.FY <= b)).to_numpy(), sig(b0 + X @ w)))
    return pd.DataFrame(out)


d = table(D)
y = d.y.to_numpy()

# ---------- 1. factors ----------
base = cv(d, [], y)
single = {n: cv(d, [n], y) for n in LABEL}
solo = {
    LABEL[n]: {
        'same_equip': round(m.same_equip.mean(), 4), 'same_plant': round(m.same_plant.mean(), 4),
        'logloss_gain': round((base.logloss - m.logloss).mean(), 5), 'years_better': int((m.logloss < base.logloss).sum()),
    } for n, m in single.items()
}
chosen, cur, steps = [], base, []
while True:
    tries = {n: cv(d, chosen + [n], y) for n in LABEL if n not in chosen}
    # Keep a factor only when it helps on average AND in at least 3 of the 4 splits.
    ok = {n: (cur.logloss - m.logloss).mean() for n, m in tries.items() if (m.logloss < cur.logloss).sum() >= 3}
    n = max(ok, key=ok.get) if ok else None
    if n is None or ok[n] < 0.0002:
        break
    chosen.append(n)
    cur = tries[n]
    steps.append((LABEL[n], round(ok[n], 5)))

# ---------- 2. test ----------
tr, te = (d.FY <= 2022).to_numpy(), (d.FY >= 2023).to_numpy()


def model(names, d=d, y=y):
    X = design(d, names)
    b0, w = fit(X, y, tr)
    return sig(b0 + X @ w), b0, w


p, b0, w = model(chosen)
flat = model([])[0]
volume = model(['v_specialty', 'v_track', 'v_industry', 'v_scale', 'v_distance'])[0]
test = {'只看設備種類': metrics(d, y, te, flat), '設備＋件數、規模、距離': metrics(d, y, te, volume), '選出的模型': metrics(d, y, te, p)}

# Centres, not rows, are the independent units: resample whole centres.
e = d[te].reset_index(drop=True)
groups = [np.asarray(i) for i in e.groupby('CENTER').groups.values()]
key, yy, pp, ff, ID = (e.equip + e.FY.astype(str)).to_numpy(), y[te], p[te], flat[te], e.ID.to_numpy()
boot = {'same_equip': [], 'same_plant': []}
for _ in range(400):
    pick = rng.integers(0, len(groups), len(groups))
    i = np.concatenate([groups[k] for k in pick])
    boot['same_equip'].append(within(key[i], yy[i], pp[i]) - within(key[i], yy[i], ff[i]))
    boot['same_plant'].append(within(ID[i], yy[i], pp[i]) - within(ID[i], yy[i], ff[i]))
gain = {k: {'diff': round(test['選出的模型'][k] - test['只看設備種類'][k], 4), 'ci95': [round(float(q), 4) for q in np.quantile(v, [0.025, 0.975])]} for k, v in boot.items()}

# ---------- 3. checks ----------
# History shuffled between centres must help no more than equipment alone.
V = [n for n in chosen if n.startswith('v_')]
fake = []
for _ in range(20):
    q = d.copy()
    cs = d.CENTER.unique()
    to = dict(zip(cs, rng.permutation(cs)))
    cells = d.groupby(['CENTER', 'FY', 'equip'])[V].first()
    idx = pd.MultiIndex.from_arrays([d.CENTER.map(to), d.FY, d.equip])
    q[V] = cells.reindex(idx).fillna(0).to_numpy()
    fake.append(metrics(q, y, te, model(chosen, q)[0])['same_equip'])
# Follow-up takes months: the result must hold when last year's outcomes are not known yet.
late = table(D, lag0=2)
yl = late.y.to_numpy()
lag2 = metrics(late, yl, (late.FY >= 2023).to_numpy(), model(chosen, late, yl)[0])
calib = pd.DataFrame({'p': p[te], 'y': y[te]})
calib = calib.groupby(pd.qcut(calib.p, 5, labels=False)).agg(p=('p', 'mean'), y=('y', 'mean'), n=('y', 'size')).round(3).to_dict('records')

r = lambda m: {k: round(v, 4) for k, v in m.items()}
result = {
    'rows': {'train': int(tr.sum()), 'test': int(te.sum())}, 'plants': {'train': int(d.ID[tr].nunique()), 'test': int(d.ID[te].nunique())},
    'centers': {'train': int(d.CENTER[tr].nunique()), 'test': len(groups)},
    'cv_base': r(base.mean()), 'solo': solo, 'steps': steps, 'cv_final': r(cur.mean()),
    'test': {k: r(v) for k, v in test.items()}, 'gain_over_equipment': gain,
    'check_shuffled_same_equip': [round(float(np.mean(fake)), 4), round(float(np.max(fake)), 4)], 'check_lag2': r(lag2), 'calibration': calib,
}

# ---------- 4. export ----------
cols = [f'equip:{c}' for c in pd.get_dummies(d.equip).columns]
for n in chosen:
    cols += [f'industry:{c}' for c in pd.get_dummies(d.industry).columns] if n == 'industry' else [f'size_equip:{c}' for c in pd.get_dummies(d.equip + d.tier).columns] if n == 'size_equip' else [n]
result['coef'] = {'intercept': round(float(b0), 5), **{c: round(float(v), 5) for c, v in zip(cols, w)}}
result['median'] = {'f_emp': round(float(np.exp(d.f_emp[tr].median()))), 'f_kwh': round(float(np.exp(d.f_kwh[tr].median())))}
print(json.dumps(result, ensure_ascii=False, indent=1))
json.dump(result, open(f'{D}/recommender.json', 'w'), ensure_ascii=False, indent=1)

if len(sys.argv) > 2:
    # The app reads equipment, the two record factors and headcount only; refuse to export anything else.
    assert set(chosen) == {'v_equip_record', 'v_rating', 'f_emp'}, f'app does not support these factors: {chosen}'
    c, t = result['coef'], result['test']
    lines = [f"    {k[6:]}: {v}," for k, v in c.items() if k.startswith('equip:')]
    open(sys.argv[2], 'w').write(f"""// Generated by scripts/iac/train_recommender.py. Do not edit by hand.
// Source: US DOE IAC/ITAC assessment database, https://itac.university/download
import type {{ Equip }} from '../core/types'

/** Logistic regression: will the factory carry out this equipment work when this provider proposes it? */
export const IAC_MODEL = {{
  intercept: {c['intercept']},
  equip: {{
{chr(10).join(lines)}
  }} satisfies Record<Equip, number>,
  equipRecord: {c['v_equip_record']},
  overallRecord: {c['v_rating']},
  logEmployees: {c['f_emp']},
  /** A record needs this many decided proposals before it counts; shorter ones predicted nothing. */
  minRecord: {MIN_RECORD},
  medianEmployees: {result['median']['f_emp']},
  /** Rows, and share of pairs ordered correctly among providers of the same equipment, 2023-2024. */
  trainRows: {result['rows']['train']},
  testRows: {result['rows']['test']},
  testPairAccuracy: {t['選出的模型']['same_equip']},
}} as const
""")
