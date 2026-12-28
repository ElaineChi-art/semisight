import { useMemo, useState } from 'react'
import { patentUrl, useP3Ops, type DDCard } from '../data'
import { Card, Chart, Empty, Frame, KPI, axis, rowClick } from '../ui/kit'
import { Loading } from './P1'

const pc = (x: number | null | undefined) => (x == null ? '—' : (x * 100).toFixed(1) + '%')
const signed = (x: number | null | undefined) => (x == null ? '—' : (x >= 0 ? '+' : '−') + (Math.abs(x) * 100).toFixed(1) + '%')

type RoleKey = 'corpdev' | 'ceo' | 'cto' | 'cfo' | 'clo'
const ROLES: { k: RoleKey; label: string; focus: string; action: string }[] = [
  { k: 'corpdev', label: 'Corp Dev 企業發展', focus: '聚焦併購標的篩選、HBM 與先進封裝雙 A+ 精準度，以及替代／互補技術版圖。', action: '先看雙 A+ 占比與 HBM 集中度，再進入「併購 DD 評估」比對互補標的。' },
  { k: 'ceo', label: 'CEO 戰略配置', focus: '檢視核心競爭力是否在主戰場領先同業，判斷資源加碼或停損方向。', action: '比較各廠先進封裝核心成長率是否跑贏市場基準，避免只追數量不看品質。' },
  { k: 'cto', label: 'CTO 技術護城河', focus: '追蹤關鍵封裝節點的技術集中度（HHI）與摘要語意新穎度，辨識技術世代轉折。', action: '對照下方技術生命週期累計曲線與各廠主力節點，評估自研或外部合作。' },
  { k: 'cfo', label: 'CFO 研發轉化', focus: '衡量已審結案件的精準核准率與放棄率，控管審查與長期維護預算效率。', action: '依書中第 4 章公式排除審查中案件，檢視核准率與低品質停損比例。' },
  { k: 'clo', label: 'CLO 法遵防禦', focus: '鎖定「低代理品質 × 高布局價值」的無效風險區，提前準備迴避與防禦。', action: '搭配 PLCM 決策樹與七國共有專利規則矩陣，控管交易與訴訟風險。' },
]

