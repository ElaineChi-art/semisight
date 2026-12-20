"""P3 先進封裝專利分析。方法對應《專利營運新機制》（書只在本機，這裡只寫方法編號）：
M08/M11 公司×技術矩陣、M14 申請人×年、M15 策略轉向訊號、M16 區域布局、M17 累計申請曲線、M18 申請人角色占比、M23 放棄率。"""
import re
import duckdb, pandas as pd

# 技術樹：CPC 前綴（依 CPC 官方分類標題整理的候選對應，待專家核對；不是書中內容）
NODES = [
    ('stack', '3D 堆疊／HBM', ['H01L25/0657', 'H01L25/0652', 'H01L25/18', 'H10B80/']),
    ('tsv', '矽穿孔 TSV', ['H01L21/76898', 'H01L23/481']),
    ('bond', '晶片接合（含混合鍵合）', ['H01L24/', 'H01L2224/']),
    ('chiplet', '多晶片互連（Chiplet）', ['H01L23/538']),
    ('substrate', '封裝基板／中介層導線', ['H01L23/498', 'H01L23/14', 'H01L23/15']),
    ('fanout', '扇出／嵌入式封裝', ['H01L21/568', 'H01L23/5389']),
    ('encap', '封膠與密封', ['H01L21/56', 'H01L23/29', 'H01L23/31']),
    ('thermal', '散熱', ['H01L23/34', 'H01L23/36', 'H01L23/37', 'H01L23/38', 'H01L23/40', 'H01L23/42', 'H01L23/44', 'H01L23/46']),
]
# 申請人正規化：(regex, 標準名, 角色, 國家)。角色分類為本文分析。
ORGS = [
    (r'TAIWAN SEMICONDUCTOR MANUFACTURING|^TSMC', 'TSMC 台積電', '晶圓代工', 'TW'),
    (r'SAMSUNG ELECTRONICS', 'Samsung 三星電子', '記憶體／IDM', 'KR'),
    (r'SAMSUNG DISPLAY', 'Samsung Display', '面板', 'KR'),
    (r'SAMSUNG ELECTRO-MECHANICS', 'Samsung Electro-Mechanics', '基板／零組件', 'KR'),
    (r'\bINTEL\b', 'Intel', 'IDM', 'US'),
    (r'MICRON TECHNOLOGY', 'Micron 美光', '記憶體／IDM', 'US'),
    (r'SK HYNIX|HYNIX', 'SK hynix', '記憶體／IDM', 'KR'),
    (r'ADVANCED MICRO DEVICES|\bATI TECHNOLOGIES', 'AMD', 'IC 設計', 'US'),
    (r'NVIDIA', 'NVIDIA', 'IC 設計', 'US'), (r'QUALCOMM', 'Qualcomm', 'IC 設計', 'US'), (r'APPLE INC', 'Apple', '系統廠', 'US'),
    (r'MEDIATEK', 'MediaTek 聯發科', 'IC 設計', 'TW'), (r'BROADCOM|AVAGO', 'Broadcom', 'IC 設計', 'US'),
    (r'INTERNATIONAL BUSINESS MACHINES', 'IBM', 'IDM', 'US'), (r'GLOBALFOUNDRIES', 'GlobalFoundries', '晶圓代工', 'US'),
    (r'UNITED MICROELECTRONICS', 'UMC 聯電', '晶圓代工', 'TW'), (r'SEMICONDUCTOR MANUFACTURING INTERNATIONAL', 'SMIC 中芯', '晶圓代工', 'CN'),
    (r'ADVANCED SEMICONDUCTOR ENGINEERING|^ASE ', 'ASE 日月光', '封測 OSAT', 'TW'), (r'SILICONWARE', 'SPIL 矽品', '封測 OSAT', 'TW'),
    (r'AMKOR', 'Amkor', '封測 OSAT', 'US'), (r'STATS CHIPPAC|JCET|JIANGSU CHANGJIANG', 'JCET 長電', '封測 OSAT', 'CN'),
    (r'POWERTECH TECHNOLOGY', 'PTI 力成', '封測 OSAT', 'TW'), (r'TONGFU', '通富微電', '封測 OSAT', 'CN'),
    (r'KIOXIA|TOSHIBA MEMORY', 'Kioxia', '記憶體／IDM', 'JP'), (r'WESTERN DIGITAL|SANDISK', 'Western Digital／SanDisk', '記憶體／IDM', 'US'),
    (r'YANGTZE MEMORY', 'YMTC 長江存儲', '記憶體／IDM', 'CN'), (r'CHANGXIN MEMORY', 'CXMT 長鑫', '記憶體／IDM', 'CN'),
    (r'NANYA TECHNOLOGY', 'Nanya 南亞科', '記憶體／IDM', 'TW'), (r'WINBOND', 'Winbond 華邦', '記憶體／IDM', 'TW'),
    (r'TEXAS INSTRUMENTS', 'Texas Instruments', 'IDM', 'US'), (r'INFINEON', 'Infineon', 'IDM', 'DE'), (r'STMICROELECTRONICS', 'STMicroelectronics', 'IDM', 'CH'),
    (r'NXP', 'NXP', 'IDM', 'NL'), (r'MITSUBISHI ELECTRIC', 'Mitsubishi Electric', 'IDM', 'JP'), (r'MURATA', 'Murata', '零組件', 'JP'),
    (r'SONY SEMICONDUCTOR|SONY GROUP|SONY CORP', 'Sony', 'IDM', 'JP'), (r'ROHM', 'ROHM', 'IDM', 'JP'), (r'DENSO', 'Denso', '系統廠', 'JP'),
    (r'APPLIED MATERIALS', 'Applied Materials', '設備', 'US'), (r'TOKYO ELECTRON', 'Tokyo Electron', '設備', 'JP'), (r'LAM RESEARCH', 'Lam Research', '設備', 'US'),
    (r'BOE TECHNOLOGY', 'BOE 京東方', '面板', 'CN'), (r'LG DISPLAY', 'LG Display', '面板', 'KR'), (r'LG INNOTEK', 'LG Innotek', '基板／零組件', 'KR'),
    (r'IBIDEN', 'Ibiden', '基板／零組件', 'JP'), (r'UNIMICRON', 'Unimicron 欣興', '基板／零組件', 'TW'), (r'XILINX', 'Xilinx', 'IC 設計', 'US'),
    (r'GOOGLE', 'Google', '系統廠', 'US'), (r'MICROSOFT', 'Microsoft', '系統廠', 'US'), (r'META PLATFORMS|FACEBOOK', 'Meta', '系統廠', 'US'),
    (r'HUAWEI', 'Huawei 華為', '系統廠', 'CN'), (r'ANALOG DEVICES', 'Analog Devices', 'IDM', 'US'), (r'WOLFSPEED|CREE', 'Wolfspeed', 'IDM', 'US'),
    (r'UNIVERSITY|UNIV\b|INSTITUTE OF TECHNOLOGY|ACADEMY OF SCIENCES|RESEARCH INSTITUTE', None, '學研', None),
]
ORG_RX = [(re.compile(r, re.I), n, ro, cc) for r, n, ro, cc in ORGS]
SUFFIX = re.compile(r'[,.]|\b(CO|LTD|LIMITED|INC|INCORPORATED|CORP|CORPORATION|COMPANY|LLC|AG|GMBH|PTE|SA|SAS|BV|KK|PLC|S\.?P\.?A)\b', re.I)
CC_NAME = {'US': 'United States of America', 'JP': 'Japan', 'TW': 'Taiwan', 'KR': 'South Korea', 'CN': 'China', 'DE': 'Germany', 'SG': 'Singapore', 'FR': 'France',
           'NL': 'Netherlands', 'IE': 'Ireland', 'AT': 'Austria', 'CH': 'Switzerland', 'IT': 'Italy', 'CA': 'Canada', 'IL': 'Israel', 'GB': 'United Kingdom', 'IN': 'India',
           'MY': 'Malaysia', 'BE': 'Belgium', 'SE': 'Sweden', 'FI': 'Finland', 'HK': 'China', 'AU': 'Australia', 'DK': 'Denmark', 'ES': 'Spain', 'PH': 'Philippines', 'VN': 'Vietnam', 'TH': 'Thailand'}
