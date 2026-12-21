"""真實性 CI 自我測試：故意寫死一個數字、或產出缺出處的資料，檢查必須失敗。"""
import os, subprocess, sys, pytest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'src'))
from semisight import artifacts as A  # noqa: E402


def _scan(src):
    return subprocess.run([sys.executable, os.path.join(ROOT, 'scripts', 'check_authenticity.py'), '--src', str(src), '--skip-artifacts'],
                          capture_output=True, text=True)


def test_hardcoded_number_fails(tmp_path):
    (tmp_path / 'pages').mkdir()
    (tmp_path / 'pages' / 'Fake.tsx').write_text('export const X = () => <div>準確率 93.7%，共 4,821 筆</div>\n', encoding='utf-8')
    r = _scan(tmp_path)
    assert r.returncode == 1 and '93.7%' in r.stdout


def test_clean_source_passes(tmp_path):
    (tmp_path / 'pages').mkdir()
    (tmp_path / 'pages' / 'Ok.tsx').write_text('export const X = ({v}:{v:number}) => <div>準確率 {v}</div>\n', encoding='utf-8')
    assert _scan(tmp_path).returncode == 0


def test_artifact_without_provenance_rejected():
    with pytest.raises(Exception):
        A.validate({'results': {'acc': 0.9}})


def test_realtime_claim_rejected():
    p = {'artifact_id': 'p1.results.v2', 'title': 't', 'generated_at': '2026-12-21T00:00:00Z', 'code_version': 'git:abcdef1',
         'producer': 'x', 'inputs': [{'name': 'a', 'source_url': 'https://x', 'retrieved': '2026-12-21', 'license': 'CC BY 4.0'}],
         'method': '測試方法說明至少十個字', 'limitations': ['x'], 'realtime': True}
    with pytest.raises(Exception):
        A.validate({'provenance': p})
