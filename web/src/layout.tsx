import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useStore, type Role } from './store'
import { useP1 } from './data'

export const NAV: { group: string; en: string; items: { to: string; label: string; tag?: string }[] }[] = [
  { group: '情報總覽', en: 'Intelligence', items: [{ to: '/', label: '高階主管總覽' }, { to: '/feed', label: '最新情報動態' }, { to: '/search', label: '跨模組搜尋' }] },
  { group: '分析中心', en: 'Analytics', items: [
    { to: '/p1', label: '製造智慧分析', tag: 'P1' }, { to: '/p2', label: 'AI 文件智慧', tag: 'P2' },
    { to: '/p3', label: '專利智慧分析', tag: 'P3' }, { to: '/p4', label: '科技風險分析', tag: 'P4' }] },
  { group: '證據管理', en: 'Evidence', items: [{ to: '/evidence', label: '證據總帳' }, { to: '/review', label: '待審查' }, { to: '/history', label: '審查歷史' }] },
  { group: '報告中心', en: 'Reports', items: [{ to: '/reports', label: '報告中心' }, { to: '/exports', label: '匯出紀錄' }] },
  { group: '系統管理', en: 'Administration', items: [{ to: '/admin/sources', label: '資料來源' }, { to: '/admin/models', label: '模型設定' }, { to: '/admin/roles', label: '角色與權限' }, { to: '/admin/audit', label: '稽核紀錄' }, { to: '/admin/health', label: '系統狀態' }] },
]
const TAGC: Record<string, string> = { P1: 'bg-p1', P2: 'bg-p2', P3: 'bg-p3', P4: 'bg-p4' }

export function Layout() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  return (
    <div className="flex min-h-screen bg-bg text-t1">
      <aside className={`fixed inset-y-0 left-0 z-30 w-[248px] shrink-0 overflow-y-auto border-r border-line bg-s1 transition-transform lg:static lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-14 items-center gap-2 border-b border-line px-4">
          <div className="grid h-7 w-7 place-items-center rounded-[6px] bg-cyan/15 text-cyan font-bold">S</div>
          <div><div className="text-[14px] font-semibold tracking-wide">SemiSight</div><div className="text-[10px] text-t2">半導體情報與 AI 分析平台</div></div>
        </div>
        <nav className="p-2" onClick={() => setOpen(false)}>
          {NAV.map(g => (
            <div key={g.group} className="mb-3">
              <div className="px-2 py-1 text-[11px] text-t2">{g.group}<span className="ml-1 opacity-60">{g.en}</span></div>
              {g.items.map(it => (
                <NavLink key={it.to} to={it.to} end={it.to === '/'}
                  className={({ isActive }) => `flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] ${isActive || (it.to !== '/' && loc.pathname.startsWith(it.to)) ? 'bg-s3 text-t1' : 'text-t2 hover:bg-s2 hover:text-t1'}`}>
                  {it.tag && <span className={`rounded px-1 text-[10px] font-semibold text-bg ${TAGC[it.tag]}`}>{it.tag}</span>}{it.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setOpen(true)} />
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6"><Outlet /></main>
        <footer className="border-t border-line px-6 py-3 text-[11px] text-t2">公開展示版：資料與運算全部公開可重現；審查、角色、報告紀錄只存在你的瀏覽器，不會上傳。</footer>
      </div>
    </div>
  )
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { role, setRole } = useStore()
  const { d } = useP1()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur">
      <button className="text-t2 lg:hidden" onClick={onMenu} aria-label="開啟選單">☰</button>
      <form className="max-w-md flex-1" onSubmit={e => { e.preventDefault(); nav('/search?q=' + encodeURIComponent(q)) }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋結論、證據、特徵、模型…" className="w-full rounded-[6px] border border-line bg-s1 px-3 py-1.5 text-[13px] placeholder:text-t2/70 focus:border-cyan focus:outline-none" />
      </form>
      <div className="ml-auto hidden items-center gap-3 text-[12px] text-t2 md:flex">
        <span>工作區：<span className="text-t1">半導體研究</span></span>
        {d && <span className="num">資料截止 {d.generated.slice(0, 10)}</span>}
      </div>
      <label className="flex items-center gap-1 text-[12px] text-t2">角色
        <select value={role} onChange={e => setRole(e.target.value as Role)} className="rounded-[6px] border border-line bg-s1 px-2 py-1 text-t1">
          {(['Viewer', 'Analyst', 'Reviewer', 'Admin'] as Role[]).map(r => <option key={r}>{r}</option>)}
        </select>
      </label>
    </header>
  )
}

export function PageHead({ title, en, sub, right }: { title: string; en?: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[22px] font-semibold">{title}{en && <span className="ml-2 text-[13px] font-normal text-t2">{en}</span>}</h1>{sub && <p className="mt-1 text-[13px] text-t2">{sub}</p>}</div>
      {right}
    </div>
  )
}
export function Tabs({ items }: { items: { to: string; label: string }[] }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {items.map(t => <NavLink key={t.to} to={t.to} end className={({ isActive }) => `whitespace-nowrap border-b-2 px-3 py-2 text-[13px] ${isActive ? 'border-cyan text-t1' : 'border-transparent text-t2 hover:text-t1'}`}>{t.label}</NavLink>)}
    </div>
  )
}
