import { useState, type ReactNode } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { Cpu, Scale, ShieldAlert, Clock3, AlertTriangle, Zap, Info, CheckCircle2, FileText, Boxes, ArrowRight, Palette, ShieldCheck, Download, Radar, Sparkles } from 'lucide-react'
import { PageHead } from '../layout'
import { useP1, useFindings, useFR, useJSON, useP3, ago, f3 } from '../data'
import { Globe, Wafer, Docs, Network, Scales, Chip, Spark } from '../ui/art'
import { Badge, Card, Empty, useEvidence } from '../ui/kit'
import { useStore } from '../store'
import { verdict, Loading } from './P1'

const MODS = [
  { k: 'P1', en: 'Manufacturing Intelligence', t: '製造資料分析與異常偵測', d: '產線數據分析、異常偵測、品質監控', to: '/p1', bg: 'bg-p1', live: true, art: <Wafer /> },
  { k: 'P2', en: 'AI Document Intelligence', t: 'AI 技術文件智慧分析', d: '文件檢索、RAG 問答、引用驗證', to: '/p2', bg: 'bg-p2', live: false, art: <Docs /> },
  { k: 'P3', en: 'Patent Intelligence', t: '半導體專利與技術情報', d: '專利地圖、技術群集、趨勢分析', to: '/p3', bg: 'bg-p3', live: true, art: <Network /> },
  { k: 'P4', en: 'Risk Intelligence', t: '科技風險情報與法規監控', d: '法規動態、風險評估、情境模擬', to: '/p4', bg: 'bg-p4', live: false, art: <Scales /> },
]

