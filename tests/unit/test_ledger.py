import pytest
from semisight.core.ledger import Ledger, LedgerError

@pytest.fixture
def L():
    l = Ledger(); d = l.add_document('test', 'doc', '測試文件', raw=b'x'); c = l.add_chunk(d, '晶圓良率在第三批次下降到百分之八十二，原因是蝕刻機台漂移。', page=3)
    l._c = c; return l

def test_no_evidence_finding_fails(L):
    with pytest.raises(LedgerError): L.add_finding('P1', 'model', '良率下降', '人工', '2026-12-21', .5, '樣本少', [])

def test_quote_must_be_in_source(L):
    with pytest.raises(LedgerError): L.add_evidence(L._c, '良率上升到百分之九十九')
    assert L.add_evidence(L._c, '原因是蝕刻機台漂移')

def test_quote_whitespace_tolerated(L):
    assert L.add_evidence(L._c, '原因是 蝕刻機台 漂移')

def test_legal_finding_needs_snapshot(L):
    e = L.add_evidence(L._c, '原因是蝕刻機台漂移')
    with pytest.raises(LedgerError): L.add_finding('P4', 'risk', '可能受管制', '規則對映', '2026-12-21', .3, '待確認', [e])
    r = L.add_regulation('3A090', 'c', 'EAR 3A090.c', 'https://www.ecfr.gov', '2025-01-15')
    f = L.add_finding('P4', 'risk', '可能受管制', '規則對映', '2026-12-21', .3, '待確認', [e], reg_id=r)
    assert L.render_card(f)['review_status'] == 'pending'

def test_snapshot_must_be_valid_on_date(L):
    e = L.add_evidence(L._c, '原因是蝕刻機台漂移')
    r = L.add_regulation('3A090', 'c', 'x', 'u', '2025-01-15', superseded_date='2025-06-01')
    with pytest.raises(LedgerError): L.add_finding('P4', 'risk', 's', 'm', '2026-12-21', .3, 'u', [e], reg_id=r)

def test_ai_cannot_confirm_legal(L):
    e = L.add_evidence(L._c, '原因是蝕刻機台漂移'); r = L.add_regulation('3A090', 'c', 'x', 'u', '2025-01-15')
    f = L.add_finding('P4', 'risk', 's', 'm', '2026-12-21', .3, 'u', [e], reg_id=r)
    with pytest.raises(LedgerError): L.review(f, 'confirmed', 'ai')
    L.review(f, 'confirmed', 'reviewer_a', '已核對條文')
    assert [x['new_status'] for x in L.render_card(f)['review_log']] == ['pending', 'confirmed']

def test_uncertainty_and_date_required(L):
    e = L.add_evidence(L._c, '原因是蝕刻機台漂移')
    with pytest.raises(LedgerError): L.add_finding('P1', 'model', 's', 'm', '2026-12-21', .5, '', [e])
    with pytest.raises(LedgerError): L.add_finding('P1', 'model', 's', 'm', '', .5, 'u', [e])
