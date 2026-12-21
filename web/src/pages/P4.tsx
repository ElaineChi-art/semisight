import { useMemo, useState } from 'react'
import { PageHead } from '../layout'
import { useFR, type FR } from '../data'
import { Card, Chart, Empty, Frame, KPI, axis } from '../ui/kit'
import { poisson } from '../ui/stats'
import { Loading } from './P1'

const TYPE: Record<string, string> = { Rule: '規則', Notice: '公告', 'Proposed Rule': '草案', 'Presidential Document': '總統文件' }
/** 最近一年與前一年的件數（以資料產生日往回算） */
function yoy(d: FR, rule: boolean) {
  const end = new Date(d.generated.slice(0, 10)).getTime(), yr = 365 * 864e5
  const xs = d.docs.filter(x => !rule || x.type === 'Rule').map(x => end - new Date(x.publication_date).getTime())
  const now = xs.filter(a => a < yr).length, prev = xs.filter(a => a >= yr && a < 2 * yr).length
  const a = poisson(now), b = poisson(prev)
  return { now, prev, a, b, dir: a[1] < b[0] ? '變少' : a[0] > b[1] ? '變多' : '看不出明顯變化' }
}
const rng = (x: [number, number]) => x.map(v => v.toFixed(0)).join('–')
export default function P4() {
  const { d, err } = useFR()
  const [ty, setTy] = useState('all'); const [semi, setSemi] = useState(false); const [q, setQ] = useState('')
  const rows = useMemo(() => !d ? [] : d.docs.filter(x => (ty === 'all' || x.type === ty) && (!semi || x.semiconductor) && (!q || (x.title + x.abstract).toLowerCase().includes(q.toLowerCase()))), [d, ty, semi, q])
  return (
    <>
      <PageHead title="科技風險分析：法規時間軸" en="P4 Risk Intelligence" sub={<>美國商務部工業安全局（BIS，出口管制主管機關）在聯邦公報發布的全部文件。來源：Federal Register 官方 API（公有領域）{d && <>，更新於 <span className="num">{d.generated.replace('T', ' ')}</span></>}</>} />
      {err ? <Empty title="法規資料載入失敗" why={err} /> : !d ? <Loading /> : <Frame question="美國出口管制最近變嚴了嗎？" prov={d.provenance}
        answer={(() => { const r = yoy(d, true); return <><p>具法律效力的規則：最近一年 <b>{r.now}</b> 件，前一年 {r.prev} 件，<b className="text-warn">{r.dir}</b>。</p><p className="text-[13px] text-t2">95% 範圍：最近一年 {rng(r.a)} 件，前一年 {rng(r.b)} 件。件數多少不等於管制鬆緊，要讀內容才知道。</p></> })()}
        decision={(() => { const x = d.docs.find(y => y.type === 'Rule' && y.semiconductor); return <><p><b>先讀最新一件提到半導體的規則。</b></p>{x && <p className="text-[13px]"><a className="text-cyan hover:underline" href={x.html_url} target="_blank" rel="noreferrer">{x.publication_date}　{x.title} ↗</a></p>}<p className="text-[13px] text-t2">是否適用你的產品，需由法律專業人員判斷。</p></> })()}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KPI at={['n', d.n]} label={`文件總數（${d.since.slice(0, 7)} 起）`} value={d.n} unit="件" />
          <KPI at={['by_type.Rule', d.by_type.Rule ?? 0]} label="規則（具法律效力）" value={d.by_type.Rule ?? 0} unit="件" tone="err" />
          <KPI label="草案（徵求意見）" value={d.by_type['Proposed Rule'] ?? 0} unit="件" tone="warn" />
          <KPI at={['n_semi', d.n_semi]} label="全文提到 semiconductor" value={d.n_semi} unit="件" tone="cyan" note="聯邦公報全文檢索結果" />
        </div>
        <Chart title="每月發布件數" sub="堆疊：規則／其他；折線＝提到半導體" height={280} option={{
          grid: { left: 40, right: 16, top: 36, bottom: 40 }, tooltip: { trigger: 'axis' }, legend: { top: 0, textStyle: { color: '#A9B7C7' } },
          xAxis: { type: 'category', data: d.months, ...axis() }, yAxis: { type: 'value', minInterval: 1, ...axis() },
          series: [
            { name: '規則', type: 'bar', stack: 'a', data: d.monthly_rule, itemStyle: { color: '#F06464' }, barMaxWidth: 18 },
            { name: '其他文件', type: 'bar', stack: 'a', data: d.monthly_all.map((v, i) => v - d.monthly_rule[i]), itemStyle: { color: '#4F8BD6', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 18 },
            { name: '提到半導體', type: 'line', data: d.monthly_semi, symbolSize: 6, lineStyle: { color: '#20C7F7', width: 2 }, itemStyle: { color: '#20C7F7' } },
          ],
        }} />
        <Card title={`法規時間軸（${rows.length} 件）`} right={<div className="flex flex-wrap items-center gap-2 text-[12px]">
          <input aria-label="搜尋法規" value={q} onChange={e => setQ(e.target.value)} placeholder="關鍵字（英文）" className="rounded-[6px] border border-line bg-s1 px-2 py-1" />
          <select aria-label="文件類型" value={ty} onChange={e => setTy(e.target.value)} className="rounded-[6px] border border-line bg-s1 px-2 py-1"><option value="all">全部類型</option>{Object.keys(d.by_type).map(t => <option key={t} value={t}>{TYPE[t] ?? t}</option>)}</select>
          <label className="flex items-center gap-1"><input type="checkbox" checked={semi} onChange={e => setSemi(e.target.checked)} />只看半導體</label></div>}>
          <ol className="relative ml-2 border-l border-line">{rows.slice(0, 120).map(x => (
            <li key={x.document_number} className="relative py-3 pl-5">
              <span className={`absolute -left-[5px] top-4 h-2.5 w-2.5 rounded-full ${x.type === 'Rule' ? 'bg-err' : x.type === 'Proposed Rule' ? 'bg-warn' : 'bg-blue'}`} />
              <div className="flex flex-wrap items-center gap-2 text-[12px]"><span className="num text-t2">{x.publication_date}</span><span className="rounded bg-s3 px-1.5">{TYPE[x.type] ?? x.type}</span>{x.semiconductor && <span className="rounded bg-cyan/15 px-1.5 text-cyan">半導體</span>}{x.effective_on && <span className="text-t2">生效 <span className="num">{x.effective_on}</span></span>}<span className="num text-t2">FR Doc. {x.document_number}</span></div>
              <a href={x.html_url} target="_blank" rel="noreferrer" className="mt-0.5 block text-[14px] hover:text-cyan">{x.title} ↗</a>
              {x.abstract && <p className="mt-1 line-clamp-2 text-[12px] text-t2">{x.abstract}</p>}
            </li>))}</ol>
          {rows.length > 120 && <p className="pt-2 text-[12px] text-t2">只顯示前 120 件，請用篩選縮小範圍。</p>}
          {rows.length === 0 && <p className="py-6 text-center text-[13px] text-t2">沒有符合的文件。</p>}
        </Card>
        <Card title="下一步（建置中）"><p className="text-[13px] text-t2">把每則規則抓成法規快照（日期＋原文），連到 P3 專利請求項與 P1 製程參數，產生「技術是否落入管制」的待審結論——這類結論屬法律判斷，必須人工確認。</p></Card>
      </Frame>}
    </>
  )
}
