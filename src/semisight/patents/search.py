"""專利研究助理的瀏覽器端搜尋索引（不需伺服器）。
- 文件 = p3_index 的每一列（同順序）。可搜尋文字 = 標題 + 摘要（已核准專利才有摘要）+ CPC 代碼。
- 斷詞規則與前端 research.ts 的 tok() 完全一致：小寫、非英數切開、去掉常見字尾 s。
- 輸出：search_vocab.json（詞→倒排列表，差值以 36 進位壓縮）、abs/NN.json（摘要分 64 桶，按需載入）。"""
import json, os, re, collections
import duckdb

STOP = set('a an the of and or to in on for with by at from as is are be this that which wherein said first second third least one more plurality each such'.split())
def stem(w):
    if len(w) > 4 and w.endswith('ies'): return w[:-3] + 'y'
    if len(w) > 3 and w.endswith('s') and not w.endswith('ss'): return w[:-1]
    return w
def tok(s):
    return [stem(w) for w in re.split(r'[^a-z0-9]+', (s or '').lower()) if w and w not in STOP and len(w) > 1]
def cpc_toks(cpcs):
    out = set()
    for c in cpcs if hasattr(cpcs, '__len__') else []:
        c = str(c).replace(' ', '').upper(); m = re.match(r'([A-H]\d\d[A-Z])(\d+)/(\d+)', c)
        if not m: continue
        out.add('cpc:' + m.group(1) + m.group(2) + '/' + m.group(3)); out.add('cpc:' + m.group(1) + m.group(2) + '/')
    return out

def load_abstracts(abs_parquet, patent_nos):
    if not abs_parquet or not os.path.exists(abs_parquet): return {}
    con = duckdb.connect(); con.register('want', __import__('pandas').DataFrame({'pid': list(patent_nos)}))
    return dict(con.execute(f"select a.patent_id, a.patent_abstract from read_parquet('{abs_parquet}') a join want w on a.patent_id = w.pid where a.patent_abstract is not null").fetchall())

def build(df, out_dir, abs_parquet=None, inputs=None):
    nos = [n for n in df.patent_no if isinstance(n, str) and n]
    ab = load_abstracts(abs_parquet, nos)
    post = collections.defaultdict(list); cpc_n = collections.Counter(); buckets = collections.defaultdict(dict)
    for i, r in enumerate(df.itertuples()):
        a = ab.get(r.patent_no) if isinstance(r.patent_no, str) else None
        words = set(tok(r.title)) | set(tok(a))
        cs = cpc_toks(r.cpc); words |= cs
        for c in cs:
            if not c.endswith('/'): cpc_n[c[4:]] += 1
        for w in words: post[w].append(i)
        if a: buckets[i % 64][i] = a.strip()[:1200]
    vocab = {}
    for w, ids in post.items():
        if len(ids) < 2 and not w.startswith('cpc:'): continue
        prev = 0; enc = []
        for x in ids: enc.append(format(x - prev, 'x')); prev = x
        vocab[w] = ','.join(enc)
    os.makedirs(os.path.join(out_dir, 'abs'), exist_ok=True)
    from semisight import artifacts as A
    _in = list(inputs or []) + ([{'name': 'USPTO 專利摘要 g_patent_abstract.parquet', 'source_url': 'https://huggingface.co/datasets/kaustav16/patent_abstract_uspto', 'retrieved': __import__('datetime').date.today().isoformat(), 'license': 'MIT（資料集）；摘要原文為美國政府公開資料'}] if abs_parquet else [])
    _lim = ['只有已核准專利有摘要可搜（申請中的只能搜標題）。', '關鍵字比對加簡單詞幹，不是語意搜尋；同義詞靠 AI 擴充，可能漏找。']
    A.write(os.path.join(out_dir, 'search_vocab.json'), {'n': len(df), 'n_abs': len(ab), 'v': vocab, 'provenance': A.provenance('p3.search_vocab.v1', '專利研究助理的搜尋索引（倒排索引）',
        producer='python scripts/run_p3.py', inputs=_in, method='標題＋摘要轉小寫、去停用詞、簡單詞幹後建倒排索引；CPC 另建精確與前綴兩種詞。abs/00–63.json 是同一批摘要分桶存放。', limitations=_lim)})
    for b in range(64): json.dump({str(k): v for k, v in buckets[b].items()}, open(os.path.join(out_dir, 'abs', f'{b:02d}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    A.write(os.path.join(out_dir, 'cpc_counts.json'), {'counts': dict(cpc_n.most_common()), 'provenance': A.provenance('p3.cpc_counts.v1', '各 CPC 分類號在本庫的件數',
        producer='python scripts/run_p3.py', inputs=_in, method='逐件計數每個 CPC 分類號（精確碼與主組前綴）。', limitations=['只計 2021 年後美國申請案。'])})
    return {'docs': len(df), 'abstracts': len(ab), 'vocab': len(vocab)}
