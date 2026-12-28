import { useP3ML } from '../data'
import { Card, Chart, Empty, Frame, KPI, axis } from '../ui/kit'
import { Loading } from './P1'

const pc = (x: number | null | undefined) => (x == null ? '—' : (x * 100).toFixed(1) + '%')
const CL_COLORS = ['#B8ACFF', '#20C7F7', '#F4B740', '#35C99A']

export function StatMLTab() {
  const { d, err } = useP3ML()
  if (err) return <Empty title="統計決策模型資料載入失敗" why={err} />
  if (!d) return <Loading />

  const sup = d.supervised
  const bestModel = [...sup.models].sort((a, b) => b.roc_auc - a.roc_auc)[0]
  const micronPipe = sup.pipeline_valuation.find(p => p.name.includes('Micron'))
  const topPR = d.pagerank.nodes[0]
  const pcaSum = d.clustering.pca_variance_ratio[0] + d.clustering.pca_variance_ratio[1]

  const topCoefs = sup.logreg_coefs.slice(0, 10)
  const nmfHeat = d.nmf_topics.company_topics.flatMap((c, ci) =>
    c.shares.map((v, ti) => [ti, ci, +(v * 100).toFixed(1)])
  )
  const nmfMax = Math.max(...nmfHeat.map(x => x[2]), 1)

  return (
    <Frame
      question="如何用《統計學習方法》把法律狀態與專利文字，轉換成企業併購與資源配置的商業決策？"
      prov={d.provenance}
      answer={
        <>
          <p>
            以 <b>{sup.n_decided.toLocaleString()}</b> 件已審結專利進行 {sup.cv_folds}-Fold 交叉驗證，最佳模型 <b>{bestModel.name}</b> ROC-AUC 達 <b className="text-cyan">{bestModel.roc_auc.toFixed(4)}</b>；
            並以 L2 邏輯回歸為 <b>{sup.n_pending_scored.toLocaleString()}</b> 件「審查中」專利估算預期獲證機率，算出風險調整後有效資產。
          </p>
          <p className="text-[13px] text-t2">
            無監督學習方面：PCA（前兩軸解釋 {pc(pcaSum)} 變異）＋ k-means 自動將美光、SK hynix、Kioxia、YMTC 歸為同一記憶體／HBM 陣營；PageRank 顯示「<b>{topPR.label}</b>」為全生態最高樞紐（PR {topPR.pagerank.toFixed(4)}）。
          </p>
        </>
      }
      decision={
        <>
          <p><b>法律資料不只是合規紀錄，更是可量化的併購估值與卡位輸入。</b></p>
          <p className="text-[13px] text-t2">所有監督特徵均嚴格排除審查後才產生的欄位（零目標洩漏），並公開交叉驗證誤差與限制。</p>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KPI label="最佳模型 ROC-AUC" value={bestModel.roc_auc.toFixed(4)} tone="cyan" note={`${sup.cv_folds}-Fold CV（零目標洩漏）`} />
        <KPI label="審查中資產估值覆蓋" value={sup.n_pending_scored.toLocaleString()} unit="件" note="預測 P(核准 | 申請特徵)" />
        <KPI label="美光風險調整資產" value={micronPipe ? Math.round(micronPipe.risk_adjusted_total).toLocaleString() : '—'} unit="件" tone="ok" note={micronPipe ? `現有核准 ${micronPipe.granted}＋預期轉化 ${micronPipe.expected_pending_grants}` : ''} />
        <KPI label="技術生態最高樞紐" value={<span className="text-[17px]">{topPR.label.split('（')[0]}</span>} note={`PageRank ${topPR.pagerank.toFixed(4)}`} />
      </div>

      {/* 1. 監督學習模型比較 & 邏輯回歸勝算比 */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title="① 監督學習模型選擇（Ch 01 交叉驗證 × Ch 04 / 05 / 06 / 08）" sub={`以 ${sup.n_decided.toLocaleString()} 件已審結專利（核准 ${sup.n_granted.toLocaleString()}／放棄 ${sup.n_abandoned.toLocaleString()}）同場比較`}>
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-[12px] text-t2">
                <tr>{['統計學習模型', 'ROC-AUC', '放棄風險 PR-AUC', 'Brier 校準誤差'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr>
              </thead>
              <tbody className="num">
                {sup.models.map(m => (
                  <tr key={m.key} className={`border-t border-line ${m.key === bestModel.key ? 'bg-cyan/10' : ''}`}>
                    <td className="py-2 font-sans font-medium">{m.name}</td>
                    <td className="font-semibold text-cyan">{m.roc_auc.toFixed(4)}</td>
                    <td>{m.pr_auc_abandon.toFixed(4)}</td>
                    <td>{m.brier.toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[12px] text-t2">
            商業意義：比較生成模型（Ch 04 單純貝氏）與判別模型（Ch 05 CART、Ch 06 邏輯回歸、Ch 08 GBDT）的泛化誤差與校準度，Brier 越低代表預測機率越接近真實核准率，適合用於資產組合期望值估算。
          </p>
        </Card>

        <Chart
          title="② L2 邏輯回歸特徵歸因（Ch 06 勝算比係數）"
          sub="正值（青色）＝顯著推升核准機率；負值（橘色）＝拉高審查放棄風險（零洩漏書目特徵）"
          height={300}
          option={{
            grid: { left: 145, right: 56, top: 10, bottom: 26 },
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
            xAxis: { type: 'value', ...axis('標準化係數 w') },
            yAxis: { type: 'category', inverse: true, data: topCoefs.map(c => c.feature), ...axis() },
            series: [{
              type: 'bar', barMaxWidth: 16,
              data: topCoefs.map(c => ({
                value: c.coef,
                itemStyle: { color: c.coef >= 0 ? '#20C7F7' : '#E18A52', borderRadius: c.coef >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4] },
              })),
              label: { show: true, position: 'right', formatter: (p: { dataIndex: number }) => `OR ${topCoefs[p.dataIndex].odds_ratio}`, color: '#E8EEF5', fontSize: 11 },
            }],
          }}
        />
      </div>

      {/* 2. 風險調整後 Pending 專利估值表 & CART 白箱規則 */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Card title="③ 併購估值轉換：風險調整後有效專利資產（Ch 06 機率預測）" sub="把「審查中（Pending）」法律狀態換算成預期獲證件數，直接對接 CFO／Corp Dev 估值模型">
          <div tabIndex={0} className="max-h-[340px] overflow-auto">
            <table className="w-full min-w-[540px] text-[12.5px]">
              <thead className="sticky top-0 bg-s2 text-[11.5px] text-t2">
                <tr>{['公司', '已核准', '審查中', '審查中預期核准率', '預期新增獲證', '風險調整總資產'].map(h => <th key={h} className="py-2 text-left font-normal">{h}</th>)}</tr>
              </thead>
              <tbody className="num">
                {sup.pipeline_valuation.map(p => (
                  <tr key={p.name} className={`border-t border-line ${p.name.includes('Micron') ? 'bg-cyan/10' : ''}`}>
                    <td className="py-1.5 font-sans font-medium">{p.name}</td>
                    <td>{p.granted.toLocaleString()}</td>
                    <td className="text-t2">{p.pending.toLocaleString()}</td>
                    <td className="text-ok">{pc(p.avg_pending_grant_prob)}</td>
                    <td className="text-cyan">+{p.expected_pending_grants.toLocaleString()}</td>
                    <td className="font-semibold">{p.risk_adjusted_total.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="④ 資料驅動 CART 剪枝決策規則（Ch 05 Gini 不純度）" sub={`從 ${sup.n_decided.toLocaleString()} 件真實已審結專利自動學出的白箱 If-Then 規則，依放棄風險由高至低排列`}>
          <div className="max-h-[340px] space-y-2 overflow-auto text-[12px]">
            {sup.cart_rules.map((r, i) => (
              <div key={i} className="rounded-[6px] border border-line bg-s1 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${r.grant_rate < 0.85 ? 'bg-err/15 text-err' : r.grant_rate < 0.94 ? 'bg-warn/15 text-warn' : 'bg-ok/15 text-ok'}`}>{r.risk_tag}</span>
                  <span className="num text-t2">樣本 {r.n.toLocaleString()} 件｜實測核准率 <b className="text-t1">{pc(r.grant_rate)}</b></span>
                </div>
                <div className="mt-1.5 text-t1"><b>IF</b> {r.conditions.join(' <b>AND</b> ')}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 3. PCA + k-means 策略陣營版圖 */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Chart
          title={`⑤ 半導體 ${d.clustering.n_companies} 大廠策略陣營版圖（Ch 16 PCA × Ch 14 k-means 聚類）`}
          sub={`PC1 解釋 ${pc(d.clustering.pca_variance_ratio[0])}、PC2 解釋 ${pc(d.clustering.pca_variance_ratio[1])} 變異｜輪廓係數 Silhouette ${d.clustering.silhouette_score.toFixed(3)}`}
          height={380}
          option={{
            grid: { left: 48, right: 24, top: 44, bottom: 36 },
            tooltip: {
              formatter: (p: { data: { name: string; cluster_name: string; n_adv: number; n_hbm: number; diamond_rate: number } }) =>
                `<b>${p.data.name}</b><br/>陣營：${p.data.cluster_name}<br/>先進封裝：${p.data.n_adv.toLocaleString()} 件｜HBM：${p.data.n_hbm.toLocaleString()} 件<br/>雙 A+ 占比：${pc(p.data.diamond_rate)}`,
            },
            legend: { top: 0, textStyle: { color: '#A9B7C7' } },
            xAxis: { type: 'value', ...axis(`PC1（${pc(d.clustering.pca_variance_ratio[0])}）`) },
            yAxis: { type: 'value', ...axis(`PC2（${pc(d.clustering.pca_variance_ratio[1])}）`) },
            series: d.clustering.clusters.map((cl, idx) => ({
              name: cl.name,
              type: 'scatter',
              itemStyle: { color: CL_COLORS[idx % CL_COLORS.length] },
              symbolSize: (val: number[]) => Math.max(10, Math.min(34, Math.sqrt(val[2]) * 0.55)),
              label: {
                show: true, position: 'top', color: '#E8EEF5', fontSize: 10.5,
                formatter: (p: { data: { name: string } }) => p.data.name.split(' ')[0],
              },
              data: d.clustering.points.filter(pt => pt.cluster === cl.id).map(pt => ({
                value: [pt.x, pt.y, pt.n_adv],
                ...pt,
              })),
            })),
          }}
          foot={`主軸解讀｜PC1 主導因子：${d.clustering.pc1_loadings.slice(0, 3).map(l => l.feature).join('、')}；PC2 主導因子：${d.clustering.pc2_loadings.slice(0, 3).map(l => l.feature).join('、')}。`}
        />

        <Card title="k-means 四大策略陣營解析" sub="無監督演算法在不知產業標籤下自動分出的競爭群組">
          <div className="space-y-2.5 text-[12.5px]">
            {d.clustering.clusters.map((cl, idx) => (
              <div key={cl.id} className="rounded-[6px] border border-line bg-s1 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold" style={{ color: CL_COLORS[idx % CL_COLORS.length] }}>{cl.name}</span>
                  <span className="num text-[11px] text-t2">{cl.count} 家｜均核心 {cl.avg_adv} 件</span>
                </div>
                <div className="mt-1 text-[11.5px] text-t2">代表成員：{cl.members.slice(0, 6).join('、')}{cl.members.length > 6 ? '…' : ''}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 4. NMF 潛在語義主題 & PageRank 技術樞紐 */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Chart
          title="⑥ NMF 非負矩陣分解：五大廠隱藏技術主題分布（Ch 17 潛在語義）"
          sub={`超越靜態 CPC：從 ${d.nmf_topics.n_abstracts.toLocaleString()} 份真實摘要自動萃取 ${d.nmf_topics.n_topics} 大技術主題（格內為該公司摘要權重%）`}
          height={340}
          option={{
            grid: { left: 130, right: 20, top: 14, bottom: 72 },
            tooltip: {
              formatter: (p: { value: number[] }) => {
                const tp = d.nmf_topics.topics[p.value[0]]
                const co = d.nmf_topics.company_topics[p.value[1]]
                return `<b>${co.name}</b><br/>${tp.label}<br/>權重占比：${p.value[2]}%<br/>核心詞：${tp.top_words.slice(0, 5).join(', ')}`
              },
            },
            xAxis: {
              type: 'category',
              data: d.nmf_topics.topics.map(t => t.label.split('：')[1]?.slice(0, 8) || t.label),
              ...axis(undefined, { axisLabel: { color: '#A9B7C7', rotate: 24, interval: 0, fontSize: 11 } }),
            },
            yAxis: { type: 'category', inverse: true, data: d.nmf_topics.company_topics.map(c => c.name), ...axis() },
            visualMap: { min: 0, max: nmfMax, show: false, inRange: { color: ['#0F2742', '#1B5E8C', '#20C7F7'] } },
            series: [{ type: 'heatmap', data: nmfHeat, label: { show: true, formatter: '{@[2]}%', color: '#E8EEF5', fontSize: 11 }, itemStyle: { borderColor: '#12243A', borderWidth: 2 } }],
          }}
          foot={
            <div className="space-y-1 text-[11px]">
              {d.nmf_topics.topics.map(t => <div key={t.id}><b>{t.label}</b>（{t.n_docs.toLocaleString()} 件）：{t.top_words.slice(0, 6).join(', ')}</div>)}
            </div>
          }
        />

        <Chart
          title="⑦ 封裝技術共現圖 PageRank 樞紐排行（Ch 21 隨機遊走）"
          sub={`阻尼係數 d=${d.pagerank.damping}：衡量哪項技術最常與其他封裝技術交會，屬戰略必爭卡位節點`}
          height={340}
          option={{
            grid: { left: 155, right: 58, top: 14, bottom: 28 },
            tooltip: {
              formatter: (p: { dataIndex: number }) => {
                const n = d.pagerank.nodes[p.dataIndex]
                return `<b>${n.label}</b><br/>PageRank：${n.pagerank.toFixed(4)}<br/>專利數：${n.n_patents.toLocaleString()} 件<br/>最常共現：${n.top_partners.map(x => `${x.label}(${x.n.toLocaleString()})`).join('、')}`
              },
            },
            xAxis: { type: 'value', ...axis('PageRank 權重') },
            yAxis: { type: 'category', inverse: true, data: d.pagerank.nodes.map(n => n.label), ...axis() },
            series: [{
              type: 'bar', barMaxWidth: 16,
              data: d.pagerank.nodes.map((n, i) => ({
                value: n.pagerank,
                itemStyle: { color: i < 2 ? '#20C7F7' : '#4F8BD6', borderRadius: [0, 4, 4, 0] },
              })),
              label: { show: true, position: 'right', formatter: (p: { value: number }) => p.value.toFixed(4), color: '#E8EEF5' },
            }],
          }}
          foot="商業決策意涵：PageRank 最高的「晶片接合（含混合鍵合）」與「封裝基板／中介層導線」是串聯 HBM 堆疊與 Chiplet 的核心瓶頸，屬併購與技術合作最優先評估的戰略樞紐。"
        />
      </div>
    </Frame>
  )
}
