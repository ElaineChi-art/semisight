"""P3 統計學習與商業決策模型（整合李航《統計學習方法（第2版）》×《專利營運新機制》）

把法律狀態與專利文字，透過統計機器學習轉換為企業發展部（M&A／策略配置）可執行的商業決策：
1. Ch 01 正則化與 5-Fold 交叉驗證 ＋ Ch 04 單純貝氏 / Ch 05 CART / Ch 06 L2 邏輯回歸 / Ch 08 GBDT：
   以 27,184 件已審結專利訓練與比較 4 大監督模型，量化特徵勝算比（Odds Ratio），並預測 25,566 件
   「審查中（Pending）」案件之預期獲證機率，算出每家大廠的「風險調整後有效專利資產期望值」。
2. Ch 05 CART 剪枝決策樹：從真實資料自動萃取「高放棄風險 vs. 高穩健獲證」白箱 If-Then 規則。
3. Ch 16 主成分分析（PCA）＋ Ch 14 k-means 聚類：將 25 大半導體廠 12 維指標降維並自動分群為 4 大策略陣營。
4. Ch 17 潛在語義分析（非負矩陣分解 NMF）：超越靜態 CPC，從 20,031 份真實專利摘要自動挖掘 6 大隱藏技術主題。
5. Ch 21 PageRank 演算法：於封裝技術共現圖上執行隨機遊走迭代，辨識最具戰略卡位價值的核心技術樞紐。

輸入：web/public/data/p3.json、p3_index.json、p3_ops.json、abs/00..63.json
輸出：web/public/data/p3_ml.json（含完整 provenance 契約）
"""
from __future__ import annotations
import collections, datetime, glob, json, math, os, sys
import numpy as np
from sklearn.cluster import KMeans
from sklearn.decomposition import NMF, PCA
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score, silhouette_score
from sklearn.model_selection import StratifiedKFold
from sklearn.naive_bayes import GaussianNB
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'src'))
from semisight import artifacts as A  # noqa: E402

DATA = os.path.join(ROOT, 'web', 'public', 'data')
OUT = os.path.join(DATA, 'p3_ml.json')

CUSTOM_STOP = [
    'the', 'and', 'for', 'with', 'that', 'from', 'are', 'this', 'which', 'into', 'between', 'over', 'onto',
    'includes', 'including', 'include', 'having', 'have', 'has', 'one', 'two', 'first', 'second', 'third',
    'comprising', 'comprises', 'disposed', 'formed', 'connected', 'coupled', 'provided', 'configured',
    'method', 'apparatus', 'system', 'device', 'structure', 'semiconductor', 'package', 'packaging',
    'layer', 'layers', 'portion', 'portions', 'region', 'regions', 'surface', 'surfaces', 'side', 'sides',
    'wherein', 'thereof', 'therein', 'least', 'more', 'plurality', 'each', 'such', 'based', 'used', 'using',
    'may', 'can', 'also', 'within', 'through', 'above', 'below', 'under', 'adjacent', 'around', 'along',
    'present', 'disclosure', 'invention', 'embodiment', 'embodiments', 'aspect', 'aspects', 'example',
    'element', 'elements', 'member', 'members', 'part', 'parts', 'unit', 'units', 'set', 'said', 'end',
]


def load_abstracts() -> dict[int, str]:
    m: dict[int, str] = {}
    for p in sorted(glob.glob(os.path.join(DATA, 'abs', '*.json'))):
        d = json.load(open(p, encoding='utf-8'))
        for k, v in d.items():
            if v:
                m[int(k)] = v
    return m


