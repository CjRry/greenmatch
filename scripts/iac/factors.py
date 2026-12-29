"""Builds the training table for the recommendation model from the US IAC/ITAC database.

Every row is one energy-saving recommendation. The assessment centre (CENTER) stands in for a vendor, and its five
factors are counted only from fiscal years BEFORE the row's year, so no row can see its own or a later answer.
"""
import numpy as np
import pandas as pd

num = lambda s: pd.to_numeric(s, errors='coerce')

# Official measure codes (https://itac.university/index/arc) -> GreenMatch equipment.
EQUIP = {
    '2.42': 'air_compressor', '2.41': 'motor_vfd', '2.71': 'lighting', '2.72': 'hvac', '2.26': 'chiller',
    '2.11': 'boiler', '2.12': 'boiler', '2.21': 'boiler', '2.22': 'boiler', '2.23': 'boiler',
    '2.24': 'heat_pump',  # heat recovery: the closest official group, there is no heat-pump code
    '2.73': 'pump_fan',  # ventilation: fans only, there is no separate pump group
    '2.62': 'ems', '2.31': 'ems',  # equipment control and demand management
}
SOLAR = '2.911'
# NAICS prefix -> GreenMatch industry; first match wins.
INDUSTRY = [
    (('3363', '3362', '3361'), '汽機車零件'), (('331', '332'), '金屬加工'), (('3261',), '塑膠射出'), (('311', '312'), '食品加工'),
    (('313', '314', '315'), '紡織染整'), (('334', '335'), '電子零組件'), (('333',), '機械設備'), (('325',), '化工'), (('322', '323'), '印刷包裝'),
]
# Approximate state centres, degrees.
STATE = dict(AL=(32.8, -86.8), AK=(64, -152), AZ=(34.2, -111.6), AR=(34.8, -92.4), CA=(37.2, -119.3), CO=(39, -105.5), CT=(41.6, -72.7), DE=(39, -75.5), DC=(38.9, -77), FL=(28.6, -82.4), GA=(32.6, -83.4), HI=(20.3, -156.4), ID=(44.4, -114.6), IL=(40, -89.2), IN=(39.9, -86.3), IA=(42.1, -93.5), KS=(38.5, -98.4), KY=(37.5, -85.3), LA=(31, -92), ME=(45.4, -69.2), MD=(39, -76.8), MA=(42.3, -71.8), MI=(44.3, -85.4), MN=(46.3, -94.3), MS=(32.7, -89.7), MO=(38.4, -92.5), MT=(47, -109.6), NE=(41.5, -99.8), NV=(39.3, -116.6), NH=(43.7, -71.6), NJ=(40.2, -74.7), NM=(34.4, -106.1), NY=(42.9, -75.6), NC=(35.6, -79.4), ND=(47.4, -100.5), OH=(40.3, -82.8), OK=(35.6, -97.5), OR=(43.9, -120.6), PA=(40.9, -77.8), PR=(18.2, -66.4), RI=(41.7, -71.6), SC=(33.9, -80.9), SD=(44.4, -100.2), TN=(35.9, -86.4), TX=(31.5, -99.3), UT=(39.3, -111.7), VT=(44.1, -72.7), VA=(37.5, -78.9), WA=(47.4, -120.4), WV=(38.6, -80.6), WI=(44.6, -89.9), WY=(43, -107.6))
WINDOW = 10  # years of history a centre is judged on
# Records shorter than this did not predict anything (slope 0.05 for 1-4 results, 0.01 for 5-9, both intervals span 0;
# 0.22 for 10-19, interval above 0), so they count as average.
MIN_RECORD = 10


def km(a, b):
    if a not in STATE or b not in STATE:
        return np.nan
    (p, x), (q, y) = np.radians([STATE[a], STATE[b]])
    h = np.sin((q - p) / 2) ** 2 + np.cos(p) * np.cos(q) * np.sin((y - x) / 2) ** 2
    return 12742 * np.arcsin(np.sqrt(h))


def history(events, keys, value=None, lag0=1):
    """(FY, *keys) -> count (and sum of `value`) over the WINDOW years that end `lag0` years before FY."""
    g = events.groupby([*keys, 'FY']).agg(n=('FY', 'size'), v=(value, 'sum') if value else ('FY', 'size')).reset_index()
    parts = []
    for lag in range(lag0, lag0 + WINDOW):
        parts.append(g.assign(FY=g.FY + lag))
    return pd.concat(parts).groupby([*keys, 'FY'])[['n', 'v']].sum().reset_index()


