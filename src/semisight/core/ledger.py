"""Evidence Ledger 證據帳本（全平台共用）。

計劃書 4.5 的四條硬規則在這裡由程式強制，違反就丟例外、測試失敗：
  1. 沒有 Evidence 的 Finding 不能寫入，也不能顯示（render_card 會拒絕）。
  2. 涉及法律適用（kind='risk' 或 legal=True）的結論，狀態一律從「待人工確認」開始，AI 不能直接確認。
  3. 每個 Finding 都要有 as_of_date；法規類要綁定當時的法規快照 reg_id。
  4. 不確定性欄位不能是空的；證據不足時要寫「證據不足」，不能猜。
另外：引文必須逐字出現在來源文件（chunk）裡；審核狀態每次變更都留紀錄（review_log）。
"""
from __future__ import annotations
import hashlib, json, re, sqlite3, time, unicodedata, uuid
from dataclasses import dataclass

SCHEMA = """
CREATE TABLE IF NOT EXISTS document (doc_id TEXT PRIMARY KEY, source TEXT, doc_type TEXT, title TEXT, pub_date TEXT, license TEXT, url TEXT, sha256 TEXT, fetched_at TEXT);
CREATE TABLE IF NOT EXISTS chunk (chunk_id TEXT PRIMARY KEY, doc_id TEXT REFERENCES document(doc_id), page INTEGER, section TEXT, text TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS evidence (evidence_id TEXT PRIMARY KEY, chunk_id TEXT REFERENCES chunk(chunk_id), quote TEXT NOT NULL, span_start INTEGER, span_end INTEGER, captured_at TEXT, checksum TEXT);
CREATE TABLE IF NOT EXISTS regulation_snapshot (reg_id TEXT PRIMARY KEY, eccn TEXT, paragraph TEXT, text_ref TEXT, source_url TEXT, effective_date TEXT, superseded_date TEXT);
CREATE TABLE IF NOT EXISTS finding (finding_id TEXT PRIMARY KEY, module TEXT, kind TEXT, statement TEXT NOT NULL, method TEXT NOT NULL, as_of_date TEXT NOT NULL,
  confidence REAL, uncertainty_note TEXT NOT NULL, legal INTEGER DEFAULT 0, reg_id TEXT REFERENCES regulation_snapshot(reg_id), review_status TEXT NOT NULL, reviewer TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS finding_evidence (finding_id TEXT REFERENCES finding(finding_id), evidence_id TEXT REFERENCES evidence(evidence_id), PRIMARY KEY (finding_id, evidence_id));
CREATE TABLE IF NOT EXISTS review_log (finding_id TEXT, at TEXT, old_status TEXT, new_status TEXT, reviewer TEXT, note TEXT);
"""
STATUSES = ('pending', 'confirmed', 'rejected')
INSUFFICIENT = '證據不足'

class LedgerError(ValueError):
    """違反帳本硬規則"""

def _norm(t: str) -> str:
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', t or ''))

def _now() -> str:
    return time.strftime('%Y-%m-%dT%H:%M:%S')

def _id(prefix: str) -> str:
    return f'{prefix}_{uuid.uuid4().hex[:12]}'

