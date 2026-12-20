// 共用元件：狀態標籤、卡片、KPI、圖表框、空狀態、Evidence Drawer（規格 2.7）
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import ReactECharts from 'echarts-for-react'

export type Status = 'pending' | 'confirmed' | 'rejected' | 'model' | 'insufficient'
const STATUS: Record<Status, { t: string; c: string; i: string }> = {
  model: { t: 'AI 模型產出', c: 'text-ai border-ai/50 bg-ai/10', i: '◇' },
  confirmed: { t: '人工已確認', c: 'text-ok border-ok/50 bg-ok/10', i: '✓' },
  pending: { t: '等待審查', c: 'text-warn border-warn/50 bg-warn/10', i: '◷' },
  insufficient: { t: '證據不足', c: 'text-insuf border-insuf/50 bg-insuf/10', i: '!' },
  rejected: { t: '已駁回', c: 'text-err border-err/50 bg-err/10', i: '✕' },
}
const ST: Record<string, string> = { pending: '等待審查', confirmed: '人工已確認', rejected: '已駁回', insufficient: '證據不足', model: 'AI 模型產出' }
export function Badge({ s }: { s: Status }) {
  const x = STATUS[s]
  return <span className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium ${x.c}`}><span aria-hidden>{x.i}</span>{x.t}</span>
}

export function Card({ title, sub, right, children, className = '' }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[6px] border border-line bg-s2 p-4 ${className}`}>
      {(title || right) && <header className="mb-3 flex items-start justify-between gap-3"><div><h3 className="text-[15px] font-semibold">{title}</h3>{sub && <p className="mt-0.5 text-[12px] text-t2">{sub}</p>}</div>{right}</header>}
      {children}
    </section>
  )
}

export function KPI({ label, value, unit, note, tone = 't1', onSource }: { label: string; value: ReactNode; unit?: string; note?: ReactNode; tone?: string; onSource?: () => void }) {
  return (
    <div className="rounded-[6px] border border-line bg-s2 p-4">
      <div className="text-[12px] text-t2">{label}</div>
      <div className={`num mt-1 text-[26px] font-semibold text-${tone}`}>{value}<span className="ml-1 text-[13px] font-normal text-t2">{unit}</span></div>
      {note && <div className="mt-1 text-[11px] text-t2">{note}</div>}
      {onSource && <button onClick={onSource} className="mt-2 text-[12px] text-cyan hover:underline">查看證據 →</button>}
    </div>
  )
}

export function Chart({ title, sub, option, height = 300, foot }: { title: string; sub?: string; option: object; height?: number; foot?: ReactNode }) {
  return (
    <Card title={title} sub={sub}>
      <ReactECharts option={{ backgroundColor: 'transparent', textStyle: { color: '#A9B7C7', fontFamily: 'Inter, Noto Sans TC' }, ...option }} style={{ height }} notMerge />
      {foot && <div className="mt-2 border-t border-line pt-2 text-[11px] text-t2">{foot}</div>}
    </Card>
  )
}
export const axis = (name?: string, extra: object = {}) => ({ name, nameTextStyle: { color: '#A9B7C7' }, axisLine: { lineStyle: { color: '#233A53' } }, splitLine: { lineStyle: { color: '#16283E' } }, axisLabel: { color: '#A9B7C7' }, ...extra })

export function Empty({ title, why, next }: { title: string; why: ReactNode; next?: ReactNode }) {
  return (
    <div className="rounded-[6px] border border-dashed border-line bg-s1 p-8 text-center">
      <div className="text-[16px] font-semibold">{title}</div>
      <p className="mx-auto mt-2 max-w-xl text-[13px] text-t2">{why}</p>
      {next && <div className="mx-auto mt-3 max-w-xl text-[13px] text-t1">{next}</div>}
    </div>
  )
}

// ── Evidence Drawer：所有結論的共同入口 ──
export type Finding = {
  finding_id: string; module: string; kind: string; statement: string; method: string; as_of_date: string; confidence: number | null
  uncertainty_note: string; legal: boolean; review_status: Status; reviewer: string | null
  evidence: { evidence_id: string; quote: string; title: string; source: string; url: string; pub_date: string; license: string; page: number | null; section: string }[]
  review_log: { at: string; old_status: string | null; new_status: string; reviewer: string; note: string }[]
}
const Ctx = createContext<(f: Finding | null) => void>(() => {})
export const useEvidence = () => useContext(Ctx)
export function EvidenceProvider({ children }: { children: ReactNode }) {
  const [f, setF] = useState<Finding | null>(null)
  const loc = useLocation()
  useEffect(() => { setF(null) }, [loc.pathname, loc.search])
  useEffect(() => {
    if (!f) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setF(null) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [f])
  return (
    <Ctx.Provider value={setF}>
      {children}
      {f && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onClick={() => setF(null)}>
          <aside role="dialog" aria-label="證據" className="h-full w-full max-w-[520px] overflow-y-auto border-l border-line bg-s1 p-5" onClick={e => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between"><Badge s={f.review_status} /><button className="text-t2 hover:text-t1" onClick={() => setF(null)} aria-label="關閉">✕</button></div>
            <h2 className="text-[17px] font-semibold leading-snug">{f.statement}</h2>
            <dl className="mt-4 grid grid-cols-[88px_1fr] gap-y-2 text-[13px]">
              <dt className="text-t2">方法</dt><dd>{f.method}</dd>
              <dt className="text-t2">資料截止日</dt><dd className="num">{f.as_of_date}</dd>
              <dt className="text-t2">信心</dt><dd className="num">{f.confidence == null ? '未量化' : f.confidence.toFixed(2)}</dd>
              <dt className="text-t2">不確定性</dt><dd className="text-warn">{f.uncertainty_note}</dd>
              <dt className="text-t2">編號</dt><dd className="num text-t2">{f.finding_id}</dd>
            </dl>
            <h3 className="mt-5 mb-2 text-[13px] font-semibold text-t2">證據（逐字引自來源）</h3>
            {f.evidence.map(e => (
              <div key={e.evidence_id} className="mb-3 rounded-[6px] border border-line bg-s2 p-3">
                <blockquote className="num border-l-2 border-cyan pl-3 text-[12px] whitespace-pre-wrap">{e.quote}</blockquote>
                <div className="mt-2 text-[12px] text-t2">{e.title}・{e.source}{e.pub_date && `・${e.pub_date}`}{e.page != null && `・第 ${e.page} 頁`}{e.license && `・授權 ${e.license === 'own' ? '本平台自產' : e.license}`}</div>
                {e.url && <a className="text-[12px] text-cyan hover:underline" href={e.url} target="_blank" rel="noreferrer">開啟原始來源 ↗</a>}
              </div>
            ))}
            <h3 className="mt-5 mb-2 text-[13px] font-semibold text-t2">審核紀錄</h3>
            <ol className="space-y-1 text-[12px]">{f.review_log.map((r, i) => <li key={i} className="num text-t2">{r.at.replace('T', ' ')}　{ST[r.old_status ?? ''] ?? '—'} → <span className="text-t1">{ST[r.new_status] ?? r.new_status}</span>　{r.reviewer}　{r.note}</li>)}</ol>
          </aside>
        </div>
      )}
    </Ctx.Provider>
  )
}
