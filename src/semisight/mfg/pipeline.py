"""P1 製造資料分析與異常偵測（UCI SECOM）。

依計劃書第 5 章的評估協議：
- 依時間排序切分：前 60% 訓練、中 20% 驗證、後 20% 測試；測試集只在最後用一次。
- 補值、縮放、特徵篩選全部放在 Pipeline 裡，只用訓練資料擬合（避免洩漏）。
- 不平衡：類別權重＋閾值調整，不做過取樣。
- 指標：PR-AUC（Average Precision）、固定精確率下的召回率、MCC、F1（閾值只在驗證集決定）、Brier；Bootstrap 95% 信賴區間。
- 基準線：隨機（PR-AUC≈陽性率）、多數類、邏輯迴歸。
- 成本曲線：漏檢成本是誤報的 k 倍，畫總成本對閾值。
- 漂移：各特徵 PSI 與 KS。
"""
from __future__ import annotations
import hashlib, json, os, time
import numpy as np, pandas as pd
from scipy import stats
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.feature_selection import VarianceThreshold
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier, IsolationForest
from sklearn.decomposition import PCA
from sklearn.metrics import average_precision_score, precision_recall_curve, matthews_corrcoef, f1_score, brier_score_loss, roc_auc_score
from sklearn.calibration import calibration_curve

SEED = 42

# ── 資料 ──
def load(raw_dir: str):
    X = pd.read_csv(os.path.join(raw_dir, 'secom.data'), sep=r'\s+', header=None, na_values='NaN')
    X.columns = [f'f{i:03d}' for i in range(X.shape[1])]
    lab = pd.read_csv(os.path.join(raw_dir, 'secom_labels.data'), sep=' ', header=None, names=['y', 'ts'], quotechar='"')
    lab['ts'] = pd.to_datetime(lab['ts'], format='%d/%m/%Y %H:%M:%S')
    df = X.assign(y=(lab['y'] == 1).astype(int).values, ts=lab['ts'].values)
    df['sample_id'] = [f's{i:04d}' for i in range(len(df))]
    return df

def manifest(raw_dir: str) -> dict:
    out = {}
    for f in sorted(os.listdir(raw_dir)):
        p = os.path.join(raw_dir, f)
        if os.path.isfile(p): out[f] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    return out

def quality(df: pd.DataFrame) -> dict:
    F = [c for c in df.columns if c.startswith('f')]
    miss = df[F].isna().mean()
    const = [c for c in F if df[c].nunique(dropna=True) <= 1]
    dup = int(df[F].duplicated().sum())
    z = ((df[F] - df[F].mean()) / df[F].std(ddof=0)).abs()
    outl = (z > 6).sum()
    return {'n_samples': int(len(df)), 'n_features': len(F), 'n_fail': int(df.y.sum()), 'fail_rate': float(df.y.mean()),
            'time_from': str(df.ts.min()), 'time_to': str(df.ts.max()),
            'missing_overall': float(df[F].isna().values.mean()), 'features_missing_gt50': int((miss > .5).sum()),
            'missing_top': [{'f': k, 'rate': round(float(v), 4)} for k, v in miss.sort_values(ascending=False).head(25).items()],
            'missing_hist': np.histogram(miss.values, bins=[0, .01, .05, .1, .2, .5, .8, 1.0001])[0].tolist(),
            'constant_features': const, 'n_constant': len(const), 'duplicate_rows': dup,
            'outlier_cells_z6': int(outl.sum()), 'outlier_top': [{'f': k, 'n': int(v)} for k, v in outl.sort_values(ascending=False).head(15).items()]}

def time_split(df: pd.DataFrame):
    d = df.sort_values('ts', kind='stable').reset_index(drop=True)
    n = len(d); a, b = int(n * .6), int(n * .8)
    return d.iloc[:a], d.iloc[a:b], d.iloc[b:]

# ── 模型 ──
def prep(k_var=0.0):
    return [('impute', SimpleImputer(strategy='median', add_indicator=False)), ('var', VarianceThreshold(k_var)), ('scale', StandardScaler())]

def classifiers(pos_weight: float, SEED: int = SEED):
    import xgboost as xgb
    return {
        'LR': Pipeline(prep() + [('clf', LogisticRegression(C=0.05, class_weight='balanced', max_iter=4000, random_state=SEED))]),
        'RF': Pipeline(prep() + [('clf', RandomForestClassifier(n_estimators=500, min_samples_leaf=3, class_weight='balanced_subsample', n_jobs=-1, random_state=SEED))]),
        'XGB': Pipeline(prep() + [('clf', xgb.XGBClassifier(n_estimators=400, max_depth=3, learning_rate=0.05, subsample=0.8, colsample_bytree=0.5,
                                                            scale_pos_weight=pos_weight, eval_metric='aucpr', random_state=SEED, n_jobs=4))]),
    }

