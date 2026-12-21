"""P3 資料驗證（每次更新都跑；不通過就讓 Actions 失敗並寄信，不發布錯誤資料）
1. 完整性：275 個分片全部抽取成功、沒有失敗。
2. 數量合理：每年筆數 > 0、先進封裝核心件數與前一版差距不超過 ±30%。
0. 格式：輸出必須是瀏覽器能讀的標準 JSON（不可有 NaN）。
3. 抽樣比對：隨機 20 件已核准專利，到公開專利頁比對「標題、申請號」。"""
import json, os, random, re, sys, time, urllib.request, html
import duckdb
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); RAW = os.path.join(ROOT, 'data', 'interim', 'patents'); OUT = os.path.join(ROOT, 'web', 'public', 'data')
ok = True; rep = []
def check(cond, msg):
    global ok; ok &= bool(cond); rep.append(('通過' if cond else '失敗') + '｜' + msg); print(rep[-1], flush=True)
meta = json.load(open(os.path.join(RAW, '_meta.json')))
files = [f for f in os.listdir(RAW) if f.endswith('.parquet')]
check(not meta['failed'] and len(files) == meta['shards'], f"分片 {len(files)}/{meta['shards']}，失敗 {len(meta['failed'])}")
def strict(f):
    def bad(c): raise ValueError(c)
    return json.load(open(os.path.join(OUT, f)), parse_constant=bad)
for f in ('p3.json', 'p3_index.json'):
    try: strict(f); check(True, f'{f} 是瀏覽器可讀的標準 JSON')
    except ValueError as e: check(False, f'{f} 含瀏覽器無法讀取的值 {e}')
p3 = json.load(open(os.path.join(OUT, 'p3.json'))); s = p3['summary']
check(all(v > 0 for v, y in zip(s['by_year'], s['years']) if y in s['full_years']), f"完整年份每年都有資料：{dict(zip(s['years'], s['by_year']))}")
prev = os.path.join(OUT, 'p3_verify.json')
if os.path.exists(prev):
    old = json.load(open(prev)).get('n_adv')
    if old: check(abs(s['n_adv'] - old) / old <= .3, f"核心件數 {s['n_adv']} 與上一版 {old} 差距在 ±30% 內")
df = duckdb.connect().execute(f"select app, patent_no, title from read_parquet('{RAW}/*.parquet') where patent_no is not null").df()
random.seed(int(time.strftime('%Y%m%d'))); sample = df.sample(min(20, len(df)), random_state=random.randint(0, 9999))
norm = lambda x: re.sub(r'[^a-z0-9]', '', (x or '').lower())
hit = tried = 0; rows = []
for r in sample.itertuples():
    page = None
    for kind in ('B2', 'B1'):
        try:
            page = urllib.request.urlopen(urllib.request.Request(f'https://patents.google.com/patent/US{r.patent_no}{kind}/en', headers={'User-Agent': 'Mozilla/5.0 (semisight-verify)'}), timeout=30).read().decode('utf-8', 'ignore'); break
        except Exception: page = None
    if not page: rows.append([r.patent_no, '無法取得']); continue
    tried += 1
    t = re.search(r'<title>US\d+B\d - ([^<]+?)\s*(?:- Google Patents)?</title>', page, re.S); title = html.unescape(t.group(1)).strip() if t else ''
    appno = re.search(r'content="US:(\d\d)/(\d{3}),(\d{3})"', page); app = ''.join(appno.groups()) if appno else ''
    good = norm(title) == norm(r.title) and app == r.app
    hit += good; rows.append([r.patent_no, '一致' if good else f'不一致（公開頁：{title[:60]}／{app}）']); time.sleep(1.5)
check(tried >= 10 and hit / max(tried, 1) >= .9, f"抽樣比對 {hit}/{tried} 件標題與申請號一致（另 {len(sample) - tried} 件公開頁暫時抓不到）")
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src'))
from semisight import artifacts as A
A.write(prev, {'checked_at': time.strftime('%Y-%m-%dT%H:%M'), 'ok': ok, 'n_adv': s['n_adv'], 'report': rep, 'sample': rows,
    'provenance': A.provenance('p3.verify.v1', 'P3 發布前自動驗證報告', producer='python scripts/verify_p3.py',
        inputs=[{'name': 'Google Patents 公開頁（抽樣比對標題與申請號）', 'source_url': 'https://patents.google.com/', 'retrieved': time.strftime('%Y-%m-%d'), 'license': '僅比對，不轉載內容'}],
        method='檢查分片完整、JSON 可被瀏覽器讀取、各完整年份都有資料、件數與上次差距在 ±30% 內，並隨機抽 20 件與 Google Patents 公開頁比對標題與申請號。',
        limitations=['抽樣 20 件只能發現系統性錯誤，抓不到個別錯誤。', '公開頁暫時打不開的件數不算失敗也不算通過。'])})
sys.exit(0 if ok else 1)
