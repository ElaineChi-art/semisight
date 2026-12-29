// 專利研究助理（P3 旗艦功能）：輸入主題 → AI 理解範圍 → 多語關鍵詞＋CPC → 真實檢索 → AI 分析（每句可追到專利號）
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import ReactECharts from '../ui/lazychart'
import { Sparkles, Search as SearchIcon, Check, RotateCcw, Copy, Plus, X, FolderOpen, Download, ExternalLink, ChevronRight, Loader2, GitCompare, Trash2 } from 'lucide-react'
import { PageHead } from '../layout'
import { Badge, ChartSource, MethodLimits, SourceBadge } from '../ui/kit'
import { loadEngine, search, abstracts, ai, cpcCount, gp, tok, type Plan, type Brief, type Hit, type Filters } from '../research'
import type { P3Index } from '../data'
import { useSearchParams } from 'react-router-dom'

const EXAMPLES = ['CoWoS 先進封裝', 'HBM 混合鍵合', '扇出型面板級封裝', '玻璃基板封裝', '共同封裝光學 CPO', '晶背供電']
const LANGS: [keyof Plan['concepts'][0], string][] = [['en', '英文'], ['zh_tw', '繁中'], ['zh_cn', '簡中'], ['ja', '日文'], ['de', '德文'], ['ko', '韓文']]
const STL = ['審查中', '已核准', '已放棄']
type Project = { id: string; topic: string; plan: Plan; on: Record<string, boolean>; cpcOn: Record<string, boolean>; extra: string[]; brief?: Brief; at: string }
const PK = 'semisight-research-v1'
const loadProjects = (): Project[] => { try { return JSON.parse(localStorage.getItem(PK) || '[]') } catch { return [] } }

