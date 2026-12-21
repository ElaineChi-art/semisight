// P1 錯誤分析：問題—證據—決策版型（計劃書 V2 §5.1、§10.6 十項檢查）
// 畫面上每個數字都來自 p1.json（Artifact p1.results.v2），文字解讀也是由同一份資料的事實組出來，不另外手寫。
import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { P1, ErrCase, ErrCat } from '../data'
import { Card, Chart, QED, Num, axis, rowClick } from '../ui/kit'

const CAT: Record<ErrCat, { t: string; c: string }> = {
  quality: { t: '資料品質', c: '#F4B740' }, drift: { t: '漂移', c: '#F88A8A' }, boundary: { t: '邊界樣本', c: '#9B8AFB' }, other: { t: '無法歸類', c: '#A9B7C7' },
}
const TYPE = { FP: '誤報（正常判成失敗）', FN: '漏判（失敗判成正常）' }

/** 用這筆樣本自己的數字組出解讀；不加資料裡沒有的推論 */
function explain(c: ErrCase, thr: number) {
  const push = c.top.filter(t => (c.type === 'FP' ? t.shap > 0 : t.shap < 0)).slice(0, 2)
  const drift = c.top.filter(t => t.psi > .25)
  const miss = c.top.filter(t => t.value == null)
  const parts = [`分數 ${c.score.toFixed(3)}，閾值 ${thr.toFixed(3)}，所以被判成${c.type === 'FP' ? '失敗' : '正常'}，但實際是${c.type === 'FP' ? '正常' : '失敗'}。`]
  if (push.length) parts.push(`把它推向錯誤方向最多的是 ${push.map(t => `${t.f}（值 ${t.value ?? '缺失'}，SHAP ${t.shap > 0 ? '+' : ''}${t.shap}）`).join('、')}。`)
  if (c.category === 'drift') parts.push(`影響最大的 5 個特徵中有 ${drift.length} 個在訓練期到測試期明顯漂移（${drift.map(t => `${t.f} PSI ${t.psi}`).join('、')}），模型學到的分布已經不適用。`)
  if (c.category === 'quality') parts.push(miss.length ? `${miss.map(t => t.f).join('、')} 是缺值、被補成訓練期中位數，模型看到的不是真實量測。` : `這筆樣本 ${(c.missing_rate * 100).toFixed(1)}% 的特徵缺值，屬於測試集缺值最多的一成。`)
  if (c.category === 'boundary') parts.push('分數離閾值很近，閾值稍微調整就會改判。')
  if (c.category === 'other') parts.push('不符合資料品質、漂移、邊界三條規則；特徵是匿名代碼，無法再往下追原因。')
  return parts.join('')
}

function csv(rows: ErrCase[]) {
  const h = ['sample_id', 'secom_row', 'timestamp', 'type', 'score', 'category', 'flags', 'missing_rate', 'top_features(f:shap:value:psi)']
  const body = rows.map(c => [c.sample_id, c.row, c.ts, c.type, c.score, c.category, c.flags.join('|'), c.missing_rate, c.top.map(t => `${t.f}:${t.shap}:${t.value ?? 'NA'}:${t.psi}`).join(' ')].join(','))
  const url = URL.createObjectURL(new Blob(['\ufeff' + [h.join(','), ...body].join('\n')], { type: 'text/csv' }))
  const a = document.createElement('a'); a.href = url; a.download = 'semisight_p1_errors.csv'; a.click(); URL.revokeObjectURL(url)
}