class Ledger:
    def __init__(self, path: str = ':memory:'):
        self.db = sqlite3.connect(path)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)

    # ── 來源 ──
    def add_document(self, source, doc_type, title, pub_date='', license='', url='', raw: bytes | None = None, doc_id=None) -> str:
        doc_id = doc_id or _id('doc')
        sha = hashlib.sha256(raw).hexdigest() if raw is not None else ''
        self.db.execute('INSERT OR REPLACE INTO document VALUES (?,?,?,?,?,?,?,?,?)', (doc_id, source, doc_type, title, pub_date, license, url, sha, _now()))
        return doc_id

    def add_chunk(self, doc_id, text, page=None, section='', chunk_id=None) -> str:
        if not self.db.execute('SELECT 1 FROM document WHERE doc_id=?', (doc_id,)).fetchone():
            raise LedgerError(f'文件 {doc_id} 不存在')
        chunk_id = chunk_id or _id('chk')
        self.db.execute('INSERT OR REPLACE INTO chunk VALUES (?,?,?,?,?)', (chunk_id, doc_id, page, section, text))
        return chunk_id

    def add_regulation(self, eccn, paragraph, text_ref, source_url, effective_date, superseded_date=None, reg_id=None) -> str:
        reg_id = reg_id or _id('reg')
        self.db.execute('INSERT OR REPLACE INTO regulation_snapshot VALUES (?,?,?,?,?,?,?)', (reg_id, eccn, paragraph, text_ref, source_url, effective_date, superseded_date))
        return reg_id

    # ── 證據：引文必須逐字在原文裡 ──
    def add_evidence(self, chunk_id, quote) -> str:
        row = self.db.execute('SELECT text FROM chunk WHERE chunk_id=?', (chunk_id,)).fetchone()
        if not row: raise LedgerError(f'段落 {chunk_id} 不存在')
        text = row['text']; q = (quote or '').strip()
        if len(_norm(q)) < 6: raise LedgerError('引文太短（至少 6 個字）')
        start = text.find(q)
        if start < 0:
            if _norm(q) not in _norm(text): raise LedgerError(f'引文不在原文中：「{q[:40]}」')
            start = -1          # 只差空白：仍算逐字，位置以正規化後無法對應原始位移
        ev = _id('ev')
        self.db.execute('INSERT INTO evidence VALUES (?,?,?,?,?,?,?)', (ev, chunk_id, q, start, start + len(q) if start >= 0 else -1, _now(), hashlib.sha256(q.encode()).hexdigest()[:16]))
        return ev

    # ── 結論 ──
    def add_finding(self, module, kind, statement, method, as_of_date, confidence, uncertainty_note, evidence_ids, legal=False, reg_id=None, finding_id=None) -> str:
        if not evidence_ids: raise LedgerError('硬規則 1：沒有證據的結論不能寫入')
        for e in evidence_ids:
            if not self.db.execute('SELECT 1 FROM evidence WHERE evidence_id=?', (e,)).fetchone(): raise LedgerError(f'證據 {e} 不存在')
        if not as_of_date or not re.match(r'^\d{4}-\d{2}-\d{2}$', as_of_date): raise LedgerError('硬規則 3：每個結論都要有 as_of_date（YYYY-MM-DD）')
        legal = bool(legal or kind == 'risk')
        if legal and not reg_id: raise LedgerError('硬規則 3：法規類結論要綁定法規快照 reg_id')
        if reg_id:
            r = self.db.execute('SELECT effective_date, superseded_date FROM regulation_snapshot WHERE reg_id=?', (reg_id,)).fetchone()
            if not r: raise LedgerError(f'法規快照 {reg_id} 不存在')
            if r['effective_date'] > as_of_date or (r['superseded_date'] and r['superseded_date'] <= as_of_date):
                raise LedgerError(f'法規快照 {reg_id} 在 {as_of_date} 不是有效版本')
        if not (uncertainty_note or '').strip(): raise LedgerError('硬規則 4：不確定性欄位不能是空的；證據不足要寫「證據不足」')
        if not (statement or '').strip() or not (method or '').strip(): raise LedgerError('結論與方法都要寫')
        if confidence is not None and not 0 <= confidence <= 1: raise LedgerError('信心值要在 0 到 1 之間')
        fid = finding_id or _id('fd')
        self.db.execute('INSERT INTO finding VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', (fid, module, kind, statement, method, as_of_date, confidence, uncertainty_note, int(legal), reg_id, 'pending', None, _now()))
        self.db.executemany('INSERT INTO finding_evidence VALUES (?,?)', [(fid, e) for e in evidence_ids])
        self.db.execute('INSERT INTO review_log VALUES (?,?,?,?,?,?)', (fid, _now(), None, 'pending', 'system', '建立'))
        return fid

    def review(self, finding_id, status, reviewer, note=''):
        if status not in STATUSES: raise LedgerError(f'審核狀態只能是 {STATUSES}')
        r = self.db.execute('SELECT review_status, legal FROM finding WHERE finding_id=?', (finding_id,)).fetchone()
        if not r: raise LedgerError(f'結論 {finding_id} 不存在')
        if r['legal'] and status == 'confirmed' and (not reviewer or reviewer.lower() in ('ai', 'system', 'model')):
            raise LedgerError('硬規則 2：涉及法律適用的結論只能由人工確認')
        self.db.execute('UPDATE finding SET review_status=?, reviewer=? WHERE finding_id=?', (status, reviewer, finding_id))
        self.db.execute('INSERT INTO review_log VALUES (?,?,?,?,?,?)', (finding_id, _now(), r['review_status'], status, reviewer, note))

    def render_card(self, finding_id) -> dict:
        f = self.db.execute('SELECT * FROM finding WHERE finding_id=?', (finding_id,)).fetchone()
        if not f: raise LedgerError(f'結論 {finding_id} 不存在')
        ev = self.db.execute('''SELECT e.evidence_id, e.quote, e.span_start, c.chunk_id, c.page, c.section, d.doc_id, d.title, d.source, d.url, d.pub_date, d.license
                                FROM finding_evidence fe JOIN evidence e USING(evidence_id) JOIN chunk c USING(chunk_id) JOIN document d USING(doc_id)
                                WHERE fe.finding_id=?''', (finding_id,)).fetchall()
        if not ev: raise LedgerError('硬規則 1：沒有證據的結論不能顯示')
        if not f['as_of_date']: raise LedgerError('硬規則 3：沒有 as_of_date 不能顯示')
        log = self.db.execute('SELECT at, old_status, new_status, reviewer, note FROM review_log WHERE finding_id=? ORDER BY rowid', (finding_id,)).fetchall()
        card = dict(f); card['legal'] = bool(card['legal'])
        card['evidence'] = [dict(x) for x in ev]; card['review_log'] = [dict(x) for x in log]
        if card['reg_id']: card['regulation'] = dict(self.db.execute('SELECT * FROM regulation_snapshot WHERE reg_id=?', (card['reg_id'],)).fetchone())
        return card

    def export(self) -> dict:
        """匯出給前端：只匯出能顯示的結論（每一則都會通過 render_card 的檢查）"""
        ids = [r[0] for r in self.db.execute('SELECT finding_id FROM finding ORDER BY created_at')]
        return {'findings': [self.render_card(i) for i in ids]}
