# 寫死數字盤點（任務卡 P0-A2）

工具：`python scripts/check_authenticity.py`（CI 每次發布前都跑，失敗就不發布）。

## 第一次掃描
- 共 69 處「像資料的數字」出現在前端原始碼。
- 逐一判斷後分三類：

| 類別 | 處理 |
|---|---|
| 真的寫死的資料 | 改成讀 Artifact（見下表） |
| 不是資料（授權版本、法規條號、固定門檻、配色） | 列入 `literal_allowlist.json`，每筆寫理由 |
| 純裝飾插圖座標（`ui/art.tsx`） | 整檔略過，理由寫在檢查程式 |

## 已改掉的寫死資料
| 位置 | 原本 | 改成 |
|---|---|---|
| `pages/Research.tsx` | 「4.7 萬件」 | `search_vocab.json` 的 `voc.n` |
| `pages/Admin.tsx` 模型設定 | 手寫的參數表 | `p1.json` 每個模型由程式讀出的實際參數 |
| `pages/Admin.tsx` 資料來源／系統狀態 | P3「等待金鑰」（已不符事實） | 讀 `p3_verify.json` 驗證結果 |
| `pages/P1Errors.tsx` | 「bootstrap 1000 次」 | `provenance.params.bootstrap` |

## 自我測試
`tests/unit/test_authenticity.py`：故意寫死「93.7%」的假頁面必須被擋下；缺出處、或自稱即時（realtime: true）的資料檔必須被拒。
