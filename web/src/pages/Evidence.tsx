import { useState } from 'react'
import { PageHead } from '../layout'
import { useFindings, useP1 } from '../data'
import { Badge, Card, Empty, SourceBadge, useEvidence, type Status, rowClick } from '../ui/kit'
import { useStore, ROLE_CAN } from '../store'
import { Loading } from './P1'

export function Ledger() {
  const fs = useFindings(); const open = useEvidence(); const { d } = useP1()
  const [st, setSt] = useState<'all' | Status>('all')
  if (!d) return <Loading />
  const rows = fs.filter(f => st === 'all' || f.review_status === st)
  const ev = fs.flatMap(f => f.evidence.map(e => ({ ...e, f })))
  return (
    <>
      <PageHead title="每個結論的證據在哪？" en="Evidence Ledger" right={<SourceBadge prov={d.provenance} />} sub="規則：沒有證據不能成立結論；每段引文都逐字比對過原始文件；法律類結論必須人工確認。" />
      <div className="mb-3 flex flex-wrap gap-2 text-[12px]">{(['all', 'pending', 'confirmed', 'rejected', 'insufficient'] as const).map(s => (
        <button key={s} onClick={() => setSt(s)} className={`rounded-[6px] border px-2.5 py-1 ${st === s ? 'border-cyan text-cyan' : 'border-line text-t2'}`}>{{ all: '全部', pending: '等待審查', confirmed: '已確認', rejected: '已駁回', insufficient: '證據不足' }[s]}（{s === 'all' ? fs.length : fs.filter(f => f.review_status === s).length}）</button>))}</div>
      <Card title="結論 Findings">
        <div tabIndex={0} className="overflow-x-auto"><table className="w-full min-w-[760px] text-[13px]">
          <thead className="text-[12px] text-t2"><tr><th className="py-2 text-left font-normal">狀態</th><th className="text-left font-normal">模組</th><th className="text-left font-normal">結論</th><th className="text-left font-normal">證據數</th><th className="text-left font-normal">資料截止</th><th /></tr></thead>
          <tbody>{rows.map(f => <tr key={f.finding_id} className="cursor-pointer border-t border-line hover:bg-s1" {...rowClick(() => open(f))}><td className="py-2"><Badge s={f.review_status} /></td><td className="text-cyan">{f.module}</td><td>{f.statement}</td><td className="num">{f.evidence.length}</td><td className="num text-t2">{f.as_of_date}</td><td className="text-cyan">→</td></tr>)}</tbody>
        </table></div>
        {rows.length === 0 && <p className="py-6 text-center text-[13px] text-t2">這個狀態沒有結論。</p>}
      </Card>
      <Card title="證據 Evidence" className="mt-4">
        <ul className="divide-y divide-line">{ev.map(e => <li key={e.evidence_id} className="py-2 text-[12px]"><span className="num text-t2">{e.evidence_id}</span>　<span className="num">「{e.quote}」</span>　<span className="text-t2">— {e.title}</span> <button className="text-cyan" onClick={() => open(e.f)}>對應結論 →</button></li>)}</ul>
      </Card>
    </>
  )
}

export function Review() {
  const fs = useFindings(); const open = useEvidence(); const { role, decide } = useStore()
  const can = ROLE_CAN[role].includes('review')
  const [note, setNote] = useState<Record<string, string>>({})
  const q = fs.filter(f => f.review_status === 'pending' || f.review_status === 'insufficient')
  const act = (id: string, before: Status, s: Status) => { const n = (note[id] ?? '').trim(); if (!n) return; decide(id, before, s, n); setNote(x => ({ ...x, [id]: '' })) }
  return (
    <>
      <PageHead title="哪些結論還要人確認？" en="Review Queue" sub="確認、駁回或要求補件時都要寫理由；每個決定都寫進稽核紀錄。" />
      {!can && <div className="mb-4 rounded-[6px] border border-warn/40 bg-warn/10 p-3 text-[13px] text-warn">目前角色「{role}」只能看，不能審查。請在右上角切換成 Reviewer 或 Admin。</div>}
      {q.length === 0 ? <Empty title="沒有待審項目" why="所有結論都已處理。" /> : <div className="space-y-3">{q.map(f => {
        const n = (note[f.finding_id] ?? '').trim()
        return (
          <Card key={f.finding_id}>
            <div className="flex flex-wrap items-start gap-3"><Badge s={f.review_status} /><div className="flex-1"><div className="text-[14px]">{f.statement}</div><div className="mt-1 text-[12px] text-t2">方法：{f.method}　不確定性：{f.uncertainty_note}</div></div><button className="text-[12px] text-cyan" onClick={() => open(f)}>看證據 →</button></div>
            {can && <div className="mt-3 flex flex-wrap items-center gap-2">
              <input aria-label="審查理由" value={note[f.finding_id] ?? ''} onChange={e => setNote(x => ({ ...x, [f.finding_id]: e.target.value }))} placeholder="審查理由（必填）" className="min-w-[240px] flex-1 rounded-[6px] border border-line bg-s1 px-3 py-1.5 text-[13px] focus:border-cyan focus:outline-none" />
              <button disabled={!n} onClick={() => act(f.finding_id, f.review_status, 'confirmed')} className="rounded-[6px] bg-ok/20 px-3 py-1.5 text-[13px] text-ok disabled:opacity-40">✓ 確認</button>
              <button disabled={!n} onClick={() => act(f.finding_id, f.review_status, 'rejected')} className="rounded-[6px] bg-err/20 px-3 py-1.5 text-[13px] text-err disabled:opacity-40">✕ 駁回</button>
              <button disabled={!n} onClick={() => act(f.finding_id, f.review_status, 'insufficient')} className="rounded-[6px] bg-insuf/20 px-3 py-1.5 text-[13px] text-insuf disabled:opacity-40">! 要求補件</button>
            </div>}
          </Card>)
      })}</div>}
    </>
  )
}

export function History() {
  const fs = useFindings()
  const rows = fs.flatMap(f => f.review_log.map(r => ({ ...r, f }))).sort((a, b) => b.at.localeCompare(a.at))
  return (
    <>
      <PageHead title="結論被誰確認過？" en="Review History" sub="只能看，不能改。標「本機」的是你在這個瀏覽器做的決定。" />
      <Card><div tabIndex={0} className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]">
        <thead className="text-[12px] text-t2"><tr>{['時間', '結論', '前狀態', '後狀態', '審查人', '理由'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line"><td className="num py-2 text-t2">{r.at.replace('T', ' ')}</td><td className="max-w-[320px] truncate">{r.f.statement}</td><td>{r.old_status ? <Badge s={r.old_status as Status} /> : '—'}</td><td><Badge s={r.new_status as Status} /></td><td>{r.reviewer}</td><td className="text-t2">{r.note}</td></tr>)}</tbody>
      </table></div></Card>
    </>
  )
}