class PCARecon:
    """PCA 重建誤差當異常分數（只用訓練資料的正常樣本擬合）"""
    def __init__(self, var=0.9): self.p = Pipeline(prep() + [('pca', PCA(n_components=var, random_state=SEED))])
    def fit(self, X): self.p.fit(X); return self
    def score(self, X):
        Z = self.p[:-1].transform(X); R = self.p[-1].inverse_transform(self.p[-1].transform(Z)); return ((Z - R) ** 2).mean(1)

class Mahalanobis:
    def __init__(self, k=40): self.p = Pipeline(prep() + [('pca', PCA(n_components=k, random_state=SEED))])
    def fit(self, X):
        Z = self.p.fit_transform(X); self.mu = Z.mean(0); self.inv = np.linalg.pinv(np.cov(Z, rowvar=False)); return self
    def score(self, X):
        D = self.p.transform(X) - self.mu; return np.einsum('ij,jk,ik->i', D, self.inv, D)

class IForest:
    def __init__(self): self.p = Pipeline(prep() + [('if', IsolationForest(n_estimators=400, random_state=SEED))])
    def fit(self, X): self.p.fit(X); return self
    def score(self, X): return -self.p.score_samples(X)

# ── 指標 ──
def recall_at_precision(y, s, p_min):
    P, R, _ = precision_recall_curve(y, s); ok = R[P >= p_min]
    return float(ok.max()) if len(ok) else 0.0

def boot_ci(y, s, fn, n=1000, seed=SEED):
    rng = np.random.default_rng(seed); y = np.asarray(y); s = np.asarray(s); vals = []
    for _ in range(n):
        i = rng.integers(0, len(y), len(y))
        if y[i].sum() == 0: continue
        vals.append(fn(y[i], s[i]))
    return [float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5))]

def best_f1_threshold(y, s):
    P, R, T = precision_recall_curve(y, s); F = 2 * P * R / np.maximum(P + R, 1e-12)
    i = int(np.nanargmax(F[:-1])) if len(T) else 0
    return float(T[i]) if len(T) else 0.5

def evaluate(y, s, thr):
    pred = (s >= thr).astype(int)
    return {'pr_auc': float(average_precision_score(y, s)), 'pr_auc_ci': boot_ci(y, s, average_precision_score),
            'roc_auc': float(roc_auc_score(y, s)), 'recall_at_p20': recall_at_precision(y, s, .2), 'recall_at_p10': recall_at_precision(y, s, .1),
            'mcc': float(matthews_corrcoef(y, pred)), 'f1': float(f1_score(y, pred, zero_division=0)), 'threshold': thr,
            'tp': int(((pred == 1) & (y == 1)).sum()), 'fp': int(((pred == 1) & (y == 0)).sum()), 'fn': int(((pred == 0) & (y == 1)).sum()), 'tn': int(((pred == 0) & (y == 0)).sum())}

def pr_points(y, s, n=60):
    P, R, _ = precision_recall_curve(y, s); idx = np.linspace(0, len(P) - 1, min(n, len(P))).astype(int)
    return [[round(float(R[i]), 4), round(float(P[i]), 4)] for i in idx]

def cost_curve(y, s, ks=(1, 5, 10, 20, 50)):
    T = np.unique(np.quantile(s, np.linspace(0, 1, 101)))
    out = {}
    for k in ks:
        pts = []
        for t in T:
            pred = s >= t; fp = int((pred & (y == 0)).sum()); fn = int((~pred & (y == 1)).sum()); pts.append([float(t), fp + k * fn, fp, fn])
        best = min(pts, key=lambda p: p[1])
        out[str(k)] = {'points': [[round(p[0], 5), p[1]] for p in pts], 'best_threshold': best[0], 'best_cost': best[1], 'fp': best[2], 'fn': best[3]}
    return out

def psi(a, b, bins=10):
    a = a[~np.isnan(a)]; b = b[~np.isnan(b)]
    if len(a) < 20 or len(b) < 20 or np.nanstd(a) == 0: return 0.0
    q = np.unique(np.quantile(a, np.linspace(0, 1, bins + 1)))
    if len(q) < 3: return 0.0
    pa = np.histogram(a, q)[0] / len(a) + 1e-6; pb = np.histogram(np.clip(b, q[0], q[-1]), q)[0] / len(b) + 1e-6
    return float(((pa - pb) * np.log(pa / pb)).sum())

