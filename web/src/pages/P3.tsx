import { useMemo, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import ReactECharts from 'echarts-for-react'
import * as echarts from 'echarts'
import { PageHead, Tabs } from '../layout'
import { useP3, useJSON, useFindings, patentUrl, pubUrl, type P3 as D, type P3Index, type PRow } from '../data'
import { Badge, Card, Chart, Empty, KPI, axis, useEvidence } from '../ui/kit'
import { Loading } from './P1'

const TABS = [
  { to: '/p3', label: '總覽' }, { to: '/p3/landscape', label: '技術版圖' }, { to: '/p3/assignees', label: '申請人分析' }, { to: '/p3/regions', label: '區域布局' },
  { to: '/p3/evolution', label: '技術演進' }, { to: '/p3/search', label: '專利搜尋' }, { to: '/p3/claims', label: '請求項矩陣' }, { to: '/p3/evidence', label: '證據與方法' },
]
const ST: Record<number, [string, string]> = { 1: ['已核准', 'text-ok'], 0: ['審查中', 'text-warn'], 2: ['已放棄', 'text-insuf'] }
const ROLEC: Record<string, string> = { '晶圓代工': '#20C7F7', '記憶體／IDM': '#9B8AFB', 'IDM': '#4F8BD6', '封測 OSAT': '#E18A52', 'IC 設計': '#35C99A', '基板／零組件': '#27A6A1', '面板': '#D46FA8', '系統廠': '#C9D46B', '設備': '#F4B740', '學研': '#A9B7C7', '其他': '#5A6B80', '零組件': '#27A6A1' }

export default function P3() {
  const { d, err } = useP3()
  return (
    <>
      <PageHead title="專利智慧分析：先進封裝" en="P3 Patent Intelligence" sub={d ? <>資料：{d.source.name}（{d.source.license}），2021 年以後的美國申請案；更新於 <span className="num">{d.generated}</span></> : '載入中'} />
      <Tabs items={TABS} />
      {err ? <Empty title="專利資料載入失敗" why={err} /> : !d ? <Loading /> : (
        <Routes>
          <Route index element={<Overview d={d} />} />
          <Route path="landscape" element={<Landscape d={d} />} />
          <Route path="assignees" element={<Assignees d={d} />} />
          <Route path="regions" element={<Regions d={d} />} />
          <Route path="evolution" element={<Evolution d={d} />} />
          <Route path="search" element={<Search d={d} />} />
          <Route path="claims" element={<Claims d={d} />} />
          <Route path="evidence" element={<EvidenceTab d={d} />} />
        </Routes>
      )}
    </>
  )
}
const Lag = ({ d }: { d: D }) => <p className="mt-2 text-[11px] text-t2">注意：美國申請案通常 18 個月後才公開，{d.summary.years.filter(y => !d.summary.full_years.includes(y)).join('、')} 年的件數還不完整（圖上以淡色表示）。</p>

function Overview({ d }: { d: D }) {
  const s = d.summary, fs = useFindings().filter(f => f.module === 'P3'); const open = useEvidence()
  const t = d.owners[0]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI label="封裝相關申請案" value={s.n.toLocaleString()} unit="件" note="CPC 屬封裝範圍" />
        <KPI label="先進封裝核心" value={s.n_adv.toLocaleString()} unit="件" tone="cyan" note="堆疊・TSV・接合・多晶片互連・扇出" />
        <KPI label="已核准" value={s.granted.toLocaleString()} unit="件" tone="ok" note={`審查中 ${s.pending.toLocaleString()}・放棄 ${s.abandoned.toLocaleString()}`} />
        <KPI label="核心技術第一名" value={<span className="text-[20px]">{t?.name}</span>} note={t && `${t.n_adv.toLocaleString()} 件`} />
      </div>
      <Card title="重點結論（都可追溯到證據）">
        <ul className="divide-y divide-line">{fs.map(f => (
          <li key={f.finding_id} className="flex flex-wrap items-center gap-3 py-2.5"><Badge s={f.review_status} /><span className="flex-1 text-[13px]">{f.statement}</span><button className="text-[12px] text-cyan hover:underline" onClick={() => open(f)}>查看證據 →</button></li>))}</ul>
      </Card>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Chart title="技術節點件數" sub="一件專利可能同時屬於多個節點" height={300} option={{
          grid: { left: 150, right: 48, top: 8, bottom: 24 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
          xAxis: { type: 'value', ...axis() }, yAxis: { type: 'category', inverse: true, data: d.nodes.map(n => n.label), ...axis() },
          series: [{ type: 'bar', barMaxWidth: 16, data: d.nodes.map(n => ({ value: n.n, itemStyle: { color: d.adv_nodes.includes(n.k) ? '#20C7F7' : '#4F8BD6', borderRadius: [0, 4, 4, 0] } })), label: { show: true, position: 'right', color: '#E8EEF5' } }],
        }} foot="青色＝先進封裝核心節點；藍色＝傳統封裝節點。CPC 對應見「證據與方法」。" />
        <Chart title="申請人排行（先進封裝核心）" height={300} option={{
          grid: { left: 170, right: 48, top: 8, bottom: 24 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
          xAxis: { type: 'value', ...axis() }, yAxis: { type: 'category', inverse: true, data: d.owners.slice(0, 10).map(o => o.name), ...axis() },
          series: [{ type: 'bar', barMaxWidth: 16, data: d.owners.slice(0, 10).map(o => ({ value: o.n_adv, itemStyle: { color: ROLEC[o.role] ?? '#5A6B80', borderRadius: [0, 4, 4, 0] } })), label: { show: true, position: 'right', color: '#E8EEF5' } }],
        }} foot={<>顏色＝產業角色：{Object.entries(ROLEC).slice(0, 7).map(([k, c]) => <span key={k} className="mr-2 whitespace-nowrap"><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: c }} />{k}</span>)}</>} />
      </div>
    </div>
  )
}

