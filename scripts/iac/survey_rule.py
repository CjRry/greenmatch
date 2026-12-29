"""GreenMatch's own survey-weighted rule, scored on the same test as the trained model. Nothing is fitted for the rule.

    python3 scripts/iac/survey_rule.py local-data/iac
Formulas follow src/core/domain/matching.ts. The data has no star ratings, so rating is neutral (0.5) unless stated.
"""
import json
import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import factors  # noqa: E402

D = sys.argv[1]
W = dict(scale=5, track=4, specialty=3, rating=2, distance=2)
clip = lambda x: np.clip(x, 0, 1)
d = factors.table(D, last=2026)
FY, y = d.FY.to_numpy(), d.y.to_numpy()
A = pd.read_pickle(f'{D}/ASSESS.pkl')
A = A.assign(FY=factors.num(A.FY), emp=factors.num(A.EMPLOYEES))
A['tier'] = np.where(A.emp < 50, 'S', np.where(A.emp < 200, 'M', 'L'))


def counts(keys):
    h = factors.history(A, keys)
    return d[[*keys, 'FY']].merge(h, on=[*keys, 'FY'], how='left').n.fillna(0).to_numpy()


share = {t: factors.history(A[A.tier == t], ['CENTER']).set_index(['CENTER', 'FY']).n for t in 'SML'}
idx = pd.MultiIndex.from_frame(d[['CENTER', 'FY']])
share = {t: s.reindex(idx).fillna(0).to_numpy() / np.maximum(d.n_all, 1) for t, s in share.items()}


def scale(cut):  # a centre "knows" a size class when at least `cut` of its earlier plants were that size
    fit = {t: s >= cut for t, s in share.items()}
    near = {'S': fit['M'], 'M': fit['S'] | fit['L'], 'L': fit['M']}
    t = d.tier.to_numpy()
    pick = lambda m: np.select([t == k for k in 'SML'], [m[k] for k in 'SML'])
    return np.where(pick(fit), 1, np.where(pick(near), .5, 0))


ind = d.n_ind.to_numpy()
boost = np.where(ind > 0, np.minimum(.45, .25 + .1 * (ind - 1)), 0)
rank_year = lambda s: pd.Series(np.asarray(s, float)).groupby(FY).rank(pct=True).to_numpy()
km = d.km.fillna(d.km.median()).to_numpy()
near = clip(1 - (km - 30) / 170)
near = np.where(counts(['CENTER', 'STATE']) > 0, np.maximum(near, .8), near)
rec = clip(.5 + d.v_rating.to_numpy() * 2)

S = {
    'scale': scale(.3), 'track': clip(clip(np.log1p(d.n_all) / np.log(51)) * .65 + boost),
    'specialty': np.where(d.n_eq > 0, 1, .5), 'rating': np.full(len(d), .5), 'distance': near,
}
S = {k: np.asarray(v, float) for k, v in S.items()}
total = lambda s: sum(W[k] * s[k] for k in W) / 16
RULES = {
    '問卷權重法則（照網站公式）': total(S),
    '同上，規模門檻 20%': total(S | {'scale': scale(.2)}), '同上，規模門檻 40%': total(S | {'scale': scale(.4)}),
    '同上，經驗改用同年排名': total(S | {'scale': rank_year(d.v_scale), 'track': clip(rank_year(d.n_all) * .65 + boost), 'specialty': rank_year(d.n_eq)}),
    '同上，評價改用執行紀錄': total(S | {'rating': rec}),
}
for k in ('scale', 'track', 'specialty', 'distance'):
    RULES[f'只看{k}'] = S[k]

EQ = pd.get_dummies(d.equip).to_numpy(float)
sig = lambda z: 1 / (1 + np.exp(-z))


def fit(F, last=2022, l2=5.0):
    X, tr = np.column_stack([EQ, F]), FY <= last
    mu, sd = X[tr].mean(0), X[tr].std(0) + 1e-9
    Z = np.column_stack([np.ones(len(X)), (X - mu) / sd])
    w, P = np.zeros(Z.shape[1]), np.eye(Z.shape[1]) * l2
    P[0, 0] = 0
    for _ in range(8):
        p = sig(Z[tr] @ w)
        w -= np.linalg.solve((Z[tr] * (p * (1 - p))[:, None]).T @ Z[tr] + P, Z[tr].T @ (p - y[tr]) + P @ w)
    return Z @ w


RULES['五項法則＋訓練出的權重'] = fit(np.column_stack([S[k] for k in ('scale', 'track', 'specialty', 'distance')]))
RULES['現行訓練模型'] = fit(d[['v_equip_record', 'v_rating', 'f_emp']].to_numpy(float))
key = (d.equip + d.FY.astype(str)).to_numpy()


def pair(k, yy, s):
    t = pd.DataFrame({'k': k, 'y': yy, 's': np.round(s, 9)})
    t['r'] = t.groupby('k').s.rank()  # ties count half
    g = t.groupby('k').agg(m=('y', 'size'), n=('y', 'sum'))
    g['r'] = t[t.y == 1].groupby('k').r.sum()
    g = g[(g.n > 0) & (g.n < g.m)]
    return float((g.r - g.n * (g.n + 1) / 2).sum() / (g.n * (g.m - g.n)).sum())


rng, out = np.random.default_rng(1), {}
print('spread', {k: (round(float(v.mean()), 2), round(float(v.std()), 3)) for k, v in S.items()})
main, model = '問卷權重法則（照網站公式）', '現行訓練模型'
for lab, a, b in (('2015-2022', 2015, 2022), ('2023-2024', 2023, 2024), ('2025+', 2025, 2026)):
    e = np.flatnonzero((FY >= a) & (FY <= b))
    c = d.CENTER.to_numpy()[e]
    parts = [e[c == k] for k in np.unique(c)]
    draws = [np.concatenate([parts[k] for k in rng.integers(0, len(parts), len(parts))]) for _ in range(300)]
    boot = {n: np.array([pair(key[i], y[i], RULES[n][i]) for i in draws]) for n in (main, model)}
    q = lambda v: np.quantile(v, [.025, .975]).round(4).tolist()
    out[lab] = {n: round(pair(key[e], y[e], s[e]), 4) for n, s in RULES.items() if a > 2022 or n not in (model, '五項法則＋訓練出的權重')}
    out[lab]['rule_ci'] = q(boot[main])
    if a > 2022:
        out[lab]['model_minus_rule_ci'] = q(boot[model] - boot[main])
    print(lab, json.dumps(out[lab], ensure_ascii=False, indent=1))
json.dump(out, open(f'{D}/survey_rule.json', 'w'), ensure_ascii=False, indent=1)
