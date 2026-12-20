import { Link, useSearchParams } from 'react-router-dom'
import { PageHead } from '../layout'
import { useP1, useFindings, pct, f3 } from '../data'
import { Badge, Card, KPI, Empty, useEvidence } from '../ui/kit'
import { useStore } from '../store'
import { verdict, Loading } from './P1'

const MODS = [
  { k: 'P1', t: '製造智慧分析', to: '/p1', c: 'border-p1', live: true },
  { k: 'P2', t: 'AI 文件智慧', to: '/p2', c: 'border-p2', live: false },
  { k: 'P3', t: '專利智慧分析', to: '/p3', c: 'border-p3', live: false },
  { k: 'P4', t: '科技風險分析', to: '/p4', c: 'border-p4', live: false },
]

export function Overview() {
  const { d, err } = useP1(); const fs = useFindings(); const open = useEvidence()
  if (err) return <Empty title="資料載入失敗" why={err} />
  if (!d) return <Loading />
  const pend = fs.filter(f => f.review_status === 'pending')
  const age = Math.round((Date.now() - new Date(d.generated).getTime()) / 864e5)
  const v = verdict(d)
  return (
    <>
      <PageHead title="高階主管總覽" en="Executive Overview" sub={<>資料截止 <span className="num">{d.generated.slice(0, 10)}</span>　所有數字都能點進去看來源</>} />
      <Card title="主管摘要" className="mb-4" right={<Badge s="model" />}>
        <ul className="space-y-1.5 text-[14px]">
          <li>• <b>製造（P1）</b>：已用公開 SECOM 資料完成第一輪。模型{v.sig.length ? '有部分' : <b className="text-warn">尚未</b>}穩定贏過隨機基準（{f3(v.b)}），主因是 {d.results.drift_summary.psi_gt_0_25} 個特徵在後期漂移。<b>建議：先做漂移校正與重新取樣，再談上線。</b></li>
          <li>• <b>專利（P3）</b>：資料管線待接上 USPTO 官方 API（需要金鑰），目前沒有專利數字，不顯示假資料。</li>
          <li>• <b>審查</b>：{pend.length} 項結論等待人工確認；法律類結論一律要人工確認後才能進報告。</li>
        </ul>
      </Card>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI label="核心專利集" value="—" note="等待 USPTO 金鑰後自動計算" tone="insuf" />
        <KPI label="技術群集" value="—" note="等待 P3 資料" tone="insuf" />
        <KPI label="待審結論" value={pend.length} unit="項" tone={pend.length ? 'warn' : 'ok'} note={<Link to="/review" className="text-cyan hover:underline">前往審查 →</Link>} />
        <KPI label="平均證據時效" value={age} unit="天" note="距最近一次資料產生" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <Card title="四大模組狀態">
          <div className="grid gap-3 sm:grid-cols-2">{MODS.map(m => (
            <Link key={m.k} to={m.to} className={`rounded-[6px] border-l-4 ${m.c} bg-s1 p-3 hover:bg-s3`}>
              <div className="flex items-center justify-between"><span className="text-[13px] text-t2">{m.k}</span>{m.live ? <span className="text-[11px] text-ok">● 運作中</span> : <span className="text-[11px] text-insuf">○ 建置中</span>}</div>
              <div className="mt-1 text-[15px] font-semibold">{m.t}</div>
              {m.k === 'P1' && <div className="mt-1 text-[12px] text-t2 num">{d.quality.n_samples} 樣本・6 模型・失敗率 {pct(d.quality.fail_rate)}</div>}
            </Link>))}</div>
        </Card>
        <Card title="待辦" right={<Link to="/review" className="text-[12px] text-cyan hover:underline">全部</Link>}>
          {pend.length === 0 ? <p className="text-[13px] text-t2">沒有待審項目。</p> :
            <ul className="space-y-2">{pend.map(f => <li key={f.finding_id}><button onClick={() => open(f)} className="w-full rounded-[6px] bg-s1 p-2 text-left text-[13px] hover:bg-s3"><span className="mr-1 text-[11px] text-p1">{f.module}</span>{f.statement}</button></li>)}</ul>}
        </Card>
      </div>
    </>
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
