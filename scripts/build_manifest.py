"""彙整每個 Artifact 的 provenance → web/public/data/manifest.json 與 docs/DATA_SOURCES.md（任務卡 P0-A8）。

「方法」「資料與授權」「限制」三頁只讀 manifest.json，所以頁面內容一定和各資料檔的出處一致，不另外手寫。
"""
from __future__ import annotations
import glob, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'src'))
from semisight import artifacts as A  # noqa: E402

DATA = os.path.join(ROOT, 'web', 'public', 'data')
OUT = os.path.join(DATA, 'manifest.json')
REPO = 'https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/'


def main() -> None:
    items, inputs = [], []
    for p in sorted(glob.glob(os.path.join(DATA, '*.json'))):
        f = os.path.basename(p)
        if f == 'manifest.json':
            continue
        pv = json.load(open(p, encoding='utf-8'))['provenance']
        items.append({'file': f, 'bytes': os.path.getsize(p), 'sha256': A.sha256_file(p), 'provenance': pv})
        inputs.append({'name': f, 'source_url': REPO + f, 'retrieved': pv['generated_at'][:10],
                       'license': '本站產出（原始資料授權見該檔 provenance.inputs）', 'sha256': A.sha256_file(p)})
    out = {'provenance': A.provenance('site.manifest.v1', '本站所有資料檔的出處總表', producer='python scripts/build_manifest.py',
                                      inputs=inputs, method='逐一讀取 web/public/data 每個資料檔的 provenance 欄位並計算 SHA-256，原樣彙整，不做任何改寫。',
                                      limitations=['只彙整出處，不重新驗證各檔的計算是否正確；正確性由各檔的產生程式與自動測試負責。']),
           'artifacts': items}
    A.write(OUT, out)

    L = ['# 資料來源與授權（DATA_SOURCES）', '', '> 由 `scripts/build_manifest.py` 自動產生，與網站「資料與授權」頁同一份來源；請勿手改。', '']
    for it in items:
        pv = it['provenance']
        L += [f"## {pv['title']}", '', f"- 檔案：`{it['file']}`（`{pv['artifact_id']}`）",
              f"- 產生：{pv['generated_at']}｜程式版本 `{pv['code_version']}`｜`{pv['producer']}`", '- 輸入資料：']
        seen = set()
        for i in pv['inputs']:
            k = i['name']
            if k in seen:
                continue
            seen.add(k)
            L.append(f"  - [{i['name']}]({i['source_url']})｜授權：{i['license']}｜取得 {i['retrieved']}")
        L += ['- 限制：'] + [f'  - {x}' for x in pv['limitations']] + ['']
    os.makedirs(os.path.join(ROOT, 'docs'), exist_ok=True)
    open(os.path.join(ROOT, 'docs', 'DATA_SOURCES.md'), 'w', encoding='utf-8').write('\n'.join(L))
    print(f'manifest：{len(items)} 個資料檔')


if __name__ == '__main__':
    main()
