"""一次性補標：替「契約建立前」已發布的 Artifact 補上 provenance。

程式版本取「最後一次改動該檔的 commit」（git log），runner 標成 backfill，誠實表示這是事後補標；
下一次雲端重跑時，產生器會直接寫入完整 provenance 並取代這裡的補標。
"""
import json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'src'))
from semisight import artifacts as A
D = os.path.join(ROOT, 'web', 'public', 'data')


def last_commit(rel):
    return subprocess.run(['git', 'log', '-1', '--format=%H', '--', rel], cwd=ROOT, capture_output=True, text=True).stdout.strip()[:12]


def stamp(name, make):
    path = os.path.join(D, name)
    obj = json.load(open(path, encoding='utf-8'))
    if 'provenance' in obj:
        print('已有 provenance，略過', name); return
    obj = make(obj)
    sha = last_commit(f'web/public/data/{name}')
    p = obj['provenance']; p['code_version'] = 'git:' + sha; p['runner'] = 'backfill（契約建立前發布，事後補標）'
    A.write(path, obj); print('補標', name, p['code_version'])


p3 = json.load(open(os.path.join(D, 'p3.json'), encoding='utf-8'))
meta = p3['source']; RET = (meta.get('extracted_at') or '')[:10]
IN = [{'name': f"USPTO Patent File Wrapper {s['year']}（{s['file']}）", 'source_url': f"https://{meta['mirror']}", 'retrieved': RET,
       'license': '美國政府著作，公有領域', 'version': f"宣告 {s['declared_count']:,} 筆", 'note': '原始資料：USPTO Open Data Portal 年度大量檔；本站經 Hugging Face 鏡像讀取'} for s in meta['sources']]
LIM = ['只含 2021 年以後的美國申請案；其他國家的布局不在這份資料內。', '近 18 個月的申請可能尚未公開，近年件數偏低是公開延遲，不是申請變少。',
       '件數只代表申請量，不代表專利品質或價值。', '技術節點用 CPC 分類號判斷，沒有逐件人工驗證；權利人名稱正規化可能漏併子公司。']
P = lambda aid, title, method, lim=LIM, inputs=IN: A.provenance(aid, title, producer='python scripts/run_p3.py', inputs=inputs, method=method, limitations=lim, code_version='git:0000000')


def add(aid, title, method, **kw):
    def f(o): o['provenance'] = P(aid, title, method, **kw); return o
    return f


stamp('p3.json', add('p3.landscape.v2', 'P3 先進封裝專利版圖（美國申請 2021–）',
      f"從 USPTO 年度大量檔逐列抽出 CPC 符合 {meta.get('cpc_regex')} 的申請案，依 CPC 歸入技術節點；權利人取第一申請人並正規化名稱後計數；策略轉向比較前後兩段完整公開年份。"))
stamp('p3_index.json', add('p3.index.v2', 'P3 專利清單索引（篩選表用）', '同 p3.landscape：每列一件申請案，欄位為申請號、專利號、標題、權利人、年份、技術節點位元、狀態、國別。'))
ABS_IN = IN + [{'name': 'USPTO 專利摘要 g_patent_abstract.parquet', 'source_url': 'https://huggingface.co/datasets/kaustav16/patent_abstract_uspto', 'retrieved': RET, 'license': 'MIT（資料集）；摘要原文為美國政府公開資料'}]
stamp('search_vocab.json', add('p3.search_vocab.v1', '專利研究助理的搜尋索引（倒排索引）', '標題＋摘要轉小寫、去停用詞、簡單詞幹後建倒排索引；CPC 另建精確與前綴兩種詞。abs/00–63.json 是同一批摘要分桶存放。',
      lim=['只有已核准專利有摘要可搜（申請中的只能搜標題）。', '關鍵字比對加簡單詞幹，不是語意搜尋；同義詞靠 AI 擴充，可能漏找。'], inputs=ABS_IN))
stamp('cpc_counts.json', lambda o: {'counts': o, 'provenance': P('p3.cpc_counts.v1', '各 CPC 分類號在本庫的件數', '逐件計數每個 CPC 分類號（精確碼與主組前綴）。', lim=['只計 2021 年後美國申請案。'])})
stamp('p3_verify.json', lambda o: {**o, 'provenance': A.provenance('p3.verify.v1', 'P3 發布前自動驗證報告', producer='python scripts/verify_p3.py', code_version='git:0000000',
      inputs=[{'name': 'Google Patents 公開頁（抽樣比對標題與申請號）', 'source_url': 'https://patents.google.com/', 'retrieved': o['checked_at'][:10], 'license': '僅比對，不轉載內容'}],
      method='檢查分片完整、JSON 可被瀏覽器讀取、各完整年份都有資料、件數與上次差距在 ±30% 內，並隨機抽 20 件與 Google Patents 公開頁比對標題與申請號。',
      limitations=['抽樣 20 件只能發現系統性錯誤，抓不到個別錯誤。', '公開頁暫時打不開的件數不算失敗也不算通過。'])})
fr = json.load(open(os.path.join(D, 'p4_fr.json'), encoding='utf-8'))
stamp('p4_fr.json', lambda o: {**o, 'provenance': A.provenance('p4.federal_register.v1', 'P4 美國 BIS 出口管制文件動態（Federal Register）', producer='python scripts/fetch_fr.py', code_version='git:0000000',
      inputs=[{'name': 'Federal Register API：機關 industry-and-security-bureau', 'source_url': 'https://www.federalregister.gov/developers/documentation/api/v1', 'retrieved': o['generated'][:10], 'license': '美國政府著作，公有領域', 'version': f"{o['since']} 起"}],
      method='以官方 API 取回 BIS 自 ' + o['since'] + ' 起發布的全部文件，依月份與類型（Rule／Proposed Rule／Notice）計數；另用全文檢索 semiconductor 標出提到半導體的文件。',
      limitations=['只統計「發布了幾份文件」，不代表管制變嚴或變鬆。', '提到 semiconductor 只是關鍵字命中，不等於針對半導體的管制。', '本頁不是法律意見；條文以 eCFR 現行版本為準。'])})
stamp('world.json', lambda o: {**o, 'provenance': A.provenance('static.world_map.v1', '世界地圖邊界（技術版圖底圖）', producer='手動下載（見 DATA_SOURCES.md）', code_version='git:0000000',
      inputs=[{'name': 'Natural Earth 1:110m Admin 0 Countries', 'source_url': 'https://www.naturalearthdata.com/downloads/110m-cultural-vectors/', 'retrieved': '2026-12-21', 'license': '公有領域（Natural Earth）'}],
      method='Natural Earth 國界 GeoJSON，簡化座標精度後當地圖底圖；只用來畫位置，不承載任何統計數字。',
      limitations=['國界為 Natural Earth 的事實控制線呈現，不代表任何政治立場。'])})
