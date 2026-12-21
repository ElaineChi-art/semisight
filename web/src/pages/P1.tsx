import { useMemo, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { PageHead, Tabs } from '../layout'
import { useP1, useFindings, pct, f3, type P1 as D } from '../data'
import { Badge, Card, Chart, KPI, Frame, axis, useEvidence, Empty } from '../ui/kit'
import { wilson } from '../ui/stats'
import Errors from './P1Errors'

export const MODEL_STYLE: Record<string, { c: string; dash: 'solid' | 'dashed' }> = {
  LR: { c: '#20C7F7', dash: 'solid' }, RF: { c: '#7FB0EE', dash: 'solid' }, XGB: { c: '#9B8AFB', dash: 'solid' },
  IForest: { c: '#E18A52', dash: 'dashed' }, PCA: { c: '#27A6A1', dash: 'dashed' }, Mahalanobis: { c: '#D46FA8', dash: 'dashed' },
}
const NAME: Record<string, string> = { LR: '邏輯斯迴歸', RF: '隨機森林', XGB: 'XGBoost', IForest: '孤立森林（異常）', PCA: 'PCA 重建誤差（異常）', Mahalanobis: '馬氏距離（異常）' }
const TABS = [
  { to: '/p1', label: '總覽' }, { to: '/p1/quality', label: '資料品質' }, { to: '/p1/models', label: '模型比較' },
  { to: '/p1/anomaly', label: '異常偵測' }, { to: '/p1/errors', label: '錯誤分析' }, { to: '/p1/drift', label: '漂移監控' },
  { to: '/p1/explain', label: '可解釋性' }, { to: '/p1/run', label: '證據與重現' },
]

export default function P1() {
  const { d, err } = useP1()
  return (
    <>
      <PageHead title="製造智慧分析" en="P1 Manufacturing Intelligence" sub="找出製程異常，並說清楚模型什麼時候可信、什麼時候不可信。資料：UCI SECOM（CC BY 4.0）。" />
      <Tabs items={TABS} />
      {err ? <Empty title="資料載入失敗" why={err} /> : !d ? <Loading /> : (
        <Routes>
          <Route index element={<Overview d={d} />} />
          <Route path="quality" element={<Quality d={d} />} />
          <Route path="models" element={<Models d={d} />} />
          <Route path="anomaly" element={<Anomaly d={d} />} />
          <Route path="errors" element={<Errors d={d} />} />
          <Route path="drift" element={<Drift d={d} />} />
          <Route path="explain" element={<Explain d={d} />} />
          <Route path="run" element={<Run d={d} />} />
        </Routes>
      )}
    </>
  )
}
export function Loading({ err }: { err?: string }) {
  const { err: e1 } = useP1(), e = err || e1
  return e ? <Empty title="資料載入失敗" why={`${e}。請重新整理；仍然失敗的話，表示資料檔暫時讀不到。`} /> : <div role="status" className="grid h-60 place-items-center text-t2">載入中…</div>
}

// 依資料自動寫結論：信賴區間下限沒超過隨機基準 → 不能說有用
export function verdict(d: D) {
  const r = d.results, b = r.baseline.random_pr_auc
  const names = Object.keys(r.models)
  const top = names.reduce((a, k) => (r.models[k].pr_auc > r.models[a].pr_auc ? k : a), names[0])
  const sig = names.filter(k => r.models[k].pr_auc_ci[0] > b)
  return { b, top, sig, best: r.best }
}

function Overview({ d }: { d: D }) {
  const q = d.quality, r = d.results, best = r.models[r.best], v = verdict(d)
  const open = useEvidence(); const fs = useFindings()
  const byWord = (w: string) => () => { const f = fs.find(x => x.statement.includes(w)); if (f) open(f) }
  return (
    <Frame question="這套異常偵測模型現在能用嗎？" prov={d.provenance}
      answer={<><p>{v.sig.length === 0
        ? <><b className="text-warn">還不能。</b>{Object.keys(r.models).length} 個模型都沒有穩定贏過隨機挑選。</>
        : <>部分可以：{v.sig.map(k => NAME[k]).join('、')} 穩定贏過隨機挑選。</>}</p>
        <p className="text-[13px] text-t2">最高分是 {NAME[v.top]} {f3(r.models[v.top].pr_auc)}（95% 範圍 {f3(r.models[v.top].pr_auc_ci[0])}–{f3(r.models[v.top].pr_auc_ci[1])}），隨機挑選是 {f3(v.b)}。</p></>}
      decision={v.sig.length === 0 ? <><p><b>不要用它自動攔貨。</b></p><p className="text-[13px] text-t2">先處理漂移：{r.drift_summary.psi_gt_0_25} 個特徵的分布變了，這可能是原因之一。重新訓練後再評估。</p></> : <p>先用在人工複檢的排序，並持續監控漂移。</p>}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI at={['quality.n_samples', q.n_samples]} label="樣本數" value={q.n_samples.toLocaleString()} unit="筆" note={`${q.n_features} 個匿名感測特徵`} onSource={byWord('樣本')} />
        <KPI at={['quality.fail_rate', q.fail_rate]} label="失敗率（陽性率）" value={pct(q.fail_rate)} note={`${q.n_fail} 筆失敗；類別極不平衡`} />
        <KPI at={['quality.missing_overall', q.missing_overall]} label="整體缺失率" value={pct(q.missing_overall)} note={`${q.features_missing_gt50} 個特徵缺失超過 50%`} />
        <KPI at={[`results.models.${r.best}.pr_auc`, best.pr_auc]} label={`選定模型 ${r.best} 測試 PR-AUC`} value={f3(best.pr_auc)} tone={best.pr_auc_ci[0] > v.b ? 'ok' : 'warn'} note={`95% CI ${f3(best.pr_auc_ci[0])}–${f3(best.pr_auc_ci[1])}；隨機 ${f3(v.b)}`} onSource={byWord('最佳模型')} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title="待處理警示">
          <ul className="space-y-2 text-[13px]">
            <li className="flex gap-2"><span className="text-err">●</span><span>資料漂移：{r.drift_summary.psi_gt_0_25} 個特徵 PSI &gt; 0.25，另 {r.drift_summary.psi_0_1_to_0_25} 個 0.1–0.25。<button className="ml-1 text-cyan hover:underline" onClick={byWord('分布')}>證據</button></span></li>
            <li className="flex gap-2"><span className="text-warn">●</span><span>測試集只有 {r.split.test.fail} 筆失敗樣本，所有指標的信賴區間都很寬。</span></li>
            <li className="flex gap-2"><span className="text-warn">●</span><span>{q.n_constant} 個特徵是常數、{q.features_missing_gt50} 個缺失過半，已在前處理排除或填補。</span></li>
            <li className="flex gap-2"><span className="text-insuf">●</span><span>特徵是匿名代碼（f000–f589），無法對應到實際機台參數。</span></li>
          </ul>
        </Card>
        <Card title="時間切分（防資料洩漏）" sub="依時間先後切，不隨機打散；模型只用過去預測未來">
          <table className="w-full text-[13px]">
            <thead className="text-t2"><tr><th className="py-1 text-left font-normal">集合</th><th className="text-right font-normal">樣本</th><th className="text-right font-normal">失敗</th><th className="text-right font-normal">期間</th></tr></thead>
            <tbody className="num">{(['train', 'val', 'test'] as const).map(k => (
              <tr key={k} className="border-t border-line"><td className="py-1.5">{{ train: '訓練', val: '驗證', test: '測試' }[k]}</td><td className="text-right">{r.split[k].n}</td><td className="text-right">{r.split[k].fail}</td><td className="text-right text-t2">{r.split[k].from.slice(0, 10)} → {r.split[k].to.slice(0, 10)}</td></tr>
            ))}</tbody>
          </table>
        </Card>
      </div>
    </Frame>
  )
}

function Quality({ d }: { d: D }) {
  const q = d.quality
  const bins = ['0', '0–5%', '5–10%', '10–20%', '20–50%', '50–80%', '>80%']
  return (
    <Frame question="這份資料夠乾淨、夠用嗎？" prov={d.provenance}
      answer={<><p>大致完整，但<b className="text-warn">失敗樣本太少</b>：{q.n_samples.toLocaleString()} 筆裡只有 {q.n_fail} 筆失敗。</p><p className="text-[13px] text-t2">失敗率 {pct(q.fail_rate)}（95% 範圍 {wilson(q.n_fail, q.n_samples).map(x => pct(x)).join('–')}）；缺值占 {pct(q.missing_overall)}。</p></>}
      decision={<><p>可以拿來練方法，<b>不要拿來宣稱模型準確</b>。</p><p className="text-[13px] text-t2">{q.n_constant} 個固定不變的特徵已排除，缺值以中位數補上。</p></>}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI at={['quality.duplicate_rows', q.duplicate_rows]} label="重複列" value={q.duplicate_rows} />
        <KPI at={['quality.n_constant', q.n_constant]} label="常數特徵" value={q.n_constant} unit="個" note="沒有資訊量，已排除" />
        <KPI at={['quality.outlier_cells_z6', q.outlier_cells_z6]} label="極端值儲存格" value={q.outlier_cells_z6.toLocaleString()} note="|z| > 6" />
        <KPI label="資料期間" value={<span className="text-[16px]">{q.time_from.slice(0, 10)} → {q.time_to.slice(0, 10)}</span>} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Chart title="特徵缺失率分布" sub="每根柱子＝落在該缺失率區間的特徵數" option={{
          grid: { left: 48, right: 16, top: 24, bottom: 36 }, tooltip: { trigger: 'axis' },
          xAxis: { type: 'category', data: bins.slice(0, q.missing_hist.length), ...axis('缺失率') }, yAxis: { type: 'value', ...axis('特徵數') },
          series: [{ type: 'bar', data: q.missing_hist, itemStyle: { color: '#20C7F7', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 36, label: { show: true, position: 'top', color: '#E8EEF5' } }],
        }} />
        <Card title="缺失率最高的特徵">
          <div tabIndex={0} className="max-h-[300px] overflow-y-auto"><table className="w-full text-[13px] num">
            <tbody>{q.missing_top.map(m => <tr key={m.f} className="border-t border-line"><td className="py-1">{m.f}</td><td className="w-2/3"><div className="h-2 rounded bg-s3"><div className="h-2 rounded bg-warn" style={{ width: pct(m.rate) }} /></div></td><td className="text-right">{pct(m.rate)}</td></tr>)}</tbody>
          </table></div>
        </Card>
      </div>
      <Card title="極端值最多的特徵" sub="|z| > 6 的儲存格數">
        <div className="flex flex-wrap gap-2 num text-[12px]">{q.outlier_top.map(o => <span key={o.f} className="rounded-[6px] border border-line bg-s1 px-2 py-1">{o.f}<span className="ml-1 text-warn">{o.n}</span></span>)}</div>
      </Card>
    </Frame>
  )
}

function Models({ d }: { d: D }) {
  const r = d.results, names = Object.keys(r.models)
  const [k, setK] = useState('10')
  const c = r.cost[k]
  const cmax = Math.min(1, Math.ceil(Math.max(...names.flatMap(n => (r.models[n].calibration ?? []).flat())) * 1.15 * 10) / 10)
  return (
    <Frame question="哪個模型比較好？真的有比亂猜好嗎？" prov={d.provenance}
      answer={(() => { const v = verdict(d); return <><p>{v.sig.length === 0 ? <>最高分是 {NAME[v.top]}，但<b className="text-warn">沒有一個能確定比亂猜好</b>。</> : <>{v.sig.map(x => NAME[x]).join('、')} 能確定比亂猜好。</>}</p><p className="text-[13px] text-t2">判斷方法：95% 範圍的下限要高於隨機基準 {f3(v.b)}。{NAME[v.top]} 的下限是 {f3(r.models[v.top].pr_auc_ci[0])}。</p></> })()}
      decision={<><p>{c.fn === r.split.test.fail ? <b>以 {k} 倍漏判代價計算，全部放行最省，不必用模型。</b> : <b>以 {k} 倍漏判代價計算，閾值設在 {f3(c.best_threshold)} 成本最低。</b>}</p><p className="text-[13px] text-t2">這是用選定模型 {r.best} 算的。閾值是看過測試結果才挑的最好情況，實際使用只會更差或一樣。</p></>}>
      <Card title="模型比較表" sub="指標皆在測試集計算；閾值在驗證集決定。不平衡資料不看 Accuracy。">
        <div tabIndex={0} className="overflow-x-auto"><table className="w-full min-w-[820px] text-[13px]">
          <thead className="text-t2 text-[12px]"><tr>{['模型', '類型', '測試 PR-AUC', '95% CI', '驗證 PR-AUC', 'ROC-AUC', 'MCC', 'F1', 'TP/FP/FN/TN', '精確率≥10% 時的召回', 'Brier'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr></thead>
          <tbody className="num">{names.map(n => { const m = r.models[n]; const ok = m.pr_auc_ci[0] > r.baseline.random_pr_auc; return (
            <tr key={n} className={`border-t border-line ${n === r.best ? 'bg-s3/50' : ''}`}>
              <td className="py-2"><span className="mr-2 inline-block h-0.5 w-4 align-middle" style={{ background: MODEL_STYLE[n].c, borderTop: MODEL_STYLE[n].dash === 'dashed' ? `2px dashed ${MODEL_STYLE[n].c}` : undefined, height: MODEL_STYLE[n].dash === 'dashed' ? 0 : 2 }} />{n}{n === r.best && <span className="ml-1 text-[10px] text-cyan">選定</span>}</td>
              <td className="font-sans text-t2">{m.kind === 'classifier' ? '分類' : '異常'}</td>
              <td className={ok ? 'text-ok' : ''}>{f3(m.pr_auc)}</td><td className="text-t2">{f3(m.pr_auc_ci[0])}–{f3(m.pr_auc_ci[1])}</td>
              <td>{f3(m.val_pr_auc)}</td><td>{f3(m.roc_auc)}</td><td>{f3(m.mcc)}</td><td>{f3(m.f1)}</td>
              <td className="text-t2">{m.tp}/{m.fp}/{m.fn}/{m.tn}</td><td>{pct(m.recall_at_p10, 0)}</td><td>{m.brier != null ? f3(m.brier) : '—'}</td>
            </tr>) })}
            <tr className="border-t border-line text-t2"><td className="py-2">隨機基準</td><td className="font-sans">—</td><td>{f3(r.baseline.random_pr_auc)}</td><td colSpan={8} className="font-sans">＝測試集陽性率；PR-AUC 要穩定高於這條線才算有用</td></tr>
          </tbody>
        </table></div>
      </Card>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Chart title="PR 曲線（測試集）" sub="橫軸＝召回率、縱軸＝精確率。實線＝分類模型，虛線＝異常偵測，灰點線＝隨機基準" height={340} option={{
          grid: { left: 52, right: 56, top: 64, bottom: 40 }, tooltip: { trigger: 'item', formatter: (p: { seriesName: string; value: number[] }) => `${p.seriesName}<br/>召回 ${pct(p.value[0])}　精確率 ${pct(p.value[1])}` },
          legend: { top: 0, textStyle: { color: '#A9B7C7' } },
          xAxis: { type: 'value', min: 0, max: 1, ...axis() }, yAxis: { type: 'value', min: 0, ...axis() },
          series: [...names.map(n => ({ name: n, type: 'line', showSymbol: false, data: r.models[n].pr_curve.filter(([rc]) => rc > 0), lineStyle: { width: 2, color: MODEL_STYLE[n].c, type: MODEL_STYLE[n].dash }, itemStyle: { color: MODEL_STYLE[n].c } })),
            { name: '隨機', type: 'line', showSymbol: false, data: [[0, r.baseline.random_pr_auc], [1, r.baseline.random_pr_auc]], lineStyle: { color: '#9AA6B2', type: 'dotted', width: 1 }, itemStyle: { color: '#9AA6B2' } }],
        }} />
        <Chart title="校準曲線（分類模型）" sub="橫軸＝預測機率、縱軸＝實際失敗比例；越靠近對角線越可信" height={340} option={{
          grid: { left: 52, right: 72, top: 64, bottom: 40 }, tooltip: { trigger: 'item' }, legend: { top: 0, textStyle: { color: '#A9B7C7' } },
          xAxis: { type: 'value', min: 0, max: cmax, ...axis() }, yAxis: { type: 'value', min: 0, max: cmax, ...axis() },
          series: [...names.filter(n => r.models[n].calibration).map(n => ({ name: n, type: 'line', data: r.models[n].calibration, symbolSize: 8, lineStyle: { width: 2, color: MODEL_STYLE[n].c }, itemStyle: { color: MODEL_STYLE[n].c } })),
            { name: '完美校準', type: 'line', showSymbol: false, data: [[0, 0], [cmax, cmax]], lineStyle: { color: '#9AA6B2', type: 'dotted', width: 1 }, itemStyle: { color: '#9AA6B2' } }],
        }} />
      </div>
      <Chart title={`成本曲線：漏判 1 件的代價＝誤報 ${k} 件（模型 ${r.best}）`} sub="總成本＝誤報數＋k×漏判數；找成本最低的閾值" height={300}
        option={{
          grid: { left: 56, right: 16, top: 24, bottom: 40 }, tooltip: { trigger: 'axis' },
          xAxis: { type: 'value', scale: true, ...axis('閾值') }, yAxis: { type: 'value', ...axis('總成本') },
          series: [{ type: 'line', showSymbol: false, data: c.points, lineStyle: { width: 2, color: '#20C7F7' }, itemStyle: { color: '#20C7F7' },
            markPoint: { data: [{ coord: [c.best_threshold, c.best_cost], value: c.best_cost }], itemStyle: { color: '#F4B740' }, label: { color: '#07111F' } } }],
        }}
        foot={<div className="flex flex-wrap items-center gap-2">漏判代價倍數
          {Object.keys(r.cost).map(x => <button key={x} onClick={() => setK(x)} className={`rounded-[6px] border px-2 py-0.5 num ${x === k ? 'border-cyan text-cyan' : 'border-line'}`}>{x}</button>)}
          <span className="ml-2">最低成本 {c.best_cost}：誤報 {c.fp}、漏判 {c.fn}。{c.fn === r.split.test.fail && <b className="text-warn">最佳策略是全部放行——模型在這個代價下沒有幫助。</b>}</span></div>} />
    </Frame>
  )
}

function Anomaly({ d }: { d: D }) {
  const t = d.results.timeline
  const [n, setN] = useState(20)
  const [sp, setSp] = useState<'test' | 'val' | 'train' | 'all'>('test')
  const pool = useMemo(() => t.map((x, i) => ({ ...x, id: i })).filter(x => sp === 'all' || x.split === sp), [t, sp])
  const top = useMemo(() => [...pool].sort((a, b) => b.score - a.score).slice(0, n), [pool, n])
  const hit = top.filter(x => x.y === 1).length, base = pool.filter(x => x.y === 1).length / pool.length, ci = wilson(hit, top.length)
  const SP = { test: '測試期', val: '驗證期', train: '訓練期', all: '全部期間' }
  const ranges = (['train', 'val', 'test'] as const).map(s => { const xs = t.filter(x => x.split === s); return [xs[0]?.ts, xs[xs.length - 1]?.ts, s] as const })
  return (
    <Frame question="分數最異常的樣本，真的比較容易失敗嗎？" prov={d.provenance}
      answer={<><p>{ci[0] > base ? <><b className="text-ok">是。</b></> : <><b className="text-warn">看不出來。</b></>}{SP[sp]}最異常的 {top.length} 筆裡，有 {hit} 筆真的失敗（{pct(hit / top.length)}）。</p><p className="text-[13px] text-t2">95% 範圍 {pct(ci[0])}–{pct(ci[1])}；隨便挑的失敗率是 {pct(base)}。</p></>}
      decision={<><p>{ci[0] > base ? <b>可以先檢查分數高的樣本。</b> : <b>不要只靠異常分數決定先查誰。</b>}</p><p className="text-[13px] text-t2">可以在下方換期間與筆數，答案會跟著重算。</p></>}
      limits={['訓練期的分數是模型看過的資料，不能當成績；判斷請以測試期為準。']}>
      <Chart title="異常分數時間軸（孤立森林，只用訓練期正常樣本擬合）" sub="圓點＝正常、三角形＝實際失敗；分數越高越異常" height={360} option={{
        grid: { left: 56, right: 16, top: 36, bottom: 48 }, tooltip: { trigger: 'item', formatter: (p: { value: [string, number]; seriesName: string }) => `${p.value[0]}<br/>${p.seriesName}　分數 ${p.value[1]}` },
        legend: { top: 0, textStyle: { color: '#A9B7C7' } },
        xAxis: { type: 'time', ...axis() }, yAxis: { type: 'value', scale: true, ...axis('異常分數') },
        series: [
          { name: '正常', type: 'scatter', symbolSize: 4, data: t.filter(x => !x.y).map(x => [x.ts, x.score]), itemStyle: { color: '#4F8BD6', opacity: .55 },
            markArea: { silent: true, itemStyle: { color: 'rgba(32,199,247,0.05)' }, label: { color: '#A9B7C7', position: 'insideTop' }, data: ranges.map(([a, b, s]) => [{ xAxis: a, name: { train: '訓練', val: '驗證', test: '測試' }[s] }, { xAxis: b }]) } },
          { name: '實際失敗', type: 'scatter', symbol: 'triangle', symbolSize: 9, data: t.filter(x => x.y).map(x => [x.ts, x.score]), itemStyle: { color: '#F06464', borderColor: '#12243A', borderWidth: 1 } },
        ],
      }} />
      <Card title={`${SP[sp]}最異常的前 ${top.length} 筆`} sub={`實際失敗 ${hit} 筆`}
        right={<div className="flex gap-2"><select aria-label="期間" value={sp} onChange={e => setSp(e.target.value as typeof sp)} className="rounded-[6px] border border-line bg-s1 px-2 py-1 text-[12px]">{Object.entries(SP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><select aria-label="筆數" value={n} onChange={e => setN(+e.target.value)} className="rounded-[6px] border border-line bg-s1 px-2 py-1 text-[12px]">{[10, 20, 50, 100].map(x => <option key={x} value={x}>前 {x}</option>)}</select></div>}>
        <div tabIndex={0} className="max-h-[360px] overflow-y-auto"><table className="w-full text-[13px] num">
          <thead className="sticky top-0 bg-s2 text-t2 text-[12px]"><tr><th className="py-1 text-left font-normal">排名</th><th className="text-left font-normal">時間</th><th className="text-left font-normal">集合</th><th className="text-right font-normal">分數</th><th className="text-right font-normal">實際</th></tr></thead>
          <tbody>{top.map((x, i) => <tr key={x.id} className="border-t border-line"><td className="py-1">{i + 1}</td><td>{x.ts}</td><td className="font-sans text-t2">{{ train: '訓練', val: '驗證', test: '測試' }[x.split]}</td><td className="text-right">{x.score.toFixed(4)}</td><td className="text-right">{x.y ? <span className="text-err">▲ 失敗</span> : <span className="text-t2">正常</span>}</td></tr>)}</tbody>
        </table></div>
      </Card>
    </Frame>
  )
}

function Drift({ d }: { d: D }) {
  const r = d.results, top = r.drift.slice(0, 20)
  const lvl = (p: number) => p > .25 ? ['明顯漂移', 'text-err'] : p > .1 ? ['輕微', 'text-warn'] : ['穩定', 'text-ok']
  return (
    <Frame question="機台資料有沒有隨時間變掉？" prov={d.provenance}
      answer={<><p><b className="text-err">有，而且很多。</b>{r.drift_summary.psi_gt_0_25} 個特徵的分布明顯改變。</p><p className="text-[13px] text-t2">對照組：把時間打散重排 {r.drift_null.n_perm} 次，平均只有 {r.drift_null.mean} 個、最多 {r.drift_null.max} 個，所以不是碰巧。</p></>}
      decision={<><p><b>舊模型不要直接沿用，先重新訓練。</b></p><p className="text-[13px] text-t2">從下方漂移最大的特徵開始，請製程工程師確認是機台調整還是感測器問題。</p></>}
      limits={['PSI 門檻是業界慣例，不是統計檢定；漂移大不等於製程變差。']}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KPI at={['results.drift_summary.psi_gt_0_25', r.drift_summary.psi_gt_0_25]} label="明顯漂移（PSI > 0.25）" value={r.drift_summary.psi_gt_0_25} unit="個特徵" tone="err" />
        <KPI at={['results.drift_summary.psi_0_1_to_0_25', r.drift_summary.psi_0_1_to_0_25]} label="輕微漂移（0.1–0.25）" value={r.drift_summary.psi_0_1_to_0_25} unit="個特徵" tone="warn" />
        <KPI label="比較期間" value={<span className="text-[15px]">訓練期 vs 測試期</span>} note={`${r.split.train.from.slice(0, 10)}–${r.split.train.to.slice(0, 10)} ↔ ${r.split.test.from.slice(0, 10)}–${r.split.test.to.slice(0, 10)}`} />
      </div>
      <Chart title="漂移最大的 20 個特徵（PSI）" sub="虛線 0.1＝開始注意，0.25＝明顯漂移（業界常用門檻）" height={420} option={{
        grid: { left: 56, right: 24, top: 16, bottom: 40 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        xAxis: { type: 'value', ...axis('PSI') }, yAxis: { type: 'category', inverse: true, data: top.map(t => t.f), ...axis() },
        series: [{ type: 'bar', barMaxWidth: 14, data: top.map(t => ({ value: t.psi, itemStyle: { color: t.psi > .25 ? '#F06464' : '#F4B740', borderRadius: [0, 4, 4, 0] } })),
          markLine: { symbol: 'none', lineStyle: { type: 'dashed', color: '#9AA6B2' }, label: { color: '#A9B7C7' }, data: [{ xAxis: .1 }, { xAxis: .25 }] } }],
      }} />
      <Card title="漂移明細（前 60）">
        <div tabIndex={0} className="max-h-[360px] overflow-y-auto"><table className="w-full text-[13px] num">
          <thead className="sticky top-0 bg-s2 text-[12px] text-t2"><tr><th className="py-1 text-left font-normal">特徵</th><th className="text-right font-normal">PSI</th><th className="text-right font-normal">KS 統計量</th><th className="text-right font-normal">KS p 值</th><th className="text-right font-normal">判讀</th></tr></thead>
          <tbody>{r.drift.map(x => { const [t, c] = lvl(x.psi); return <tr key={x.f} className="border-t border-line"><td className="py-1">{x.f}</td><td className="text-right">{x.psi.toFixed(3)}</td><td className="text-right">{x.ks.toFixed(3)}</td><td className="text-right text-t2">{x.ks_p.toExponential(1)}</td><td className={`text-right font-sans ${c}`}>{t}</td></tr> })}</tbody>
        </table></div>
      </Card>
    </Frame>
  )
}

function Explain({ d }: { d: D }) {
  const s = d.results.shap, sure = s.top.filter(x => x.top5_rate > .95)
  return (
    <Frame question="模型主要看哪些特徵做判斷？" prov={d.provenance}
      answer={<><p>最依賴 <b className="num">{s.top[0].f}</b>，影響力是平均特徵的 {(s.top[0].mean_abs / s.mean_all).toFixed(0)} 倍。</p><p className="text-[13px] text-t2">重抽樣本後仍穩定排在前五名的有：{sure.map(x => x.f).join('、') || '沒有'}。</p></>}
      decision={<><p><b>先請工程師查 {s.top[0].f} 對應哪個感測器。</b></p><p className="text-[13px] text-t2">只能當線索：模型本身還沒贏過隨機挑選。</p></>}>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Chart title={`整體特徵重要度（${s.model}，SHAP 平均絕對值）`} sub="在測試集上計算；標籤後方是 95% 範圍" height={440} option={{
        grid: { left: 56, right: 120, top: 16, bottom: 40 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        xAxis: { type: 'value', ...axis('平均 |SHAP|') }, yAxis: { type: 'category', inverse: true, data: s.top.map(t => t.f), ...axis() },
        series: [{ type: 'bar', barMaxWidth: 16, data: s.top.map(t => t.mean_abs), itemStyle: { color: '#9B8AFB', borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', color: '#E8EEF5', formatter: (p: { value: number; dataIndex: number }) => `${p.value.toFixed(2)}（${s.top[p.dataIndex].ci95.map(x => x.toFixed(2)).join('–')}）` } }],
      }} />
      <Card title="適用限制">
        <ul className="list-disc space-y-2 pl-4 text-[13px] text-t2">
          <li>解釋的是 <b className="text-t1">{s.model}</b> 這個模型怎麼想，不是製程真正的因果。</li>
          <li>{s.model} 的測試 PR-AUC 只有 {f3(d.results.models[s.model].pr_auc)}，模型本身不準時，重要度只能當線索。</li>
          <li>特徵匿名，要由製程工程師對照機台參數表才能解讀。</li>
          <li>有大量缺失值與漂移，重要度在不同時期可能不同。</li>
          <li>解釋器：shap.TreeExplainer（依樹路徑計算），在測試集 {d.results.split.test.n} 筆樣本上平均。</li>
        </ul>
      </Card>
    </div>
    </Frame>
  )
}

function Run({ d }: { d: D }) {
  const r = d.results
  const fs = useFindings().filter(f => f.module === 'P1'); const open = useEvidence()
  return (
    <Frame question="別人能不能重做出一樣的結果？" prov={d.provenance}
      answer={<><p><b>結論可以，個別數字不一定。</b>隨機森林與 XGBoost 換一台不同處理器的電腦，錯誤件數會變；其他模型實測相同。</p><p className="text-[13px] text-t2">只換隨機種子重訓 {r.errors_meta.seed_range.n} 次，{r.errors_meta.model} 的誤報就在 {r.errors_meta.seed_range.fp.join("–")} 筆之間變動。網站數字以雲端每次發布重算的為準。</p></>}
      decision={<><p><b>不相信數字的話，照下方三行指令自己跑。</b></p><p className="text-[13px] text-t2">雜湊相同，代表用的是同一份資料。</p></>}>
      <Card title="本次執行的結論（都可追溯到證據）">
        <ul className="divide-y divide-line">{fs.map(f => (
          <li key={f.finding_id} className="flex flex-wrap items-center gap-3 py-2.5">
            <Badge s={f.review_status} /><span className="flex-1 text-[13px]">{f.statement}</span>
            <button className="text-[12px] text-cyan hover:underline" onClick={() => open(f)}>查看證據 →</button>
          </li>))}</ul>
      </Card>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title="資料與程式版本">
          <dl className="grid grid-cols-[120px_1fr] gap-y-1.5 text-[13px]">
            <dt className="text-t2">執行時間</dt><dd className="num">{d.generated}</dd>
            <dt className="text-t2">程式版本</dt><dd className="num">{d.git}</dd>
            <dt className="text-t2">資料雜湊</dt><dd className="num">{d.data_hash}</dd>
            <dt className="text-t2">耗時</dt><dd className="num">{d.results.seconds} 秒</dd>
            <dt className="text-t2">隨機種子</dt><dd className="num">{String(d.provenance.params?.seed ?? '—')}</dd>
          </dl>
          <h3 className="mb-1 mt-4 text-[12px] text-t2">原始檔 SHA-256</h3>
          <ul className="space-y-1 text-[11px] num">{Object.entries(d.manifest).map(([k, v]) => <li key={k} className="break-all"><span className="text-t1">{k}</span> <span className="text-t2">{String(v)}</span></li>)}</ul>
        </Card>
        <Card title="一鍵重跑" sub="同一份公開資料、同一套程式">
          <pre tabIndex={0} className="num overflow-x-auto rounded-[6px] bg-bg p-3 text-[12px] text-t1">{`git clone https://github.com/ElaineChi-art/semisight
cd semisight && python -m venv .venv && .venv/bin/pip install -e .
.venv/bin/python scripts/run_p1.py`}</pre>
          <h3 className="mb-1 mt-4 text-[12px] text-t2">執行報告（原文）</h3>
          <pre tabIndex={0} className="num max-h-[220px] overflow-auto rounded-[6px] bg-bg p-3 text-[11px] text-t2">{d.report}</pre>
        </Card>
      </div>
    </Frame>
  )
}