def table(D, first=2009, last=2024, lag0=1):
    hist = lambda *a: history(*a, lag0=lag0) if len(a) == 3 else history(*a, None, lag0)
    A, R = pd.read_pickle(f'{D}/ASSESS.pkl'), pd.read_pickle(f'{D}/RECC.pkl')
    A = A.assign(FY=num(A.FY), emp=num(A.EMPLOYEES), kwh=num(A.EC_plant_usage), nx=num(A.NAICS).fillna(0).astype(int).astype(str))
    A['bill'] = num(A.EC_plant_cost).fillna(0) + num(A.E2_plant_cost).fillna(0)
    A['tier'] = np.where(A.emp < 50, 'S', np.where(A.emp < 200, 'M', 'L'))
    A['industry'] = '其他'
    for pre, name in reversed(INDUSTRY):
        A.loc[A.nx.str.startswith(pre), 'industry'] = name
    R = R[R.IMPSTATUS.isin(['I', 'N'])].assign(FY=lambda x: num(x.FY), arc=num(R.ARC2).map('{:.4f}'.format))
    R['equip'] = np.where(R.arc.str.startswith(SOLAR), 'solar_pv', R.arc.str[:4].map(EQUIP))
    R['y'] = (R.IMPSTATUS == 'I').astype(float)
    save = sum(num(R[c]).fillna(0) for c in ['PSAVED', 'SSAVED', 'TSAVED', 'QSAVED'])
    R = R.assign(save=save, cost=num(R.IMPCOST))
    R = R[R.equip.notna() & (save > 0)]
    R = R[['ID', 'FY', 'arc', 'equip', 'y', 'save', 'cost']].merge(A[['ID', 'CENTER', 'STATE', 'emp', 'kwh', 'tier', 'industry', 'bill']], on='ID')

    def join(d, h, keys, n, v=None):
        h = h.rename(columns={'n': n, 'v': v or '_v'})
        return d.merge(h[[*keys, 'FY', n] + ([v] if v else [])], on=[*keys, 'FY'], how='left')

    d = R[R.FY.between(first, last)].reset_index(drop=True)
    C = ['CENTER']
    d = join(d, hist(A, C), C, 'n_all')
    for k, n in (('industry', 'n_ind'), ('tier', 'n_tier')):
        d = join(d, hist(A, [*C, k]), [*C, k], n)
    # A centre's carry-out record compared with what everybody achieved for the same equipment before that year.
    base = hist(R, ['equip'], 'y').assign(b=lambda x: x.v / x.n)
    past = R.merge(base[['equip', 'FY', 'b']], on=['equip', 'FY'], how='left')
    past['r'] = past.y - past.b.fillna(past.y.mean())
    d = join(d, hist(past, C, 'r'), C, 'n_rec', 's_rec')
    d = join(d, hist(past, [*C, 'equip'], 'r'), [*C, 'equip'], 'n_eq', 's_eq')
    d = d.fillna({k: 0 for k in ('n_all', 'n_ind', 'n_tier', 'n_rec', 's_rec', 'n_eq', 's_eq')})
    # Home state: where most of the centre's earlier assessments were.
    st = hist(A, [*C, 'STATE']).sort_values(['n', 'STATE']).drop_duplicates([*C, 'FY'], keep='last').rename(columns={'STATE': 'home'})
    d = d.merge(st[[*C, 'FY', 'home']], on=[*C, 'FY'], how='left')
    pairs = {p: km(*p) for p in set(zip(d.home, d.STATE))}
    d['km'] = [pairs[p] for p in zip(d.home, d.STATE)]

    # The factors under test.
    d['v_specialty'] = np.log1p(d.n_eq)
    d['v_track'] = np.log1p(d.n_all)
    d['v_industry'] = np.log1p(d.n_ind)
    d['v_scale'] = (d.n_tier + 5 / 3) / (d.n_all + 5)
    d['v_rating'] = (d.s_rec / (d.n_rec + 50)).where(d.n_rec >= MIN_RECORD, 0)
    d['v_equip_record'] = (d.s_eq / (d.n_eq + 20)).where(d.n_eq >= MIN_RECORD, 0)
    d['v_distance'] = np.log1p(d.km.fillna(d.km.median()) / 100)
    d['f_emp'] = np.log(d.emp.where(d.emp > 0).fillna(d.emp.median()))
    d['f_kwh'] = np.log(d.kwh.where(d.kwh > 0).fillna(d.kwh.median()))
    return d