function Step({ n, t, on, done }: { n: number; t: string; on: boolean; done: boolean }) {
  return <div className={`flex items-center gap-2 ${on ? 'text-t1' : 'text-t2'}`}><span className={`grid h-6 w-6 place-items-center rounded-full border text-[12px] ${done ? 'border-ok bg-ok/15 text-ok' : on ? 'border-cyan text-cyan' : 'border-line'}`}>{done ? <Check size={13} /> : n}</span><span className="text-[13px]">{t}</span></div>
}
function Panel({ n, title, sub, right, children }: { n?: number; title: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode }) {
  return <section className="rounded-[10px] border border-line bg-s2/80 p-5 shadow-[0_1px_0_rgba(255,255,255,.03)_inset]">
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3"><div className="flex items-start gap-3">{n && <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-cyan/15 text-[13px] font-semibold text-cyan">{n}</span>}<div><h2 className="text-[16px] font-semibold">{title}</h2>{sub && <p className="mt-0.5 text-[12px] text-t2">{sub}</p>}</div></div>{right}</header>
    {children}
  </section>
}
const Chip = ({ children, on = true, onClick, title }: { children: ReactNode; on?: boolean; onClick?: () => void; title?: string }) =>
  <button type="button" title={title} onClick={onClick} disabled={!onClick} className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[12px] transition ${on ? 'border-cyan/50 bg-cyan/10 text-t1' : 'border-line text-t2 line-through opacity-70'} ${onClick ? 'hover:border-cyan' : 'cursor-default'}`}>{children}</button>

function hl(text: string, terms: string[]) {
  const ws = new Set(terms.flatMap(tok)); if (!ws.size) return text
  return text.split(/(\b[\w-]+\b)/).map((p, i) => ws.has(tok(p)[0] ?? '') ? <mark key={i} className="rounded bg-cyan/20 px-0.5 text-t1">{p}</mark> : p)
}

export default function Research() {
  const [topic, setTopic] = useState(''); const [hint, setHint] = useState(''); const [fix, setFix] = useState(false)
  const [plan, setPlan] = useState<Plan | null>(null); const [model, setModel] = useState('')
  const [ok, setOk] = useState(false); const [busy, setBusy] = useState(''); const [err, setErr] = useState('')
  const [on, setOn] = useState<Record<string, boolean>>({}); const [cpcOn, setCpcOn] = useState<Record<string, boolean>>({}); const [extra, setExtra] = useState<string[]>([]); const [add, setAdd] = useState('')
  const [eng, setEng] = useState<{ idx: P3Index } | null>(null); const [engErr, setEngErr] = useState('')
  const [f, setF] = useState<Filters>({ y0: 2021, y1: 2026, status: [0, 1, 2], cc: '', owner: -1 })
  const [abs, setAbs] = useState<Record<number, string>>({}); const [page, setPage] = useState(1)
  const [brief, setBrief] = useState<Brief | null>(null); const [briefModel, setBriefModel] = useState('')
  const [pick, setPick] = useState<number[]>([]); const [projects, setProjects] = useState<Project[]>(loadProjects); const [pid, setPid] = useState('')
  const top = useRef<HTMLDivElement>(null)

  const [sp] = useSearchParams()
  useEffect(() => { const q = sp.get('q'); if (q && !plan && !busy) { setTopic(q); runPlan(q) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadEngine().then(e => setEng({ idx: e.idx })).catch(e => setEngErr('檢索索引載入失敗：' + e.message)) }, [])
  const res = useMemo(() => eng && plan && ok ? search(plan, on, cpcOn, extra, f) : null, [eng, plan, ok, on, cpcOn, extra, f])
  const shown = res ? res.hits.slice(0, page * 20) : []
  useEffect(() => { if (shown.length) abstracts(shown.map(h => h.i)).then(m => setAbs(a => ({ ...a, ...m }))) }, [res, page]) // eslint-disable-line react-hooks/exhaustive-deps

  async function runPlan(t: string, more = '') {
    if (!t.trim()) return
    setErr(''); setBusy('AI 正在理解你的主題、產生多語關鍵詞與 CPC 分類…（新主題約 10–30 秒）'); setOk(false); setBrief(null); setPick([]); setPage(1); setExtra([])
    try {
      const r = await ai<Plan>('plan', more ? `${t}\n（使用者補充：${more}）` : t)
      const p = r.data; p.concepts = (p.concepts || []).filter(c => c.en?.length); p.cpc = (p.cpc || []).filter(c => /^[A-H]\d\d[A-Z]\d+\/\d+$/.test(c.code.replace(/\s/g, '')))
      setPlan(p); setModel(r.model); setOn({}); setCpcOn({}); setPid(''); setFix(false); setHint('')
    } catch (e) { setErr((e as Error).message) } finally { setBusy('') }
  }
  async function runBrief() {
    if (!res || !eng || !plan) return
    const ids = res.hits.slice(0, 40).map(h => h.i)
    setBusy('AI 正在閱讀前 40 件專利、分群並比較競爭者…（新主題約 1–2 分鐘；上方範例主題可立即查看）'); setErr('')
    try {
      const m = await abstracts(ids); setAbs(a => ({ ...a, ...m }))
      const lines = ids.map(i => { const r = eng.idx.rows[i]; return `${r[1] || r[0]}｜${eng.idx.owners[r[3]]}｜${r[4]}｜${r[2]}｜${(m[i] || '（無摘要，審查中案件）').slice(0, 420)}` })
      const r = await ai<Brief>('brief', `主題：${plan.title_zh}\n${lines.join('\n')}`)
      const valid = new Set(ids.map(i => eng.idx.rows[i][1] || eng.idx.rows[i][0]))
      const b = r.data; const clean = (a: string[]) => (a || []).map(String).filter(x => valid.has(x))
      b.clusters = (b.clusters || []).map(c => ({ ...c, ids: clean(c.ids) })).filter(c => c.ids.length)
      b.compare = (b.compare || []).map(c => ({ ...c, ids: clean(c.ids) }))
      setBrief(b); setBriefModel(r.model); setTimeout(() => document.getElementById('brief')?.scrollIntoView({ behavior: 'smooth' }), 120)
    } catch (e) { setErr((e as Error).message) } finally { setBusy('') }
  }
  function save() {
    if (!plan) return
    const p: Project = { id: pid || Date.now().toString(36), topic, plan, on, cpcOn, extra, brief: brief ?? undefined, at: new Date().toLocaleString('zh-TW') }
    const L = [p, ...projects.filter(x => x.id !== p.id)].slice(0, 30); setProjects(L); setPid(p.id); localStorage.setItem(PK, JSON.stringify(L))
  }
  function open(p: Project) { setTopic(p.topic); setPlan(p.plan); setOn(p.on); setCpcOn(p.cpcOn); setExtra(p.extra); setBrief(p.brief ?? null); setPid(p.id); setOk(true); setPage(1); setPick([]); setModel('') }
  function del(id: string) { const L = projects.filter(x => x.id !== id); setProjects(L); localStorage.setItem(PK, JSON.stringify(L)) }
  function exportMd() {
    if (!plan || !res || !eng) return
    const R = eng.idx.rows, O = eng.idx.owners
    const md = [`# 專利研究報告：${plan.title_zh}`, `產出：SemiSight 專利研究助理｜${new Date().toLocaleString('zh-TW')}｜資料：USPTO 2021 年後美國申請案（封裝相關）`, '',
      '## 技術範圍（AI 理解，經使用者確認）', plan.scope, '', '## 檢索式', '```', plan.query, '```', '',
      '## 使用的英文關鍵詞', ...plan.concepts.map(c => `- ${c.name_zh}：${c.en.filter(t => on[t] !== false).join(' / ')}`), ...(extra.length ? [`- 追加：${extra.join(' / ')}`] : []),
      '', '## CPC 分類', ...plan.cpc.filter(c => cpcOn[c.code] !== false).map(c => `- ${c.code} ${c.desc_zh}（本庫 ${cpcCount(c.code)} 件）`),
      '', `## 檢索結果：共 ${res.hits.length} 件（前 30 件）`, '| 專利／申請號 | 權利人 | 年 | 狀態 | 標題 |', '|---|---|---|---|---|',
      ...res.hits.slice(0, 30).map(h => { const r = R[h.i]; return `| ${r[1] ? 'US' + r[1] : r[0]} | ${O[r[3]]} | ${r[4]} | ${STL[r[6]]} | ${r[2]} |` }),
      ...(brief ? ['', '## AI 分析（僅根據上列專利；需人工複核）', brief.overview, '', '### 技術群集', ...brief.clusters.map(c => `- **${c.name_zh}**：${c.summary_zh}（${c.ids.join('、')}）`),
        '', '### 競爭者比較', ...brief.compare.map(c => `- **${c.owner}**：${c.focus_zh}（${c.ids.join('、')}）`), '', `### 後續建議（推論）`, brief.gaps] : [])].join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = `專利研究_${plan.title_zh}.md`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1500)
  }

  const step = !plan ? 1 : !ok ? 2 : !brief ? 3 : 4
  const R = eng?.idx.rows, O = eng?.idx.owners
  const facets = useMemo(() => {
    if (!res || !R) return null
    const y: Record<number, number> = {}, ow: Record<number, number> = {}, cc: Record<string, number> = {}
    res.hits.forEach(h => { const r = R[h.i]; y[r[4]] = (y[r[4]] || 0) + 1; ow[r[3]] = (ow[r[3]] || 0) + 1; if (r[7]) cc[r[7]] = (cc[r[7]] || 0) + 1 })
    return { y, ow: Object.entries(ow).sort((a, b) => b[1] - a[1]).slice(0, 8), cc: Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 6) }
  }, [res, R])
  const idToRow = useMemo(() => { const m: Record<string, number> = {}; if (res && R) res.hits.slice(0, 40).forEach(h => { m[R[h.i][1] || R[h.i][0]] = h.i }); return m }, [res, R])

  const [nDocs, setNDocs] = useState(0), [prov, setProv] = useState<unknown>(null)
  useEffect(() => { loadEngine().then(e => { setNDocs(e.voc.n); setProv((e.voc as { provenance?: unknown }).provenance) }).catch(() => {}) }, [])
  return (
    <div ref={top} className="mx-auto max-w-[1280px] space-y-5">
      <PageHead en="AI Patent Research Assistant" title="AI 專利研究助理" sub={<>輸入技術主題（中文或英文），AI 產生多語檢索式與 CPC 分類，直接在 <b className="num text-t1">{nDocs ? nDocs.toLocaleString() : '…'}</b> 件美國封裝專利中檢索、分群、比較競爭者。每個結論都附專利號。</>} right={prov ? <SourceBadge prov={prov} /> : undefined} />

      {/* 1. 輸入 */}
      <section className="relative overflow-hidden rounded-[14px] border border-line bg-[radial-gradient(1200px_300px_at_20%_-20%,rgba(32,199,247,.18),transparent),radial-gradient(800px_300px_at_90%_120%,rgba(155,138,251,.16),transparent)] bg-s1 p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-t2"><Step n={1} t="理解主題" on={step === 1} done={step > 1} /><ChevronRight size={14} /><Step n={2} t="確認範圍與關鍵詞" on={step === 2} done={step > 2} /><ChevronRight size={14} /><Step n={3} t="檢索結果" on={step === 3} done={step > 3} /><ChevronRight size={14} /><Step n={4} t="AI 分析報告" on={step === 4} done={false} /></div>
        <form onSubmit={e => { e.preventDefault(); runPlan(topic) }} className="mt-5 flex flex-col gap-2 sm:flex-row">
          <label className="relative flex-1"><SearchIcon size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-t2" />
            <input aria-label="技術主題" value={topic} onChange={e => setTopic(e.target.value)} placeholder="例如：CoWoS 中介層散熱、HBM 混合鍵合、玻璃基板…" className="h-14 w-full rounded-[10px] border border-line bg-bg/70 pl-12 pr-4 text-[16px] outline-none placeholder:text-t2/70 focus:border-cyan" /></label>
          <button disabled={!!busy || !topic.trim()} className="flex h-14 items-center justify-center gap-2 rounded-[10px] bg-gradient-to-r from-cyan to-blue px-6 text-[15px] font-semibold text-bg disabled:opacity-50"><Sparkles size={17} />AI 產生檢索策略</button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-t2">試試看：{EXAMPLES.map(x => <button key={x} onClick={() => { setTopic(x); runPlan(x) }} disabled={!!busy} className="rounded-full border border-line px-3 py-1 hover:border-cyan hover:text-t1">{x}</button>)}</div>
        {busy && <div className="mt-4 flex items-center gap-2 text-[13px] text-cyan"><Loader2 size={16} className="animate-spin" />{busy}</div>}
        {err && <div className="mt-4 rounded-[8px] border border-err/40 bg-err/10 px-3 py-2 text-[13px] text-err">{err}</div>}
        {engErr && <div className="mt-4 rounded-[8px] border border-warn/40 bg-warn/10 px-3 py-2 text-[13px] text-warn">{engErr}</div>}
      </section>

      {!plan && projects.length > 0 && <Panel title={<span className="flex items-center gap-2"><FolderOpen size={17} />我的研究專案</span>} sub="存在這台裝置的瀏覽器，不會上傳">
        <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{projects.map(p => <li key={p.id} className="flex items-start justify-between gap-2 rounded-[8px] border border-line bg-s1 p-3"><button onClick={() => open(p)} className="text-left"><div className="font-medium">{p.plan.title_zh}</div><div className="text-[12px] text-t2">{p.topic}・{p.at}{p.brief ? '・含 AI 分析' : ''}</div></button><button onClick={() => del(p.id)} aria-label="刪除" className="text-t2 hover:text-err"><Trash2 size={15} /></button></li>)}</ul>
      </Panel>}

      {/* 2. 確認範圍 */}
      {plan && <Panel n={2} title="請確認 AI 理解的技術範圍符合你的原意" sub={<span className="flex items-center gap-2"><Badge s="model" />{model && `模型：${model}`}</span>}
        right={!ok && <div className="flex gap-2"><button onClick={() => setFix(v => !v)} className="flex items-center gap-1 rounded-[8px] border border-line px-3 py-2 text-[13px] hover:border-warn"><RotateCcw size={14} />這和我想的不太一樣</button><button onClick={() => { setOk(true); setPage(1); setTimeout(() => document.getElementById('res')?.scrollIntoView({ behavior: 'smooth' }), 120) }} className="flex items-center gap-1 rounded-[8px] bg-ok px-4 py-2 text-[13px] font-semibold text-bg"><Check size={15} />正確，開始檢索</button></div>}>
        <div className="rounded-[8px] border border-ai/30 bg-ai/5 p-4"><div className="text-[13px] text-t2">主題</div><div className="mt-0.5 text-[18px] font-semibold">{plan.title_zh}</div><p className="mt-2 leading-7">{plan.scope}</p></div>
        {fix && <form onSubmit={e => { e.preventDefault(); runPlan(topic, hint) }} className="mt-3 flex flex-col gap-2 sm:flex-row"><input aria-label="補充說明" value={hint} onChange={e => setHint(e.target.value)} placeholder="補充說明你要的方向，例如：只要散熱結構、不要製程方法" className="h-11 flex-1 rounded-[8px] border border-line bg-bg/60 px-3 outline-none focus:border-warn" /><button disabled={!hint.trim() || !!busy} className="rounded-[8px] bg-warn px-4 text-[13px] font-semibold text-bg disabled:opacity-50">幫我釐清方向</button></form>}

        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <h3 className="mb-2 text-[14px] font-semibold">多語關鍵詞擴展</h3>
            <div tabIndex={0} className="overflow-x-auto rounded-[8px] border border-line"><table className="w-full min-w-[760px] table-fixed text-[13px]"><colgroup><col className="w-[110px]" /><col className="w-[34%]" /><col /><col /><col /><col /><col /></colgroup><thead className="bg-s1 text-left text-t2"><tr><th className="px-3 py-2">技術概念</th>{LANGS.map(([, l]) => <th key={l} className="px-3 py-2">{l}</th>)}</tr></thead>
              <tbody>{plan.concepts.map(c => <tr key={c.name_zh} className="border-t border-line align-top"><td className="px-3 py-2 font-medium">{c.name_zh}</td>{LANGS.map(([k]) => <td key={k} className="px-3 py-2"><div className={`flex flex-wrap gap-1 ${k === 'en' ? '' : 'flex-col gap-0.5 text-[12.5px] leading-5'}`}>{(c[k] as string[] || []).map(t => k === 'en' ? <Chip key={t} on={on[t] !== false} onClick={() => setOn(o => ({ ...o, [t]: o[t] === false }))} title="點一下停用／啟用">{t}</Chip> : <span key={t} className="text-t2">{t}</span>)}</div></td>)}</tr>)}</tbody></table></div>
            <p className="mt-2 text-[12px] text-t2">本庫是美國專利（英文），檢索使用英文詞；點英文詞可停用。其他語言供台灣、中國、日本、歐洲、韓國資料庫使用。</p>
            <div className="mt-4"><div className="mb-1 flex items-center justify-between"><h3 className="text-[14px] font-semibold">布林檢索式</h3><button onClick={() => navigator.clipboard.writeText(plan.query)} className="flex items-center gap-1 text-[12px] text-cyan hover:underline"><Copy size={13} />複製到其他專利資料庫</button></div>
              <pre className="whitespace-pre-wrap break-words rounded-[8px] border border-line bg-bg/70 p-3 font-mono text-[12.5px] leading-6 text-ok">{plan.query}</pre></div>
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-[14px] font-semibold">技術分類建議（CPC）</h3>
            <ul className="space-y-2">{plan.cpc.map(c => { const n = eng ? cpcCount(c.code) : 0; const act = cpcOn[c.code] !== false; return <li key={c.code} className={`rounded-[8px] border p-3 ${act ? 'border-line bg-s1' : 'border-line/50 opacity-60'}`}>
              <div className="flex items-center justify-between gap-2"><button onClick={() => setCpcOn(o => ({ ...o, [c.code]: o[c.code] === false }))} className="flex items-center gap-2"><span className={`grid h-4 w-4 place-items-center rounded border ${act ? 'border-cyan bg-cyan text-bg' : 'border-line'}`}>{act && <Check size={11} />}</span><span className="font-mono text-[13px] text-cyan">{c.code}</span></button>
                <span className={`text-[11px] ${n ? 'text-t2' : 'text-warn'}`}>{eng ? (n ? `本庫 ${n.toLocaleString()} 件` : '本庫查無，代碼可能有誤') : '…'}</span></div>
              <div className="mt-1 text-[13px]">{c.desc_zh}</div><div className="text-[12px] text-t2">{c.why}</div></li> })}</ul>
            <p className="mt-2 text-[12px] text-t2">CPC 由 AI 建議，件數為本平台資料庫實際計數，可用來驗證代碼是否真實存在。</p>
          </div>
        </div>
      </Panel>}

      {/* 3. 結果 */}
      {plan && ok && <div id="res" className="scroll-mt-4" />}
      {plan && ok && <Panel n={3} title={res ? <>檢索結果：共 <span className="num text-cyan">{res.hits.length.toLocaleString()}</span> 件</> : '載入索引中…'}
        sub={res && <>規則：至少符合 {res.need} 個技術概念（共 {res.groups} 個），或符合 CPC 加 1 個概念；排序＝符合概念數 → 關鍵詞稀有度 → 年份。{res.relaxed && <b className="text-warn"> 嚴格條件查無結果，已自動放寬為至少 1 個概念。</b>}</>}
        right={<div className="flex flex-wrap gap-2"><button onClick={save} className="flex items-center gap-1 rounded-[8px] border border-line px-3 py-2 text-[13px] hover:border-cyan"><FolderOpen size={14} />{pid ? '已存專案（更新）' : '存成專案'}</button><button onClick={exportMd} className="flex items-center gap-1 rounded-[8px] border border-line px-3 py-2 text-[13px] hover:border-cyan"><Download size={14} />匯出報告</button>
          <button onClick={runBrief} disabled={!!busy || !res?.hits.length} className="flex items-center gap-1 rounded-[8px] bg-ai px-4 py-2 text-[13px] font-semibold text-bg disabled:opacity-50"><Sparkles size={14} />AI 分析前 40 件</button></div>}>
        {res && facets && R && O && <>
          <div className="mb-4 rounded-[8px] border border-dashed border-line p-3"><div className="mb-2 text-[13px] text-t2">結果不符合預期？加一點關鍵詞試試（英文）</div>
            <div className="flex flex-wrap items-center gap-1.5">{plan.refine?.filter(t => !extra.includes(t)).map(t => <button key={t} onClick={() => setExtra(x => [...x, t])} className="flex items-center gap-1 rounded-full border border-line px-2.5 py-0.5 text-[12px] hover:border-cyan"><Plus size={12} />{t}</button>)}
              {extra.map(t => <span key={t} className="flex items-center gap-1 rounded-full border border-warn/60 bg-warn/10 px-2.5 py-0.5 text-[12px]">必須含：{t}<button onClick={() => setExtra(x => x.filter(y => y !== t))} aria-label="移除"><X size={12} /></button></span>)}
              <form onSubmit={e => { e.preventDefault(); if (add.trim()) { setExtra(x => [...x, add.trim()]); setAdd('') } }} className="flex"><input aria-label="自訂關鍵詞" value={add} onChange={e => setAdd(e.target.value)} placeholder="自訂關鍵詞" className="h-7 w-32 rounded-full border border-line bg-bg/60 px-3 text-[12px] outline-none focus:border-cyan" /></form></div></div>

          <div className="mb-4 grid gap-3 lg:grid-cols-3">
            <div className="rounded-[8px] border border-line bg-s1 p-3"><div className="text-[12px] text-t2">年份分布（申請／優先權年）</div>
              <ReactECharts style={{ height: 120 }} option={{ grid: { left: 30, right: 8, top: 10, bottom: 20 }, tooltip: { trigger: 'axis' }, xAxis: { type: 'category', data: Object.keys(facets.y), axisLabel: { color: '#A9B7C7' }, axisLine: { lineStyle: { color: '#233A53' } } }, yAxis: { type: 'value', axisLabel: { color: '#A9B7C7' }, splitLine: { lineStyle: { color: '#16283E' } } }, series: [{ type: 'bar', data: Object.values(facets.y), barWidth: 14, itemStyle: { color: '#20C7F7', borderRadius: [4, 4, 0, 0] } }] }} /><ChartSource prov={prov} /></div>
            <div className="rounded-[8px] border border-line bg-s1 p-3"><div className="mb-1 text-[12px] text-t2">主要權利人（點選篩選）</div>
              <ul className="space-y-1 text-[12.5px]">{facets.ow.map(([k, n]) => <li key={k}><button onClick={() => setF(x => ({ ...x, owner: x.owner === +k ? -1 : +k }))} className={`flex w-full items-center gap-2 ${f.owner === +k ? 'text-cyan' : ''}`}><span className="w-28 truncate text-left">{O[+k]}</span><span className="h-1.5 flex-1 rounded bg-s3"><span className="block h-1.5 rounded bg-blue" style={{ width: `${n / facets.ow[0][1] * 100}%` }} /></span><span className="num w-10 text-right">{n}</span></button></li>)}</ul></div>
            <div className="rounded-[8px] border border-line bg-s1 p-3"><div className="mb-1 text-[12px] text-t2">篩選</div>
              <div className="flex flex-wrap gap-1.5 text-[12px]">{STL.map((s, k) => <Chip key={s} on={f.status.includes(k)} onClick={() => setF(x => ({ ...x, status: x.status.includes(k) ? x.status.filter(y => y !== k) : [...x.status, k] }))}>{s}</Chip>)}</div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]"><Chip on={!f.cc} onClick={() => setF(x => ({ ...x, cc: '' }))}>全部國別</Chip>{facets.cc.map(([c, n]) => <Chip key={c} on={f.cc === c} onClick={() => setF(x => ({ ...x, cc: x.cc === c ? '' : c }))}>{c} {n}</Chip>)}</div>
              <div className="mt-2 flex items-center gap-2 text-[12px] text-t2">年份 <select aria-label="起始年" value={f.y0} onChange={e => setF(x => ({ ...x, y0: +e.target.value }))} className="rounded border border-line bg-bg px-1">{[2021, 2022, 2023, 2024, 2025, 2026].map(y => <option key={y}>{y}</option>)}</select>–<select aria-label="結束年" value={f.y1} onChange={e => setF(x => ({ ...x, y1: +e.target.value }))} className="rounded border border-line bg-bg px-1">{[2021, 2022, 2023, 2024, 2025, 2026].map(y => <option key={y}>{y}</option>)}</select></div></div>
          </div>

          {pick.length > 0 && <div className="sticky top-2 z-10 mb-3 flex items-center justify-between rounded-[8px] border border-cyan/50 bg-s1/95 px-3 py-2 text-[13px] backdrop-blur"><span><GitCompare size={14} className="mr-1 inline" />已選 {pick.length} 件比對（最多 4 件）</span><button onClick={() => setPick([])} className="text-t2 hover:text-t1">清除</button></div>}
          {pick.length > 1 && <div tabIndex={0} className="mb-4 overflow-x-auto rounded-[8px] border border-line"><table className="w-full min-w-[720px] text-[12.5px]"><tbody>
            {(['專利', '權利人', '年份', '狀態', '符合概念', '摘要'] as const).map(lab => <tr key={lab} className="border-t border-line align-top first:border-0"><th className="w-24 bg-s1 px-3 py-2 text-left font-medium text-t2">{lab}</th>{pick.map(i => { const r = R[i]; const h = res.hits.find(x => x.i === i); return <td key={i} className="px-3 py-2">{lab === '專利' ? <><div className="font-mono text-cyan">{r[1] ? 'US' + r[1] : r[0]}</div><div className="font-medium">{r[2]}</div></> : lab === '權利人' ? O[r[3]] : lab === '年份' ? r[4] : lab === '狀態' ? STL[r[6]] : lab === '符合概念' ? h?.concepts.map(c => plan.concepts[c]?.name_zh ?? extra[c - plan.concepts.length]).join('、') : <span className="text-t2">{abs[i]?.slice(0, 380) ?? '（審查中案件尚無摘要）'}…</span>}</td> })}</tr>)}</tbody></table></div>}

          <ol className="space-y-2">{shown.map((h: Hit, k) => { const r = R[h.i]; const sel = pick.includes(h.i); return <li key={h.i} className={`rounded-[8px] border p-3 ${sel ? 'border-cyan bg-cyan/5' : 'border-line bg-s1'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2 text-[12px] text-t2"><span className="num">#{k + 1}</span>{r[1] ? <a href={gp(r[1])} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-cyan hover:underline">US{r[1]}<ExternalLink size={11} /></a> : <a href={`https://patentcenter.uspto.gov/applications/${r[0]}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-cyan hover:underline">申請 {r[0]}<ExternalLink size={11} /></a>}<span>{O[r[3]]}</span><span>{r[4]}</span><span className={r[6] === 1 ? 'text-ok' : r[6] === 2 ? 'text-err' : 'text-warn'}>{STL[r[6]]}</span>{r[7] && <span>{r[7]}</span>}</div>
              <div className="mt-1 text-[14px] font-medium leading-6">{hl(r[2], h.terms)}</div></div>
              <button onClick={() => setPick(p => sel ? p.filter(x => x !== h.i) : p.length < 4 ? [...p, h.i] : p)} className={`shrink-0 rounded-[6px] border px-2 py-1 text-[12px] ${sel ? 'border-cyan text-cyan' : 'border-line text-t2 hover:text-t1'}`}>{sel ? '已加入比對' : '加入比對'}</button></div>
            {abs[h.i] && <p className="mt-1.5 line-clamp-3 text-[12.5px] leading-6 text-t2">{hl(abs[h.i], h.terms)}</p>}
            <div className="mt-1.5 flex flex-wrap gap-1">{h.concepts.map(c => <span key={c} className="rounded bg-blue/15 px-1.5 py-0.5 text-[11px] text-blue">{plan.concepts[c]?.name_zh ?? '追加：' + extra[c - plan.concepts.length]}</span>)}{h.cpc && <span className="rounded bg-ai/15 px-1.5 py-0.5 text-[11px] text-ai">CPC 符合</span>}</div>
          </li> })}</ol>
          {shown.length < res.hits.length && <button onClick={() => setPage(p => p + 1)} className="mt-3 w-full rounded-[8px] border border-line py-2 text-[13px] text-t2 hover:text-t1">再顯示 20 件（還有 {(res.hits.length - shown.length).toLocaleString()} 件）</button>}
          {!res.hits.length && <p className="text-t2">查無結果：請啟用更多關鍵詞或移除追加條件。</p>}
        </>}
      </Panel>}

      {/* 4. AI 分析 */}
      {brief && <div id="brief" className="scroll-mt-4" />}
      {brief && R && O && <Panel n={4} title="AI 分析報告" sub={<span className="flex flex-wrap items-center gap-2"><Badge s="model" />只根據前 40 件專利的標題與摘要；清單外的專利號已自動剔除。{briefModel && `模型：${briefModel}`}</span>}>
        <p className="rounded-[8px] border border-ai/30 bg-ai/5 p-4 leading-7">{brief.overview}</p>
        <h3 className="mb-2 mt-5 text-[14px] font-semibold">技術群集</h3>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{brief.clusters.map(c => <div key={c.name_zh} className="rounded-[8px] border border-line bg-s1 p-3"><div className="flex items-center justify-between"><div className="font-semibold">{c.name_zh}</div><span className="num text-[12px] text-t2">{c.ids.length} 件</span></div><p className="mt-1 text-[13px] leading-6 text-t2">{c.summary_zh}</p>
          <div className="mt-2 flex flex-wrap gap-1">{c.ids.map(id => <a key={id} href={/^\d{8}$/.test(id) && R[idToRow[id]]?.[1] ? gp(id) : `https://patentcenter.uspto.gov/applications/${id}`} target="_blank" rel="noreferrer" title={R[idToRow[id]]?.[2]} className="rounded border border-line px-1.5 py-0.5 font-mono text-[11px] text-cyan hover:border-cyan">{R[idToRow[id]]?.[1] ? 'US' + id : id}</a>)}</div></div>)}</div>
        {brief.clusters.length > 1 && (() => { const owners = [...new Set(brief.clusters.flatMap(c => c.ids.map(id => O[R[idToRow[id]][3]])))].slice(0, 10); const data = brief.clusters.flatMap((c, x) => owners.map((o, y) => [x, y, c.ids.filter(id => O[R[idToRow[id]][3]] === o).length])); return <div className="mt-4 rounded-[8px] border border-line bg-s1 p-3"><div className="text-[13px] font-medium">專利地圖：權利人 × 技術群集</div>
          <ReactECharts style={{ height: Math.max(220, owners.length * 30 + 70) }} option={{ grid: { left: 120, right: 20, top: 10, bottom: 50 }, tooltip: { formatter: (p: { data: number[] }) => `${owners[p.data[1]]}・${brief.clusters[p.data[0]].name_zh}：${p.data[2]} 件` }, xAxis: { type: 'category', data: brief.clusters.map(c => c.name_zh), axisLabel: { color: '#A9B7C7', interval: 0, width: 90, overflow: 'break' } }, yAxis: { type: 'category', data: owners, axisLabel: { color: '#A9B7C7' } }, visualMap: { show: false, min: 0, max: Math.max(1, ...data.map(d => d[2])), inRange: { color: ['#12243A', '#20C7F7'] } }, series: [{ type: 'heatmap', data, label: { show: true, color: '#E8EEF5', formatter: (p: { data: number[] }) => p.data[2] || '' }, itemStyle: { borderColor: '#0D1B2A', borderWidth: 2 } }] }} /><ChartSource prov={prov} /></div> })()}
        <h3 className="mb-2 mt-5 text-[14px] font-semibold">競爭者比較</h3>
        <div tabIndex={0} className="overflow-x-auto rounded-[8px] border border-line"><table className="w-full min-w-[560px] text-[13px]"><thead className="bg-s1 text-left text-t2"><tr><th className="px-3 py-2">權利人</th><th className="px-3 py-2">技術重心</th><th className="px-3 py-2">代表專利</th></tr></thead>
          <tbody>{brief.compare.map(c => <tr key={c.owner} className="border-t border-line align-top"><td className="px-3 py-2 font-medium">{c.owner}</td><td className="px-3 py-2">{c.focus_zh}</td><td className="px-3 py-2"><div className="flex flex-wrap gap-1">{c.ids.map(id => <a key={id} href={R[idToRow[id]]?.[1] ? gp(id) : `https://patentcenter.uspto.gov/applications/${id}`} target="_blank" rel="noreferrer" className="font-mono text-[12px] text-cyan hover:underline">{R[idToRow[id]]?.[1] ? 'US' + id : id}</a>)}</div></td></tr>)}</tbody></table></div>
        <div className="mt-4 rounded-[8px] border border-warn/30 bg-warn/5 p-3 text-[13px]"><b className="text-warn">後續建議（AI 推論，需人工判斷）</b><p className="mt-1 leading-6">{brief.gaps}</p></div>
      </Panel>}
      {!!prov && <MethodLimits prov={prov} limits={['AI 分析只讀前幾十件的標題與摘要，不是全文；不能用來判斷侵權或專利有效性。', '同一個主題重跑，AI 的分群與文字可能略有不同；專利件數則固定不變。']} />}
    </div>
  )
}