export default function Errors({ d }: { d: P1 }) {
  const m = d.results.errors_meta, E = d.results.errors, A = d.provenance?.artifact_id ?? ''
  const [sel, setSel] = useState(0), [k, setK] = useState('10'), [cat, setCat] = useState<ErrCat | 'all'>('all')
  const rows = useMemo(() => E.filter(c => cat === 'all' || c.category === cat), [E, cat])
  const reps = useMemo(() => m.order.filter(c => m.by_category[c].FP + m.by_category[c].FN > 0).map(c => E.find(x => x.category === c)!).slice(0, 3), [E, m])
  const x = rows[Math.min(sel, rows.length - 1)]
  const rnd = m.baselines.random_same_rate, alln = m.baselines.all_normal
  const sameAsRandom = m.fp >= rnd.fp * .9 && m.fn >= rnd.fn * .9
  const kk = Number(k), C = m.cost[k], N = m.n_test, P = m.positives
  const now = m.fp + kk * m.fn, passAll = kk * P, stopAll = N - P
  const options = [{ t: '目前閾值', c: now }, { t: `事後最佳閾值 ${C.best_threshold.toFixed(3)}`, c: C.best_cost }, { t: '全部放行（不靠模型）', c: passAll }, { t: '全部攔下檢查', c: stopAll }]
  const best = options.reduce((a, b) => (b.c < a.c ? b : a))

  return (
    <QED
      question="模型在哪些樣本上判錯？為什麼？"
      prov={d.provenance}
      q={<>
        <Card>
          <div className="text-[12px] text-t2">誤報 FP（{m.model}，測試集）</div>
          <div className="mt-1 text-[28px] font-semibold text-warn"><Num art={A} path="results.errors_meta.fp" v={m.fp} /><span className="ml-1 text-[13px] font-normal text-t2">筆</span></div>
          <div className="num text-[12px] text-t2">95% 範圍 <Num art={A} path="results.errors_meta.fp_ci95.0" v={m.fp_ci95[0]} />–<Num art={A} path="results.errors_meta.fp_ci95.1" v={m.fp_ci95[1]} />（bootstrap {String(d.provenance.params?.bootstrap ?? "")} 次）</div>
          <div className="mt-2 border-t border-line pt-2 text-[12px] text-t2">基準：{rnd.label} → <Num art={A} path="results.errors_meta.baselines.random_same_rate.fp" v={rnd.fp} />；{alln.label} → <Num art={A} path="results.errors_meta.baselines.all_normal.fp" v={alln.fp} /></div>
        </Card>
        <Card>
          <div className="text-[12px] text-t2">漏判 FN（{m.model}，測試集）</div>
          <div className="mt-1 text-[28px] font-semibold text-err"><Num art={A} path="results.errors_meta.fn" v={m.fn} /><span className="ml-1 text-[13px] font-normal text-t2">/ <Num art={A} path="results.errors_meta.positives" v={P} /> 筆失敗</span></div>
          <div className="num text-[12px] text-t2">95% 範圍 <Num art={A} path="results.errors_meta.fn_ci95.0" v={m.fn_ci95[0]} />–<Num art={A} path="results.errors_meta.fn_ci95.1" v={m.fn_ci95[1]} /></div>
          <div className="mt-2 border-t border-line pt-2 text-[12px] text-t2">基準：{rnd.label} → <Num art={A} path="results.errors_meta.baselines.random_same_rate.fn" v={rnd.fn} />；{alln.label} → <Num art={A} path="results.errors_meta.baselines.all_normal.fn" v={alln.fn} /></div>
        </Card>
        <Card className="border-warn/50">
          <p className="text-[13px] leading-relaxed"><b className="text-warn">這個模型很不穩定。</b>只換隨機種子重訓 {m.seed_range.n} 次，誤報在 <Num art={A} path="results.errors_meta.seed_range.fp.0" v={m.seed_range.fp[0]} />–<Num art={A} path="results.errors_meta.seed_range.fp.1" v={m.seed_range.fp[1]} /> 筆之間跳，漏判在 <Num art={A} path="results.errors_meta.seed_range.fn.0" v={m.seed_range.fn[0]} />–<Num art={A} path="results.errors_meta.seed_range.fn.1" v={m.seed_range.fn[1]} /> 筆之間跳。</p>
          <p className="mt-2 text-[12px] text-t2">所以上面的件數只代表這一次訓練，不能當成固定成績。</p>
        </Card>
        <Card className={sameAsRandom ? 'border-warn/50' : ''}>
          <p className="text-[13px] leading-relaxed">{sameAsRandom
            ? <>這個模型判錯的件數，和<b className="text-warn">隨機挑出同樣筆數差不多</b>：它挑出的 {m.flagged} 筆裡，真正失敗的只有 {m.tp} 筆。</>
            : <>模型的誤報與漏判都少於隨機挑選同樣筆數。</>}</p>
          <p className="mt-2 text-[12px] text-t2">測試集只有 {P} 筆失敗樣本：多一筆、少一筆，比例就差 {(100 / P).toFixed(1)} 個百分點。</p>
        </Card>
      </>}
      e={<>
        <Chart title={`判錯原因：${m.order.map(c => `${CAT[c].t} ${m.by_category[c].FP + m.by_category[c].FN}`).join('、')}`} sub="每筆判錯樣本依固定規則歸類（規則見下方）" height={170} option={{
          grid: { left: 80, right: 24, top: 34, bottom: 24 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } }, legend: { top: 0, textStyle: { color: '#A9B7C7' } },
          xAxis: { type: 'value', ...axis('筆數') }, yAxis: { type: 'category', inverse: true, data: m.order.map(c => CAT[c].t), ...axis() },
          series: (['FP', 'FN'] as const).map(t => ({ name: TYPE[t], type: 'bar', stack: 'a', barMaxWidth: 18, itemStyle: { color: t === 'FP' ? '#F4B740' : '#F06464' }, data: m.order.map(c => m.by_category[c][t]) })),
        }} />
        <Card title="歸類規則">
          <ul className="space-y-1 text-[12px] text-t2">{m.order.map(c => <li key={c}><span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: CAT[c].c }} />{m.rules[c]}</li>)}
            <li className="text-t2">標籤雜訊：{m.label_noise}</li></ul>
        </Card>
        <Card title="代表案例解讀" sub="每類各取一筆；文字由該樣本自己的數字組成">
          <ol className="space-y-3 text-[13px] leading-relaxed">{reps.map(c => (
            <li key={c.sample_id}><button className="font-semibold text-cyan hover:underline" onClick={() => { setCat('all'); setSel(E.indexOf(c)) }}>{c.sample_id}</button>
              <span className="ml-2 rounded px-1.5 text-[11px]" style={{ background: CAT[c.category].c + '26', color: CAT[c.category].c }}>{CAT[c.category].t}</span>
              <span className="ml-2 text-[12px] text-t2">{TYPE[c.type]}・{c.ts}・secom.data 第 {c.row} 列</span>
              <p className="mt-1 text-t2">{explain(c, m.threshold)}</p></li>))}</ol>
        </Card>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card title={`全部判錯樣本 ${rows.length} 筆`} sub="來自測試集真實資料列，可回溯到原始檔">
            <div className="-mt-1 mb-2 flex flex-wrap gap-1">{(['all', ...m.order] as const).map(c => <button key={c} onClick={() => { setCat(c); setSel(0) }} className={`whitespace-nowrap rounded px-2 py-0.5 text-[11px] ${cat === c ? 'bg-s3 text-t1' : 'text-t2 hover:text-t1'}`}>{c === 'all' ? '全部' : CAT[c].t}</button>)}</div>
            <div tabIndex={0} className="max-h-[360px] overflow-y-auto"><table className="w-full text-[12px]"><thead className="sticky top-0 bg-s2 text-t2"><tr><th className="py-1 text-left font-normal">樣本</th><th className="text-left font-normal">原始列</th><th className="text-left font-normal">時間</th><th className="text-left font-normal">類型</th><th className="text-right font-normal">分數</th><th className="text-left font-normal pl-2">原因</th></tr></thead>
              <tbody>{rows.map((c, i) => <tr key={c.sample_id} {...rowClick(() => setSel(i))} className={`cursor-pointer border-t border-line ${c === x ? 'bg-s3' : 'hover:bg-s1'}`}><td className="num py-1">{c.sample_id}</td><td className="num text-t2">{c.row}</td><td className="num text-t2">{c.ts.slice(5, 16)}</td><td className={c.type === 'FP' ? 'text-warn' : 'text-err'}>{c.type === 'FP' ? '誤報' : '漏判'}</td><td className="num text-right">{c.score.toFixed(3)}</td><td className="pl-2" style={{ color: CAT[c.category].c }}>{CAT[c.category].t}</td></tr>)}</tbody></table></div>
            <div className="mt-2 flex flex-wrap gap-2 border-t border-line pt-2 text-[12px]">
              <button onClick={() => csv(rows)} className="inline-flex items-center gap-1 rounded-[6px] border border-line px-2 py-1 hover:bg-s1"><Download size={13} />下載 CSV（{rows.length} 筆）</button>
              <code className="num rounded bg-s1 px-2 py-1 text-t2">{d.provenance.producer}</code>
            </div>
          </Card>
          {x && <Chart title={`${x.sample_id} 為什麼判${x.type === 'FP' ? '成失敗' : '成正常'}？`} sub="SHAP：往右推向「失敗」、往左推向「正常」；括號是該特徵的漂移 PSI" height={300} option={{
            grid: { left: 110, right: 70, top: 10, bottom: 36 }, tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
            xAxis: { type: 'value', ...axis('SHAP 值') }, yAxis: { type: 'category', inverse: true, data: x.top.map(t => `${t.f}（${t.psi}）`), ...axis() },
            series: [{ type: 'bar', barMaxWidth: 20, data: x.top.map(t => ({ value: t.shap, itemStyle: { color: t.shap > 0 ? '#F06464' : '#4F8BD6' } })), label: { show: true, position: 'right', color: '#E8EEF5', formatter: (p: { dataIndex: number }) => `值 ${x.top[p.dataIndex].value ?? '缺失'}` } }],
          }} foot={<>實際：{x.type === 'FP' ? '正常' : '失敗'}；分數 {x.score}；閾值 {m.threshold.toFixed(3)}；缺值比例 {(x.missing_rate * 100).toFixed(1)}%；secom.data 第 {x.row} 列（{x.ts}）</>} />}
        </div>
      </>}
      d={<>
        <Card title="換算成決策成本" sub="假設漏判一筆的損失是誤報一筆的 k 倍（k 可調）">
          <div className="mb-3 flex flex-wrap gap-1">{Object.keys(m.cost).map(v => <button key={v} onClick={() => setK(v)} className={`rounded-[6px] border px-2 py-0.5 text-[12px] ${k === v ? 'border-cyan text-cyan' : 'border-line text-t2'}`}>k = {v}</button>)}</div>
          <table className="w-full text-[13px]"><tbody>{options.map(o => <tr key={o.t} className="border-t border-line"><td className="py-1.5">{o.t}</td><td className={`num text-right ${o === best ? 'font-semibold text-ok' : ''}`}>{o.c.toLocaleString()}</td></tr>)}</tbody></table>
          <p className="mt-2 text-[11px] text-t2">成本＝誤報件數＋k×漏判件數（以誤報一件為 1）。</p>
        </Card>
        <Card className="border-cyan/40">
          <div className="text-[12px] font-semibold text-cyan">建議</div>
          <p className="mt-1 text-[14px] leading-relaxed">{m.seed_range.cost_wins[k] === m.seed_range.n
            ? <>在 k = {k} 時，用模型比「全部放行／全部攔下」省，{m.seed_range.n} 次重訓都成立。<b>可以小規模試用。</b></>
            : <><b className="text-warn">{m.seed_range.cost_wins[k] > m.seed_range.n / 2 ? '可能有幫助，但還不能自動攔貨。' : '不建議用它自動攔貨。'}</b>在 k = {k} 時重訓 {m.seed_range.n} 次，用模型比較省的有 <Num art={A} path={`results.errors_meta.seed_range.cost_wins.${k}`} v={m.seed_range.cost_wins[k]} /> 次。</>}</p>
          <p className="mt-2 text-[12px] text-t2">這裡的閾值只看驗證期決定。上表的「事後最佳閾值」是看過答案才挑的，會偏樂觀。這次最省的是「{best.t}」。</p>
          <p className="mt-2 text-[12px] text-t2">下一步：先處理漂移（重新訓練或改用滾動視窗），再重做這份分析。</p>
        </Card>
      </>}
      limits={[`測試集陽性只有 ${P} 筆，錯誤型態難做統計推論。`, '特徵是匿名代碼，只能說「哪個欄位影響大」，不能推論是哪台機台或哪個製程。']}
    />
  )
}
