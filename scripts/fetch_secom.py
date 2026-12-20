"""下載 UCI SECOM 並核對 SHA-256（資料被改過就停止，不靜默接受）"""
import hashlib, io, os, sys, urllib.request, zipfile
URL = 'https://archive.ics.uci.edu/static/public/179/secom.zip'
EXPECT = {'secom.data': '20f0e7ee434f7dcbae0eea9ffff009a2b57f42d6b0dc9a5bd4f00782c0a3374c',
          'secom_labels.data': '126884cf453705c9e61a903fe906f0665a3b45ce3639e621edc5c93c89627e03',
          'secom.names': '6d91b0b46cdee03064ee3e3112f937c1b3f7fcd9933575794ec07974e6f1ea59'}
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'raw', 'secom'); os.makedirs(D, exist_ok=True)
z = urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': 'semisight-research'}), timeout=120).read()
open(os.path.join(D, 'secom.zip'), 'wb').write(z)
with zipfile.ZipFile(io.BytesIO(z)) as f:
    for n in f.namelist():
        b = os.path.basename(n)
        if b in EXPECT: open(os.path.join(D, b), 'wb').write(f.read(n))
bad = [k for k, h in EXPECT.items() if hashlib.sha256(open(os.path.join(D, k), 'rb').read()).hexdigest() != h]
if bad: sys.exit(f'SHA-256 不符：{bad}（來源檔案可能已變更，請人工確認）')
print('SECOM 下載並核對完成')