function Landscape({ d }: { d: D }) {
  const top = d.owners.slice(0, 15)
  const data = top.flatMap((o, i) => d.nodes.map((n, j) => [j, i, o.by_node[n.k] ?? 0]))
  const max = Math.max(...data.map(x => x[2] as number), 1)
  return (
    <div className="space-y-4">
      <Chart title="申請人 × 技術節點矩陣" sub="《專利營運新機制》M08／M11 公司 × 技術矩陣；格內數字＝件數" height={560} option={{
        grid: { left: 170, right: 24, top: 8, bottom: 110 }, tooltip: { formatter: (p: { value: number[] }) => `${top[p.value[1]].name}<br/>${d.nodes[p.value[0]].label}：${p.value[2]} 件` },
        xAxis: { type: 'category', data: d.nodes.map(n => n.label), ...axis(undefined, { axisLabel: { color: '#A9B7C7', rotate: 30, interval: 0 } }) },
        yAxis: { type: 'category', inverse: true, data: top.map(o => o.name), ...axis() },
        visualMap: { min: 0, max, show: false, inRange: { color: ['#0F2742', '#1B5E8C', '#20C7F7'] } },
        series: [{ type: 'heatmap', data, label: { show: true, color: '#E8EEF5', fontSize: 11 }, itemStyle: { borderColor: '#12243A', borderWidth: 2 } }],
      }} />
      <Card title="怎麼讀這張圖"><ul className="list-disc space-y-1 pl-4 text-[13px] text-t2">
        <li>同一列看一家公司把資源放在哪些技術；同一欄看某技術由誰主導。</li>
        <li>件數只代表申請量，不代表專利品質或價值（書中 M06 品質/價值排名需要引用與審查歷程，尚未接入）。</li>
        <li>子公司與關係企業尚未完整歸併（例如 Samsung Display 與三星電子分開計算）。</li>
      </ul></Card>
    </div>
  )
}

