"""Trial training on the US IAC/ITAC database: which energy-saving measure does a small factory carry out?

    python3 -I scripts/iac/read_xlsx.py local-data/iac/ITAC_Database_20261226.xlsx local-data/iac
    python3 -I scripts/iac/train.py local-data/iac

Needs only pandas and numpy. Train 2009-2020, choose settings on 2021-2022, then test once on 2023-2024.
Not connected to the GreenMatch app, and it says nothing about which VENDOR to pick: the data has no vendors.
"""
import json
import sys
import numpy as np
import pandas as pd

D = sys.argv[1]
rng = np.random.default_rng(20261227)
num = lambda s: pd.to_numeric(s, errors='coerce')

# ---------- data ----------
A = pd.read_pickle(f'{D}/ASSESS.pkl')
R = pd.read_pickle(f'{D}/RECC.pkl')
flow = [('全部建議', len(R))]
R = R[R.FY.between(2009, 2024)]
flow.append(('2009–2024 年', len(R)))
R = R[R.IMPSTATUS.isin(['I', 'N'])]
flow.append(('有明確結果（執行／未執行）', len(R)))
R = R[num(R.ARC2).between(2, 2.99999)]
flow.append(('節能類建議（ARC 2.x）', len(R)))
R = R.assign(save=sum(num(R[c]).fillna(0) for c in ['PSAVED', 'SSAVED', 'TSAVED', 'QSAVED']))
R = R[R.save > 0]
flow.append(('預估節省金額大於 0', len(R)))
d = R[['ID', 'FY', 'ARC2', 'IMPSTATUS', 'IMPCOST', 'save']].merge(
    A[['ID', 'NAICS', 'SALES', 'EMPLOYEES', 'PLANT_AREA', 'PRODHOURS', 'EC_plant_cost', 'EC_plant_usage', 'E2_plant_cost']], on='ID')
flow.append(('能對到工廠資料', len(d)))
d['y'] = (d.IMPSTATUS == 'I').astype(float)
d['arc'] = num(d.ARC2).map(lambda v: f'{v:.4f}')
d['arc2'] = d.arc.str[:4]
d['naics3'] = num(d.NAICS).fillna(0).astype(int).astype(str).str[:3]
log = lambda s: np.log(num(s).where(lambda v: v > 0))
d['f_cost'] = log(d.IMPCOST)
d['f_nocost'] = d.f_cost.isna().astype(float)
d['f_save'] = log(d.save)
d['f_payback'] = d.f_cost - d.f_save
d['f_emp'], d['f_sales'], d['f_area'] = log(d.EMPLOYEES), log(d.SALES), log(d.PLANT_AREA)
d['f_hours'], d['f_kwh'] = num(d.PRODHOURS).clip(0, 8784), log(d.EC_plant_usage)
d['f_price'] = log(d.EC_plant_cost) - d.f_kwh
bill = num(d.EC_plant_cost).fillna(0) + num(d.E2_plant_cost).fillna(0)
d['f_share'] = d.f_save - log(bill)
d['f_nrec'] = d.groupby('ID').y.transform('size').astype(float)
NUM = [c for c in d if c.startswith('f_')]
COST = ['f_cost', 'f_nocost', 'f_payback']
part = np.where(d.FY <= 2020, 'train', np.where(d.FY <= 2022, 'valid', 'test'))


# ---------- helpers ----------
def rate(keys, y, fit, k=20.0):
    """Smoothed implementation rate per key, learnt on `fit` rows only."""
    m = y[fit].mean()
    g = pd.DataFrame({'k': keys[fit], 'y': y[fit]}).groupby('k').y.agg(['sum', 'size'])
    return pd.Series(keys).map((g['sum'] + k * m) / (g['size'] + k)).fillna(m).to_numpy()


def encoded(col, fit):
    """Rates for every row; rows in `fit` get a rate learnt from the OTHER plants, so no row sees its own answer."""
    keys, y = d[col].to_numpy(), d.y.to_numpy()
    out = rate(keys, y, fit)
    fold = pd.util.hash_array(d.ID.to_numpy()) % 5
    for f in range(5):
        me = fit & (fold == f)
        out[me] = rate(keys, y, fit & (fold != f))[me]
    return out