def drift(train, test, F):
    rows = []
    for f in F:
        a, b = train[f].values.astype(float), test[f].values.astype(float)
        if np.nanstd(a) == 0: continue
        ks = stats.ks_2samp(a[~np.isnan(a)], b[~np.isnan(b)]) if (~np.isnan(b)).sum() > 5 else None
        rows.append({'f': f, 'psi': round(psi(a, b), 4), 'ks': round(float(ks.statistic), 4) if ks else None, 'ks_p': float(ks.pvalue) if ks else None})
    rows.sort(key=lambda r: -r['psi'])
    return rows

ERR_RULES = {
    'quality': '資料品質：這筆樣本的缺值比例在測試集前 10%，或它最有影響的 5 個特徵裡有缺值（被補成中位數）',
    'drift': '漂移：它最有影響的 5 個特徵裡，至少 2 個在訓練期→測試期明顯漂移（PSI > 0.25）',
    'boundary': '邊界樣本：分數離判定閾值很近（閾值的 0.8～1.25 倍之間），閾值稍微一動就會改判',
    'other': '無法歸類：上面三條都不符合；特徵匿名，無法再往下追原因',
}
ERR_ORDER = ['quality', 'drift', 'boundary', 'other']


def error_analysis(te, Xte, yte, st, thr, sv, kept, F, tr, cases) -> dict:
    """把每一筆判錯的測試樣本依固定規則歸類（規則寫在 ERR_RULES，不靠人工猜）；另算基準線與 bootstrap 範圍。"""
    pred = (st >= thr).astype(int); y = np.asarray(yte)
    fp_i = [j for j in np.argsort(-st) if y[j] == 0 and pred[j] == 1]
    fn_i = [j for j in np.argsort(st) if y[j] == 1 and pred[j] == 0]
    miss_row = Xte.isna().mean(1).values
    miss_cut = float(np.quantile(miss_row, .9))
    psi_map = {r['f']: r['psi'] for r in drift(tr, te, F)}
    for j in fp_i + fn_i:
        o = np.argsort(-np.abs(sv[j]))[:5]
        top = [{'f': str(kept[i]), 'shap': round(float(sv[j][i]), 4),
                'value': None if pd.isna(Xte.iloc[j][kept[i]]) else round(float(Xte.iloc[j][kept[i]]), 4),
                'psi': round(float(psi_map.get(str(kept[i]), 0.0)), 4)} for i in o]
        flags = []
        if miss_row[j] >= miss_cut or any(t['value'] is None for t in top): flags.append('quality')
        if sum(1 for t in top if t['psi'] > .25) >= 2: flags.append('drift')
        if thr * .8 <= st[j] <= thr * 1.25: flags.append('boundary')
        if not flags: flags.append('other')
        sid = te.sample_id.iloc[j]
        cases.append({'sample_id': sid, 'row': int(sid[1:]) + 1, 'ts': str(te.ts.iloc[j]), 'type': 'FP' if pred[j] else 'FN',
                      'score': round(float(st[j]), 4), 'missing_rate': round(float(miss_row[j]), 4),
                      'category': flags[0], 'flags': flags, 'top': top})
    P = int(y.sum()); N = len(y); m = int(pred.sum()); p = P / N
    # bootstrap：測試集重抽 1000 次，FP、FN 件數的 95% 範圍
    rng = np.random.default_rng(SEED); fps, fns = [], []
    for _ in range(1000):
        i = rng.integers(0, N, N); fps.append(int(((pred[i] == 1) & (y[i] == 0)).sum())); fns.append(int(((pred[i] == 0) & (y[i] == 1)).sum()))
    cnt = {k: {'FP': sum(1 for c in cases if c['category'] == k and c['type'] == 'FP'), 'FN': sum(1 for c in cases if c['category'] == k and c['type'] == 'FN')} for k in ERR_ORDER}
    return {'threshold': float(thr), 'n_test': N, 'positives': P, 'flagged': m,
            'fp': len(fp_i), 'fn': len(fn_i), 'tp': int(((pred == 1) & (y == 1)).sum()),
            'fp_ci95': [int(np.percentile(fps, 2.5)), int(np.percentile(fps, 97.5))], 'fn_ci95': [int(np.percentile(fns, 2.5)), int(np.percentile(fns, 97.5))],
            'baselines': {'all_normal': {'label': '全部判正常（多數類）', 'fp': 0, 'fn': P},
                          'random_same_rate': {'label': f'隨機挑出同樣 {m} 筆', 'fp': round(m * (1 - p), 1), 'fn': round(P - m * p, 1)}},
            'missing_cut': round(miss_cut, 4), 'rules': ERR_RULES, 'order': ERR_ORDER, 'by_category': cnt,
            'label_noise': '未評估：SECOM 沒有同一片晶圓的重複量測，無法判斷標籤是否標錯',
            'cost': cost_curve(y, st)}


