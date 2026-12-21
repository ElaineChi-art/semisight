// 方法／資料與授權／限制（計劃書 V2 任務卡 P0-A8）
// 三頁只讀 manifest.json（scripts/build_manifest.py 從每個資料檔的 provenance 原樣彙整），不手寫任何內容。
import { PageHead } from '../layout'
import { useJSON } from '../data'
import { Card, Empty, SourceBadge } from '../ui/kit'
import type { Prov } from '../ui/prov'

type Item = { file: string; bytes: number; sha256: string; provenance: Prov }
type Manifest = { provenance: Prov; artifacts: Item[] }

const MOD: [RegExp, string][] = [[/^p1\./, 'P1 製造分析'], [/^p3\./, 'P3 專利情報'], [/^p4\./, 'P4 風險情報'], [/^site\./, '全站'], [/^static\.world/, '總覽地圖']]
const mod = (id: string) => MOD.find(([r]) => r.test(id))?.[1] ?? '其他'
const kb = (n: number) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'

function useManifest() {
  const { d, err } = useJSON<Manifest>('manifest.json')
  const list = d ? [...d.artifacts].sort((a, b) => a.provenance.artifact_id.localeCompare(b.provenance.artifact_id)) : []
  return { d, err, list }
}

function Shell({ title, en, sub, children, err, ready }: { title: string; en: string; sub: string; children: React.ReactNode; err: string; ready: boolean }) {
  return (
    <>
      <PageHead title={title} en={en} sub={sub} />
      {err ? <Empty title="出處總表讀取失敗" why={err} /> : !ready ? <Empty title="讀取中" why="正在載入出處總表。" /> : children}
    </>
  )
}

function uniq<T>(xs: T[], key: (x: T) => string) { const s = new Set<string>(); return xs.filter(x => { const k = key(x); if (s.has(k)) return false; s.add(k); return true }) }

export function Methods() {
  const { d, err, list } = useManifest()
  return (
    <Shell title="方法" en="Methods" sub="每份資料是怎麼算出來的：用哪支程式、哪一版、哪些參數。內容直接取自各資料檔的出處欄位。" err={err} ready={!!d}>
      <div className="space-y-4">{list.map(it => {
        const p = it.provenance
        return (
          <Card key={it.file} title={p.title} sub={`${mod(p.artifact_id)}｜${it.file}`} right={<SourceBadge prov={p} />}>
            <p className="text-[13px] leading-relaxed">{p.method}</p>
            <div className="mt-3 grid gap-2 text-[12px] text-t2 md:grid-cols-2">
              <div>產生程式：<code className="text-t1">{p.producer}</code></div>
              <div>程式版本：<a className="num text-cyan hover:underline" href={`https://github.com/ElaineChi-art/semisight/commit/${p.code_version.slice(4)}`} target="_blank" rel="noreferrer">{p.code_version}</a></div>
              <div>產生時間：<span className="num text-t1">{p.generated_at.replace('T', ' ')}</span></div>
              <div>執行環境：<span className="text-t1">{p.runner ?? '—'}</span></div>
            </div>
            {p.params && <div className="mt-3 flex flex-wrap gap-1.5">{Object.entries(p.params).map(([k, v]) => <span key={k} className="rounded-[4px] border border-line bg-s1 px-2 py-0.5 text-[11px]"><span className="text-t2">{k}</span> <span className="num">{String(v)}</span></span>)}</div>}
          </Card>)
      })}</div>
    </Shell>
  )
}

export function DataLicenses() {
  const { d, err, list } = useManifest()
  return (
    <Shell title="資料與授權" en="Data & Licenses" sub="本站用到的每一份原始資料：從哪裡來、哪天取得、可以怎麼用。只用公開、可合法再利用的資料。" err={err} ready={!!d}>
      <Card title="原始資料一覽" sub="同一來源只列一次">
        <div tabIndex={0} className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]">
          <thead className="text-[12px] text-t2"><tr>{['來源', '授權', '取得日期', '用在'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr></thead>
          <tbody>{uniq(list.flatMap(it => it.provenance.inputs.map(i => ({ ...i, used: mod(it.provenance.artifact_id) }))).filter(i => !i.source_url.includes('github.com/ElaineChi-art/semisight')), i => i.name).map(i => (
            <tr key={i.name} className="border-t border-line">
              <td className="py-2 pr-3"><a className="text-cyan hover:underline" href={i.source_url} target="_blank" rel="noreferrer">{i.name}</a>{i.note && <div className="text-[11px] text-t2">{i.note}</div>}</td>
              <td className="py-2 pr-3">{i.license}</td>
              <td className="num py-2 pr-3">{i.retrieved}</td>
              <td className="py-2 pr-3 text-t2">{i.used}</td>
            </tr>))}</tbody>
        </table></div>
      </Card>
      <Card className="mt-4" title="本站產出的資料檔" sub="每個檔都附指紋（SHA-256），下載後可自行比對沒被改過">
        <div tabIndex={0} className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]">
          <thead className="text-[12px] text-t2"><tr>{['檔案', '內容', '大小', '指紋（前 16 碼）'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr></thead>
          <tbody>{list.map(it => (
            <tr key={it.file} className="border-t border-line">
              <td className="py-2 pr-3"><a className="num text-cyan hover:underline" href={import.meta.env.BASE_URL + 'data/' + it.file} target="_blank" rel="noreferrer">{it.file}</a></td>
              <td className="py-2 pr-3">{it.provenance.title}</td>
              <td className="num py-2 pr-3">{kb(it.bytes)}</td>
              <td className="num py-2 pr-3 text-t2">{it.sha256.slice(0, 16)}</td>
            </tr>))}</tbody>
        </table></div>
      </Card>
      {d && <p className="mt-3 text-[11px] text-t2">本頁由出處總表自動產生（{d.provenance.generated_at.replace('T', ' ')}，{d.provenance.code_version}）。</p>}
    </Shell>
  )
}

export function Limits() {
  const { d, err, list } = useManifest()
  return (
    <Shell title="限制" en="Limits" sub="每份資料不能拿來證明什麼。看任何結論之前，先看這裡。" err={err} ready={!!d}>
      <div className="mb-4 rounded-[6px] border border-warn/40 bg-warn/5 p-4 text-[13px] leading-relaxed">
        本站所有資料都是<strong>歷史資料回放</strong>，不是即時監控；AI 產出的內容未經人工確認前，只能當線索，不能當結論。
      </div>
      <div className="grid gap-4 lg:grid-cols-2">{list.map(it => (
        <Card key={it.file} title={it.provenance.title} sub={mod(it.provenance.artifact_id)}>
          <ul className="list-disc space-y-1 pl-5 text-[13px]">{it.provenance.limitations.map(x => <li key={x}>{x}</li>)}</ul>
        </Card>))}</div>
    </Shell>
  )
}
