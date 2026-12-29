# 資料來源與授權（DATA_SOURCES）

> 由 `scripts/build_manifest.py` 自動產生，與網站「資料與授權」頁同一份來源；請勿手改。

## 範例主題的 AI 檢索策略與分析報告（預先計算）

- 檔案：`ai_cache.json`（`p3.ai_cache.v1`）
- 產生：2026-12-29T08:20:00｜程式版本 `git:938f30438d4e`｜`線上 AI 專利研究助理實際執行 6 個範例主題，原樣保存模型輸出`
- 輸入資料：
  - [USPTO Patent File Wrapper 2021（2021.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2022（2022.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2023（2023.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2024（2024.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2025（2025.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2026（2026.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
- 限制：
  - 只計 2021 年後美國申請案。

## 各 CPC 分類號在本庫的件數

- 檔案：`cpc_counts.json`（`p3.cpc_counts.v1`）
- 產生：2026-12-21T13:32:37｜程式版本 `git:b852d880f626`｜`python scripts/run_p3.py`
- 輸入資料：
  - [USPTO Patent File Wrapper 2021（2021.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2022（2022.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2023（2023.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2024（2024.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2025（2025.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2026（2026.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
- 限制：
  - 只計 2021 年後美國申請案。

## P1 製造資料分析與異常偵測（UCI SECOM）

- 檔案：`p1.json`（`p1.results.v2`）
- 產生：2026-12-21T14:09:21｜程式版本 `git:456cdd67b42f`｜`python scripts/fetch_secom.py && python scripts/run_p1.py`
- 輸入資料：
  - [secom.data](https://archive.ics.uci.edu/dataset/179/secom)｜授權：CC BY 4.0｜取得 2026-12-21
  - [secom_labels.data](https://archive.ics.uci.edu/dataset/179/secom)｜授權：CC BY 4.0｜取得 2026-12-21
- 限制：
  - SECOM 是 2008 年的匿名資料，590 個特徵沒有物理意義，不能代表現代先進製程。
  - 測試集只有 17 筆失敗樣本，任何指標都很不穩定，信賴區間很寬。
  - 隨機森林與 XGBoost 換處理器或隨機種子，結果會不同（邏輯斯迴歸與三個異常偵測模型不變）；差異範圍列在錯誤分析頁。
  - 這是歷史資料依時間回放，不是即時產線監控。
  - 錯誤歸類是固定規則的結果，不是製程工程師的根因判斷；標籤是否標錯無法評估。

## P3 先進封裝專利版圖（美國申請 2021–）

- 檔案：`p3.json`（`p3.landscape.v2`）
- 產生：2026-12-21T13:32:37｜程式版本 `git:b852d880f626`｜`python scripts/run_p3.py`
- 輸入資料：
  - [USPTO Patent File Wrapper 2021（2021.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2022（2022.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2023（2023.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2024（2024.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2025（2025.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2026（2026.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
- 限制：
  - 只含 2021 年以後的美國申請案；其他國家的布局不在這份資料內。
  - 近 18 個月的申請可能尚未公開，近年件數偏低是公開延遲，不是申請變少。
  - 件數只代表申請量，不代表專利品質或價值。
  - 技術節點用 CPC 分類號判斷，沒有逐件人工驗證；權利人名稱正規化可能漏併子公司。

## P3 專利清單索引（篩選表用）

- 檔案：`p3_index.json`（`p3.index.v2`）
- 產生：2026-12-21T13:32:37｜程式版本 `git:b852d880f626`｜`python scripts/run_p3.py`
- 輸入資料：
  - [USPTO Patent File Wrapper 2021（2021.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2022（2022.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2023（2023.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2024（2024.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2025（2025.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2026（2026.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
- 限制：
  - 只含 2021 年以後的美國申請案；其他國家的布局不在這份資料內。
  - 近 18 個月的申請可能尚未公開，近年件數偏低是公開延遲，不是申請變少。
  - 件數只代表申請量，不代表專利品質或價值。
  - 技術節點用 CPC 分類號判斷，沒有逐件人工驗證；權利人名稱正規化可能漏併子公司。

## P3 統計學習與商業決策模型（李航《統計學習方法》Ch 01–21 實作）

- 檔案：`p3_ml.json`（`p3.ml_decisions.v1`）
- 產生：2026-12-29T02:22:58｜程式版本 `git:d3302c44dee1`｜`python scripts/run_p3_ml.py`
- 輸入資料：
  - [p3_index.json（52,750 件美國封裝專利索引）](https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/p3_index.json)｜授權：美國政府著作，公有領域（USPTO Open Data Portal）｜取得 2026-12-21
  - [p3_ops.json（前 25 大廠代理 QV 與 DD 統計）](https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/p3_ops.json)｜授權：本站產出（衍生自 USPTO 公有領域資料）｜取得 2026-12-29
  - [abs/00..63.json（20,031 份真實專利摘要）](https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/search_vocab.json)｜授權：美國政府著作，公有領域（USPTO / PatentsView）｜取得 2026-12-21
- 限制：
  - 已審結標籤為高度不平衡資料（已核准遠多於已放棄），且僅含公開書目特徵，未納入審查意見全文與代理人資歷；預測機率用於組合層級期望值估算，不可用於單案法律結論。
  - NMF 主題僅涵蓋具摘要之 20,031 件已公開／核准案，未涵蓋尚未公開摘要之審查中案件。
  - PCA＋k-means 針對前 25 大申請人分群，群集名稱為依群內統計特徵自動歸納之描述性標籤，用於策略探索而非絕對分類。
  - PageRank 反映技術節點於同一專利中之共現樞紐度，不等於商業產值高低。

## P3 專利營運、代理品質價值矩陣與併購 DD 評估（對應《專利營運新機制》）

- 檔案：`p3_ops.json`（`p3.ops_dd.v1`）
- 產生：2026-12-29T01:45:03｜程式版本 `git:450584cb1674`｜`python scripts/run_p3_ops.py`
- 輸入資料：
  - [p3_index.json（52,750 件美國封裝專利索引）](https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/p3_index.json)｜授權：美國政府著作，公有領域（USPTO Open Data Portal）｜取得 2026-12-21
  - [abs/00..63.json（20,031 份專利摘要）](https://github.com/ElaineChi-art/semisight/blob/main/web/public/data/search_vocab.json)｜授權：美國政府著作，公有領域（USPTO / PatentsView）｜取得 2026-12-21
- 限制：
  - 品質與價值為公開書目＋摘要之可解釋代理相對排名，未含付費引用網絡、審查意見全文與交易價格，不可當成絕對估值金額。
  - 核准率分母嚴格依書中第 4 章公式排除審查中案件，但近兩年案件多仍在審查中，樣本偏小。
  - 僅涵蓋 2021 年後美國申請案，非美國本土家族與未公開（18 個月延遲）案件未計入，實際併購 DD 仍須於 NDA 後查核 Data Room。
  - 書中七國共有專利規則矩陣（圖 5-11）為參考框架，實際交易仍須由當地執業律師確認最新法條。

## P3 發布前自動驗證報告

- 檔案：`p3_verify.json`（`p3.verify.v1`）
- 產生：2026-12-21T13:32:38｜程式版本 `git:b852d880f626`｜`python scripts/verify_p3.py`
- 輸入資料：
  - [Google Patents 公開頁（抽樣比對標題與申請號）](https://patents.google.com/)｜授權：僅比對，不轉載內容｜取得 2026-12-21
- 限制：
  - 抽樣 20 件只能發現系統性錯誤，抓不到個別錯誤。
  - 公開頁暫時打不開的件數不算失敗也不算通過。

## P4 美國 BIS 出口管制文件動態（Federal Register）

- 檔案：`p4_fr.json`（`p4.federal_register.v1`）
- 產生：2026-12-21T13:32:38｜程式版本 `git:7170260675c5`｜`python scripts/fetch_fr.py`
- 輸入資料：
  - [Federal Register API：機關 industry-and-security-bureau](https://www.federalregister.gov/developers/documentation/api/v1)｜授權：美國政府著作，公有領域｜取得 2026-12-21
- 限制：
  - 只統計「發布了幾份文件」，不代表管制變嚴或變鬆。
  - 提到 semiconductor 只是關鍵字命中，不等於針對半導體的管制。
  - 本頁不是法律意見；條文以 eCFR 現行版本為準。

## 專利研究助理的搜尋索引（倒排索引）

- 檔案：`search_vocab.json`（`p3.search_vocab.v1`）
- 產生：2026-12-21T13:32:37｜程式版本 `git:b852d880f626`｜`python scripts/run_p3.py`
- 輸入資料：
  - [USPTO Patent File Wrapper 2021（2021.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2022（2022.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2023（2023.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2024（2024.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2025（2025.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO Patent File Wrapper 2026（2026.json）](https://huggingface.co/datasets/trentmkelly/uspto-patent-data)｜授權：美國政府著作，公有領域｜取得 2026-12-21
  - [USPTO 專利摘要 g_patent_abstract.parquet](https://huggingface.co/datasets/kaustav16/patent_abstract_uspto)｜授權：MIT（資料集）；摘要原文為美國政府公開資料｜取得 2026-12-21
- 限制：
  - 只有已核准專利有摘要可搜（申請中的只能搜標題）。
  - 關鍵字比對加簡單詞幹，不是語意搜尋；同義詞靠 AI 擴充，可能漏找。

## 世界地圖邊界（技術版圖底圖）

- 檔案：`world.json`（`static.world_map.v1`）
- 產生：2026-12-21T13:32:38｜程式版本 `git:7170260675c5`｜`手動下載（見 DATA_SOURCES.md）`
- 輸入資料：
  - [Natural Earth 1:110m Admin 0 Countries](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/)｜授權：公有領域（Natural Earth）｜取得 2026-12-21
- 限制：
  - 國界為 Natural Earth 的事實控制線呈現，不代表任何政治立場。