function Assignees({ d }: { d: D }) {
  const [sel, setSel] = useState(0); const o = d.owners[sel]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1fr_420px]">
      <Card title="申請人總表" sub="點一列看細節">
        <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-[13px]">
          <thead className="text-[12px] text-t2"><tr>{['#', '申請人', '角色', '國別', '核心件數', '封裝全部', '已核准', '放棄率', '前期→後期'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr></thead>
          <tbody className="num">{d.owners.map((x, i) => (
            <tr key={x.name} onClick={() => setSel(i)} className={`cursor-pointer border-t border-line ${i === sel ? 'bg-s3' : 'hover:bg-s1'}`}>
              <td className="py-1.5 text-t2">{i + 1}</td><td className="font-sans">{x.name}</td><td className="font-sans text-t2">{x.role}</td><td>{x.cc ?? '—'}</td>
              <td className="text-cyan">{x.n_adv}</td><td>{x.n_all}</td><td>{x.granted}</td><td className={x.abandoned / x.n_all > .1 ? 'text-warn' : ''}>{(x.abandoned / x.n_all * 100).toFixed(1)}%</td>
              <td className={x.late > x.early * 1.3 ? 'text-ok' : x.late < x.early * .7 ? 'text-err' : ''}>{x.early}→{x.late}</td>
            </tr>))}</tbody>
        </table></div>
        <p className="mt-2 text-[11px] text-t2">前期／後期＝完整公開年份（{d.summary.full_years.join('、')}）切成兩半比較（書中 M14／M15）。放棄率＝已放棄 ÷ 全部（M23）。</p>
      </Card>
      <div className="space-y-4">
        <Chart title={`${o.name}：每年先進封裝申請`} height={220} option={{
          grid: { left: 40, right: 12, top: 16, bottom: 28 }, tooltip: { trigger: 'axis' },
          xAxis: { type: 'category', data: d.summary.years, ...axis() }, yAxis: { type: 'value', minInterval: 1, ...axis() },
          series: [{ type: 'bar', barMaxWidth: 28, data: o.by_year.map((v, i) => ({ value: v, itemStyle: { color: d.summary.full_years.includes(d.summary.years[i]) ? '#20C7F7' : 'rgba(32,199,247,.35)', borderRadius: [4, 4, 0, 0] } })) }],
        }} foot={<Lag d={d} />} />
        <Chart title={`${o.name}：技術分布`} height={260} option={{
          tooltip: {}, radar: { indicator: d.nodes.map(n => ({ name: n.label.replace(/（.*）/, ''), max: Math.max(...d.nodes.map(m => o.by_node[m.k] ?? 0), 1) })), axisName: { color: '#A9B7C7', fontSize: 11 }, splitLine: { lineStyle: { color: '#233A53' } }, splitArea: { show: false }, axisLine: { lineStyle: { color: '#233A53' } } },
          series: [{ type: 'radar', data: [{ value: d.nodes.map(n => o.by_node[n.k] ?? 0), name: o.name, areaStyle: { color: 'rgba(32,199,247,.2)' }, lineStyle: { color: '#20C7F7' }, itemStyle: { color: '#20C7F7' } }] }],
        }} />
      </div>
    </div>
  )
}

function Regions({ d }: { d: D }) {
  const { d: geo } = useJSON<object>('world.json')
  if (geo && !echarts.getMap('world')) echarts.registerMap('world', geo as never)
  const known = d.countries.filter(c => c.map)
  const max = Math.max(...known.map(c => c.n), 1)
  return (
    <div className="space-y-4">
      <Card title="先進封裝專利權人所在地" sub="《專利營運新機制》M16 區域布局；以權利人地址國別計">
        {geo && <ReactECharts style={{ height: 420 }} notMerge option={{
          backgroundColor: 'transparent', tooltip: { formatter: (p: { name: string; value: number }) => `${p.name}：${isNaN(p.value) ? 0 : p.value} 件` },
          visualMap: { min: 0, max, left: 8, bottom: 8, text: ['多', '少'], textStyle: { color: '#A9B7C7' }, inRange: { color: ['#0F2742', '#1B5E8C', '#20C7F7'] }, calculable: false },
          series: [{ type: 'map', map: 'world', roam: true, zoom: 1.2, center: [40, 25], data: known.map(c => ({ name: c.map, value: c.n })), itemStyle: { areaColor: '#0B1C30', borderColor: '#2B6CB0', borderWidth: .5 }, emphasis: { label: { color: '#fff' }, itemStyle: { areaColor: '#F4B740' } } }],
        }} />}
      </Card>
      <Card title="國別件數">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">{d.countries.slice(0, 18).map(c => (
          <div key={c.cc} className="rounded-[6px] border border-line bg-s1 p-2"><div className="text-[12px] text-t2">{c.zh}</div><div className="num text-[18px]">{c.n.toLocaleString()}</div><div className="num text-[11px] text-t2">{(c.n / d.summary.n_adv * 100).toFixed(1)}%</div></div>))}</div>
      </Card>
    </div>
  )
}

