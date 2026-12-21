"""P1 一鍵重跑：資料校驗 → 品質報告 → 模型 → 指標 → 寫入證據帳本 → 輸出給前端的 JSON"""
import json, os, platform, sys, subprocess, datetime
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'src'))
from semisight.mfg import pipeline as P
from semisight.core.ledger import Ledger
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data', 'raw', 'secom'); OUT = os.path.join(ROOT, 'web', 'public', 'data'); os.makedirs(OUT, exist_ok=True)
man = P.manifest(RAW); df = P.load(RAW); q = P.quality(df); r = P.run(RAW)
from semisight.artifacts import git_sha
git = git_sha()[4:]
data_hash = man.get('secom.data', '')[:16]; today = datetime.date.today().isoformat()
# ── 證據帳本：每個結論都要有出處（這裡的「來源文件」是本次執行的報告與資料檔說明） ──
L = Ledger(os.path.join(ROOT, 'data', 'processed', 'ledger_p1.sqlite') if False else ':memory:')
names = open(os.path.join(RAW, 'secom.names'), encoding='latin-1').read()
d_names = L.add_document('UCI Machine Learning Repository', 'dataset_card', 'SECOM dataset description (secom.names)', '2008-11-18', 'CC BY 4.0', 'https://archive.ics.uci.edu/dataset/179/secom', raw=names.encode())
c_names = L.add_chunk(d_names, names, section='secom.names')
m = r['models']; b = r['best']; mb = m[b]
report = (f"SemiSight P1 run {today} git {git} data_hash {data_hash}\n"
          f"samples {q['n_samples']} features {q['n_features']} fail {q['n_fail']} fail_rate {q['fail_rate']:.4f}\n"
          f"split train {r['split']['train']['n']}/{r['split']['train']['fail']} val {r['split']['val']['n']}/{r['split']['val']['fail']} test {r['split']['test']['n']}/{r['split']['test']['fail']}\n"
          + ''.join(f"model {k} test_pr_auc {v['pr_auc']:.4f} ci {v['pr_auc_ci'][0]:.4f}-{v['pr_auc_ci'][1]:.4f} val_pr_auc {v['val_pr_auc']:.4f} mcc {v['mcc']:.4f} recall_at_p20 {v['recall_at_p20']:.4f}\n" for k, v in m.items())
          + f"baseline random_pr_auc {r['baseline']['random_pr_auc']:.4f}\nbest_by_validation {b}\n"
          + f"drift psi_gt_0_25 {r['drift_summary']['psi_gt_0_25']}\n")
d_run = L.add_document('SemiSight', 'run_report', f'P1 執行報告 {today}', today, 'own', '', raw=report.encode())
c_run = L.add_chunk(d_run, report, section='run_report')
def ev(chunk, line): return L.add_evidence(chunk, line)
F = []
F.append(L.add_finding('P1', 'model', f"SECOM 共 {q['n_samples']} 筆樣本、{q['n_features']} 個匿名感測特徵，失敗樣本 {q['n_fail']} 筆（陽性率 {q['fail_rate']*100:.1f}%）。",
     '讀取 UCI 原始檔並計數', today, 1.0, '資料集年代早（2008）、特徵匿名，不能代表現代先進製程。', [ev(c_run, f"samples {q['n_samples']} features {q['n_features']} fail {q['n_fail']}")]))
lo, hi = mb['pr_auc_ci']
F.append(L.add_finding('P1', 'model', f"依驗證集選出的最佳模型是 {b}，測試集 PR-AUC {mb['pr_auc']:.3f}（95% 信賴區間 {lo:.3f}–{hi:.3f}），隨機基準線約 {r['baseline']['random_pr_auc']:.3f}。",
     '時間序切分（60/20/20）＋Pipeline 內前處理＋Bootstrap 1000 次', today, None,
     f"測試集只有 {r['split']['test']['fail']} 筆失敗樣本，信賴區間很寬；分數不能當成現代產線的預期表現。",
     [ev(c_run, f"model {b} test_pr_auc {mb['pr_auc']:.4f}"), ev(c_run, f"baseline random_pr_auc {r['baseline']['random_pr_auc']:.4f}")]))
F.append(L.add_finding('P1', 'model', f"訓練期與測試期之間，有 {r['drift_summary']['psi_gt_0_25']} 個特徵的分布明顯改變（PSI > 0.25），模型在後期資料上可能不可靠。",
     'Population Stability Index（訓練集分位數切 10 箱）＋KS 檢定', today, None, 'PSI 的 0.25 門檻是業界慣例，不是統計檢定；匿名特徵無法判斷改變的製程原因。',
     [ev(c_run, f"drift psi_gt_0_25 {r['drift_summary']['psi_gt_0_25']}")]))
ledger = L.export()
from semisight import artifacts as A
retrieved = datetime.date.fromtimestamp(os.path.getmtime(os.path.join(RAW, 'secom.data'))).isoformat()
UCI = 'https://archive.ics.uci.edu/dataset/179/secom'
prov = A.provenance('p1.results.v2', 'P1 製造資料分析與異常偵測（UCI SECOM）', producer='python scripts/fetch_secom.py && python scripts/run_p1.py',
    inputs=[{'name': f, 'sha256': man[f], 'source_url': UCI, 'retrieved': retrieved, 'license': 'CC BY 4.0', 'version': 'UCI 2008-11-18 版'} for f in ('secom.data', 'secom_labels.data')],
    method='依時間排序切 60/20/20（訓練／驗證／測試），補值、去常數欄、標準化都放在 Pipeline 只用訓練資料擬合；'
           '分類模型用類別權重處理不平衡；閾值只在驗證集決定；測試集 PR-AUC 以 bootstrap 1000 次求 95% 信賴區間；'
           '錯誤分析用 SHAP 局部解釋，判錯樣本依 ERR_RULES 固定規則歸類；漂移用 PSI（訓練集分位數 10 箱）與 KS 檢定。漂移對照組：隨機打散時間重算 20 次；特徵重要度範圍：重抽測試樣本 1000 次。',
    limitations=['SECOM 是 2008 年的匿名資料，590 個特徵沒有物理意義，不能代表現代先進製程。',
                 f"測試集只有 {r['split']['test']['fail']} 筆失敗樣本，任何指標都很不穩定，信賴區間很寬。",
                 '隨機森林與 XGBoost 換處理器或隨機種子，結果會不同（邏輯斯迴歸與三個異常偵測模型不變）；差異範圍列在錯誤分析頁。',
            '這是歷史資料依時間回放，不是即時產線監控。',
                 '錯誤歸類是固定規則的結果，不是製程工程師的根因判斷；標籤是否標錯無法評估。'],
    params={'seed': P.SEED, 'split': '60/20/20 依時間', 'bootstrap': 1000, 'platform': platform.platform(terse=True) + ' ' + platform.machine()})
out = {'provenance': prov, 'generated': today, 'git': prov['code_version'][4:], 'data_hash': data_hash, 'manifest': man, 'quality': q, 'results': r, 'ledger': ledger, 'report': report}
A.write(os.path.join(OUT, 'p1.json'), out)
print(report); print('seconds', r['seconds'], 'shap', r.get('shap', {}).get('model'), r.get('shap_error'))
