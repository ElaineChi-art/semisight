// 本機狀態：角色、審查決定、稽核紀錄（靜態網站沒有伺服器，存在瀏覽器，畫面上會明講）
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Status } from './ui/kit'

export type Role = 'Viewer' | 'Analyst' | 'Reviewer' | 'Admin'
export const ROLE_CAN: Record<Role, string[]> = {
  Viewer: ['read'],
  Analyst: ['read', 'report'],
  Reviewer: ['read', 'report', 'review'],
  Admin: ['read', 'report', 'review', 'admin'],
}
export type Audit = { at: string; who: Role; action: string; target: string; before?: string; after?: string; note?: string }
export type Decision = { status: Status; note: string; at: string; who: Role }
export type Report = { id: string; at: string; template: string; findings: string[]; asOf: string; who: Role }

type S = {
  role: Role; setRole: (r: Role) => void
  decisions: Record<string, Decision[]>
  decide: (id: string, before: Status, status: Status, note: string) => void
  audit: Audit[]; log: (a: Omit<Audit, 'at' | 'who'>) => void
  reports: Report[]; addReport: (r: Omit<Report, 'id' | 'at' | 'who'>) => Report
}
const now = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19) }
export const useStore = create<S>()(persist((set, get) => ({
  role: 'Reviewer',
  setRole: r => { get().log({ action: '切換角色', target: r, before: get().role, after: r }); set({ role: r }) },
  decisions: {},
  decide: (id, before, status, note) => {
    const d: Decision = { status, note, at: now(), who: get().role }
    set(s => ({ decisions: { ...s.decisions, [id]: [...(s.decisions[id] ?? []), d] } }))
    get().log({ action: '審查', target: id, before, after: status, note })
  },
  audit: [],
  log: a => set(s => ({ audit: [{ ...a, at: now(), who: s.role }, ...s.audit].slice(0, 500) })),
  reports: [],
  addReport: r => {
    const x: Report = { ...r, id: 'rp_' + Math.random().toString(16).slice(2, 10), at: now(), who: get().role }
    set(s => ({ reports: [x, ...s.reports] }))
    get().log({ action: '匯出報告', target: x.id, after: r.template, note: `${r.findings.length} 項結論` })
    return x
  },
}), { name: 'semisight-local-v1' }))
