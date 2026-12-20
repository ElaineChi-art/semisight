import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LayoutDashboard, Factory, FileText, Network, Scale, ShieldCheck, FileBarChart, Settings, Search, Bell, Sparkles, HelpCircle, ChevronDown, Menu } from 'lucide-react'
import { useStore, type Role } from './store'
import { useFindings } from './data'
import { Logo } from './ui/art'

type Item = { to: string; en: string; zh: string; icon: typeof Factory; tag?: string; sub?: { to: string; label: string }[] }
export const NAV: Item[] = [
  { to: '/', en: 'Overview', zh: '情報總覽', icon: LayoutDashboard, sub: [{ to: '/', label: '高階主管總覽' }, { to: '/feed', label: '最新情報動態' }, { to: '/search', label: '跨模組搜尋' }] },
  { to: '/research', en: 'AI Research', zh: 'AI 專利研究助理', icon: Sparkles, tag: 'AI' },
  { to: '/p1', en: 'Manufacturing', zh: 'P1 製造分析', icon: Factory, tag: 'P1' },
  { to: '/p2', en: 'AI Document', zh: 'P2 文件智慧', icon: FileText, tag: 'P2' },
  { to: '/p3', en: 'Patent Intelligence', zh: 'P3 專利情報', icon: Network, tag: 'P3' },
  { to: '/p4', en: 'Risk Intelligence', zh: 'P4 風險情報', icon: Scale, tag: 'P4' },
  { to: '/evidence', en: 'Evidence Ledger', zh: '證據帳本', icon: ShieldCheck, sub: [{ to: '/evidence', label: '證據總帳' }, { to: '/review', label: '待審查' }, { to: '/history', label: '審查歷史' }] },
  { to: '/reports', en: 'Report Center', zh: '報告中心', icon: FileBarChart, sub: [{ to: '/reports', label: '報告中心' }, { to: '/exports', label: '匯出紀錄' }] },
  { to: '/admin', en: 'Administration', zh: '系統管理', icon: Settings, sub: [{ to: '/admin/sources', label: '資料來源' }, { to: '/admin/models', label: '模型設定' }, { to: '/admin/roles', label: '角色與權限' }, { to: '/admin/audit', label: '稽核紀錄' }, { to: '/admin/health', label: '系統狀態' }] },
]
const GROUP_PATHS: Record<string, string[]> = { '/': ['/', '/feed', '/search'], '/evidence': ['/evidence', '/review', '/history'], '/reports': ['/reports', '/exports'], '/admin': ['/admin'] }
const active = (it: Item, p: string) => (GROUP_PATHS[it.to] ? GROUP_PATHS[it.to].some(x => x === '/' ? p === '/' : p.startsWith(x)) : p.startsWith(it.to))

function Brand() {
  return (
    <div className="relative overflow-hidden border-b border-line bg-[linear-gradient(90deg,#07111F_0%,#0B1E36_55%,#0E2A4C_100%)]">
      <div className="pointer-events-none absolute inset-0 opacity-40 [background:radial-gradient(600px_120px_at_85%_0%,rgba(32,199,247,.25),transparent)]" />
      <div className="relative flex items-center gap-4 px-5 py-3">
        <Logo size={44} />
        <span className="text-[28px] font-semibold tracking-tight">SemiSight</span>
        <span className="hidden h-9 w-px bg-line md:block" />
        <div className="hidden text-[13px] leading-snug text-t2 md:block"><div className="text-t1">Semiconductor Intelligence &amp; AI Analytics Platform</div><div>From Data to Decisions.　Evidence First. Intelligence Always.</div></div>
        <span className="ml-auto hidden text-[13px] text-t2 lg:block">AI × 半導體 × 全球情報</span>
      </div>
    </div>
  )
}

