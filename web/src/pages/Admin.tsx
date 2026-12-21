import { useState } from 'react'
import { PageHead } from '../layout'
import { useP1, useFR, useJSON } from '../data'
type V3 = { checked_at: string; ok: boolean; report: string[] }
import { Card, Empty } from '../ui/kit'
import { useStore, ROLE_CAN, type Role } from '../store'
import { MODEL_STYLE } from './P1'

const Tbl = ({ h, rows }: { h: string[]; rows: React.ReactNode[][] }) => (
  <div tabIndex={0} className="overflow-x-auto"><table className="w-full min-w-[640px] text-[13px]"><thead className="text-[12px] text-t2"><tr>{h.map(x => <th key={x} className="py-2 text-left font-normal">{x}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="py-2 pr-3 align-top">{c}</td>)}</tr>)}</tbody></table></div>)
const Dot = ({ ok, t }: { ok: boolean | null; t: string }) => <span className={ok ? 'text-ok' : ok === null ? 'text-insuf' : 'text-err'}>{ok ? '●' : '○'} {t}</span>

export function Sources() {
  const { d } = useP1(); const { d: fr } = useFR(); const { d: v3 } = useJSON<V3>('p3_verify.json')
  return (
    <>
      <PageHead title="資料從哪裡來？現在正常嗎？" en="Data Sources" sub="只用公開、可合法再利用的資料；授權寫在每筆證據上" />
      <Card><Tbl h={['來源', '模組', '授權', '更新方式', '最近同步', '狀態']} rows={[
        [<a className="text-cyan" href="https://archive.ics.uci.edu/dataset/179/secom" target="_blank" rel="noreferrer">UCI SECOM</a>, 'P1', 'CC BY 4.0', '每日自動重跑', <span className="num">{d?.generated ?? '—'}</span>, <Dot ok={d ? true : null} t={d ? '讀取正常' : '讀取中'} />],
        [<a className="text-cyan" href="https://huggingface.co/datasets/trentmkelly/uspto-patent-data" target="_blank" rel="noreferrer">USPTO 年度大量檔（Hugging Face 鏡像）</a>, 'P3', '美國政府著作，公有領域', '每週自動', <span className="num">{v3?.checked_at.replace('T', ' ') ?? '—'}</span>, <Dot ok={v3 ? v3.ok : null} t={v3 ? (v3.ok ? '正常（已抽樣比對官方頁）' : '驗證未通過') : '讀取中'} />],
        [<a className="text-cyan" href="https://www.ecfr.gov/" target="_blank" rel="noreferrer">eCFR（美國聯邦法規）</a>, 'P4', '公有領域', '每日快照', '—', <Dot ok={null} t="建置中" />],
        [<a className="text-cyan" href="https://www.federalregister.gov/developers/documentation/api/v1" target="_blank" rel="noreferrer">Federal Register API</a>, 'P4', '公有領域', '每日自動', <span className="num">{fr?.generated.replace('T', ' ') ?? '—'}</span>, <Dot ok={!!fr} t={fr ? `正常（${fr.n} 件）` : '讀取中'} />],
        [<a className="text-cyan" href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth 世界地圖</a>, '總覽', '公有領域', '固定檔，不更新', '—', <Dot ok={null} t="不檢查" />],
      ]} /></Card>
    </>
  )
}

export function Models() {
  const { d } = useP1()
  if (!d) return null
  const P = (k: string) => { const p = (d.results.models[k] as { params?: Record<string, unknown> }).params; return p ? Object.entries(p).map(([a, b]) => `${a}=${b}`).join(', ') : '—' }
  return (
    <>
      <PageHead title="用了哪些模型、怎麼設定？" en="Model Settings" sub="版本、參數、執行紀錄；金鑰不放前端" />
      <Card><Tbl h={['模型', '類型', '主要參數', '前處理', '最近執行', '狀態']} rows={Object.entries(d.results.models).map(([k, m]) => [
        <span style={{ color: MODEL_STYLE[k].c }}>{k}</span>, m.kind === 'classifier' ? '分類' : '異常偵測', <span className="num text-[12px] text-t2">{P(k)}</span>, <span className="text-[12px] text-t2">中位數補值 → 去常數欄 → 標準化</span>, <span className="num">{d.generated.slice(0, 16)}</span>, <Dot ok={k === d.results.best} t={k === d.results.best ? '選定' : '候選'} />])} /></Card>
      <p className="mt-3 text-[12px] text-t2">AI 專利研究助理：使用 Gemini 免費額度，經 Google Apps Script 轉送；金鑰不進瀏覽器，也不在程式碼裡。</p>
    </>
  )
}