CC_ZH = {'US': '美國', 'JP': '日本', 'TW': '台灣', 'KR': '南韓', 'CN': '中國', 'DE': '德國', 'SG': '新加坡', 'FR': '法國', 'NL': '荷蘭', 'IE': '愛爾蘭', 'AT': '奧地利', 'CH': '瑞士',
         'IT': '義大利', 'CA': '加拿大', 'IL': '以色列', 'GB': '英國', 'IN': '印度', 'MY': '馬來西亞', 'BE': '比利時', 'SE': '瑞典', 'FI': '芬蘭', 'HK': '香港', 'AU': '澳洲'}

def org(name):
    s = name.strip() if isinstance(name, str) else ''
    for rx, n, ro, cc in ORG_RX:
        if rx.search(s): return (n or ' '.join(SUFFIX.sub(' ', s).split()).title()), ro, cc
    return ' '.join(SUFFIX.sub(' ', s).split()).title() or '（未揭露）', '其他', None

def status3(s):
    s = (s or '').lower()
    if 'patented' in s: return 'granted'
    if 'abandon' in s: return 'abandoned'
    return 'pending'

def load(path):
    df = duckdb.connect().execute(f"select * from read_parquet('{path}/*.parquet')").df().drop_duplicates('app')
    def first_assignee(a):
        if not hasattr(a, "__len__") or len(a) == 0: return None, None
        x = a[0]; return x.get('name'), x.get('cc')
    fa = df.assignees.map(first_assignee)
    df['owner_raw'] = [ap if isinstance(ap, str) and ap else a[0] for ap, a in zip(df.applicant, fa)]
    o = df.owner_raw.map(org); df['owner'] = o.map(lambda x: x[0]); df['role'] = o.map(lambda x: x[1])
    df['cc'] = [oc or a[1] for (_, _, oc), a in zip(o, fa)]
    df['year'] = pd.to_datetime(df.eff_date.fillna(df.filing_date), errors='coerce').dt.year
    df['st'] = df.status.map(status3)
    for k, _, pre in NODES:
        df["n_" + k] = df.cpc.map(lambda c, pre=pre: hasattr(c, "__len__") and any(x.startswith(p) for x in c for p in pre))
    return df