def drift_null(train, test, F, n=20, seed=SEED) -> dict:
    """漂移的對照組：把訓練期與測試期的樣本隨機打散再切成同樣大小，重複 n 次，看「沒有時間差異」時會有幾個特徵 PSI > 0.25。"""
    pool = pd.concat([train[F], test[F]], ignore_index=True); rng = np.random.default_rng(seed); cnt = []
    for _ in range(n):
        i = rng.permutation(len(pool)); a, b = pool.iloc[i[:len(train)]], pool.iloc[i[len(train):]]
        cnt.append(sum(1 for r in drift(a, b, F) if r['psi'] > .25))
    return {'n_perm': n, 'mean': round(float(np.mean(cnt)), 1), 'max': int(max(cnt))}


def shap_ci(sv, idx, n=1000, seed=SEED) -> dict:
    """平均 |SHAP| 的 bootstrap 95% 範圍（重抽測試樣本），以及各特徵在重抽中仍排進前 5 名的比例。"""
    a = np.abs(sv); rng = np.random.default_rng(seed)
    B = np.stack([a[rng.integers(0, len(a), len(a))].mean(0) for _ in range(n)])
    rank = np.argsort(np.argsort(-B, axis=1), axis=1)
    return {int(i): ([round(float(np.percentile(B[:, i], q)), 5) for q in (2.5, 97.5)], round(float((rank[:, i] < 5).mean()), 3)) for i in idx}


def seed_range(name, Xtr, ytr, Xva, yva, Xte, yte, pos_w, n=10) -> dict:
    """同一個模型只換隨機種子重訓 n 次，看錯誤件數與分數會跳多少（樹模型換處理器也會有同類的差異）。"""
    rows = []; wins = {}
    for sd in range(n):
        m = classifiers(pos_w, sd)[name].fit(Xtr, ytr); sv, st = m.predict_proba(Xva)[:, 1], m.predict_proba(Xte)[:, 1]
        e = evaluate(yte, st, best_f1_threshold(yva, sv))
        # 公平的成本比較：閾值只在驗證集挑，成本在測試集算，再和「全部放行／全部攔下」中較便宜的比
        for k, c in cost_curve(yva, sv).items():
            pred = st >= c['best_threshold']; cost = int((pred & (yte == 0)).sum()) + int(k) * int((~pred & (yte == 1)).sum())
            wins[k] = wins.get(k, 0) + int(cost < min(int(k) * int(yte.sum()), int((yte == 0).sum())))
        rows.append((e['fp'], e['fn'], e['pr_auc']))
    a = np.array(rows, float)
    return {'n': n, 'cost_wins': wins, 'fp': [int(a[:, 0].min()), int(a[:, 0].max())], 'fn': [int(a[:, 1].min()), int(a[:, 1].max())], 'pr_auc': [round(float(a[:, 2].min()), 4), round(float(a[:, 2].max()), 4)]}


def _params(est, keys) -> dict:
    """從真正訓練用的模型物件讀出參數（不是另外手寫一份），畫面上的參數才不會和程式對不上"""
    p = est.get_params()
    return {k: (round(v, 4) if isinstance(v, float) else v) for k, v in p.items() if k in keys and v is not None}