export function Roles() {
  const role = useStore(s => s.role)
  const P = [['read', '看所有分析與證據'], ['report', '產生與匯出報告'], ['review', '確認／駁回結論'], ['admin', '管理資料來源、模型、權限']]
  return (
    <>
      <PageHead title="誰可以做什麼？" en="Roles & Permissions" sub={<>目前角色：<b className="text-t1">{role}</b>（示範用：右上角可切換，沒有真正的登入驗證）</>} />
      <Card><Tbl h={['權限', 'Viewer', 'Analyst', 'Reviewer', 'Admin']} rows={P.map(([k, t]) => [t, ...(['Viewer', 'Analyst', 'Reviewer', 'Admin'] as Role[]).map(r => ROLE_CAN[r].includes(k) ? <span className="text-ok">✓</span> : <span className="text-t2">—</span>)])} /></Card>
      <p className="mt-3 text-[12px] text-t2">硬規則（任何角色都改不了）：AI 不能自己確認法律類結論；沒有證據不能建立結論；每個審查決定都要理由。</p>
    </>
  )
}

export function Audit() {
  const audit = useStore(s => s.audit); const [q, setQ] = useState('')
  const rows = audit.filter(a => !q || JSON.stringify(a).includes(q))
  return (
    <>
      <PageHead title="誰改過什麼？" en="Audit Logs" sub="誰、何時、做了什麼、前後狀態（本機瀏覽器）" right={<input aria-label="篩選紀錄" value={q} onChange={e => setQ(e.target.value)} placeholder="篩選…" className="rounded-[6px] border border-line bg-s1 px-3 py-1.5 text-[13px]" />} />
      {rows.length === 0 ? <Empty title="沒有紀錄" why="切換角色、審查結論、匯出報告都會記在這裡。" /> :
        <Card><Tbl h={['時間', '角色', '動作', '對象', '前', '後', '備註']} rows={rows.map(a => [<span className="num text-t2">{a.at.replace('T', ' ')}</span>, a.who, a.action, <span className="num">{a.target}</span>, a.before ?? '—', a.after ?? '—', <span className="text-t2">{a.note ?? ''}</span>])} /></Card>}
    </>
  )
}

const canStore = () => { try { localStorage.setItem('ss_t', '1'); localStorage.removeItem('ss_t'); return true } catch { return false } }
export function Health() {
  const { d, err } = useP1(); const { d: v3 } = useJSON<V3>('p3_verify.json')
  return (
    <>
      <PageHead title="系統現在正常嗎？" en="System Health" />
      {err ? <Empty title="資料檔讀取失敗" why={err} /> : <Card><Tbl h={['項目', '狀態', '說明']} rows={[
        ['P1 結果檔', <Dot ok={!!d} t={d ? '正常' : '讀取中'} />, d ? `產生於 ${d.generated}` : ''],
        ['原始檔指紋', <Dot ok={!!d} t={d ? '已記錄' : '讀取中'} />, d ? `SHA-256 ${d.data_hash}` : ''],
        ['排程運算', <Dot ok={null} t="本頁不檢查" />, <a className="text-cyan" href="https://github.com/ElaineChi-art/semisight/actions" target="_blank" rel="noreferrer">查看執行紀錄 ↗</a>],
        ['P3 專利資料', <Dot ok={v3 ? v3.ok : null} t={v3 ? (v3.ok ? '正常' : '驗證未通過') : '讀取中'} />, v3 ? v3.report.join('；') : ''],
        ['瀏覽器儲存', <Dot ok={canStore()} t={canStore() ? '可用' : '被封鎖'} />, '審查、角色、報告紀錄存在本機'],
      ]} /></Card>}
    </>
  )
}
