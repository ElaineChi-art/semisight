import { useState } from 'react'
import { PageHead } from '../layout'
import { useFindings, useP1 } from '../data'
import { Badge, Card, Empty, type Finding } from '../ui/kit'
import { useStore, ROLE_CAN } from '../store'
import { Loading } from './P1'

const TPL: { k: string; m?: string; t: string; s: string }[] = [
  { k: 'Executive Brief', t: '主管簡報', s: '核心結論、重要變化、風險、待決策事項' },
  { k: 'Manufacturing Analysis', m: 'P1', t: '製造分析報告', s: '資料品質、模型比較、漂移、限制' },
  { k: 'AI Document Research', m: 'P2', t: 'AI 文件研究', s: '問題、答案、逐句出處（P2 上線後可用）' },
  { k: 'Patent Landscape', m: 'P3', t: '專利版圖', s: '技術分布、申請人、區域、趨勢' },
  { k: 'Technology Risk', m: 'P4', t: '科技風險', s: '尚無可用結論（P4 目前只有法規時間軸）' },
  { k: 'Evidence Dossier', t: '證據卷宗', s: '每項結論的全部證據與審查軌跡' },
]
const ST: Record<string, string> = { pending: '等待審查', confirmed: '人工已確認', rejected: '已駁回', insufficient: '證據不足', model: 'AI 模型產出' }

function build(tpl: string, fs: Finding[], meta: { asOf: string; git: string; hash: string; who: string; limits: string[] }) {
  const L = [`# SemiSight｜${tpl}`, '', `- 資料截止：${meta.asOf}`, `- 程式版本：${meta.git}`, `- 資料雜湊：${meta.hash}`, `- 匯出角色：${meta.who}`, `- 匯出時間：${new Date().toLocaleString('zh-TW', { hour12: false })}`, '', '## 結論', '']
  fs.forEach((f, i) => {
    L.push(`### ${i + 1}. ${f.statement}`, '', `- 狀態：${ST[f.review_status]}（審查人：${f.reviewer ?? '—'}）`, `- 方法：${f.method}`, `- 不確定性：${f.uncertainty_note}`, `- 編號：${f.finding_id}`, '', '證據：', '')
    f.evidence.forEach(e => L.push(`> ${e.quote.replace(/\n/g, '\n> ')}`, `>`, `> — ${e.title}｜${e.source}${e.pub_date ? '｜' + e.pub_date : ''}${e.url ? '｜' + e.url : ''}`, ''))
    if (tpl.includes('Dossier') || tpl.includes('證據')) { L.push('審查軌跡：', ''); f.review_log.forEach(r => L.push(`- ${r.at} ${r.old_status ?? '—'} → ${r.new_status}｜${r.reviewer}｜${r.note}`)); L.push('') }
  })
  L.push('## 限制', '', ...meta.limits.map(x => `- ${x}`), '')
  L.push('---', '本報告只收錄人工已確認的結論；每段引文都可在原始來源逐字找到。')
  return L.join('\n')
}