function Evolution({ d }: { d: D }) {
  const yrs = d.summary.years
  const C = ['#20C7F7', '#9B8AFB', '#E18A52', '#35C99A', '#4F8BD6', '#D46FA8', '#C9D46B', '#27A6A1']
  const roles = Object.entries(d.roles).sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0)).slice(0, 7)
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Chart title="各技術節點每年申請件數" sub="淡色區＝資料尚未完整公開的年份" height={340} option={{
          grid: { left: 40, right: 12, top: 64, bottom: 28 }, tooltip: { trigger: 'axis' }, legend: { top: 0, textStyle: { color: '#A9B7C7' }, type: 'scroll' },
          xAxis: { type: 'category', data: yrs, ...axis() }, yAxis: { type: 'value', ...axis() },
          series: d.nodes.map((n, i) => ({ name: n.label, type: 'line', data: n.by_year, symbolSize: 6, lineStyle: { width: 2, color: C[i] }, itemStyle: { color: C[i] },
            ...(i === 0 ? { markArea: { silent: true, itemStyle: { color: 'rgba(154,166,178,.08)' }, data: [[{ xAxis: String(yrs.find(y => !d.summary.full_years.includes(y)) ?? yrs[yrs.length - 1]) }, { xAxis: String(yrs[yrs.length - 1]) }]] } } : {}) })),
        }} />
        <Chart title="申請人角色占比（先進封裝核心）" sub="《專利營運新機制》M18 產業鏈角色占比變化" height={340} option={{
          grid: { left: 40, right: 12, top: 64, bottom: 28 }, tooltip: { trigger: 'axis' }, legend: { top: 0, textStyle: { color: '#A9B7C7' }, type: 'scroll' },
          xAxis: { type: 'category', data: yrs, ...axis() }, yAxis: { type: 'value', max: 100, ...axis('%') },
          series: roles.map(([r, v]) => { const tot = yrs.map((_, i) => Object.values(d.roles).reduce((s, a) => s + a[i], 0)); return { name: r, type: 'bar', stack: 'r', data: v.map((x, i) => +(x / Math.max(tot[i], 1) * 100).toFixed(1)), itemStyle: { color: ROLEC[r] ?? '#5A6B80' }, barMaxWidth: 36 } }),
        }} />
      </div>
      <Card title="策略轉向訊號" sub="《專利營運新機制》M15：對手在某技術突然加碼或停手；只比完整公開年份，件數 ≥ 30 才列">
        {d.shifts.length === 0 ? <p className="text-[13px] text-t2">完整公開年份不足，暫不計算。</p> :
          <table className="w-full text-[13px]"><thead className="text-[12px] text-t2"><tr>{['申請人', '技術節點', '前期', '後期', '變化'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr></thead>
            <tbody className="num">{d.shifts.map((s, i) => <tr key={i} className="border-t border-line"><td className="py-1.5 font-sans">{s.owner}</td><td className="font-sans">{d.nodes.find(n => n.k === s.node)?.label}</td><td>{s.early}</td><td>{s.late}</td><td className={s.chg > 0 ? 'text-ok' : 'text-err'}>{s.chg > 0 ? '▲' : '▼'} {Math.abs(s.chg * 100).toFixed(0)}%</td></tr>)}</tbody></table>}
        <p className="mt-2 text-[11px] text-t2">訊號不是結論：申請量變化可能來自子公司改名、委託代理人策略或審查延遲，需要人工判讀。</p>
      </Card>
    </div>
  )
}

