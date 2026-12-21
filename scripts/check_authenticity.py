"""真實性檢查（計劃書 V2 §2.4、任務卡 P0-A7）。任一項失敗就 exit 1，CI 不准發布。

1. 契約：web/public/data 底下每個 Artifact 都通過 schemas/artifact.schema.json（abs/ 分桶例外，理由見 EXEMPT）。
2. 寫死數字：掃描前端原始碼，JSX 文字與字串裡出現「像資料的數字」就失敗，除非列在 docs/audit/literal_allowlist.json 並寫理由。
用法：python scripts/check_authenticity.py [--src 目錄]   （--src 讓測試能掃假的原始碼）
"""
from __future__ import annotations
import argparse, glob, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'src'))
from semisight.artifacts import validate, ArtifactError

DATA = os.path.join(ROOT, 'web', 'public', 'data')
EXEMPT = {'abs': '摘要分桶（64 個檔）是 search_vocab.json 的附屬資料，出處記在 search_vocab 的 provenance'}
ALLOW = os.path.join(ROOT, 'docs', 'audit', 'literal_allowlist.json')

# 「像資料的數字」：小數（0.098、94.8）、千分位（1,567）、百分比（6.6%）、三位以上整數（590、2026 除外的年份另判）
NUM = re.compile(r'(?<![\w#.-])(\d{1,3}(?:,\d{3})+|\d+\.\d+%?|\d{3,}%?|\d+%)(?![\w-])')
SKIP_LINE = re.compile(r'^\s*(//|\*|/\*|import )')
STRIP = [re.compile(p) for p in (
    r'className=("[^"]*"|\{`[^`]*`\})', r'#[0-9A-Fa-f]{3,8}\b', r'\b(?:min-|max-)?[whp][xytblr]?-\[[^\]]*\]', r'\[[^\]]*px[^\]]*\]',
    r'\b(?:cx|cy|r|rx|ry|x|y|x1|x2|y1|y2|width|height|viewBox|d|points|transform|stroke-?\w*|fill|offset|strokeWidth|size|height|barMaxWidth|top|left|right|bottom)=\{?["\'`]?[^"\'`}\s]*',
    r'\bstyle=\{\{[^}]*\}\}', r'\$\{[^}]*\}', r'\b(?:grid|left|right|top|bottom|height|width|max|min|barMaxWidth|symbolSize|fontSize|borderRadius|r|n|ms|delay|duration|timeout|slice|substring|toFixed|padStart|repeat)\s*[:(=]\s*-?[\d.\[\], ]+',
    r'\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|deg|ms|s)\b', r'\b(?:19|20)\d{2}(?:-\d{2}){0,2}\b', r'\b864e5\b', r'https?://\S+', r'rgba?\([^)]*\)')]
SKIP_FILES = {'ui/art.tsx': '純裝飾插圖（地球、晶圓等 SVG 座標），不承載任何資料'}


def check_artifacts() -> list[str]:
    bad = []
    for p in sorted(glob.glob(os.path.join(DATA, '*.json'))):
        try:
            validate(json.load(open(p, encoding='utf-8')), os.path.basename(p))
        except (ArtifactError, json.JSONDecodeError) as e:
            bad.append(f'契約｜{e}')
    for d in sorted(x for x in os.listdir(DATA) if os.path.isdir(os.path.join(DATA, x))):
        if d not in EXEMPT: bad.append(f'契約｜資料夾 {d}/ 不在例外清單，也沒有 provenance')
    return bad


def scan_literals(src: str, allow: list[dict]) -> list[str]:
    bad = []
    for p in sorted(glob.glob(os.path.join(src, '**', '*.tsx'), recursive=True) + glob.glob(os.path.join(src, '**', '*.ts'), recursive=True)):
        rel = os.path.relpath(p, src)
        if rel in SKIP_FILES or rel.endswith('.test.ts'): continue   # 測試檔不會打包上線
        for i, line in enumerate(open(p, encoding='utf-8'), 1):
            if SKIP_LINE.match(line): continue
            s = line
            for rx in STRIP: s = rx.sub(' ', s)
            # 只看「會出現在畫面上」的地方：JSX 文字、字串常值
            shown = ' '.join(re.findall(r'>([^<>{}]*)<', s) + re.findall(r"'([^'\n]*)'", s) + re.findall(r'"([^"\n]*)"', s) + re.findall(r'`([^`\n]*)`', s))
            for m in NUM.finditer(shown):
                v = m.group(1)
                if any(a['file'] == rel and a['literal'] == v for a in allow): continue
                bad.append(f'寫死數字｜{rel}:{i} 「{v}」→ 應改由 Artifact 帶入，或列入白名單並寫理由')
    return bad


def main() -> int:
    ap = argparse.ArgumentParser(); ap.add_argument('--src', default=os.path.join(ROOT, 'web', 'src')); ap.add_argument('--skip-artifacts', action='store_true')
    a = ap.parse_args()
    allow = json.load(open(ALLOW, encoding='utf-8'))['allow'] if os.path.exists(ALLOW) else []
    for x in allow:
        if not x.get('reason'): print(f'白名單缺理由：{x}'); return 1
    bad = ([] if a.skip_artifacts else check_artifacts()) + scan_literals(a.src, allow)
    for b in bad: print('✗', b)
    print(f"真實性檢查：{'通過' if not bad else f'失敗 {len(bad)} 項'}")
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