export function ReportCenter() {
  const { d } = useP1(); const every = useFindings(); const { role, addReport } = useStore()
  const [tpl, setTpl] = useState(TPL[0].k); const [pick, setPick] = useState<string[]>([])
  if (!d) return <Loading />
  const mod = TPL.find(t => t.k === tpl)!.m, fs = every.filter(f => !mod || f.module === mod) // 範本決定收錄哪個模組的結論
  const can = ROLE_CAN[role].includes('report')
  const ok = fs.filter(f => f.review_status === 'confirmed')
  const chosen = ok.filter(f => pick.includes(f.finding_id))
  const md = build(TPL.find(t => t.k === tpl)!.t, chosen, { asOf: d.generated.slice(0, 10), git: d.git, hash: d.data_hash, who: role, limits: d.provenance.limitations })
  const dl = (name: string, body: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
  const exportMd = () => { const r = addReport({ template: tpl, findings: chosen.map(f => f.finding_id), asOf: d.generated.slice(0, 10) }); dl(`semisight_${r.id}.md`, md, 'text/markdown') }
  const exportPdf = () => {
    const r = addReport({ template: tpl + '（PDF）', findings: chosen.map(f => f.finding_id), asOf: d.generated.slice(0, 10) })
    const w = window.open('', '_blank'); if (!w) return
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    const html = esc(md).split('\n').map(l => l.startsWith('# ') ? `<h1>${l.slice(2)}</h1>` : l.startsWith('## ') ? `<h2>${l.slice(3)}</h2>` : l.startsWith('### ') ? `<h3>${l.slice(4)}</h3>` : l.startsWith('&gt; ') || l === '&gt;' ? `<blockquote>${l.slice(5)}</blockquote>` : l.startsWith('- ') ? `<li>${l.slice(2)}</li>` : l === '---' ? '<hr>' : l ? `<p>${l}</p>` : '').join('')
    w.document.write(`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>SemiSight ${r.id}</title><style>body{font-family:"Noto Sans TC",sans-serif;max-width:760px;margin:40px auto;color:#111;line-height:1.6;font-size:12pt}h1{font-size:20pt;border-bottom:2px solid #0D1B2A}h2{font-size:15pt;margin-top:24px}h3{font-size:12.5pt}blockquote{margin:0 0 0 12px;padding-left:10px;border-left:3px solid #20C7F7;font-family:monospace;font-size:10pt;white-space:pre-wrap}li{margin-left:18px}</style></head><body>${html}<script>setTimeout(()=>print(),300)<\/script></body></html>`)
    w.document.close()
  }
  return (
    <>
      <PageHead title="要把哪些結論做成報告？" en="Report Center" sub="選範本 → 選已確認的結論 → 預覽 → 匯出 Markdown 或 PDF。匯出會記錄在匯出紀錄與稽核紀錄。" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card title="1. 範本"><div className="space-y-1.5">{TPL.map(t => (
            <label key={t.k} className={`block cursor-pointer rounded-[6px] border p-2 ${tpl === t.k ? 'border-cyan bg-s1' : 'border-line'}`}><input type="radio" className="mr-2" checked={tpl === t.k} onChange={() => setTpl(t.k)} /><span className="text-[13px]">{t.t}</span><div className="ml-5 text-[11px] text-t2">{t.s}</div></label>))}</div></Card>
          <Card title="2. 結論" sub="只有「人工已確認」的結論能放進報告">
            {fs.length === 0 ? <p className="text-[13px] text-t2">這個範本對應的模組還沒有結論，暫時不能產生報告。</p> : <ul className="space-y-2">{fs.map(f => { const en = f.review_status === 'confirmed'; return (
              <li key={f.finding_id}><label className={`flex gap-2 text-[13px] ${en ? 'cursor-pointer' : 'opacity-50'}`}><input type="checkbox" disabled={!en} checked={pick.includes(f.finding_id)} onChange={e => setPick(p => e.target.checked ? [...p, f.finding_id] : p.filter(x => x !== f.finding_id))} /><span><Badge s={f.review_status} /> {f.statement}</span></label></li>) })}</ul>}
            {fs.length > 0 && ok.length === 0 && <p className="mt-3 text-[12px] text-warn">還沒有已確認的結論。先到「待審查」確認，再回來產報告。</p>}
          </Card>
        </div>
        <Card title="3. 預覽" right={<div className="flex gap-2">
          <button disabled={!can || !chosen.length} onClick={exportMd} className="rounded-[6px] border border-line px-3 py-1.5 text-[13px] disabled:opacity-40">匯出 Markdown</button>
          <button disabled={!can || !chosen.length} onClick={exportPdf} className="rounded-[6px] bg-cyan px-3 py-1.5 text-[13px] font-semibold text-bg disabled:opacity-40">匯出 PDF</button></div>}>
          {!can && <p className="mb-2 text-[12px] text-warn">Viewer 不能匯出；請切換成 Analyst 以上。</p>}
          {chosen.length === 0 ? <Empty title="尚未選擇結論" why="左邊勾選已確認的結論後，這裡會即時預覽報告內容。" /> :
            <pre tabIndex={0} className="max-h-[640px] overflow-auto whitespace-pre-wrap rounded-[6px] bg-bg p-4 text-[12px] leading-relaxed">{md}</pre>}
        </Card>
      </div>
    </>
  )
}

export function Exports() {
  const reps = useStore(s => s.reports)
  return (
    <>
      <PageHead title="匯出過哪些報告？" en="Export History" sub="誰、何時、用哪個範本、包含哪些結論（存在這個瀏覽器）" />
      {reps.length === 0 ? <Empty title="還沒有匯出過報告" why="在報告中心匯出後會出現在這裡。" /> :
        <Card><table className="w-full text-[13px]"><thead className="text-[12px] text-t2"><tr>{['時間', '編號', '範本', '結論數', '資料截止', '角色'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr></thead>
          <tbody>{reps.map(r => <tr key={r.id} className="border-t border-line num"><td className="py-2 text-t2">{r.at.replace('T', ' ')}</td><td>{r.id}</td><td className="font-sans">{r.template}</td><td>{r.findings.length}</td><td>{r.asOf}</td><td className="font-sans">{r.who}</td></tr>)}</tbody></table></Card>}
    </>
  )
}