def extract_cart_rules(tree: DecisionTreeClassifier, feat_names: list[str]) -> list[dict]:
    """抽取 CART 剪枝樹的所有葉節點白箱 If-Then 規則（李航 Ch 05）"""
    t = tree.tree_
    rules = []

    def dfs(node: int, conds: list[str]) -> None:
        if t.feature[node] == -2:  # leaf
            vals = t.value[node][0]
            # class_weight balanced 時 value 是加權值；用 n_node_samples 與實測比例更直觀
            n = int(t.n_node_samples[node])
            p_grant = float(vals[1] / max(vals.sum(), 1e-9))
            rules.append({
                'conditions': conds if conds else ['全體樣本'],
                'n': n,
                'grant_prob_balanced': round(p_grant, 4),
            })
            return
        fname = feat_names[t.feature[node]]
        thr = t.threshold[node]
        # 二元特徵（門檻約 0.5）改寫成自然白話
        if abs(thr - 0.5) < 0.05:
            left_c = f'{fname} = 否'
            right_c = f'{fname} = 是'
        else:
            left_c = f'{fname} ≤ {thr:.2f}'
            right_c = f'{fname} > {thr:.2f}'
        dfs(int(t.children_left[node]), conds + [left_c])
        dfs(int(t.children_right[node]), conds + [right_c])

    dfs(0, [])
    return rules


def pagerank_cooccurrence(rows: list, node_keys: list[str], node_labels: dict[str, str], d: float = 0.85) -> list[dict]:
    """李航 Ch 21（式 21.6）PageRank 演算法：於 8 大封裝技術共現圖上計算隨機遊走平穩分佈"""
    k = len(node_keys)
    W = np.zeros((k, k), dtype=float)
    deg = np.zeros(k, dtype=float)
    for r in rows:
        bits = r[5]
        active = [i for i in range(k) if (bits >> i) & 1]
        for a in active:
            deg[a] += 1
        for i in range(len(active)):
            for j in range(i + 1, len(active)):
                u, v = active[i], active[j]
                W[u, v] += 1.0
                W[v, u] += 1.0

    # 建立隨機轉移矩陣 M（每欄和為 1）
    col_sum = W.sum(axis=0)
    M = np.zeros((k, k), dtype=float)
    for j in range(k):
        if col_sum[j] > 0:
            M[:, j] = W[:, j] / col_sum[j]
        else:
            M[:, j] = 1.0 / k

    R = np.ones(k, dtype=float) / k
    for _ in range(100):
        R_next = d * (M @ R) + (1.0 - d) / k
        if np.linalg.norm(R_next - R, 1) < 1e-10:
            R = R_next
            break
        R = R_next

    out = []
    for i, nk in enumerate(node_keys):
        # 找出與該節點共現最多的前 2 個鄰居
        nbrs = sorted([(node_labels[node_keys[j]], int(W[i, j])) for j in range(k) if j != i and W[i, j] > 0], key=lambda x: -x[1])[:2]
        out.append({
            'k': nk,
            'label': node_labels[nk],
            'pagerank': round(float(R[i]), 4),
            'n_patents': int(deg[i]),
            'co_edges': int(W[i].sum()),
            'top_partners': [{'label': lb, 'n': cnt} for lb, cnt in nbrs],
        })
    out.sort(key=lambda x: -x['pagerank'])
    return out


