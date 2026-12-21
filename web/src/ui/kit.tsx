// 共用元件：狀態標籤、卡片、KPI、圖表框、空狀態、Evidence Drawer（規格 2.7）
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import ReactECharts from './lazychart'
import { provProblems, provLine, type Prov } from './prov'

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

/** 可點的表格列：滑鼠與鍵盤（Enter／空白鍵）都能用 */
export const rowClick = (fn: () => void) => ({ tabIndex: 0, onClick: fn, onKeyDown: (e: { key: string; preventDefault: () => void }) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn() } } })

export function Card({ title, sub, right, children, className = '' }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[6px] border border-line bg-s2 p-4 ${className}`}>
      {(title || right) && <header className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2"><div className="min-w-0"><h2 className="text-[15px] font-semibold">{title}</h2>{sub && <p className="mt-0.5 text-[12px] text-t2">{sub}</p>}</div>{right && <div className="min-w-0 max-w-full">{right}</div>}</header>}
      {children}
    </section>
  )
}

export function KPI({ label, value, unit, note, tone = 't1', onSource, at }: { label: string; value: ReactNode; unit?: string; note?: ReactNode; tone?: string; onSource?: () => void; at?: [string, number] }) {
  // at＝[資料檔裡的位置, 原始值]：讓驗收程式比對畫面數字和資料檔是否相同
  const p = useContext(ProvCtx) as Prov | null
  return (
    <div className="rounded-[6px] border border-line bg-s2 p-4">
      <div className="text-[12px] text-t2">{label}</div>
      <div className={`num mt-1 text-[26px] font-semibold text-${tone}`}><span {...(at && p ? { 'data-art': p.artifact_id, 'data-path': at[0], 'data-v': at[1] } : {})}>{value}</span><span className="ml-1 text-[13px] font-normal text-t2">{unit}</span></div>
      {note && <div className="mt-1 text-[11px] text-t2">{note}</div>}
      {onSource && <button onClick={onSource} className="mt-2 text-[12px] text-cyan hover:underline">查看證據 →</button>}
    </div>
  )
}

const ProvCtx = createContext<unknown>(null)
/** 指定這一區圖表的資料出處；Chart 會自動把出處印在圖下方 */
export const WithProv = ProvCtx.Provider
/** 圖表下方的出處行：來源、取得日、資料檔代號、程式版本 */
export function ChartSource({ prov }: { prov?: unknown }) {
  const ctx = useContext(ProvCtx), p = prov ?? ctx
  if (!p || provProblems(p).length) return <div role="alert" className="mt-2 text-[11px] text-err">來源不完整，請勿引用這張圖</div>
  const x = p as Prov, names = [...new Set(x.inputs.map(i => (i.note?.includes('鏡像') ? 'USPTO，經 ' : '') + new URL(i.source_url).hostname.replace(/^www\./, '') + (i.note?.includes('鏡像') ? ' 鏡像' : '')))].join('、')
  return <div data-chart-source className="mt-2 border-t border-line pt-2 text-[11px] text-t2">來源 {names}・取得 <span className="num">{x.inputs[0].retrieved}</span>・<span className="num">{x.artifact_id}・{x.code_version.slice(0, 11)}</span></div>
}
export function Chart({ title, sub, option, height = 300, foot, prov, alt, minWidth }: { title: string; sub?: string; option: object; height?: number; foot?: ReactNode; prov?: unknown; alt?: string; minWidth?: number }) {
  return (
    <Card title={title} sub={sub}>
      <div className={minWidth ? 'overflow-x-auto' : undefined} tabIndex={minWidth ? 0 : undefined} role="img" aria-label={alt ?? `${title}${sub ? '。' + sub : ''}`}><div style={{ minWidth }}>
        <ReactECharts option={{ backgroundColor: 'transparent', textStyle: { color: '#A9B7C7', fontFamily: 'Inter, Noto Sans TC' }, ...option }} style={{ height }} notMerge />
      </div></div>
      {foot && <div className="mt-2 border-t border-line pt-2 text-[11px] text-t2">{foot}</div>}
      <ChartSource prov={prov} />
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

// ── Artifact 契約元件（計劃書 V2 §2.4、§5.1）──
export type { Prov }

/** 來源徽章：來源 · 取得日 · 版本。provenance 不完整就顯示紅色警示，不顯示內容 */
export function SourceBadge({ prov }: { prov: unknown }) {
  const bad = provProblems(prov)
  if (bad.length) return <span role="alert" className="inline-flex rounded-[6px] border border-err/60 bg-err/10 px-2 py-0.5 text-[11px] text-err">來源不完整（缺 {bad.join('、')}），不顯示</span>
  const p = prov as Prov
  return <span title={`產生於 ${p.generated_at.replace('T', ' ')}（${p.runner ?? ''}）`} className="num inline-block max-w-full truncate align-bottom rounded-[6px] border border-line bg-s1 px-2 py-0.5 text-[11px] text-t2">📄 {provLine(p)}</span>
}

/** 包住任何顯示數字的區塊：provenance 缺欄位就整塊拒絕顯示 */
export function Sourced({ prov, children }: { prov: unknown; children: ReactNode }) {
  const bad = provProblems(prov)
  if (bad.length) return <Empty title="這一區不顯示：資料來源不完整" why={`Artifact 缺少 ${bad.join('、')}。依真實性標準 A1，沒有完整來源的數字不上畫面。`} />
  return <>{children}</>
}

/** 方法抽屜＋限制（每頁固定在下方） */
export function MethodLimits({ prov, method, limits }: { prov: unknown; method?: ReactNode; limits?: ReactNode[] }) {
  const bad = provProblems(prov); if (bad.length) return null
  const p = prov as Prov
  return (
    <div className="space-y-2">
      <details className="rounded-[6px] border border-line bg-s2 p-3 text-[13px]">
        <summary className="cursor-pointer font-semibold">如何計算（方法、參數、程式版本）</summary>
        <div className="mt-2 space-y-2 text-t2">
          {method && <div className="text-t1">{method}</div>}
          <p>{p.method}</p>
          {p.params && <p className="num text-[12px]">參數：{Object.entries(p.params).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join('；')}</p>}
          <p className="num text-[12px]">重現：<code className="rounded bg-s1 px-1">{p.producer}</code>　程式版本 {p.code_version}　產生於 {p.generated_at.replace('T', ' ')}（{p.runner}）</p>
          <ul className="list-disc pl-5 text-[12px]">{p.inputs.map((i, k) => <li key={k}><a className="text-cyan hover:underline" href={i.source_url} target="_blank" rel="noreferrer">{i.name}</a>・取得 {i.retrieved}・{i.license}{i.version && `・${i.version}`}{i.sha256 && <span className="num">・SHA-256 {i.sha256.slice(0, 12)}…</span>}</li>)}</ul>
        </div>
      </details>
      <div data-limits className="rounded-[6px] border border-warn/40 bg-warn/5 p-3 text-[13px]">
        <div className="font-semibold text-warn">限制</div>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-t2">{[...(limits ?? []), ...p.limitations].map((l, i) => <li key={i}>{l}</li>)}</ul>
      </div>
    </div>
  )
}

/** 問題—證據—決策版型：標題是問句；左＝問題與關鍵數字（含基準），中＝證據，右＝決策 */
export function QED({ question, prov, q, e, d, method, limits }: { question: string; prov: unknown; q: ReactNode; e: ReactNode; d: ReactNode; method?: ReactNode; limits?: ReactNode[] }) {
  return (
    <Sourced prov={prov}><ProvCtx.Provider value={prov}>
      <div className="space-y-3" data-frame>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[20px] font-semibold">{question}</h2>
          <SourceBadge prov={prov} />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[300px_minmax(0,1fr)_300px]">
          <section aria-label="問題" className="space-y-3"><div className="text-[11px] font-semibold tracking-[.14em] text-t2">問題 QUESTION</div>{q}</section>
          <section aria-label="證據" className="min-w-0 space-y-3"><div className="text-[11px] font-semibold tracking-[.14em] text-t2">證據 EVIDENCE</div>{e}</section>
          <section aria-label="決策" className="space-y-3"><div className="text-[11px] font-semibold tracking-[.14em] text-t2">決策 DECISION</div>{d}</section>
        </div>
        <MethodLimits prov={prov} method={method} limits={limits} />
      </div>
    </ProvCtx.Provider></Sourced>
  )
}

/** 畫面上的數字：data-art 讓 CI 比對「畫面值＝Artifact 值」 */
export function Num({ art, path, v, fmt }: { art: string; path: string; v: number; fmt?: (x: number) => string }) {
  return <span className="num" data-art={art} data-path={path} data-v={v}>{fmt ? fmt(v) : v.toLocaleString()}</span>
}

/** 一般頁面版型：問句標題 → 答案與決策（先講結論）→ 證據（全寬）→ 方法與限制。provenance 不完整就整頁不顯示 */
export function Frame({ question, prov, answer, decision, limits, children }: { question: string; prov: unknown; answer: ReactNode; decision: ReactNode; limits?: ReactNode[]; children: ReactNode }) {
  return (
    <Sourced prov={prov}><ProvCtx.Provider value={prov}>
      <div className="space-y-4" data-frame>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[20px] font-semibold">{question}</h2><SourceBadge prov={prov} /></div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <section aria-label="答案" className="rounded-[6px] border border-cyan/40 bg-cyan/5 p-4"><div className="mb-1 text-[12px] font-semibold text-cyan">答案</div><div className="space-y-1 text-[15px] leading-7">{answer}</div></section>
          <section aria-label="決策" className="rounded-[6px] border border-warn/40 bg-warn/5 p-4"><div className="mb-1 text-[12px] font-semibold text-warn">所以該怎麼做</div><div className="space-y-1 text-[14px] leading-7">{decision}</div></section>
        </div>
        <section aria-label="證據" className="space-y-4"><h2 className="text-[13px] font-semibold text-t2">證據</h2>{children}</section>
        <MethodLimits prov={prov} limits={limits} />
      </div>
    </ProvCtx.Provider></Sourced>
  )
}