def features(fit, cols):
    X = d[cols].to_numpy(float)
    X = np.where(np.isnan(X), np.nanmedian(X[fit], axis=0), X)
    return np.column_stack([X] + [encoded(c, fit) for c in ('arc', 'arc2', 'naics3')])


sig = lambda z: 1 / (1 + np.exp(-np.clip(z, -30, 30)))


def logistic(X, y, fit, l2):
    mu, sd = X[fit].mean(0), X[fit].std(0) + 1e-9
    Z = np.column_stack([np.ones(len(X)), np.clip((X - mu) / sd, -5, 5)])
    w, P = np.zeros(Z.shape[1]), np.eye(Z.shape[1]) * l2
    P[0, 0] = 0
    for _ in range(15):
        p = sig(Z[fit] @ w)
        w -= np.linalg.solve((Z[fit] * (p * (1 - p))[:, None]).T @ Z[fit] + P, Z[fit].T @ (p - y[fit]) + P @ w)
    return sig(Z @ w)


def boosted(X, y, fit, rounds, depth=4, lr=0.06, lam=20.0, bins=32, seed=1):
    """Small gradient-boosted trees on binned features. Returns predictions after each number in `rounds`."""
    r = np.random.default_rng(seed)
    B = np.column_stack([np.searchsorted(np.unique(np.quantile(X[fit], np.linspace(0, 1, bins + 1)[1:-1])), X[:, j]) for j in range(X.shape[1])])
    F = np.full(len(X), np.log(y[fit].mean() / (1 - y[fit].mean())))
    idx, out = np.flatnonzero(fit), {}
    for t in range(1, max(rounds) + 1):
        p = sig(F)
        g, h = p - y, p * (1 - p)
        node = np.zeros(len(X), int)
        live = r.choice(idx, int(len(idx) * 0.7), replace=False)
        cols = r.choice(X.shape[1], max(3, int(X.shape[1] * 0.7)), replace=False)
        for _ in range(depth):
            n = node.max() + 1
            best = np.full(n, 1e-6)
            bj, bs = np.zeros(n, int), np.full(n, bins)
            for j in cols:
                k = node[live] * bins + B[live, j]
                G = np.bincount(k, g[live], n * bins).reshape(n, bins).cumsum(1)
                H = np.bincount(k, h[live], n * bins).reshape(n, bins).cumsum(1)
                GT, HT = G[:, -1:], H[:, -1:]
                gain = G**2 / (H + lam) + (GT - G) ** 2 / (HT - H + lam) - GT**2 / (HT + lam)
                s = gain.argmax(1)
                v = gain[np.arange(n), s]
                up = v > best
                best[up], bj[up], bs[up] = v[up], j, s[up]
            node = node * 2 + (B[np.arange(len(X)), bj[node]] > bs[node])
        n = node.max() + 1
        leaf = -np.bincount(node[live], g[live], n) / (np.bincount(node[live], h[live], n) + lam)
        F = F + lr * leaf[node]
        if t in rounds:
            out[t] = sig(F)
    return out


