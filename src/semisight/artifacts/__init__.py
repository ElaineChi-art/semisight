"""Artifact 契約（計劃書 V2 §2.4）：管線產出帶 provenance 的檔案，網站只讀不寫死。

用法（在產生 JSON 的腳本最後）：
    from semisight.artifacts import provenance, write
    out['provenance'] = provenance('p1.results.v1', 'P1 製造資料分析結果', producer='python scripts/run_p1.py',
                                   inputs=[...], method='...', limitations=[...], params={...})
    write(path, out)          # 寫入前先驗證；不合格直接丟例外，不會產生檔案
"""
from __future__ import annotations
import datetime, hashlib, json, os, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
SCHEMA_PATH = os.path.join(ROOT, 'schemas', 'artifact.schema.json')


class ArtifactError(ValueError):
    """Artifact 缺 provenance 或欄位不合格"""


def git_sha() -> str:
    """程式版本：雲端用 GITHUB_SHA；本機用 git HEAD。工作區有未提交的變更就拒絕（避免版本對不上）。"""
    sha = os.environ.get('GITHUB_SHA')
    if sha:
        return 'git:' + sha[:12]
    r = subprocess.run(['git', 'rev-parse', 'HEAD'], cwd=ROOT, capture_output=True, text=True)
    if r.returncode != 0:
        raise ArtifactError('找不到 git 版本，無法標示程式版本')
    dirty = subprocess.run(['git', 'status', '--porcelain', '--', 'src', 'scripts'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    if dirty and not os.environ.get('SEMISIGHT_ALLOW_DIRTY'):
        raise ArtifactError('src/ 或 scripts/ 有未提交的變更；先 commit 再產生 Artifact，畫面上的程式版本才對得上')
    return 'git:' + r.stdout.strip()[:12]


def runner() -> str:
    rid = os.environ.get('GITHUB_RUN_ID')
    return f'github-actions run {rid}' if rid else 'local'


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def provenance(artifact_id: str, title: str, *, producer: str, inputs: list[dict], method: str,
               limitations: list[str], params: dict | None = None, code_version: str | None = None) -> dict:
    p = {'artifact_id': artifact_id, 'title': title,
         'generated_at': datetime.datetime.now().isoformat(timespec='seconds'),
         'code_version': code_version or git_sha(), 'producer': producer, 'runner': runner(),
         'inputs': inputs, 'method': method, 'limitations': limitations, 'realtime': False}
    if params:
        p['params'] = params
    return p


def validate(obj: dict, name: str = '') -> None:
    """不合格就丟 ArtifactError。前端元件用同一份 schema 的必填欄位做同樣的檢查。"""
    import jsonschema
    schema = json.load(open(SCHEMA_PATH, encoding='utf-8'))
    try:
        jsonschema.validate(obj, schema)
    except jsonschema.ValidationError as e:
        where = '/'.join(str(x) for x in e.absolute_path) or '(根)'
        raise ArtifactError(f'{name or "artifact"}：{where} {e.message}') from None


def write(path: str, obj: dict) -> None:
    validate(obj, os.path.basename(path))
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, allow_nan=False)
    os.replace(tmp, path)