function Search({ d }: { d: D }) {
  const { d: ix } = useJSON<P3Index>('p3_index.json')
  const [q, setQ] = useState(''); const [node, setNode] = useState(-1); const [st, setSt] = useState(-1); const [sel, setSel] = useState<P3Index['rows'][number] | null>(null)
  const rows = useMemo(() => {
    if (!ix) return []
    const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return ix.rows.filter(r => (node < 0 || (r[5] >> node) & 1) && (st < 0 || r[6] === st) && w.every(x => (r[2] + ' ' + ix.owners[r[3]] + ' ' + r[0] + ' ' + r[1]).toLowerCase().includes(x)))
  }, [ix, q, node, st])
  if (!ix) return <Loading />
  const ex: PRow | undefined = sel ? Object.values(d.examples).flat().find(e => e.app === sel[0]) : undefined
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1fr_380px]">
      <Card title={`專利搜尋（${rows.length.toLocaleString()} / ${ix.rows.length.toLocaleString()} 件）`} right={<div className="flex flex-wrap gap-2 text-[12px]">
        <select value={node} onChange={e => setNode(+e.target.value)} className="rounded-[6px] border border-line bg-s1 px-2 py-1"><option value={-1}>全部技術</option>{d.nodes.map((n, i) => <option key={n.k} value={i}>{n.label}</option>)}</select>
        <select value={st} onChange={e => setSt(+e.target.value)} className="rounded-[6px] border border-line bg-s1 px-2 py-1"><option value={-1}>全部狀態</option><option value={1}>已核准</option><option value={0}>審查中</option><option value={2}>已放棄</option></select></div>}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="英文關鍵字、公司、申請號、專利號，例如：hybrid bonding TSMC" className="mb-3 w-full rounded-[6px] border border-line bg-s1 px-3 py-2 text-[13px] focus:border-cyan focus:outline-none" />
        <div className="max-h-[560px] overflow-y-auto"><table className="w-full text-[13px]">
          <thead className="sticky top-0 bg-s2 text-[12px] text-t2"><tr><th className="py-1 text-left font-normal">專利／申請號</th><th className="text-left font-normal">標題</th><th className="text-left font-normal">申請人</th><th className="text-left font-normal">年</th><th className="text-left font-normal">狀態</th></tr></thead>
          <tbody>{rows.slice(0, 300).map(r => (
            <tr key={r[0]} onClick={() => setSel(r)} className={`cursor-pointer border-t border-line ${sel?.[0] === r[0] ? 'bg-s3' : 'hover:bg-s1'}`}>
              <td className="num py-1.5 pr-2">{r[1] || r[0]}</td><td className="pr-2">{r[2]}</td><td className="pr-2 text-t2">{ix.owners[r[3]]}</td><td className="num">{r[4]}</td><td className={ST[r[6]][1]}>{ST[r[6]][0]}</td>
            </tr>))}</tbody></table>
          {rows.length > 300 && <p className="py-2 text-center text-[12px] text-t2">只顯示前 300 筆，請加關鍵字縮小範圍。</p>}
          {rows.length === 0 && <p className="py-6 text-center text-[13px] text-t2">沒有符合的專利。標題是英文，請用英文關鍵字。</p>}
        </div>
      </Card>
      <Card title="專利詳細">
        {!sel ? <p className="text-[13px] text-t2">點左邊任一筆。</p> : (
          <div className="space-y-3 text-[13px]">
            <div className="text-[15px] font-semibold leading-snug">{sel[2]}</div>
            <dl className="grid grid-cols-[88px_1fr] gap-y-1.5">
              <dt className="text-t2">申請號</dt><dd className="num">{sel[0]}</dd>
              <dt className="text-t2">專利號</dt><dd className="num">{sel[1] || '尚未核准'}</dd>
              <dt className="text-t2">申請人</dt><dd>{ix.owners[sel[3]]}{sel[7] && <span className="text-t2">（{sel[7]}）</span>}</dd>
              <dt className="text-t2">申請年</dt><dd className="num">{sel[4]}</dd>
              <dt className="text-t2">狀態</dt><dd className={ST[sel[6]][1]}>{ST[sel[6]][0]}</dd>
              <dt className="text-t2">技術節點</dt><dd>{d.nodes.filter((_, i) => (sel[5] >> i) & 1).map(n => n.label).join('、') || '—'}</dd>
              {ex && <><dt className="text-t2">CPC</dt><dd className="num text-[12px]">{ex.cpc.join('  ')}</dd><dt className="text-t2">核准日</dt><dd className="num">{ex.granted}</dd></>}
            </dl>
            <div className="flex flex-col gap-1">
              <a className="text-cyan hover:underline" href={patentUrl(sel[0])} target="_blank" rel="noreferrer">USPTO Patent Center 官方案卷 ↗</a>
              {ex?.pub && <a className="text-cyan hover:underline" href={pubUrl(ex.pub)} target="_blank" rel="noreferrer">公開本全文（Google Patents）↗</a>}
            </div>
            <Badge s="model" /><p className="text-[11px] text-t2">技術節點由 CPC 自動歸類，未經人工確認。請求項原文請看官方案卷。</p>
          </div>)}
      </Card>
    </div>
  )
}