def auc(y, s):
    r = pd.Series(s).rank().to_numpy()
    n1 = y.sum()
    return (r[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * (len(y) - n1))


def per_plant(rows, s):
    """Per plant: share of (carried out, not carried out) pairs ordered correctly, and share of the top 2 carried out."""
    out = []
    for _, i in d.loc[rows].groupby('ID').indices.items():
        i = np.flatnonzero(rows)[i]
        y, v = d.y.to_numpy()[i], s[i]
        pos, neg = v[y == 1], v[y == 0]
        pair = ((pos[:, None] > neg).mean() + (pos[:, None] == neg).mean() / 2) if len(pos) and len(neg) else np.nan
        # Ties share the remaining places, so row order can never help a score.
        top, left = 0.0, 2.0
        for lv in np.unique(v)[::-1]:
            t = y[v == lv]
            top += t.mean() * min(left, len(t))
            left -= min(left, len(t))
            if left <= 0:
                break
        out.append((pair, top / 2 if len(y) > 2 else np.nan))
    return np.array(out)


def report(rows, s, prob=True):
    y, v = d.y.to_numpy()[rows], s[rows]
    pp = per_plant(rows, s)
    m = {'auc': auc(y, v), 'pair': np.nanmean(pp[:, 0]), 'top2': np.nanmean(pp[:, 1])}
    if prob:
        m['brier'] = np.mean((v - y) ** 2)
    return {k: round(float(x), 4) for k, x in m.items()}, pp


# ---------- 1. choose settings on 2021-2022 ----------
y = d.y.to_numpy()
tr, va, te = part == 'train', part == 'valid', part == 'test'
X = features(tr, NUM)
trials = {('logistic', l): logistic(X, y, tr, l) for l in (1, 30, 300)}
for dep in (3, 5):
    trials.update({('boosted', dep, k): v for k, v in boosted(X, y, tr, (50, 100, 200, 300), dep).items()})
val = {k: report(va, s)[0] for k, s in trials.items()}
best = max(val, key=lambda k: val[k]['pair'])

# ---------- 2. refit on 2009-2022, test once on 2023-2024 ----------
fit = tr | va


def final(cols, target=y):
    X = features(fit, cols)
    return logistic(X, target, fit, best[1]) if best[0] == 'logistic' else boosted(X, target, fit, (best[2],), best[1])[best[2]]


model = final(NUM)
scores = {
    '隨機猜（全部同分）': (np.full(len(d), y[fit].mean()), True),
    '回收年限短的優先': (-d.f_payback.fillna(d.f_payback[fit].median()).to_numpy(), False),
    '各措施過去的執行率': (rate(d.arc.to_numpy(), y, fit), True),
    '訓練後的模型': (model, True),
    '模型，不看投資金額': (final([c for c in NUM if c not in COST]), True),
}
res, pps = {}, {}
for name, (s, prob) in scores.items():
    res[name], pps[name] = report(te, s, prob)


def diff(a, b, col):
    v = pps[a][:, col] - pps[b][:, col]
    v = v[~np.isnan(v)]
    boot = v[rng.integers(0, len(v), (4000, len(v)))].mean(1)
    return {'diff': round(float(v.mean()), 4), 'ci95': [round(float(q), 4) for q in np.quantile(boot, [0.025, 0.975])], 'plants': len(v)}


gate = {f'{a} − {b}・{m}': diff(a, b, i) for a, b in [('訓練後的模型', '各措施過去的執行率'), ('訓練後的模型', '回收年限短的優先')] for i, m in enumerate(['pair', 'top2'])}

# ---------- 3. sanity checks ----------
# Shuffled answers inside the training rows must give a useless model.
real = d.y.copy()
sh = []
for _ in range(16):
    fake = y.copy()
    fake[fit] = rng.permutation(fake[fit])
    d['y'] = fake
    s = final(NUM, fake)
    d['y'] = real
    sh.append(report(te, s)[0]['pair'])
calib = pd.DataFrame({'p': model[te], 'y': y[te]})
calib = calib.groupby(pd.qcut(calib.p, 5, labels=False)).agg(p=('p', 'mean'), y=('y', 'mean'), n=('y', 'size')).round(3).to_dict('records')

out = {
    'flow': flow,
    'split': {k: {'rows': int(m.sum()), 'plants': int(d.ID[m].nunique()), 'rate': round(float(y[m].mean()), 4)} for k, m in (('train', tr), ('valid', va), ('test', te))},
    'features': NUM + ['arc', 'arc2', 'naics3'],
    'valid': {str(k): v for k, v in val.items()},
    'chosen': str(best),
    'test': res,
    'gate': gate,
    'shuffled_pair': sh,
    'calibration': calib,
}
print(json.dumps(out, ensure_ascii=False, indent=1))
json.dump(out, open(f'{D}/result.json', 'w'), ensure_ascii=False, indent=1)
