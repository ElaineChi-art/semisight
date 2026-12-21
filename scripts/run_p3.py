"""P3 一鍵重跑：讀抽取好的先進封裝子集 → 分析 → 證據帳本 → web/public/data/p3.json＋p3_index.json"""
import json, os, sys, datetime, collections
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))
import pandas as pd
from semisight.patents import analyze as A
from semisight.core.ledger import Ledger
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = os.path.join(ROOT, 'data', 'interim', 'patents'); OUT = os.path.join(ROOT, 'web', 'public', 'data')
meta = json.load(open(os.path.join(RAW, '_meta.json'))) if os.path.exists(os.path.join(RAW, '_meta.json')) else {}
df = A.load(RAW); today = datetime.date.today().isoformat()
NK = [k for k, _, _ in A.NODES]; NL = {k: l for k, l, _ in A.NODES}
ADV = ['stack', 'tsv', 'bond', 'chiplet', 'fanout']                         # 先進封裝核心節點
df['adv'] = df[['n_' + k for k in ADV]].any(axis=1)
years = sorted(int(y) for y in df.year.dropna().unique() if 2021 <= y <= datetime.date.today().year)
FULL = [y for y in years if y <= datetime.date.today().year - 2]               # 18 個月公開延遲：只有這些年份資料完整