def main() -> None:
    p3 = json.load(open(os.path.join(DATA, 'p3.json'), encoding='utf-8'))
    idx = json.load(open(os.path.join(DATA, 'p3_index.json'), encoding='utf-8'))
    ops = json.load(open(os.path.join(DATA, 'p3_ops.json'), encoding='utf-8'))
    abs_map = load_abstracts()

    rows = idx['rows']
    owner_names = idx['owners']
    node_keys = idx['nodes']
    node_labels = {n['k']: n['label'] for n in p3['nodes']}
    today = datetime.date.today().isoformat()

    # 申請人角色對照（由 p3.owners 取前 25 大廠角色，其餘歸「其他」）
    role_map = {o['name']: o['role'] for o in p3['owners']}
    owner_cnt = collections.Counter(r[3] for r in rows)

    # ── 1. 監督學習：預測「核准 (1) vs 放棄 (0)」與風險調整後 Pending 資產估值 ──
    # 特徵矩陣（嚴格限定申請當下即存在、100% 零目標洩漏之書目與技術特徵）
    feat_names = (
        [f'節點：{node_labels[k].split("（")[0]}' for k in node_keys]
        + ['跨封裝節點數', '申請人封裝規模(log)', '標題技術詞數', '是否記憶體/IDM', '是否晶圓代工', '是否封測OSAT', '是否學研機構', '權利人位於美/台/韓/日']
    )
    TOP_CC = {'US', 'TW', 'KR', 'JP'}

    X_all = np.zeros((len(rows), len(feat_names)), dtype=float)
    y_all = np.full(len(rows), -1, dtype=int)  # 1=granted, 0=abandoned, -1=pending

    for i, r in enumerate(rows):
        _, _, title, oid, _, bits, st, cc = r
        oname = owner_names[oid]
        role = role_map.get(oname, '其他')
        n_nodes = 0
        for b in range(len(node_keys)):
            if (bits >> b) & 1:
                X_all[i, b] = 1.0
                n_nodes += 1
        X_all[i, 8] = float(n_nodes)
        X_all[i, 9] = math.log1p(owner_cnt[oid])
        X_all[i, 10] = float(len((title or '').split()))
        X_all[i, 11] = 1.0 if ('記憶體' in role or role == 'IDM') else 0.0
        X_all[i, 12] = 1.0 if role == '晶圓代工' else 0.0
        X_all[i, 13] = 1.0 if 'OSAT' in role else 0.0
        X_all[i, 14] = 1.0 if ('學研' in role or 'UNIV' in oname.upper() or 'INSTITUTE' in oname.upper()) else 0.0
        X_all[i, 15] = 1.0 if cc in TOP_CC else 0.0

        if st == 1:
            y_all[i] = 1
        elif st == 2:
            y_all[i] = 0

    decided_mask = y_all >= 0
    pending_mask = y_all == -1
    X_dec = X_all[decided_mask]
    y_dec = y_all[decided_mask]
    X_pend = X_all[pending_mask]
    pend_indices = np.where(pending_mask)[0]

    # 5-Fold 分層交叉驗證比較李航第 4、5、6、8 章四大監督模型
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    model_specs = [
        ('nb', 'Ch 04 單純貝氏法（Naive Bayes）', lambda: GaussianNB()),
        ('cart', 'Ch 05 CART 剪枝決策樹（Gini）', lambda: DecisionTreeClassifier(max_depth=4, min_samples_leaf=80, random_state=42)),
        ('logreg', 'Ch 06 L2 正則化邏輯回歸（Logistic Regression）', lambda: LogisticRegression(max_iter=500, random_state=42)),
        ('gbdt', 'Ch 08 梯度提升樹（GBDT）', lambda: GradientBoostingClassifier(n_estimators=80, max_depth=3, learning_rate=0.08, random_state=42)),
    ]

    cv_results = []
    for mk, mname, mfn in model_specs:
        oof = np.zeros(len(y_dec), dtype=float)
        for tr, va in skf.split(X_dec, y_dec):
            scaler = StandardScaler()
            X_tr = scaler.fit_transform(X_dec[tr]) if mk in ('logreg', 'nb') else X_dec[tr]
            X_va = scaler.transform(X_dec[va]) if mk in ('logreg', 'nb') else X_dec[va]
            clf = mfn()
            clf.fit(X_tr, y_dec[tr])
            oof[va] = clf.predict_proba(X_va)[:, 1]
        roc = roc_auc_score(y_dec, oof)
        # 同時回報「核准（正例）」與「放棄風險（少數類）」之 PR-AUC 與 Brier
        pr_grant = average_precision_score(y_dec, oof)
        pr_aband = average_precision_score(1 - y_dec, 1 - oof)
        brier = brier_score_loss(y_dec, oof)
        cv_results.append({
            'key': mk,
            'name': mname,
            'roc_auc': round(float(roc), 4),
            'pr_auc_grant': round(float(pr_grant), 4),
            'pr_auc_abandon': round(float(pr_aband), 4),
            'brier': round(float(brier), 4),
        })

    # 以全體已審結資料擬合 Ch 06 L2 邏輯回歸（用於可解釋勝算比與 Pending 期望獲證機率）
    lr_scaler = StandardScaler()
    X_dec_std = lr_scaler.fit_transform(X_dec)
    lr = LogisticRegression(max_iter=500, random_state=42).fit(X_dec_std, y_dec)
    coefs = []
    for fname, w in zip(feat_names, lr.coef_[0]):
        coefs.append({
            'feature': fname,
            'coef': round(float(w), 4),
            'odds_ratio': round(float(math.exp(w)), 3),
            'direction': '推升核准機率' if w >= 0 else '拉高放棄風險',
        })
    coefs.sort(key=lambda x: -abs(x['coef']))

    # 預測 25,566 件 Pending 案件的核准機率，計算前 15 大廠「風險調整後有效專利資產期望值」
    pend_probs = lr.predict_proba(lr_scaler.transform(X_pend))[:, 1]
    pend_by_owner: dict[str, list[float]] = collections.defaultdict(list)
    for row_idx, prob in zip(pend_indices, pend_probs):
        oname = owner_names[rows[row_idx][3]]
        pend_by_owner[oname].append(float(prob))

    pipeline_valuation = []
    for o in p3['owners'][:15]:
        nm = o['name']
        ps = pend_by_owner.get(nm, [])
        exp_from_pend = sum(ps)
        avg_p = (exp_from_pend / len(ps)) if ps else None
        pipeline_valuation.append({
            'name': nm,
            'role': o['role'],
            'granted': o['granted'],
            'pending': o['pending'],
            'abandoned': o['abandoned'],
            'avg_pending_grant_prob': round(avg_p, 4) if avg_p is not None else None,
            'expected_pending_grants': round(exp_from_pend, 1),
            'risk_adjusted_total': round(o['granted'] + exp_from_pend, 1),
        })
    pipeline_valuation.sort(key=lambda x: -x['risk_adjusted_total'])

    # ── 2. Ch 05 CART 剪枝決策樹規則（白箱 If-Then，呈現實測核准率） ──
    cart_viz = DecisionTreeClassifier(max_depth=3, min_samples_leaf=300, random_state=42).fit(X_dec, y_dec)
    raw_rules = extract_cart_rules(cart_viz, feat_names)
    # 計算每個葉節點在未加權真實樣本中的實際核准率
    leaf_ids = cart_viz.apply(X_dec)
    leaf_order = []
    def collect_leaves(node: int) -> None:
        if cart_viz.tree_.feature[node] == -2:
            leaf_order.append(node)
            return
        collect_leaves(int(cart_viz.tree_.children_left[node]))
        collect_leaves(int(cart_viz.tree_.children_right[node]))
    collect_leaves(0)
    cart_rules = []
    for lid, rinfo in zip(leaf_order, raw_rules):
        m = leaf_ids == lid
        n_m = int(m.sum())
        gr = float(y_dec[m].mean()) if n_m > 0 else 0.0
        cart_rules.append({
            'conditions': rinfo['conditions'],
            'n': n_m,
            'grant_rate': round(gr, 4),
            'abandon_rate': round(1.0 - gr, 4),
            'risk_tag': '低放棄風險（穩健區）' if gr >= 0.94 else ('中度審查風險' if gr >= 0.85 else '高放棄風險（警戒區）'),
        })
    cart_rules.sort(key=lambda x: x['grant_rate'])

    # ── 3. Ch 16 PCA ＋ Ch 14 k-means：25 大半導體廠 2D 策略陣營版圖 ──
    dd_cards = ops['dd_cards']
    pca_feat_names = [node_labels[k].split('（')[0] + '占比' for k in node_keys] + ['雙A+占比', '已審結核准率', '技術集中度HHI', '成長動能']
    M_org = np.zeros((len(dd_cards), len(pca_feat_names)), dtype=float)
    p3_owner_map = {o['name']: o for o in p3['owners']}
    for i, c in enumerate(dd_cards):
        o = p3_owner_map[c['name']]
        tot_m = sum(o['by_node'].get(k, 0) for k in node_keys) or 1
        for j, k in enumerate(node_keys):
            M_org[i, j] = o['by_node'].get(k, 0) / tot_m
        M_org[i, 8] = c['diamond_rate_adv']
        M_org[i, 9] = c['grant_rate'] if c['grant_rate'] is not None else 0.9
        M_org[i, 10] = c['hhi']
        M_org[i, 11] = c['growth'] if c['growth'] is not None else 0.0

    M_std = StandardScaler().fit_transform(M_org)
    pca = PCA(n_components=2, random_state=42)
    coords = pca.fit_transform(M_std)
    km = KMeans(n_clusters=4, n_init=20, random_state=42)
    labels = km.fit_predict(M_std)
    sil = float(silhouette_score(M_std, labels))

    # 依每個聚類的特色自動產生清楚、不重複的商業策略命名
    cluster_info = {}
    used_names: set[str] = set()
    for cid in range(4):
        idxs = [i for i, l in enumerate(labels) if l == cid]
        avg_hbm = float(np.mean([dd_cards[i]['n_hbm'] / max(dd_cards[i]['n_adv'], 1) for i in idxs]))
        avg_adv = float(np.mean([dd_cards[i]['n_adv'] for i in idxs]))
        avg_diam = float(np.mean([dd_cards[i]['diamond_rate_adv'] for i in idxs]))
        members = [dd_cards[i]['name'] for i in idxs]
        mstr = ' '.join(members)
        if 'Micron' in mstr or 'SK hynix' in mstr:
            cname = '記憶體／HBM 專攻陣營'
        elif 'TSMC' in mstr or 'ASE' in mstr:
            cname = '先進封裝巨頭與 OSAT 聯盟'
        elif 'Infineon' in mstr or 'Texas Instruments' in mstr or 'ROHM' in mstr:
            cname = '功率與車用 IDM 封裝陣營'
        else:
            cname = '前沿研發與感測元件陣營'
        if cname in used_names:
            cname = f'{cname}（群 {cid + 1}）'
        used_names.add(cname)
        cluster_info[cid] = {
            'id': cid, 'name': cname, 'count': len(idxs),
            'avg_adv': round(avg_adv, 1), 'avg_hbm_share': round(avg_hbm, 3), 'avg_diamond_rate': round(avg_diam, 3),
            'members': members,
        }

    # 主成分載荷解釋（各軸前 3 個主導特徵）
    def top_loadings(vec: np.ndarray) -> list[dict]:
        pairs = sorted(zip(pca_feat_names, vec), key=lambda x: -abs(x[1]))[:4]
        return [{'feature': f, 'loading': round(float(v), 3)} for f, v in pairs]

    pca_points = []
    for i, c in enumerate(dd_cards):
        cid = int(labels[i])
        pca_points.append({
            'name': c['name'], 'role': c['role'], 'cluster': cid, 'cluster_name': cluster_info[cid]['name'],
            'x': round(float(coords[i, 0]), 3), 'y': round(float(coords[i, 1]), 3),
            'n_adv': c['n_adv'], 'n_hbm': c['n_hbm'], 'diamond_rate': c['diamond_rate_adv'],
        })

    # ── 4. Ch 17 潛在語義分析（NMF 非負矩陣分解）：20,031 份真實專利摘要 → 6 大隱藏技術主題 ──
    abs_indices = sorted(abs_map.keys())
    corpus = [(rows[i][2] or '') + ' ' + abs_map[i] for i in abs_indices]
    tfidf = TfidfVectorizer(max_features=2500, min_df=15, max_df=0.45, stop_words=CUSTOM_STOP, token_pattern=r'(?u)\b[a-z][a-z0-9-]{2,}\b')
    V = tfidf.fit_transform(corpus)
    vocab = tfidf.get_feature_names_out()
    n_topics = 6
    nmf = NMF(n_components=n_topics, init='nndsvda', random_state=42, max_iter=300)
    W_doc = nmf.fit_transform(V)  # (n_abs, 6)
    H_term = nmf.components_      # (6, n_vocab)

    # 依每個主題前幾大高權重詞自動貼上清晰不重複的技術主題標籤
    def label_topic(words: list[str], tid: int) -> str:
        ws = set(words[:8])
        if ws & {'memory', 'cell', 'bit', 'word', 'nand', 'transistor', 'gate', 'drain'}:
            return f'主題 {tid + 1}：垂直記憶體與 HBM／電晶體堆疊'
        if ws & {'light', 'emitting', 'led', 'pixel', 'optical', 'photonic'}:
            return f'主題 {tid + 1}：光電共封裝（CPO）與微顯示模組'
        if ws & {'encapsulant', 'mold', 'molding', 'dies', 'integrated'}:
            return f'主題 {tid + 1}：多晶片整合封裝與封膠結構'
        if ws & {'conductive', 'dielectric', 'metal', 'forming', 'via'}:
            return f'主題 {tid + 1}：微製程介電層、金屬化與穿孔'
        if ws & {'bonding', 'pad', 'pads', 'redistribution', 'chip', 'bump'}:
            return f'主題 {tid + 1}：晶片鍵合、焊墊與重布線層（RDL）'
        if ws & {'electrode', 'insulating', 'pattern', 'electrodes'}:
            return f'主題 {tid + 1}：電極圖案化與絕緣層架構'
        return f'主題 {tid + 1}：先進封裝技術（{"／".join(words[:3])}）'

    dom_topic = np.argmax(W_doc, axis=1)
    topic_counts = collections.Counter(int(x) for x in dom_topic)
    topics = []
    for t_i in range(n_topics):
        top_w_idx = np.argsort(-H_term[t_i])[:8]
        top_words = [str(vocab[j]) for j in top_w_idx]
        topics.append({
            'id': t_i,
            'label': label_topic(top_words, t_i),
            'top_words': top_words,
            'n_docs': int(topic_counts[t_i]),
            'share': round(topic_counts[t_i] / max(len(abs_indices), 1), 4),
        })

    # 計算五大廠（Micron / SK hynix / Samsung / TSMC / Intel）在 6 個 NMF 隱藏主題上的真實分布占比
    bench_keys = ['Micron 美光', 'SK hynix', 'Samsung 三星電子', 'TSMC 台積電', 'Intel']
    owner_topic_sum: dict[str, np.ndarray] = {k: np.zeros(n_topics, dtype=float) for k in bench_keys}
    owner_topic_n: dict[str, int] = collections.Counter()
    for pos, row_idx in enumerate(abs_indices):
        oname = owner_names[rows[row_idx][3]]
        if oname in owner_topic_sum:
            w_row = W_doc[pos]
            s_row = w_row.sum()
            if s_row > 0:
                owner_topic_sum[oname] += w_row / s_row
                owner_topic_n[oname] += 1

    company_topics = []
    for k in bench_keys:
        cnt = owner_topic_n[k]
        shares = [round(float(x / max(cnt, 1)), 4) for x in owner_topic_sum[k]]
        company_topics.append({'name': k, 'n_abs': cnt, 'shares': shares})

    # ── 5. Ch 21 PageRank：8 大封裝技術節點共現樞紐排序 ──
    pr_nodes = pagerank_cooccurrence(rows, node_keys, node_labels, d=0.85)

    out = {
        'generated': today,
        'book': {
            'title': '機器學習聖經：最完整的統計學習方法（第2版）',
            'author': '李航',
            'chapters_applied': [
                'Ch 01 結構風險最小化與 5-Fold 交叉驗證',
                'Ch 04 單純貝氏法（Naive Bayes）',
                'Ch 05 CART 決策樹與剪枝',
                'Ch 06 L2 正則化邏輯回歸（勝算比與機率預測）',
                'Ch 08 梯度提升樹（GBDT）',
                'Ch 14 k-means 聚類（策略陣營分群）',
                'Ch 16 主成分分析（PCA 降維）',
                'Ch 17 潛在語義分析（NMF 非負矩陣分解）',
                'Ch 21 PageRank 演算法（技術共現樞紐）',
            ],
        },
        'supervised': {
            'n_decided': int(len(y_dec)),
            'n_granted': int((y_dec == 1).sum()),
            'n_abandoned': int((y_dec == 0).sum()),
            'n_pending_scored': int(len(pend_indices)),
            'cv_folds': 5,
            'models': cv_results,
            'logreg_coefs': coefs,
            'pipeline_valuation': pipeline_valuation,
            'cart_rules': cart_rules,
        },
        'clustering': {
            'n_companies': len(dd_cards),
            'n_features': len(pca_feat_names),
            'pca_variance_ratio': [round(float(x), 4) for x in pca.explained_variance_ratio_],
            'pc1_loadings': top_loadings(pca.components_[0]),
            'pc2_loadings': top_loadings(pca.components_[1]),
            'silhouette_score': round(sil, 4),
            'clusters': list(cluster_info.values()),
            'points': pca_points,
        },
        'nmf_topics': {
            'n_abstracts': len(abs_indices),
            'n_vocab': int(len(vocab)),
            'n_topics': n_topics,
            'reconstruction_err': round(float(nmf.reconstruction_err_), 2),
            'topics': topics,
            'company_topics': company_topics,
        },
        'pagerank': {
            'damping': 0.85,
            'nodes': pr_nodes,
        },
        'provenance': A.provenance(
            'p3.ml_decisions.v1',
            'P3 統計學習與商業決策模型（李航《統計學習方法》Ch 01–21 實作）',
            producer='python scripts/run_p3_ml.py',
            inputs=[
                {
                    'name': 'p3_index.json（52,750 件美國封裝專利索引）',
                    'source_url': 'https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/p3_index.json',
                    'retrieved': p3['generated'],
                    'license': '美國政府著作，公有領域（USPTO Open Data Portal）',
                    'sha256': A.sha256_file(os.path.join(DATA, 'p3_index.json')),
                },
                {
                    'name': 'p3_ops.json（前 25 大廠代理 QV 與 DD 統計）',
                    'source_url': 'https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/p3_ops.json',
                    'retrieved': ops['generated'],
                    'license': '本站產出（衍生自 USPTO 公有領域資料）',
                    'sha256': A.sha256_file(os.path.join(DATA, 'p3_ops.json')),
                },
                {
                    'name': 'abs/00..63.json（20,031 份真實專利摘要）',
                    'source_url': 'https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/search_vocab.json',
                    'retrieved': p3['generated'],
                    'license': '美國政府著作，公有領域（USPTO / PatentsView）',
                    'sha256': A.sha256_file(os.path.join(DATA, 'search_vocab.json')),
                },
            ],
            method='以 27,184 件已審結封裝專利進行 5-Fold 分層交叉驗證，比較單純貝氏、CART、L2 邏輯回歸與 GBDT，並以 L2 邏輯回歸預測 25,566 件審查中專利預期獲證機率以估算風險調整後資產；對 25 大廠 12 維指標執行 PCA 降維與 k-means（k=4）聚類；對 20,031 份摘要執行 NMF 非負矩陣分解萃取 6 大潛在主題；對 8 技術共現圖執行 PageRank（d=0.85）。',
            limitations=[
                '已審結標籤為高度不平衡資料（已核准遠多於已放棄），且僅含公開書目特徵，未納入審查意見全文與代理人資歷；預測機率用於組合層級期望值估算，不可用於單案法律結論。',
                'NMF 主題僅涵蓋具摘要之 20,031 件已公開／核准案，未涵蓋尚未公開摘要之審查中案件。',
                'PCA＋k-means 針對前 25 大申請人分群，群集名稱為依群內統計特徵自動歸納之描述性標籤，用於策略探索而非絕對分類。',
                'PageRank 反映技術節點於同一專利中之共現樞紐度，不等於商業產值高低。',
            ],
        ),
    }

    A.write(OUT, out)
    print(f'Wrote {OUT} ({os.path.getsize(OUT):,} bytes)')
    print('=== 5-Fold CV Models ===')
    for m in cv_results:
        print(f"  {m['name']:44s} ROC={m['roc_auc']:.4f} PR_aband={m['pr_auc_abandon']:.4f} Brier={m['brier']:.4f}")
    print('=== Top 5 LogReg Features ===')
    for c in coefs[:5]:
        print(f"  {c['feature']:24s} coef={c['coef']:+.4f} OR={c['odds_ratio']:.3f} ({c['direction']})")
    print('=== PCA + k-means ===')
    print(f"  Var ratio: {out['clustering']['pca_variance_ratio']}, Silhouette={sil:.4f}")
    for cl in out['clustering']['clusters']:
        print(f"  Cluster {cl['id']} [{cl['name']}] ({cl['count']}): {', '.join(cl['members'][:6])}")
    print('=== NMF 6 Topics ===')
    for tp in topics:
        print(f"  {tp['label']} ({tp['n_docs']:,} docs): {', '.join(tp['top_words'][:6])}")
    print('=== PageRank Top 4 ===')
    for pn in pr_nodes[:4]:
        print(f"  {pn['label']:22s} PR={pn['pagerank']:.4f} (patents={pn['n_patents']:,})")


if __name__ == '__main__':
    main()
