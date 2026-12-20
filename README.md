# SemiSight 半導體情報與 AI 分析平台

把半導體**製造數據、技術文件、專利、科技風險**放在同一個平台分析，而且每一個結論都能點進去看原始證據。

線上版：https://elainechi-art.github.io/semisight/

## 四個模組
| 模組 | 狀態 | 內容 |
|---|---|---|
| P1 製造智慧 | ✅ 運作中 | UCI SECOM 1,567 片晶圓、590 個感測器；6 種模型、時間切分、信賴區間、成本曲線、SHAP、漂移監控 |
| P2 AI 文件智慧 | 建置中 | 公開法規與技術文件檢索；找不到證據就拒答 |
| P3 專利智慧 | 等待 USPTO 金鑰 | 先進封裝專利檢索、請求項拆解、技術群集 |
| P4 科技風險 | 建置中 | 出口管制法規快照連結專利與製程參數 |

## 證據帳本的硬規則
1. 沒有證據不能建立結論；引文必須在原始文件中逐字找得到。
2. 法律類結論 AI 不能自己確認，一定要人工審查。
3. 每個結論都要寫資料截止日與不確定性。
4. 審查決定都要寫理由，並留下稽核紀錄。

## 重現
```bash
python -m venv .venv && .venv/bin/pip install -e '.[dev]'
.venv/bin/python scripts/fetch_secom.py   # 下載並核對 SHA-256
.venv/bin/python scripts/run_p1.py        # 約 7 秒
cd web && npm ci && npm run dev
```
GitHub Actions 每週自動重跑並發布。

## 資料授權
UCI SECOM：CC BY 4.0（McCann & Johnston, 2008）。