export function Layout() {
  const [open, setOpen] = useState(false)
  const loc = useLocation()
  const role = useStore(s => s.role)
  useEffect(() => { setOpen(false); window.scrollTo(0, 0) }, [loc.pathname])
  return (
    <div className="min-h-screen bg-bg text-t1">
      <Brand />
      <div className="flex">
        <aside className={`fixed inset-y-0 left-0 z-30 flex w-[220px] shrink-0 flex-col border-r border-line bg-s1/95 backdrop-blur transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
          <nav className="flex-1 overflow-y-auto py-3">
            {NAV.map((it, i) => {
              const on = active(it, loc.pathname); const I = it.icon
              return (
                <div key={it.to} className={i === 5 ? 'mt-3 border-t border-line pt-3' : ''}>
                  <NavLink to={it.sub ? it.sub[0].to : it.to} className={`relative flex items-center gap-3 px-4 py-2.5 ${on ? 'bg-[linear-gradient(90deg,rgba(32,199,247,.18),transparent)] text-t1' : 'text-t2 hover:bg-s2 hover:text-t1'}`}>
                    {on && <span className="absolute inset-y-1 left-0 w-[3px] rounded-r bg-cyan" />}
                    <I size={20} strokeWidth={1.6} className={on ? 'text-cyan' : ''} />
                    <span className="leading-tight"><span className="block text-[13px]">{it.en}</span><span className="block text-[11px] opacity-75">{it.zh}</span></span>
                  </NavLink>
                  {it.sub && on && it.sub.length > 1 && (
                    <div className="mb-1 ml-11 border-l border-line">{it.sub.map(s => (
                      <NavLink key={s.to} to={s.to} end className={({ isActive }) => `block px-3 py-1 text-[12px] ${isActive ? 'text-cyan' : 'text-t2 hover:text-t1'}`}>{s.label}</NavLink>))}</div>
                  )}
                </div>
              )
            })}
          </nav>
          <div className="flex items-center gap-2 border-t border-line px-4 py-3">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-[#C7D2FE] text-[13px] font-semibold text-[#1E2A5A]">{role[0]}</div>
            <div className="leading-tight"><div className="text-[13px]">訪客</div><div className="text-[11px] text-t2">{role}</div></div>
          </div>
        </aside>
        {open && <div className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={() => setOpen(false)} />}
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onMenu={() => setOpen(true)} />
          <main className="mx-auto w-full max-w-[1480px] flex-1 p-4 lg:p-5"><Outlet /></main>
          <footer className="border-t border-line px-6 py-3 text-[11px] text-t2">公開展示版：資料與運算全部公開、可重現；審查、角色、報告紀錄只存在你的瀏覽器，不會上傳。</footer>
        </div>
      </div>
    </div>
  )
}

function Clock() {
  const [t, setT] = useState(new Date())
  useEffect(() => { const i = setInterval(() => setT(new Date()), 30000); return () => clearInterval(i) }, [])
  const p = (n: number) => String(n).padStart(2, '0')
  return <span className="num">{t.getFullYear()}-{p(t.getMonth() + 1)}-{p(t.getDate())} {p(t.getHours())}:{p(t.getMinutes())}</span>
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { role, setRole } = useStore()
  const pend = useFindings().filter(f => f.review_status === 'pending').length
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ref.current?.focus() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-line bg-bg/85 px-4 backdrop-blur">
      <button className="text-t2 lg:hidden" onClick={onMenu} aria-label="開啟選單"><Menu size={20} /></button>
      <form className="relative max-w-xl flex-1" onSubmit={e => { e.preventDefault(); nav('/search?q=' + encodeURIComponent(q)) }}>
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-t2" />
        <input ref={ref} value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋結論、證據、法規、特徵…" className="w-full rounded-[8px] border border-line bg-s1/80 py-2 pl-9 pr-14 text-[13px] placeholder:text-t2/70 focus:border-cyan focus:outline-none" />
        <kbd className="num pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 text-[11px] text-t2 sm:block">⌘ K</kbd>
      </form>
      <div className="ml-auto flex items-center gap-2 text-[12px]">
        <span className="hidden items-center gap-1 rounded-[8px] border border-line bg-s1/80 px-3 py-1.5 md:flex">半導體研究工作區 <ChevronDown size={14} className="text-t2" /></span>
        <span className="hidden items-center gap-2 rounded-[8px] border border-line bg-s1/80 px-3 py-1.5 sm:flex"><span className="h-2 w-2 rounded-full bg-ok shadow-[0_0_8px_#35C99A]" /><span className="text-ok">Live</span><Clock /></span>
        <button onClick={() => nav('/review')} className="relative rounded-[8px] p-2 text-t2 hover:text-t1" aria-label={`待審 ${pend} 項`}><Bell size={18} />{pend > 0 && <span className="num absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-err px-1 text-[10px] text-white">{pend}</span>}</button>
        <button onClick={() => nav('/admin/roles')} className="hidden rounded-[8px] p-2 text-t2 hover:text-t1 sm:block" aria-label="說明"><HelpCircle size={18} /></button>
        <select value={role} onChange={e => setRole(e.target.value as Role)} aria-label="角色" className="rounded-[8px] border border-line bg-s1 px-2 py-1.5 text-t1">
          {(['Viewer', 'Analyst', 'Reviewer', 'Admin'] as Role[]).map(r => <option key={r}>{r}</option>)}
        </select>
      </div>
    </header>
  )
}

export function PageHead({ title, en, sub, right }: { title: string; en?: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>{en && <div className="mb-1 text-[11px] tracking-[.18em] text-cyan">{en.toUpperCase()}</div>}<h1 className="text-[24px] font-semibold">{title}</h1>{sub && <p className="mt-1 text-[13px] text-t2">{sub}</p>}</div>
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