function Claims({ d }: { d: D }) {
  return (
    <div className="space-y-4">
      <Empty title="請求項特徵矩陣：尚未接入請求項原文" why="目前的資料來源（USPTO 申請檔案年度資料）只有書目資料，沒有請求項全文。你的規格要求每個技術特徵都必須能回到請求項原文，所以在拿到原文之前，這裡不放 AI 摘要充數。"
        next={<>接入方式（擇一）：① USPTO API 金鑰（需 ID.me 身分驗證）；② USPTO 每週核准全文大量檔（XML，免金鑰但檔案大）。接上後會依書中 M10／M35 做：請求項拆要素 → 對應技術節點 → 每個要素連回原文位置。</>} />
      <Card title="目前可以先看的：各節點最新核准案（可點官方案卷讀請求項）">
        <div className="grid gap-3 lg:grid-cols-2">{d.nodes.filter(n => d.adv_nodes.includes(n.k)).map(n => (
          <div key={n.k}><div className="mb-1 text-[13px] font-semibold text-cyan">{n.label}</div>
            <ul className="space-y-1 text-[12px]">{(d.examples[n.k] ?? []).slice(0, 4).map(e => <li key={e.app}><a href={patentUrl(e.app)} target="_blank" rel="noreferrer" className="hover:text-cyan"><span className="num text-t2">US {e.no}</span>　{e.title}　<span className="text-t2">— {e.owner}</span></a></li>)}</ul></div>))}</div>
      </Card>
    </div>
  )
}

function EvidenceTab({ d }: { d: D }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
      <Card title="資料來源">
        <dl className="grid grid-cols-[96px_1fr] gap-y-1.5 text-[13px]">
          <dt className="text-t2">來源</dt><dd>{d.source.name}</dd>
          <dt className="text-t2">鏡像</dt><dd><a className="text-cyan" href={`https://${d.source.mirror}`} target="_blank" rel="noreferrer">{d.source.mirror}</a></dd>
          <dt className="text-t2">授權</dt><dd>{d.source.license}</dd>
          <dt className="text-t2">原始筆數</dt><dd className="num">{d.source.rows?.toLocaleString() ?? '—'}</dd>
          <dt className="text-t2">抽取時間</dt><dd className="num">{d.source.extracted_at ?? '—'}</dd>
          <dt className="text-t2">篩選條件</dt><dd className="num break-all text-[12px]">{d.source.cpc_regex}</dd>
        </dl>
        <h4 className="mb-1 mt-4 text-[12px] text-t2">技術節點 ↔ CPC（本平台整理的候選對應，待專家核對）</h4>
        <table className="w-full text-[12px]"><tbody>{d.nodes.map(n => <tr key={n.k} className="border-t border-line"><td className="py-1 pr-2">{n.label}</td><td className="num text-t2">{n.cpc.join('、')}</td></tr>)}</tbody></table>
      </Card>
      <Card title="執行報告（原文）"><pre className="num max-h-[520px] overflow-auto rounded-[6px] bg-bg p-3 text-[11px] text-t2">{d.report}</pre></Card>
    </div>
  )
}
