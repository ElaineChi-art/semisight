"""P3 資料抽取：USPTO Patent File Wrapper 年度大量資料（2021–2026 申請案）→ 先進封裝子集。
來源：USPTO Open Data Portal 年度 JSON（美國政府著作，公有領域），由 Hugging Face
trentmkelly/uspto-patent-data 轉成 Parquet 鏡像。只讀需要的欄位（HTTP range），不下載整份 4.9GB。"""
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
import duckdb

REPO = 'trentmkelly/uspto-patent-data'
BASE = f'https://huggingface.co/datasets/{REPO}/resolve/main/'
# 先進封裝的 CPC 範圍（本文分析：依 CPC 定義挑選；H01L23/24/25＝封裝構造、接合、多晶片組件；H01L21/48–60＝封裝製程；H10B80＝堆疊記憶體組件）
PKG_RE = r'^H01L(23|24|25)/|^H01L21/(48|50|52|54|56|58|60)|^H10B80/|^H01L2224/|^H01L2225/'
SQL = """
select applicationNumberText as app,
  applicationMetaData.inventionTitle as title,
  applicationMetaData.firstApplicantName as applicant,
  list_transform(applicationMetaData.applicantBag, lambda a: a.countryCode) as applicant_cc,
  list_transform(applicationMetaData.inventorBag, lambda a: a.countryCode) as inventor_cc,
  applicationMetaData.filingDate as filing_date,
  applicationMetaData.effectiveFilingDate as eff_date,
  applicationMetaData.grantDate as grant_date,
  applicationMetaData.patentNumber as patent_no,
  applicationMetaData.earliestPublicationNumber as pub_no,
  applicationMetaData.earliestPublicationDate as pub_date,
  applicationMetaData.applicationStatusDescriptionText as status,
  applicationMetaData.applicationTypeLabelName as app_type,
  list_transform(applicationMetaData.cpcClassificationBag, lambda x: replace(x, ' ', '')) as cpc,
  list_transform(foreignPriorityBag, lambda f: f.ipOfficeName) as priority_office,
  list_transform(list_transform(assignmentBag, lambda a: a.assigneeBag[1]), lambda b: struct_pack(name := b.assigneeNameText, country := b.assigneeAddress.countryName, cc := b.assigneeAddress.ictCountryCode)) as assignees,
  source_file
from read_parquet('{u}')
where len(list_filter(applicationMetaData.cpcClassificationBag, lambda x: regexp_matches(replace(x, ' ', ''), '{re}'))) > 0
"""

def shards():
    m = json.load(urllib.request.urlopen(BASE + 'manifest.json', timeout=60))
    return [f['path'] for f in m['files']], m

def one(path, out):
    dst = os.path.join(out, os.path.basename(path))
    if os.path.exists(dst): return path, 'cached'
    c = duckdb.connect(); c.execute('LOAD httpfs')
    for k in range(4):
        try:
            c.execute(f"copy ({SQL.format(u=BASE + path, re=PKG_RE)}) to '{dst}.tmp' (format parquet)"); os.replace(dst + '.tmp', dst); return path, 'ok'
        except Exception as e:
            err = str(e)[:120]; time.sleep(5 * (k + 1))
    return path, 'ERR ' + err

def main(out='data/interim/patents', workers=8):
    os.makedirs(out, exist_ok=True); duckdb.connect().execute('INSTALL httpfs')
    paths, man = shards(); t = time.time(); bad = []
    with ThreadPoolExecutor(workers) as ex:
        for i, f in enumerate(as_completed([ex.submit(one, p, out) for p in paths])):
            p, s = f.result()
            if s.startswith('ERR'): bad.append((p, s))
            if i % 25 == 0 or s.startswith('ERR'): print(f'{i+1}/{len(paths)} {p} {s} {time.time()-t:.0f}s', flush=True)
    for rnd in range(4):   # 被來源限流的分片：降速、逐一重試
        if not bad: break
        time.sleep(60 * (rnd + 1)); left = []
        for p, _ in bad:
            p, s = one(p, out); print(f'重試{rnd+1} {p} {s}', flush=True)
            if s.startswith('ERR'): left.append((p, s))
        bad = left
    json.dump({'repo': REPO, 'rows': man['rows'], 'shards': len(paths), 'sources': man['sources'], 'cpc_regex': PKG_RE, 'failed': bad,
               'extracted_at': time.strftime('%Y-%m-%dT%H:%M')}, open(os.path.join(out, '_meta.json'), 'w'), indent=1)
    print('done', len(paths) - len(bad), 'ok', len(bad), 'failed', f'{time.time()-t:.0f}s')

if __name__ == '__main__':
    a = sys.argv[1:]; main(a[0] if a else 'data/interim/patents', int(a[1]) if len(a) > 1 else 8)