def cnt_year(d): c = d.year.value_counts(); return [int(c.get(y, 0)) for y in years]
# 申請人排行（以先進封裝核心節點計）
adv = df[df.adv]
top = adv.owner.value_counts().head(25).index.tolist()
owners = []
for o in top:
    d = df[df.owner == o]; a = d[d.adv]
    early = int(a[a.year.isin(FULL[:len(FULL) // 2])].shape[0]) if FULL else 0
    late = int(a[a.year.isin(FULL[len(FULL) // 2:])].shape[0]) if FULL else 0
    owners.append({'name': o, 'role': d.role.iloc[0], 'cc': d.cc.mode().iloc[0] if d.cc.notna().any() else None,
                   'n_all': int(len(d)), 'n_adv': int(len(a)), 'by_year': cnt_year(a), 'by_node': {k: int(d['n_' + k].sum()) for k in NK},
                   'granted': int((d.st == 'granted').sum()), 'abandoned': int((d.st == 'abandoned').sum()), 'pending': int((d.st == 'pending').sum()),
                   'early': early, 'late': late})
# 節點 × 年、累計曲線（M17）
nodes = [{'k': k, 'label': NL[k], 'cpc': p, 'n': int(df['n_' + k].sum()), 'by_year': cnt_year(df[df['n_' + k]]),
          'granted': int(((df['n_' + k]) & (df.st == 'granted')).sum())} for k, _, p in A.NODES]
# 國家（M16，以權利人所在國）
ccs = adv.cc.fillna('未揭露').value_counts()
countries = [{'cc': c, 'zh': A.CC_ZH.get(c, c), 'map': A.CC_NAME.get(c), 'n': int(n)} for c, n in ccs.items()]
# 角色占比（M18）
roles = {}
for r, g in adv.groupby('role'): roles[r] = cnt_year(g)
# 策略轉向（M15）：只比完整公開年份的前後半段，件數夠多才列
shifts = []
if len(FULL) >= 2:
    h = len(FULL) // 2; E_, L_ = FULL[:h], FULL[h:]
    for o in top[:15]:
        d = df[df.owner == o]
        for k in NK:
            e = int(d[d['n_' + k] & d.year.isin(E_)].shape[0]); l = int(d[d['n_' + k] & d.year.isin(L_)].shape[0])
            if e + l >= 30: shifts.append({'owner': o, 'node': k, 'early': e, 'late': l, 'chg': round((l - e) / max(e, 1), 3)})
    shifts.sort(key=lambda x: -abs(x['chg'])); shifts = shifts[:20]
# 代表性案件（每節點最新核准 8 件），附官方查詢連結
def row(r):
    return {'app': r.app, 'no': r.patent_no, 'title': (r.title or '').strip(), 'owner': r.owner, 'cc': r.cc, 'filed': r.filing_date, 'granted': r.grant_date,
            'status': r.status, 'cpc': list(r.cpc)[:8] if r.cpc is not None else [], 'pub': r.pub_no}
examples = {k: [row(r) for r in df[df['n_' + k] & (df.st == 'granted')].sort_values('grant_date', ascending=False).head(8).itertuples()] for k in NK}
st = df.st.value_counts()
summary = {'n': int(len(df)), 'n_adv': int(df.adv.sum()), 'granted': int(st.get('granted', 0)), 'pending': int(st.get('pending', 0)), 'abandoned': int(st.get('abandoned', 0)),
           'years': years, 'full_years': FULL, 'by_year': cnt_year(df), 'adv_by_year': cnt_year(adv)}
tw = int((adv.cc == 'TW').sum()); t1 = owners[0] if owners else None
# ── 證據帳本 ──
L = Ledger(':memory:')
rep = (f"SemiSight P3 run {today}\nsource USPTO Patent File Wrapper bulk (ODP) via huggingface {meta.get('repo','')} rows {meta.get('rows','?')} shards {meta.get('shards','?')} extracted {meta.get('extracted_at','?')}\n"
       f"packaging_corpus {summary['n']} advanced_core {summary['n_adv']} granted {summary['granted']} pending {summary['pending']} abandoned {summary['abandoned']}\n"
       + ''.join(f"owner {o['name']} adv {o['n_adv']} all {o['n_all']} granted {o['granted']} abandoned {o['abandoned']}\n" for o in owners[:10])
       + f"country TW adv {tw} of {summary['n_adv']}\n"
       + ''.join(f"node {n['k']} {n['n']}\n" for n in nodes)
       + ''.join(f"shift {s['owner']} {s['node']} early {s['early']} late {s['late']}\n" for s in shifts[:5]))
d_run = L.add_document('SemiSight', 'run_report', f'P3 執行報告 {today}', today, 'own', '', raw=rep.encode()); c_run = L.add_chunk(d_run, rep, section='run_report')
d_src = L.add_document('USPTO Open Data Portal', 'dataset', 'Patent File Wrapper 年度大量資料（2021–2026 申請案）', meta.get('extracted_at', today)[:10], 'US Government work（公有領域）',
                       f"https://huggingface.co/datasets/{meta.get('repo','trentmkelly/uspto-patent-data')}", raw=json.dumps(meta.get('sources', [])).encode())
c_src = L.add_chunk(d_src, json.dumps(meta.get('sources', []), ensure_ascii=False), section='manifest')
ev = L.add_evidence
UNC = 'CPC 與技術節點的對應是本平台整理的候選，尚未經專家核對；近 18 個月的申請案多半還沒公開，件數偏低。'
F = [L.add_finding('P3', 'patent', f"2021 年以後在美國申請、CPC 屬封裝範圍的案件共 {summary['n']:,} 件，其中先進封裝核心技術（堆疊、TSV、接合、多晶片互連、扇出）{summary['n_adv']:,} 件。",
                   'USPTO 專利申請檔案年度資料 × CPC 前綴篩選', today, None, UNC, [ev(c_run, f"packaging_corpus {summary['n']} advanced_core {summary['n_adv']}")])]
if t1: F.append(L.add_finding('P3', 'patent', f"先進封裝核心技術的申請件數，第一名是 {t1['name']}（{t1['n_adv']:,} 件），已核准 {t1['granted']:,} 件。",
                               '申請人名稱正規化後計數（以第一申請人，無則用第一受讓人）', today, None, '名稱正規化可能漏併子公司；件數不代表專利品質或價值。',
                               [ev(c_run, f"owner {t1['name']} adv {t1['n_adv']} all {t1['n_all']} granted {t1['granted']}")]))
F.append(L.add_finding('P3', 'patent', f"先進封裝核心技術中，權利人位於台灣的有 {tw:,} 件，占 {tw / max(summary['n_adv'], 1) * 100:.1f}%。",
                       '依權利人地址國別計數', today, None, '以美國申請案為準；台灣廠商在其他國家的布局不在這份資料內。', [ev(c_run, f"country TW adv {tw} of {summary['n_adv']}")]))
if shifts:
    s = shifts[0]; F.append(L.add_finding('P3', 'patent', f"申請量變化最大的是 {s['owner']} 在「{NL[s['node']]}」：前期 {s['early']} 件 → 後期 {s['late']} 件。",
                                          f"《專利營運新機制》M15 策略轉向訊號：比較 {FULL[:len(FULL)//2]} 與 {FULL[len(FULL)//2:]} 兩段完整公開年份", today, None,
                                          '申請量變化只是訊號，不能直接推論研發策略；需要搭配公開資訊人工判讀。', [ev(c_run, f"shift {s['owner']} {s['node']} early {s['early']} late {s['late']}")]))
out = {'generated': today, 'source': {'name': 'USPTO Patent File Wrapper 年度大量資料（Open Data Portal）', 'mirror': f"huggingface.co/datasets/{meta.get('repo','')}",
       'license': '美國政府著作，公有領域', 'rows': meta.get('rows'), 'extracted_at': meta.get('extracted_at'), 'sources': meta.get('sources'), 'cpc_regex': meta.get('cpc_regex')},
       'summary': summary, 'nodes': nodes, 'adv_nodes': ADV, 'owners': owners, 'countries': countries, 'roles': roles, 'shifts': shifts, 'examples': examples,
       'ledger': L.export(), 'report': rep}
def _clean(o):
    if isinstance(o, float) and o != o: return None
    if isinstance(o, dict): return {k: _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [_clean(v) for v in o]
    if o is pd.NA or o is pd.NaT: return None
    return o
out = _clean(out)
from semisight import artifacts as A
_ret = (meta.get('extracted_at') or today)[:10]
_in = [{'name': f"USPTO Patent File Wrapper {s['year']}（{s['file']}）", 'source_url': f"https://huggingface.co/datasets/{meta.get('repo','')}", 'retrieved': _ret,
        'license': '美國政府著作，公有領域', 'version': f"宣告 {s['declared_count']:,} 筆", 'note': '原始資料：USPTO Open Data Portal 年度大量檔；本站經 Hugging Face 鏡像讀取'} for s in (meta.get('sources') or [])]
_lim = ['只含 2021 年以後的美國申請案；其他國家的布局不在這份資料內。', '近 18 個月的申請可能尚未公開，近年件數偏低是公開延遲，不是申請變少。',
        '件數只代表申請量，不代表專利品質或價值。', '技術節點用 CPC 分類號判斷，沒有逐件人工驗證；權利人名稱正規化可能漏併子公司。']
out['provenance'] = A.provenance('p3.landscape.v2', 'P3 先進封裝專利版圖（美國申請 2021–）', producer='python scripts/run_p3.py', inputs=_in,
    method=f"從 USPTO 年度大量檔逐列抽出 CPC 符合 {meta.get('cpc_regex')} 的申請案，依 CPC 歸入技術節點；權利人取第一申請人並正規化名稱後計數；策略轉向比較前後兩段完整公開年份。", limitations=_lim)
A.write(os.path.join(OUT, 'p3.json'), out)
# 搜尋索引（精簡欄位）
ow = {o: i for i, o in enumerate(df.owner.unique())}
idx = {'owners': list(ow), 'nodes': NK, 'rows': [[r.app, r.patent_no or '', (r.title or '').strip()[:140], ow[r.owner], int(r.year) if r.year == r.year else 0,
        sum(1 << i for i, k in enumerate(NK) if getattr(r, 'n_' + k)), {'granted': 1, 'pending': 0, 'abandoned': 2}[r.st], r.cc or ''] for r in df.itertuples()]}
idx = _clean(idx); idx['provenance'] = A.provenance('p3.index.v2', 'P3 專利清單索引（篩選表用）', producer='python scripts/run_p3.py', inputs=_in,
    method='同 p3.landscape：每列一件申請案，欄位為申請號、專利號、標題、權利人、年份、技術節點位元、狀態、國別。', limitations=_lim)
A.write(os.path.join(OUT, 'p3_index.json'), idx)
print(rep); print('index rows', len(idx['rows']))
# 研究助理搜尋索引（標題＋摘要＋CPC）
from semisight.patents import search as S
ABS = os.environ.get('ABS_PARQUET', os.path.join(ROOT, 'data', 'raw', 'abs', 'abstracts_sel.parquet'))
print('search index', S.build(df, OUT, ABS if os.path.exists(ABS) else None, inputs=_in))