export function OpsOverview() {
  const { d, err } = useP3Ops()
  const [role, setRole] = useState<RoleKey>('corpdev')
  const [scope, setScope] = useState<'adv' | 'all'>('adv')
  if (err) return <Empty title="專利營運資料載入失敗" why={err} />
  if (!d) return <Loading />

  const mat = scope === 'adv' ? d.qv.matrix_adv : d.qv.matrix_all
  const grades = d.qv.grades
  const heatData = mat.flatMap((row, vi) => row.map((cnt, qi) => [qi, vi, cnt]))
  const maxCell = Math.max(...heatData.map(x => x[2]), 1)

  const ranked = [...d.dd_cards].filter(c => c.n_adv >= 100).sort((a, b) => b.diamond_rate_adv - a.diamond_rate_adv).slice(0, 15)
  const micron = d.dd_cards.find(c => c.name.includes('Micron'))
  const curRole = ROLES.find(r => r.k === role)!
  const benchPeers = ['Micron', 'SK hynix', 'Samsung 三星', 'TSMC', 'Intel'].map(k => d.dd_cards.find(c => c.name.includes(k))).filter(Boolean) as DDCard[]

  return (
    <Frame
      question="不只看件數，哪家大廠在先進封裝的「代理品質 × 布局價值」最精準？"
      prov={d.provenance}
      answer={
        <>
          <p>
            依《專利營運新機制》第 2 章同年度相對排名方法，先進封裝核心共 <b>{d.qv.diamond_adv.toLocaleString()}</b> 件落於雙 A 以上「鑽石區」（占 {pc(d.qv.diamond_adv_rate)}）。
            {micron && <>其中 <b>{micron.name}</b> 雖總件數居後，但雙 A+ 占比達 <b className="text-cyan">{pc(micron.diamond_rate_adv)}</b>，居主要大廠之冠。</>}
          </p>
          <p className="text-[13px] text-t2">
            模型檢核：已知已放棄申請案落於代理品質 C 以下達 {pc(d.qv.validation.abandoned_in_q_cd_rate)}（{d.qv.validation.abandoned_in_q_cd.toLocaleString()} / {d.qv.validation.abandoned_total.toLocaleString()} 件）；分析涵蓋 {d.market_benchmark.n_abstracts.toLocaleString()} 份真實專利摘要之語意新穎度。
          </p>
        </>
      }
      decision={
        <>
          <p><b>看「精準度」與「成長率」雙軸，避免被單純申請量誤導。</b></p>
          <p className="text-[13px] text-t2">本矩陣為公開書目與摘要之可解釋代理排名，用於快速篩選與排序，不替代單案實質法律鑑定。</p>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI label="雙 A+ 鑽石核心" value={d.qv.diamond_adv.toLocaleString()} unit="件" tone="cyan" note={`占先進封裝 ${pc(d.qv.diamond_adv_rate)}`} />
        <KPI label="低品質高價值（防禦區）" value={d.qv.lowq_hiv_adv.toLocaleString()} unit="件" tone="warn" note="權利人需補強、對手可評估舉發" />
        <KPI label="美光雙 A+ 精準度" value={micron ? pc(micron.diamond_rate_adv) : '—'} tone="ok" note={micron ? `HBM 堆疊 ${micron.n_hbm.toLocaleString()} 件｜核准率 ${pc(micron.grant_rate)}` : ''} />
        <KPI label="真實摘要語意覆蓋" value={d.market_benchmark.n_abstracts.toLocaleString()} unit="份" note={`全語料 ${d.market_benchmark.n_all.toLocaleString()} 件`} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card
          title="代理品質 × 布局價值 6×6 矩陣（AAA–D）"
          sub="《專利營運新機制》M06／M07：左上 3×3 為雙 A+ 鑽石貨幣化區；右上為低品質高價值風險區"
          right={
            <div className="flex gap-1 text-[12px]">
              <button onClick={() => setScope('adv')} className={`rounded px-2 py-0.5 ${scope === 'adv' ? 'bg-cyan/20 text-cyan' : 'text-t2 hover:text-t1'}`}>先進封裝核心</button>
              <button onClick={() => setScope('all')} className={`rounded px-2 py-0.5 ${scope === 'all' ? 'bg-cyan/20 text-cyan' : 'text-t2 hover:text-t1'}`}>封裝全部</button>
            </div>
          }
        >
          <Chart
            title={scope === 'adv' ? '先進封裝核心 6×6 分布' : '封裝全部 6×6 分布'}
            height={320}
            option={{
              grid: { left: 56, right: 20, top: 18, bottom: 42 },
              tooltip: { formatter: (p: { value: number[] }) => `代理品質 ${grades[p.value[0]]} × 布局價值 ${grades[p.value[1]]}<br/>件數：${p.value[2].toLocaleString()} 件` },
              xAxis: { type: 'category', data: grades, ...axis('品質代理等級', { nameLocation: 'middle', nameGap: 26 }) },
              yAxis: { type: 'category', inverse: true, data: grades, ...axis('價值代理') },
              visualMap: { min: 0, max: maxCell, show: false, inRange: { color: ['#0F2742', '#1B5E8C', '#20C7F7'] } },
              series: [{ type: 'heatmap', data: heatData, label: { show: true, color: '#E8EEF5', fontSize: 11 }, itemStyle: { borderColor: '#12243A', borderWidth: 2 } }],
            }}
            foot={d.qv.methodology_note}
          />
        </Card>

        <Chart
          title="主要半導體大廠「雙 A+ 核心占比」排行"
          sub="《專利營運新機制》M08（仿圖 2-17）：以雙 A+ 占比取代純件數排行（篩選先進封裝達門檻之大廠）"
          height={360}
          option={{
            grid: { left: 165, right: 54, top: 12, bottom: 26 },
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
            xAxis: { type: 'value', ...axis('%') },
            yAxis: { type: 'category', inverse: true, data: ranked.map(c => c.name), ...axis() },
            series: [{
              type: 'bar', barMaxWidth: 16,
              data: ranked.map(c => ({
                value: +(c.diamond_rate_adv * 100).toFixed(1),
                itemStyle: {
                  color: c.name.includes('Micron') ? '#20C7F7' : c.role.includes('記憶體') ? '#B8ACFF' : '#4F8BD6',
                  borderRadius: [0, 4, 4, 0],
                },
              })),
              label: { show: true, position: 'right', formatter: '{c}%', color: '#E8EEF5' },
            }],
          }}
          foot="亮青色＝Micron 美光；淺紫色＝記憶體同業（SK hynix、Samsung 等）；藍色＝晶圓代工／IDM／OSAT。"
        />
      </div>

      <Card
        title="C-Level 營運績效看板（第 4 章 M24／M25）"
        sub="依不同高階主管視角對標五大半導體廠（核准率嚴格依書中公式排除審查中案件）"
        right={
          <div className="flex flex-wrap gap-1.5 text-[12px]">
            {ROLES.map(r => (
              <button key={r.k} onClick={() => setRole(r.k)} className={`rounded-[6px] border px-2.5 py-1 transition ${role === r.k ? 'border-cyan bg-cyan/15 text-cyan' : 'border-line text-t2 hover:text-t1'}`}>{r.label}</button>
            ))}
          </div>
        }
      >
        <div className="mb-3 rounded-[8px] border border-line bg-s1 p-3 text-[13px]">
          <div className="font-semibold text-cyan">{curRole.label}視角關注重點</div>
          <p className="mt-1 text-t1">{curRole.focus}</p>
          <p className="mt-1 text-[12px] text-t2">建議動作：{curRole.action}</p>
        </div>
        <div tabIndex={0} className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead className="text-[12px] text-t2">
              <tr>
                {['公司', '先進封裝', 'HBM／3D堆疊', '雙 A+ 占比', '已審結核准率', '放棄率', '技術集中度 HHI', '前期→後期成長', '摘要新穎度中位數'].map(h => (
                  <th key={h} className="py-2 text-left font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="num">
              {benchPeers.map(c => (
                <tr key={c.name} className={`border-t border-line ${c.name.includes('Micron') ? 'bg-cyan/10' : ''}`}>
                  <td className="py-2 font-sans font-medium">{c.name}</td>
                  <td>{c.n_adv.toLocaleString()}</td>
                  <td className="text-cyan">{c.n_hbm.toLocaleString()}</td>
                  <td className="font-semibold text-ok">{pc(c.diamond_rate_adv)}</td>
                  <td>{pc(c.grant_rate)}</td>
                  <td className={c.abandon_rate > 0.05 ? 'text-warn' : ''}>{pc(c.abandon_rate)}</td>
                  <td>{c.hhi.toFixed(3)}</td>
                  <td className={c.growth != null && c.growth > d.market_benchmark.adv_growth ? 'text-ok' : 'text-t2'}>{signed(c.growth)}</td>
                  <td>{c.nov_median != null ? c.nov_median.toFixed(3) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Chart
          title="技術生命週期累計比例曲線（第 1 章 M17）"
          sub="檢視各先進封裝節點之累計申請推進斜率，判讀仍在早期擴張或趨近成熟"
          height={300}
          option={{
            grid: { left: 44, right: 16, top: 56, bottom: 28 },
            tooltip: { trigger: 'axis' },
            legend: { top: 0, textStyle: { color: '#A9B7C7' }, type: 'scroll' },
            xAxis: { type: 'category', data: d.market_benchmark.years, ...axis() },
            yAxis: { type: 'value', max: 100, ...axis('%') },
            series: d.lifecycle.filter(x => x.is_adv).map(x => ({
              name: x.label, type: 'line', smooth: true,
              data: x.cum_pct.map(v => +(v * 100).toFixed(1)),
            })),
          }}
        />
        <Chart
          title="各技術節點已獲證比例（第 7 章 M47 成熟度指標）"
          sub="已獲證比例偏低代表大量申請案仍在審查中，屬較早期爆發之新興技術"
          height={300}
          option={{
            grid: { left: 150, right: 50, top: 12, bottom: 26 },
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
            xAxis: { type: 'value', max: 100, ...axis('%') },
            yAxis: { type: 'category', inverse: true, data: d.lifecycle.map(x => x.label), ...axis() },
            series: [{
              type: 'bar', barMaxWidth: 16,
              data: d.lifecycle.map(x => ({
                value: +(x.granted_ratio * 100).toFixed(1),
                itemStyle: { color: x.is_adv ? '#20C7F7' : '#4F8BD6', borderRadius: [0, 4, 4, 0] },
              })),
              label: { show: true, position: 'right', formatter: '{c}%', color: '#E8EEF5' },
            }],
          }}
        />
      </div>
    </Frame>
  )
}

export function DueDiligenceTab() {
  const { d, err } = useP3Ops()
  const [targetName, setTargetName] = useState('Micron 美光')
  if (err) return <Empty title="併購 DD 資料載入失敗" why={err} />
  if (!d) return <Loading />

  const card = d.dd_cards.find(c => c.name === targetName) ?? d.dd_cards[0]
  const memPeers = ['Micron', 'SK hynix', 'Samsung 三星'].map(k => d.dd_cards.find(c => c.name.includes(k))).filter(Boolean) as DDCard[]
  const quickPicks = ['Micron 美光', 'SK hynix', 'Samsung 三星電子', 'TSMC 台積電', 'Intel', 'ASE 日月光', 'NVIDIA', 'Kioxia']
    .map(n => d.dd_cards.find(c => c.name === n)?.name).filter(Boolean) as string[]

  return (
    <Frame
      question={`若對「${card.name}」進行併購或合作專利盡職調查（M&A IP DD），公開資料看到哪些訊號與缺口？`}
      prov={d.provenance}
      answer={
        <>
          <p>
            <b>{card.name}</b>（{card.role}）持有封裝相關 <b>{card.n_all.toLocaleString()}</b> 件、先進封裝核心 <b>{card.n_adv.toLocaleString()}</b> 件（HBM／3D 堆疊 {card.n_hbm.toLocaleString()} 件），
            已審結核准率 <b>{pc(card.grant_rate)}</b>，雙 A+ 核心占比 <b className="text-cyan">{pc(card.diamond_rate_adv)}</b>。
          </p>
          <p className="text-[13px] text-t2">
            主力技術集中於 {card.top_nodes.map(n => `${n.label}（${n.n.toLocaleString()} 件）`).join('、')}；前期→後期成長 {signed(card.growth)}（全市場 {signed(d.market_benchmark.adv_growth)}）。
          </p>
        </>
      }
      decision={
        <>
          <p><b>Pre-DD 階段可先用公開資料完成初篩；進入正式 DD 必須於 NDA 後補查 Data Room。</b></p>
          <p className="text-[13px] text-t2">特別需核對共有專利、未公開申請案、讓與／授權／質押契約與核心發明人在職狀態（見下方檢核表）。</p>
        </>
      }
    >
      <Card
        title="選擇併購／對標目標公司（M38 Mazor 式自動 DD 卡）"
        sub="支援三大記憶體廠快速切換，或從前 25 大半導體申請人任選一家執行 Pre-DD 體檢"
        right={
          <select aria-label="選擇目標公司" value={card.name} onChange={e => setTargetName(e.target.value)} className="rounded-[6px] border border-line bg-s1 px-3 py-1.5 text-[13px]">
            {d.dd_cards.map(c => <option key={c.name} value={c.name}>{c.name}（核心 {c.n_adv.toLocaleString()} 件）</option>)}
          </select>
        }
      >
        <div className="mb-4 flex flex-wrap gap-1.5">
          {quickPicks.map(n => (
            <button key={n} onClick={() => setTargetName(n)} className={`rounded-full border px-3 py-1 text-[12px] transition ${card.name === n ? 'border-cyan bg-cyan/15 text-cyan' : 'border-line text-t2 hover:text-t1'}`}>{n}</button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <KPI label="先進封裝核心" value={card.n_adv.toLocaleString()} unit="件" tone="cyan" note={`總封裝 ${card.n_all.toLocaleString()} 件`} />
          <KPI label="HBM／3D 堆疊" value={card.n_hbm.toLocaleString()} unit="件" note={`接合 ${card.n_bond}・TSV ${card.n_tsv}`} />
          <KPI label="雙 A+ 精準度" value={pc(card.diamond_rate_adv)} tone="ok" note={`共 ${card.diamond_adv.toLocaleString()} 件鑽石案`} />
          <KPI label="已審結核准率" value={pc(card.grant_rate)} note={`核准 ${card.granted}／放棄 ${card.abandoned}`} />
          <KPI label="技術集中度 HHI" value={card.hhi.toFixed(3)} note={card.hhi >= 0.2 ? '高集中押注型' : '多節點分散布局'} />
        </div>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title="記憶體三強（Micron vs. SK hynix vs. Samsung）直球對決" sub="美光企業發展部視角：從件數、HBM 布局、核准率與雙 A+ 精準度比較記憶體同業">
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-[12px] text-t2">
                <tr>{['記憶體大廠', '核心件數', 'HBM 堆疊', '雙 A+ 占比', '核准率', '成長率'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr>
              </thead>
              <tbody className="num">
                {memPeers.map(m => (
                  <tr key={m.name} {...rowClick(() => setTargetName(m.name))} className={`cursor-pointer border-t border-line ${m.name === card.name ? 'bg-cyan/15' : 'hover:bg-s1'}`}>
                    <td className="py-2 font-sans font-medium">{m.name}</td>
                    <td>{m.n_adv.toLocaleString()}</td>
                    <td className="text-cyan">{m.n_hbm.toLocaleString()}</td>
                    <td className="font-semibold text-ok">{pc(m.diamond_rate_adv)}</td>
                    <td>{pc(m.grant_rate)}</td>
                    <td className={m.growth != null && m.growth > d.market_benchmark.adv_growth ? 'text-ok' : ''}>{signed(m.growth)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <div className="mb-2 text-[12px] font-semibold text-cyan">{card.name} 代表性雙 A+ 核准專利（點開官方案卷）</div>
            <ul className="space-y-1.5 text-[12px]">
              {card.star_patents.map(p => (
                <li key={p.app} className="flex items-start justify-between gap-2 border-t border-line/60 pt-1.5">
                  <a href={patentUrl(p.app)} target="_blank" rel="noreferrer" className="hover:text-cyan">
                    <span className="num text-t2">US {p.no || p.app}</span>　{p.title}
                  </a>
                  <span className="num shrink-0 rounded bg-cyan/15 px-1.5 py-0.5 text-[11px] text-cyan">Q:{p.q} / V:{p.v}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title={`M13 替代型 vs. 互補型競合雷達（以 ${card.name} 為中心）`} sub="《專利營運新機制》第 1 章 M13：以 8 維技術向量辨識直接對手與潛在併購／合作互補對象">
          <div className="space-y-4 text-[13px]">
            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-warn">高度重疊（替代型直接競爭對手）</div>
              <div className="space-y-1.5">
                {card.substitutes.map(p => (
                  <div key={p.name} {...rowClick(() => setTargetName(p.name))} className="flex cursor-pointer items-center justify-between rounded-[6px] border border-line bg-s1 px-3 py-2 hover:border-cyan/60">
                    <div><span className="font-medium">{p.name}</span> <span className="text-[12px] text-t2">（{p.role}）</span></div>
                    <div className="num text-[12px] text-warn">技術相似度 {(p.sim * 100).toFixed(1)}%</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-[12px] font-semibold text-ok">技術互補（潛在併購／授權合作候選）</div>
              {card.complements.length === 0 ? <p className="text-[12px] text-t2">該公司在所有核心節點件數均已領先主要同業，可往下探詢中小型專精新創標的。</p> : (
                <div className="space-y-1.5">
                  {card.complements.map(p => (
                    <div key={p.name} {...rowClick(() => setTargetName(p.name))} className="flex cursor-pointer items-center justify-between gap-2 rounded-[6px] border border-line bg-s1 px-3 py-2 hover:border-cyan/60">
                      <div>
                        <span className="font-medium">{p.name}</span> <span className="text-[12px] text-t2">（{p.role}）</span>
                        <div className="text-[11px] text-ok">可補強節點：{p.comp_nodes.join('、')}</div>
                      </div>
                      <div className="num shrink-0 text-[12px] text-t2">重疊度 {(p.sim * 100).toFixed(1)}%</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title="併購三階段專利 DD 檢核表（第 5 章 M39）" sub="明確區分公開資料已自動化項目 vs. 必須簽 NDA 後查核 Data Room 之資料缺口">
          <div className="space-y-2 text-[12.5px]">
            {d.ma_dd_checklist.map((it, i) => (
              <div key={i} className="flex items-start justify-between gap-3 rounded-[6px] border border-line bg-s1 p-2.5">
                <div>
                  <div className="text-[11px] text-cyan">{it.stage}</div>
                  <div className="font-medium text-t1">{it.item}</div>
                  <div className="text-[11px] text-t2">依據／工具：{it.source}</div>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${it.status.includes('已自動') ? 'bg-ok/15 text-ok' : it.status.includes('部分') ? 'bg-warn/15 text-warn' : 'bg-s3 text-t2'}`}>{it.status}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="七國共有專利權利限制矩陣（第 5 章 M30）" sub={`${d.joint_ownership.source_ref}：跨國併購與共同研發合約必查條款`}>
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[12.5px]">
              <thead className="text-[12px] text-t2">
                <tr>
                  <th className="py-2 text-left font-normal">處分行為（未經他共有人同意）</th>
                  {d.joint_ownership.countries.map(c => <th key={c} className="py-2 text-center font-normal">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {d.joint_ownership.rows.map(r => (
                  <tr key={r.action} className="border-t border-line">
                    <td className="py-2 pr-2 font-medium">{r.action}</td>
                    {r.vals.map((v, i) => (
                      <td key={i} className={`py-2 text-center font-semibold ${v === '可' ? 'text-ok' : v === '不可' ? 'text-err' : 'text-warn'}`}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 rounded-[6px] border border-line bg-s1 p-2.5 text-[11.5px] text-t2">
            <div className="mb-1 font-semibold text-t1">各國參考法條</div>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {d.joint_ownership.countries.map((c, i) => <span key={c}><b>{c}</b>：{d.joint_ownership.laws[i]}</span>)}
            </div>
          </div>
        </Card>
      </div>
    </Frame>
  )
}

export function PlcmTab() {
  const { d, err } = useP3Ops()
  const [stage, setStage] = useState<'proposal' | 'prosecution' | 'maintenance'>('prosecution')

  // 提案評估狀態（T3 → T1 → T2 → Q1 → V3）
  const [t3, setT3] = useState<'ok' | 'unpatentable'>('ok')
  const [t1, setT1] = useState<'observable' | 'hidden'>('observable')
  const [t2, setT2] = useState<'easy' | 'hard'>('easy')
  const [q1, setQ1] = useState<'low' | 'high'>('low')
  const [pv3, setPv3] = useState<'high' | 'none'>('high')

  // 審查答辯狀態（書中圖 3-25：V4 → Q2 → V2 → V3）
  const [v4, setV4] = useState<'active' | 'none'>('none')
  const [q2, setQ2] = useState<'broad' | 'limited' | 'narrow'>('limited')
  const [v2, setV2] = useState<'used' | 'unused'>('unused')
  const [v3, setV3] = useState<'common' | 'niche' | 'impossible'>('common')

  // 維護停損狀態（V4 → V2 → V3 → V1）
  const [mv4, setMv4] = useState<'active' | 'none'>('none')
  const [mv2, setMv2] = useState<'used' | 'unused'>('unused')
  const [mv3, setMv3] = useState<'likely' | 'unlikely'>('likely')
  const [mv1, setMv1] = useState<'hard' | 'easy'>('hard')

  // 應訴 10 問勾選
  const [checked, setChecked] = useState<Record<number, boolean>>({})

  const verdict = useMemo(() => {
    if (stage === 'proposal') {
      if (t3 === 'unpatentable') return { tone: 'err', title: '不建議申請專利（法定不予專利標的）', path: 'T3 不具專利適格性 → 轉營業秘密或結案', why: '依書中圖 3-23 優先順序 T3 > T1 > T2 > Q1 > V3，未過適格門檻不應投入申請費。' }
      if (t1 === 'hidden' || t2 === 'hard') return { tone: 'warn', title: '建議轉為「營業秘密」保護（製程／內部參數）', path: `T3 通過 → ${t1 === 'hidden' ? 'T1 外部難以觀察' : 'T2 產品取證困難'} → 營業秘密分流`, why: '半導體製程與良率參數若外部難以逆向觀察，申請專利反而公開技術細節卻難以舉證侵權，應依書中型態分流轉為營業秘密。' }
      if (q1 === 'high') return { tone: 'err', title: '建議補充揭露或結案（前案風險過高）', path: 'T3→T1→T2 通過 → Q1 具高度前案風險 → 退回補強或放棄', why: '品質是價值的前提，欠缺新穎性或進步性之提案應於前端停損。' }
      if (pv3 === 'none') return { tone: 'err', title: '建議結案不申請（無未來商業化可能）', path: 'T3→T1→T2→Q1 通過 → V3 未來無商業應用 → 停損', why: '書中 M09「專利價值＝品質 × 實施事實」，無商業化預期即使品質佳亦無 ROI。' }
      return { tone: 'ok', title: '建議核准進入專利申請與跨國布局', path: 'T3 適格 → T1 可觀察 → T2 易取證 → Q1 前案低 → V3 具商業前景', why: '五項條件依序通過，適合投入申請與優先權布局預算。' }
    }
    if (stage === 'prosecution') {
      if (v4 === 'active') return { tone: 'ok', title: '建議繼續答辯（已有貨幣化或洽談中）', path: 'V4 具已完成或洽談中貨幣化紀錄 → 直接建議答辯', why: '依書中圖 3-25 審查決策樹，V4 貨幣化紀錄為最高優先條件，可直接決定投入答辯。' }
      if (v2 === 'used') return { tone: 'ok', title: '建議繼續答辯（現在已知或可能被商業使用）', path: `V4 無 → Q2（${q2 === 'broad' ? '廣' : q2 === 'limited' ? '限定應用' : '較窄'}）→ V2 具現在商業使用 → 建議答辯`, why: '具現有實施事實代表即期保護價值，應視 Q2 強弱調整答辯策略或提延續案。' }
      if (v3 === 'impossible') return { tone: 'err', title: '建議放棄答辯並即時停損', path: `V4 無 → Q2 → V2 未使用 → V3 未來不可能使用 → 建議不答辯`, why: '無貨幣化、現在與未來皆無實施可能，持續答辯只會浪費官費與代理人費用。' }
      return { tone: 'ok', title: q2 === 'narrow' ? '建議審慎答辯（須評估是否透過延續案擴大範圍）' : '建議繼續答辯（具未來商業化預期）', path: `V4 無 → Q2 → V2 尚未 → V3 ${v3 === 'common' ? '普遍使用' : '少數使用'} → 建議答辯`, why: '依圖 3-25 保留各維度條件，不以加權平均掩蓋 Q2 權利項偏窄的風險。' }
    }
    if (mv4 === 'active') return { tone: 'ok', title: '建議持續繳費維護（具實際貨幣化收益）', path: 'V4 具授權／交易／訴訟紀錄 → 續繳維護費', why: '已進入貨幣化回報期，應維持專利權有效並持續監控授權對象。' }
    if (mv2 === 'used') return { tone: 'ok', title: '建議持續繳費維護（支撐主營產品或具侵權證據）', path: 'V4 無 → V2 現在商業化使用中 → 續繳維護費', why: '直接保護現有營收或具主張籌碼，屬核心組合。' }
    if (mv3 === 'unlikely') return { tone: 'err', title: '建議停止繳費或出售剝離（活化非核心資產）', path: 'V4 無 → V2 未使用 → V3 未來無使用計畫 → 不維護／出售', why: '依書中第 3、4 章，維護費往往高於申請費，無未來使用計畫應果斷停損或轉讓。' }
    if (mv1 === 'easy') return { tone: 'warn', title: '建議評估出售／交互授權（技術易被替代）', path: 'V4 無 → V2 未使用 → V3 未來可能 → V1 易被替代 → 趁有市價活化出場', why: '技術可替代性高代表護城河較弱，宜於 Post-DD 盤點為非核心資產伺機變現。' }
    return { tone: 'ok', title: '建議持續繳費維護（高壁壘核心技術）', path: 'V4 無 → V2 未使用 → V3 未來可能 → V1 難以替代 → 續繳維護費', why: '具長期不可替代性，保留作為未來產品或併購談判籌碼。' }
  }, [stage, t3, t1, t2, q1, pv3, v4, q2, v2, v3, mv4, mv2, mv3, mv1])

  if (err) return <Empty title="PLCM 資料載入失敗" why={err} />
  if (!d) return <Loading />

  const doneCount = Object.values(checked).filter(Boolean).length
  const toneCls = verdict.tone === 'ok' ? 'border-ok/60 bg-ok/10 text-ok' : verdict.tone === 'warn' ? 'border-warn/60 bg-warn/10 text-warn' : 'border-err/60 bg-err/10 text-err'

  return (
    <Frame
      question="如何用《專利營運新機制》的「條件決策樹」取代加權總分，做出申請／營業秘密／答辯／停損決策？"
      prov={d.provenance}
      answer={
        <>
          <p>書中第 3 章（圖 3-23、3-25）強調：<b>不可把品質與價值加權平均成單一總分</b>，否則會稀釋關鍵風險訊號；應依生命週期階段用「條件決策樹」逐關分流。</p>
          <p className="text-[13px] text-t2">例如半導體晶圓製程參數若外部難以觀察（T1），即使具創新性也應走「營業秘密」而非申請專利公開。</p>
        </>
      }
      decision={
        <>
          <p><b>在下方切換三階段實際操作決策樹，直接演練 M&A 併後組合分流（Post-DD）。</b></p>
          <p className="text-[13px] text-t2">每一步都保留可解釋決策路徑，對應本平台「不出黑箱分數」之治理原則。</p>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Card
          title="互動式 PLCM 條件決策樹評估器（第 3 章 M20／M21）"
          sub="選擇生命週期階段與條件狀態，即時輸出書中決策路徑與處置建議"
          right={
            <div className="flex flex-wrap gap-1.5 text-[12px]">
              {([['proposal', '① 提案分流（專利 vs 營業秘密）'], ['prosecution', '② 審查答辯（圖 3-25）'], ['maintenance', '③ 維護與停損']] as const).map(([k, lab]) => (
                <button key={k} onClick={() => setStage(k)} className={`rounded-[6px] border px-2.5 py-1 transition ${stage === k ? 'border-cyan bg-cyan/15 text-cyan' : 'border-line text-t2 hover:text-t1'}`}>{lab}</button>
              ))}
            </div>
          }
        >
          {stage === 'proposal' && (
            <div className="space-y-3 text-[13px]">
              <SelectRow label="T3 不可專利標的評估" val={t3} onChange={v => setT3(v as 'ok' | 'unpatentable')} opts={[['ok', '具專利適格性'], ['unpatentable', '屬法定不予專利標的']]} />
              <SelectRow label="T1 外部可觀察性（侵權是否可由產品外觀／拆解看出）" val={t1} onChange={v => setT1(v as 'observable' | 'hidden')} opts={[['observable', '可從產品／公開規格觀察'], ['hidden', '屬廠內製程參數、外部難觀察']]} />
              <SelectRow label="T2 產品調查取證容易性" val={t2} onChange={v => setT2(v as 'easy' | 'hard')} opts={[['easy', '取證成本合理'], ['hard', '極難舉證侵權']]} />
              <SelectRow label="Q1 具有前案可能性（初檢）" val={q1} onChange={v => setQ1(v as 'low' | 'high')} opts={[['low', '前案風險低／具進步性'], ['high', '已有高度近似前案']]} />
              <SelectRow label="V3 未來商業化使用可能度" val={pv3} onChange={v => setPv3(v as 'high' | 'none')} opts={[['high', '對應未來產品路線圖'], ['none', '無商業化應用計畫']]} />
            </div>
          )}

          {stage === 'prosecution' && (
            <div className="space-y-3 text-[13px]">
              <SelectRow label="V4 貨幣化紀錄（授權／買賣／訴訟／洽談中）" val={v4} onChange={v => setV4(v as 'active' | 'none')} opts={[['active', '有已完成或洽談中紀錄'], ['none', '尚無貨幣化紀錄']]} />
              <SelectRow label="Q2 權利項強度（審查意見後之保護範圍）" val={q2} onChange={v => setQ2(v as 'broad' | 'limited' | 'narrow')} opts={[['broad', '品質佳、範圍廣'], ['limited', '品質佳、限定應用範圍'], ['narrow', '範圍偏窄或過度限定']]} />
              <SelectRow label="V2 現在商業化使用可能度" val={v2} onChange={v => setV2(v as 'used' | 'unused')} opts={[['used', '已知或可能被產品使用'], ['unused', '尚未被使用']]} />
              <SelectRow label="V3 未來商業化使用可能度" val={v3} onChange={v => setV3(v as 'common' | 'niche' | 'impossible')} opts={[['common', '預期普遍使用'], ['niche', '少數特定應用'], ['impossible', '不可能被使用']]} />
            </div>
          )}

          {stage === 'maintenance' && (
            <div className="space-y-3 text-[13px]">
              <SelectRow label="V4 貨幣化紀錄" val={mv4} onChange={v => setMv4(v as 'active' | 'none')} opts={[['active', '已產生授權／交易／維權效益'], ['none', '尚無貨幣化紀錄']]} />
              <SelectRow label="V2 現在商業化使用可能度" val={mv2} onChange={v => setMv2(v as 'used' | 'unused')} opts={[['used', '正保護主營產品或已見第三方實施'], ['unused', '目前未使用']]} />
              <SelectRow label="V3 未來商業化使用可能度" val={mv3} onChange={v => setMv3(v as 'likely' | 'unlikely')} opts={[['likely', '未來產品路線圖仍會使用'], ['unlikely', '已過時或無使用計畫']]} />
              <SelectRow label="V1 技術可替代性" val={mv1} onChange={v => setMv1(v as 'hard' | 'easy')} opts={[['hard', '難以替代（高技術壁壘）'], ['easy', '容易被替代方案繞過']]} />
            </div>
          )}

          <div className={`mt-4 rounded-[8px] border p-4 ${toneCls}`}>
            <div className="text-[11px] opacity-80">決策結果（不採加權總分）</div>
            <div className="mt-1 text-[16px] font-semibold">{verdict.title}</div>
            <div className="mt-2 rounded bg-bg/40 px-2.5 py-1.5 text-[12px] text-t1">決策路徑：{verdict.path}</div>
            <p className="mt-2 text-[12.5px] text-t1">{verdict.why}</p>
          </div>
        </Card>

        <Card title="侵權應訴與併購風險 10 問（第 6 章 M33）" sub={`已檢核 ${doneCount} / ${d.litigation_checklist.length} 項｜收到警告函或併購發現涉訟案時立即逐項確認`}>
          <div className="space-y-2 text-[12.5px]">
            {d.litigation_checklist.map((q, i) => (
              <label key={i} className={`flex cursor-pointer items-start gap-2.5 rounded-[6px] border p-2 transition ${checked[i] ? 'border-ok/40 bg-ok/10 text-t1' : 'border-line bg-s1 text-t1 hover:border-cyan/50'}`}>
                <input type="checkbox" checked={!!checked[i]} onChange={() => setChecked(c => ({ ...c, [i]: !c[i] }))} className="mt-0.5 accent-[#20C7F7]" />
                <span><b className="num text-cyan">{i + 1}.</b> {q}</span>
              </label>
            ))}
          </div>
        </Card>
      </div>
    </Frame>
  )
}

function SelectRow({ label, val, onChange, opts }: { label: string; val: string; onChange: (v: string) => void; opts: [string, string][] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-line bg-s1 px-3 py-2">
      <span className="font-medium text-t1">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {opts.map(([k, t]) => (
          <button key={k} type="button" onClick={() => onChange(k)} className={`rounded px-2.5 py-1 text-[12px] transition ${val === k ? 'bg-cyan/20 text-cyan font-semibold' : 'bg-s2 text-t2 hover:text-t1'}`}>{t}</button>
        ))}
      </div>
    </div>
  )
}