def run(raw_dir: str) -> dict:
    t0 = time.time()
    df = load(raw_dir); F = [c for c in df.columns if c.startswith('f')]
    tr, va, te = time_split(df)
    assert tr.ts.max() <= va.ts.min() and va.ts.max() <= te.ts.min(), '時間序切分錯誤'
    Xtr, ytr, Xva, yva, Xte, yte = tr[F], tr.y.values, va[F], va.y.values, te[F], te.y.values
    pos_w = float((ytr == 0).sum() / max(1, ytr.sum()))
    res = {'split': {k: {'n': int(len(d)), 'fail': int(d.y.sum()), 'from': str(d.ts.min()), 'to': str(d.ts.max())} for k, d in (('train', tr), ('val', va), ('test', te))}}
    models = {}; scores = {}
    # 基準線
    base = {'random_pr_auc': float(yte.mean()), 'majority_mcc': 0.0}
    for name, m in classifiers(pos_w).items():
        m.fit(Xtr, ytr); sv = m.predict_proba(Xva)[:, 1]; thr = best_f1_threshold(yva, sv)
        st = m.predict_proba(Xte)[:, 1]; ev = evaluate(yte, st, thr)
        ev['val_pr_auc'] = float(average_precision_score(yva, sv)); ev['brier'] = float(brier_score_loss(yte, st))
        fr, mp = calibration_curve(yte, st, n_bins=8, strategy='quantile'); ev['calibration'] = [[round(float(a), 4), round(float(b), 4)] for a, b in zip(mp, fr)]
        ev['pr_curve'] = pr_points(yte, st); ev['kind'] = 'classifier'; models[name] = m; scores[name] = st; res.setdefault('models', {})[name] = ev
        ev['params'] = _params(m[-1], ('C', 'class_weight', 'n_estimators', 'min_samples_leaf', 'max_depth', 'learning_rate', 'subsample', 'colsample_bytree', 'scale_pos_weight'))
    for name, A in (('IForest', IForest()), ('PCA', PCARecon()), ('Mahalanobis', Mahalanobis())):
        A.fit(Xtr[ytr == 0]); sv = A.score(Xva); thr = best_f1_threshold(yva, sv); st = A.score(Xte)
        ev = evaluate(yte, st, thr); ev['val_pr_auc'] = float(average_precision_score(yva, sv)); ev['pr_curve'] = pr_points(yte, st); ev['kind'] = 'anomaly'
        res['models'][name] = ev; scores[name] = st
        ev['params'] = _params(A.p[-1], ('n_estimators', 'n_components'))
    res['baseline'] = base
    best = max(res['models'], key=lambda k: res['models'][k]['val_pr_auc'])   # 依驗證集選，不偷看測試集
    res['best'] = best
    res['cost'] = cost_curve(yte, scores[best])
    # SHAP（最佳分類器若是樹模型就用 TreeExplainer，否則用排列重要度）
    try:
        import shap
        cm = best if res['models'][best]['kind'] == 'classifier' else 'XGB'
        m = models[cm]; Z = m[:-1].transform(Xte); kept = np.array(F)[m.named_steps['var'].get_support()]
        ex = shap.TreeExplainer(m[-1]) if cm in ('XGB', 'RF') else shap.LinearExplainer(m[-1], m[:-1].transform(Xtr))
        sv = ex.shap_values(Z); sv = sv[1] if isinstance(sv, list) else sv
        if sv.ndim == 3: sv = sv[:, :, 1]
        imp = np.abs(sv).mean(0); top = np.argsort(-imp)[:15]
        ci = shap_ci(sv, top)
        res['shap'] = {'model': cm, 'n_features': int(len(kept)), 'mean_all': round(float(imp.mean()), 5),
                       'top': [{'f': str(kept[i]), 'mean_abs': round(float(imp[i]), 5), 'ci95': ci[int(i)][0], 'top5_rate': ci[int(i)][1]} for i in top]}
        # 錯誤分析（計劃書 V2 §10.6）：測試集「全部」判錯的樣本，各自歸類
        st = scores[cm]; thr = res['models'][cm]['threshold']; cases = []
        res['errors_meta'] = error_analysis(te, Xte, yte, st, thr, sv, kept, F, tr, cases); res['errors_meta']['model'] = cm
        res['errors_meta']['seed_range'] = seed_range(cm, Xtr, ytr, Xva, yva, Xte, yte, pos_w)
        res['errors'] = cases
    except Exception as e:
        res['shap_error'] = str(e)[:200]
    # 異常時間軸（全資料依時間；用訓練集擬合的 IForest）
    A = IForest().fit(Xtr[ytr == 0]); allS = A.score(df.sort_values('ts')[F])
    dd = df.sort_values('ts')
    res['timeline'] = [{'ts': str(t), 'score': round(float(s), 4), 'y': int(y), 'split': 'train' if t <= tr.ts.max() else 'val' if t <= va.ts.max() else 'test'} for t, s, y in zip(dd.ts, allS, dd.y)]
    res['drift'] = drift(tr, te, F)[:60]
    res['drift_summary'] = {'psi_gt_0_25': sum(1 for r in drift(tr, te, F) if r['psi'] > .25), 'psi_0_1_to_0_25': sum(1 for r in drift(tr, te, F) if .1 < r['psi'] <= .25)}
    res['drift_null'] = drift_null(tr, te, F)
    res['seconds'] = round(time.time() - t0, 1)
    return res
