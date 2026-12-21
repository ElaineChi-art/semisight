"""P4 法規動態：美國聯邦公報（Federal Register）官方 API，免金鑰、公有領域。
抓美國商務部工業安全局（BIS，出口管制主管機關）近 24 個月的文件，另外標出提到 semiconductor 的。"""
import json, os, datetime, urllib.request, urllib.parse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.path.join(ROOT, 'web', 'public', 'data')
API = 'https://www.federalregister.gov/api/v1/documents.json'
since = (datetime.date.today().replace(day=1) - datetime.timedelta(days=730)).replace(day=1).isoformat()
F = ['title', 'publication_date', 'type', 'html_url', 'document_number', 'effective_on', 'abstract', 'action']
def pull(term=None):
    q = [('conditions[agencies][]', 'industry-and-security-bureau'), ('conditions[publication_date][gte]', since), ('order', 'newest'), ('per_page', '1000')] + [('fields[]', f) for f in F]
    if term: q.append(('conditions[term]', term))
    url = API + '?' + urllib.parse.urlencode(q); out = []
    while url:
        j = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'semisight-research'}), timeout=60))
        out += j.get('results', []); url = j.get('next_page_url')
    return out
docs = pull(); semi = {d['document_number'] for d in pull('semiconductor')}
months = sorted({d['publication_date'][:7] for d in docs})
m0 = datetime.date.fromisoformat(since); allm = []
while m0 <= datetime.date.today(): allm.append(m0.isoformat()[:7]); m0 = (m0 + datetime.timedelta(days=32)).replace(day=1)
cnt = lambda pred: [sum(1 for d in docs if d['publication_date'][:7] == m and pred(d)) for m in allm]
for d in docs: d['semiconductor'] = d['document_number'] in semi; d['abstract'] = (d.get('abstract') or '')[:600]
out = {'generated': datetime.datetime.now().isoformat(timespec='minutes'), 'source': 'Federal Register API（federalregister.gov），公有領域', 'agency': 'Bureau of Industry and Security（BIS）',
       'since': since, 'months': allm, 'monthly_all': cnt(lambda d: True), 'monthly_rule': cnt(lambda d: d['type'] == 'Rule'), 'monthly_semi': cnt(lambda d: d['semiconductor']),
       'by_type': {t: sum(1 for d in docs if d['type'] == t) for t in sorted({d['type'] for d in docs})}, 'n': len(docs), 'n_semi': len(semi & {d['document_number'] for d in docs}),
       'docs': docs}
import sys; sys.path.insert(0, os.path.join(ROOT, 'src'))
from semisight import artifacts as A
out['provenance'] = A.provenance('p4.federal_register.v1', 'P4 美國 BIS 出口管制文件動態（Federal Register）', producer='python scripts/fetch_fr.py',
    inputs=[{'name': 'Federal Register API：機關 industry-and-security-bureau', 'source_url': 'https://www.federalregister.gov/developers/documentation/api/v1', 'retrieved': datetime.date.today().isoformat(), 'license': '美國政府著作，公有領域', 'version': f'{since} 起'}],
    method='以官方 API 取回 BIS 自 ' + since + ' 起發布的全部文件，依月份與類型（Rule／Proposed Rule／Notice）計數；另用全文檢索 semiconductor 標出提到半導體的文件。',
    limitations=['只統計「發布了幾份文件」，不代表管制變嚴或變鬆。', '提到 semiconductor 只是關鍵字命中，不等於針對半導體的管制。', '本頁不是法律意見；條文以 eCFR 現行版本為準。'])
A.write(os.path.join(OUT, 'p4_fr.json'), out)
print('BIS 文件', len(docs), '提到 semiconductor', out['n_semi'], out['by_type'])