export function Overview() {
  const { d, err } = useP1(); const fs = useFindings(); const open = useEvidence(); const { d: fr } = useFR(); const { d: p3 } = useP3()
  const audit = useStore(s => s.audit)
  if (err) return <Empty title="資料載入失敗" why={err} />
  if (!d) return <Loading />
  const pend = fs.filter(f => f.review_status === 'pending')
  const age = Math.max(0, Math.round((Date.now() - new Date(d.generated + 'T00:00:00').getTime()) / 864e5))
  const v = verdict(d)
  const rules = fr ? fr.docs.filter(x => x.type === 'Rule').slice(0, 3) : []
  const act = [
    ...(fr ? fr.docs.slice(0, 2).map(x => ({ at: x.publication_date, icon: 'reg', t: x.type === 'Rule' ? '新法規發布（BIS）' : 'BIS 公告', s: x.title, href: x.html_url })) : []),
    { at: d.generated, icon: 'ok', t: 'P1 製造分析重跑完成', s: `${Object.keys(d.results.models).length} 個模型・資料雜湊 ${d.data_hash.slice(0, 8)}`, href: '#/p1/run' },
    { at: d.generated, icon: 'warn', t: '模型漂移警示', s: `${d.results.drift_summary.psi_gt_0_25} 個特徵 PSI > 0.25`, href: '#/p1/drift' },
    ...audit.slice(0, 3).map(a => ({ at: a.at, icon: 'doc', t: `${a.who}・${a.action}`, s: `${a.target}${a.after ? ' → ' + a.after : ''}`, href: '#/admin/audit' })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5)
  const ICON: Record<string, ReactNode> = { reg: <Info size={16} className="text-blue" />, ok: <CheckCircle2 size={16} className="text-ok" />, warn: <AlertTriangle size={16} className="text-warn" />, doc: <FileText size={16} className="text-ai" /> }
  return (
    <div className="space-y-4">
      {/* 主視覺 */}
      <section className="relative overflow-hidden rounded-[10px] border border-line bg-[linear-gradient(120deg,#0A1A2E_0%,#0D2442_60%,#0B1C34_100%)] p-5 lg:p-6">
        <Globe className="pointer-events-none absolute -right-24 -top-40 h-[560px] w-[560px] opacity-90" />
        <div className="relative">
          <div className="flex items-center gap-2 text-[11px] tracking-[.18em] text-cyan"><Radar size={14} />SEMICONDUCTOR INTELLIGENCE OVERVIEW</div>
          <h1 className="mt-2 text-[30px] font-semibold leading-tight lg:text-[36px]">情報總覽 <span className="font-normal text-t2">Intelligence Overview</span></h1>
          <p className="mt-1 text-[14px] text-t2">技術版圖・風險監控・證據追蹤　｜　資料截止 <span className="num">{d.generated}</span></p>
          <HeroAsk />
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi icon={<Cpu size={26} />} label="先進封裝核心專利" value={p3 ? p3.summary.n_adv.toLocaleString() : '…'} note={p3 ? `2021 起美國申請・已核准 ${p3.summary.granted.toLocaleString()}` : ''} spark={p3?.summary.adv_by_year.slice(0, p3.summary.full_years.length)} to="/p3" />
            <Kpi icon={<Scale size={26} />} label="BIS 出口管制文件" value={fr ? fr.n : '…'} note={fr ? `近 24 個月・規則 ${fr.by_type.Rule ?? 0} 件` : ''} spark={fr?.monthly_all} to="/p4" />
            <Kpi icon={<ShieldAlert size={26} />} label="待審結論" value={pend.length} note="法律類一律人工確認" tone={pend.length ? 'text-warn' : 'text-ok'} to="/review" />
            <Kpi icon={<Clock3 size={26} />} label="資料時效" value={<>{age}<span className="ml-1 text-[14px] text-t2">天</span></>} note={fr ? `法規更新於 ${fr.generated.slice(0, 10)}` : ''} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Landscape />
        <Card title={<span className="flex items-center gap-2"><AlertTriangle size={18} className="text-err" />風險監控</span>} sub="Risk Monitor" right={fr && <span className="rounded-[6px] bg-err/15 px-2 py-0.5 text-[11px] text-err">半導體相關 {fr.n_semi}</span>}>
          {!fr ? <p className="text-[13px] text-t2">載入法規資料…</p> : <>
            <ul className="divide-y divide-line">
              {[['出口管制規則', fr.monthly_rule, '#F06464', fr.by_type.Rule ?? 0], ['全部 BIS 文件', fr.monthly_all, '#F4B740', fr.n], ['提到半導體', fr.monthly_semi, '#20C7F7', fr.n_semi]].map(([t, s, c, n]) => (
                <li key={t as string} className="flex items-center gap-3 whitespace-nowrap py-2.5 text-[13px]"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c as string }} /><span className="flex-1">{t as string}</span><span className="num w-10 text-right">{n as number}</span><Spark data={(s as number[]).slice(-12)} color={c as string} w={96} h={28} /></li>))}
            </ul>
            <p className="mt-1 text-[11px] text-t2">折線＝近 12 個月每月件數；來源 Federal Register 官方 API</p>
            {rules[0] && <a href={rules[0].html_url} target="_blank" rel="noreferrer" className="mt-3 flex gap-2 rounded-[8px] border border-line bg-s1 p-2.5 text-[12px] hover:border-warn/60"><Zap size={14} className="mt-0.5 shrink-0 text-warn" /><span>最新規則 <span className="num text-t2">{rules[0].publication_date}</span>：{rules[0].title}</span></a>}
          </>}
        </Card>
        <Card title="證據動態" sub="Evidence Activity" right={<Link to="/feed" className="text-[12px] text-cyan hover:underline">全部 →</Link>}>
          <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-line">
            {act.map((a, i) => (
              <li key={i} className="relative flex gap-3">
                <span className="z-[1] grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line bg-s2">{ICON[a.icon]}</span>
                <a href={a.href} target={a.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="min-w-0 flex-1 hover:text-cyan"><div className="text-[13px]">{a.t}</div><div className="truncate text-[11px] text-t2">{a.s}</div><div className="text-[11px] text-t2">{ago(a.at)}</div></a>
              </li>))}
          </ol>
        </Card>
      </div>

      <Card title="主管摘要" right={<Badge s="model" />}>
        <ul className="space-y-1.5 text-[14px]">
          <li>• <b>製造（P1）</b>：模型{v.sig.length ? '有部分' : <b className="text-warn">尚未</b>}穩定贏過隨機基準（{f3(v.b)}），主因是 {d.results.drift_summary.psi_gt_0_25} 個特徵在後期漂移。建議先做漂移校正再談上線。<button className="ml-1 text-cyan hover:underline" onClick={() => { const f = fs.find(x => x.statement.includes('分布')); if (f) open(f) }}>證據</button></li>
          {fr && <li>• <b>風險（P4）</b>：BIS 近 24 個月發布 {fr.n} 件文件，其中 {fr.by_type.Rule ?? 0} 件為規則、{fr.n_semi} 件提到半導體。<Link to="/p4" className="ml-1 text-cyan hover:underline">法規時間軸</Link></li>}
          {p3 && p3.owners[0] && <li>• <b>專利（P3）</b>：先進封裝核心專利 {p3.summary.n_adv.toLocaleString()} 件，第一名 {p3.owners[0].name}（{p3.owners[0].n_adv.toLocaleString()} 件）；台灣權利人占 {((p3.countries.find(c => c.cc === 'TW')?.n ?? 0) / p3.summary.n_adv * 100).toFixed(1)}%。<Link to="/p3" className="ml-1 text-cyan hover:underline">專利分析</Link></li>}
        </ul>
      </Card>

      <div>
        <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 text-[18px] font-semibold"><Boxes size={20} className="text-cyan" />分析模組 Intelligence Modules</h2></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {MODS.map(m => (
            <Link key={m.k} to={m.to} className="group relative h-[150px] overflow-hidden rounded-[10px] border border-line bg-s2 p-4 hover:border-cyan/60">
              <div className="pointer-events-none absolute -bottom-6 -right-4 h-[150px] w-[170px] opacity-80 transition group-hover:opacity-100">{m.art}</div>
              <div className="relative flex items-start gap-3">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[8px] text-[17px] font-bold text-white ${m.bg}`}>{m.k}</span>
                <div><div className="text-[15px] font-semibold">{m.en}</div><div className="text-[12px] text-t2">{m.t}</div></div>
              </div>
              <div className="relative mt-4 max-w-[60%] text-[12px] text-t2">{m.d}</div>
              <span className="absolute bottom-3 left-4 text-[11px]">{m.live ? <span className="text-ok">● 運作中</span> : m.k === 'P4' ? <span className="text-warn">◐ 法規動態已上線</span> : <span className="text-insuf">○ 建置中</span>}</span>
              <ArrowRight size={28} className="absolute bottom-3 right-3 rounded-full border border-line bg-bg/70 p-1.5 text-t1" />
            </Link>))}
        </div>
      </div>

      <section className="grid gap-4 rounded-[10px] border border-line bg-s1 p-4 lg:grid-cols-[1fr_1fr_1fr_1fr_1.3fr]">
        <Feat icon={<Palette size={22} />} t="設計系統" s={<div className="mt-1 flex gap-1.5">{['#3B82F6', '#35C99A', '#F4B740', '#E18A52', '#20C7F7', '#9B8AFB'].map(c => <span key={c} className="h-4 w-4 rounded-full" style={{ background: c }} />)}</div>} />
        <Feat icon={<ShieldCheck size={22} />} t="證據帳本" s="完整證據追溯・四條強制規則" />
        <Feat icon={<Boxes size={22} />} t="企業級權限" s="RBAC 角色權限・稽核紀錄" />
        <Feat icon={<Download size={22} />} t="多格式匯出" s="PDF・Markdown" />
        <div className="relative flex items-center overflow-hidden rounded-[8px] bg-[linear-gradient(90deg,#0D1B2A,#102A4A)] px-4 py-3">
          <div className="relative z-[1]"><div className="text-[22px] font-semibold">SemiSight <span className="text-cyan">2.0</span></div><div className="text-[12px] text-t2">Smarter Intelligence. Greater Decisions.</div></div>
          <div className="absolute -right-6 top-1/2 h-[110px] w-[180px] -translate-y-1/2 opacity-90"><Chip /></div>
        </div>
      </section>
    </div>
  )
}

function Kpi({ icon, label, value, note, spark, tone = 'text-t1', dim, to }: { icon: ReactNode; label: string; value: ReactNode; note?: ReactNode; spark?: number[]; tone?: string; dim?: boolean; to?: string }) {
  const body = (
    <div className={`flex h-full items-center gap-3 rounded-[10px] border border-line bg-s1/70 p-4 backdrop-blur ${to ? 'hover:border-cyan/60' : ''} ${dim ? 'opacity-70' : ''}`}>
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] border border-cyan/30 bg-cyan/10 text-cyan">{icon}</span>
      <div className="min-w-0 flex-1"><div className="text-[12px] text-t2">{label}</div><div className={`num text-[26px] font-semibold leading-tight ${tone}`}>{value}</div>{note && <div className="truncate text-[11px] text-t2">{note}</div>}</div>
      {spark && <div className="hidden sm:block"><Spark data={spark.slice(-12)} w={90} h={40} /></div>}
    </div>
  )
  return to ? <Link to={to}>{body}</Link> : body
}
const Feat = ({ icon, t, s }: { icon: ReactNode; t: string; s: ReactNode }) => (
  <div className="flex gap-3 border-line lg:border-r lg:pr-4"><span className="mt-0.5 text-cyan">{icon}</span><div><div className="text-[14px] font-semibold">{t}</div><div className="text-[12px] text-t2">{s}</div></div></div>
)

function Landscape() {
  const { d: geo } = useJSON<object>('world.json'); const { d: p3 } = useP3()
  const [reg, setReg] = useState('全球')
  const view: Record<string, { center?: number[]; zoom: number }> = { 全球: { center: [40, 25], zoom: 1.25 }, 台灣: { center: [121, 23.7], zoom: 9 }, 美國: { center: [-98, 39], zoom: 3.2 }, 中國: { center: [104, 35], zoom: 3.2 }, 歐洲: { center: [12, 50], zoom: 4 } }
  if (geo && !echarts.getMap('world')) echarts.registerMap('world', geo as never)
  const known = p3 ? p3.countries.filter(c => c.map) : []
  const max = Math.max(...known.map(c => c.n), 1)
  const tot = p3?.summary.n_adv ?? 1
  return (
    <Card title="技術版圖" sub="Technology Landscape・先進封裝專利權人所在地" right={<div className="flex gap-1 text-[12px]">{Object.keys(view).map(k => <button key={k} onClick={() => setReg(k)} className={`rounded-[6px] px-2 py-0.5 ${reg === k ? 'bg-blue/30 text-t1' : 'text-t2 hover:text-t1'}`}>{k}</button>)}</div>}>
      <div className="relative h-[300px]">
        {geo && <ReactECharts style={{ height: 300 }} notMerge option={{
          backgroundColor: 'transparent', tooltip: { formatter: (p: { name: string; value: number }) => `${p.name}：${isNaN(p.value) ? 0 : p.value} 件` },
          visualMap: { show: false, min: 0, max, inRange: { color: ['#123456', '#1B5E8C', '#20C7F7'] } },
          series: [{ type: 'map', map: 'world', roam: true, ...view[reg], data: known.map(c => ({ name: c.map, value: c.n })), itemStyle: { areaColor: '#0F2742', borderColor: '#2B6CB0', borderWidth: .6 }, emphasis: { itemStyle: { areaColor: '#F4B740' }, label: { color: '#07111F' } } }],
        }} />}
        {p3 && <ul className="pointer-events-none absolute right-1 top-1 space-y-1 rounded-[8px] bg-bg/70 px-3 py-2 text-[12px]">{p3.countries.slice(0, 5).map((c, i) => <li key={c.cc} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: ['#20C7F7', '#3B82F6', '#9B8AFB', '#35C99A', '#F4B740'][i] }} /><span className="w-12">{c.zh}</span><span className="num ml-auto">{(c.n / tot * 100).toFixed(1)}%</span></li>)}</ul>}
      </div>
    </Card>
  )
}

export function Feed() {
  const { d } = useP1(); const audit = useStore(s => s.audit)
  if (!d) return <Loading />
  const ev = [
    { at: d.generated, t: 'P1 執行完成', s: `資料雜湊 ${d.data_hash.slice(0, 12)}；耗時 ${d.results.seconds} 秒`, k: '評估' },
    { at: d.generated, t: '模型漂移警示', s: `${d.results.drift_summary.psi_gt_0_25} 個特徵 PSI > 0.25`, k: '漂移' },
    ...audit.slice(0, 20).map(a => ({ at: a.at, t: `${a.who}：${a.action}`, s: `${a.target}${a.after ? ' → ' + a.after : ''}${a.note ? '（' + a.note + '）' : ''}`, k: '本機' })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  return (
    <>
      <PageHead title="最新情報動態" en="Intelligence Feed" sub="平台事件依時間排序" />
      <Card><ol className="divide-y divide-line">{ev.map((e, i) => (
        <li key={i} className="flex gap-4 py-3"><span className="num w-36 shrink-0 text-[12px] text-t2">{e.at.replace('T', ' ').slice(0, 16)}</span><span className="w-12 shrink-0 text-[11px] text-cyan">{e.k}</span><div><div className="text-[14px]">{e.t}</div><div className="text-[12px] text-t2">{e.s}</div></div></li>))}</ol></Card>
    </>
  )
}

export function Search() {
  const [p] = useSearchParams(); const q = (p.get('q') ?? '').trim().toLowerCase()
  const { d } = useP1(); const fs = useFindings(); const open = useEvidence()
  if (!d) return <Loading />
  const hitF = q ? fs.filter(f => (f.statement + f.method + f.uncertainty_note + f.evidence.map(e => e.quote + e.title).join(' ')).toLowerCase().includes(q)) : []
  const feats = q ? Array.from(new Set([...d.results.shap.top.map(x => x.f), ...d.results.drift.map(x => x.f), ...d.quality.missing_top.map(x => x.f)])).filter(f => f.includes(q)) : []
  const models = q ? Object.keys(d.results.models).filter(m => m.toLowerCase().includes(q)) : []
  return (
    <>
      <PageHead title="跨模組搜尋" en="Global Search" sub={q ? <>「{q}」：結論 {hitF.length}、特徵 {feats.length}、模型 {models.length}</> : '在上方搜尋框輸入關鍵字，例如：漂移、IForest、f059'} />
      {q && hitF.length + feats.length + models.length === 0 && <Empty title="找不到符合的結果" why="試試：漂移、模型、樣本、特徵代碼（如 f059）。P2／P3／P4 的資料接上後會一起搜。" />}
      <div className="space-y-4">
        {hitF.length > 0 && <Card title="結論"><ul className="divide-y divide-line">{hitF.map(f => <li key={f.finding_id} className="flex items-center gap-3 py-2"><Badge s={f.review_status} /><span className="flex-1 text-[13px]">{f.statement}</span><button className="text-[12px] text-cyan" onClick={() => open(f)}>證據 →</button></li>)}</ul></Card>}
        {feats.length > 0 && <Card title="感測特徵（P1）"><div className="flex flex-wrap gap-2">{feats.map(f => { const dr = d.results.drift.find(x => x.f === f); const sh = d.results.shap.top.find(x => x.f === f); return <div key={f} className="rounded-[6px] border border-line bg-s1 px-3 py-2 text-[12px] num"><div className="text-t1">{f}</div>{sh && <div className="text-t2">SHAP {sh.mean_abs.toFixed(3)}</div>}{dr && <div className="text-t2">PSI {dr.psi.toFixed(2)}</div>}</div> })}</div></Card>}
        {models.length > 0 && <Card title="模型（P1）"><ul className="text-[13px] num">{models.map(m => <li key={m}><Link className="text-cyan" to="/p1/models">{m}</Link>　測試 PR-AUC {f3(d.results.models[m].pr_auc)}</li>)}</ul></Card>}
      </div>
    </>
  )
}

export function Module({ k }: { k: 'P2' | 'P3' | 'P4' }) {
  const M = {
    P2: { t: 'AI 文件智慧', en: 'AI Document Intelligence', why: '要先放進可公開的半導體文件（法規、技術報告、公開財報）並建好索引。回答一律附原文出處；找不到證據就拒答，不會用模型自己編。', next: '下一步：建立文件庫（美國 Federal Register、eCFR 出口管制條文等公開來源），做混合檢索與拒答測試。' },
    P3: { t: '專利智慧分析', en: 'Patent Intelligence', why: '專利資料要從美國專利商標局（USPTO）官方開放資料 API 取得，需要申請者本人的金鑰。為了不放假資料，在拿到金鑰前這裡保持空白。', next: '拿到金鑰後會自動完成：先進封裝（CoWoS、Hybrid Bonding、Chiplet）專利檢索 → 請求項拆解 → 技術群集 → 申請人布局 → 每個結論附請求項原文。' },
    P4: { t: '科技風險分析', en: 'Risk Intelligence', why: '風險結論牽涉法規（如美國出口管制 EAR），每條都必須附法規快照與日期，並經人工確認。法規快照管線建置中。', next: '下一步：抓 eCFR 第 15 篇 734/744 節的官方版本做快照，連到 P3 專利請求項與 P1 製程參數。' },
  }[k]
  return (
    <>
      <PageHead title={M.t} en={`${k} ${M.en}`} />
      <Empty title="尚無資料：不顯示假數字" why={M.why} next={M.next} />
    </>
  )
}

function HeroAsk() {
  const [q, setQ] = useState(''); const nav = useNavigate()
  const go = (x: string) => x.trim() && nav('/research?q=' + encodeURIComponent(x.trim()))
  return <form onSubmit={e => { e.preventDefault(); go(q) }} className="mt-5 max-w-[760px]">
    <div className="flex flex-col gap-2 rounded-[12px] border border-cyan/30 bg-bg/60 p-2 backdrop-blur sm:flex-row">
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="輸入技術主題，AI 幫你做專利檢索與競爭者分析（例如：HBM 混合鍵合）" className="h-12 flex-1 bg-transparent px-3 text-[15px] outline-none placeholder:text-t2/70" />
      <button className="flex h-12 items-center justify-center gap-2 rounded-[8px] bg-gradient-to-r from-cyan to-blue px-5 font-semibold text-bg"><Sparkles size={16} />AI 專利研究</button>
    </div>
    <div className="mt-2 flex flex-wrap gap-2 text-[12px] text-t2">{['CoWoS 先進封裝', 'HBM 混合鍵合', '玻璃基板封裝'].map(x => <button type="button" key={x} onClick={() => go(x)} className="rounded-full border border-line bg-bg/40 px-3 py-0.5 hover:border-cyan hover:text-t1">{x}</button>)}</div>
  </form>
}
