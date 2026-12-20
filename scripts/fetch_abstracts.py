"""下載 USPTO 已核准專利摘要（PatentsView g_patent_abstract 的 HF 鏡像，MIT／美國政府公有資料），
只留下本平台封裝語料裡的專利號，存成小檔 data/raw/abs/abstracts_sel.parquet。大檔用完即刪。"""
import os, subprocess, sys, duckdb
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data', 'interim', 'patents'); D = os.path.join(ROOT, 'data', 'raw', 'abs'); os.makedirs(D, exist_ok=True)
URL = 'https://huggingface.co/datasets/kaustav16/patent_abstract_uspto/resolve/main/g_patent_abstract.parquet'
big = os.path.join(D, 'g_patent_abstract.parquet'); out = os.path.join(D, 'abstracts_sel.parquet')
if not os.path.exists(big): subprocess.run(['curl', '-sSL', '--retry', '5', '-o', big, URL], check=True)
con = duckdb.connect()
con.execute(f"create table want as select distinct patent_no as pid from read_parquet('{RAW}/*.parquet') where patent_no is not null")
con.execute(f"copy (select a.patent_id, a.patent_abstract from read_parquet('{big}') a join want w on a.patent_id = w.pid where a.patent_abstract is not null) to '{out}' (format parquet)")
n, w = con.execute(f"select count(*), (select count(*) from want) from read_parquet('{out}')").fetchone()
mx = con.execute(f"select max(try_cast(patent_id as bigint)) from read_parquet('{big}')").fetchone()[0]
print(f'摘要 {n}/{w} 件已核准專利有摘要；來源最新專利號 {mx}')
os.remove(big)
