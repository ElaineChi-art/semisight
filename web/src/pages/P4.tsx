import { useMemo, useState } from 'react'
import { PageHead } from '../layout'
import { useFR } from '../data'
import { Card, Chart, Empty, KPI, axis } from '../ui/kit'
import { Loading } from './P1'

const TYPE: Record<string, string> = { Rule: '規則', Notice: '公告', 'Proposed Rule': '草案', 'Presidential Document': '總統文件' }
export default function P4() {
  const { d, err } = useFR()
  const [ty, setTy] = useState('all'); const [semi, setSemi] = useState(false); const [q, setQ] = useState('')
  const rows = useMemo(() => !d ? [] : d.docs.filter(x => (ty === 'all' || x.type === ty) && (!semi || x.semiconductor) && (!q || (x.title + x.abstract).toLowerCase().includes(q.toLowerCase()))), [d, ty, semi, q])
  return (
    <>
      <PageHead title="科技風險分析：法規時間軸" en="P4 Risk Intelligence" sub={<>美國商務部工業安全局（BIS，出口管制主管機關）在聯邦公報發布的全部文件。來源：Federal Register 官方 API（公有領域）{d && <>，更新於 <span className="num">{d.generated.replace('T', ' ')}</span></>}</>} />
      {err ? <Empty title="法規資料載入失敗" why={err} /> : !d ? <Loading /> : <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KPI label={`文件總數（${d.since.slice(0, 7)} 起）`} value={d.n} unit="件" />
          <KPI label="規則（具法律效力）" value={d.by_type.Rule ?? 0} unit="件" tone="err" />
          <KPI label="草案（徵求意見）" value={d.by_type['Proposed Rule'] ?? 0} unit="件" tone="warn" />
          <KPI label="全文提到 semiconductor" value={d.n_semi} unit="件" tone="cyan" note="聯邦公報全文檢索結果" />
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
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="關鍵字（英文）" className="rounded-[6px] border border-line bg-s1 px-2 py-1" />
          <select value={ty} onChange={e => setTy(e.target.value)} className="rounded-[6px] border border-line bg-s1 px-2 py-1"><option value="all">全部類型</option>{Object.keys(d.by_type).map(t => <option key={t} value={t}>{TYPE[t] ?? t}</option>)}</select>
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
      </div>}
    </>
  )
}
