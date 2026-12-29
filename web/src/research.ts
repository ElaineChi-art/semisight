// 專利研究助理：瀏覽器端檢索引擎 + AI（Gemini 免費額度，經雲端代理；金鑰不在前端）
import type { P3Index } from './data'
export const AI_URL = 'https://script.google.com/macros/s/AKfycbxFHG-L4r0NOBb-F5YppiGBvi_8CU12SbP8AN6rsVunarxgXW5_ZWaYfE_c4Ymb1kGggA/exec'
const BASE = import.meta.env.BASE_URL + 'data/'

export type Concept = { name_zh: string; en: string[]; zh_tw: string[]; zh_cn: string[]; ja: string[]; de: string[]; ko: string[] }
export type Plan = { scope: string; title_zh: string; concepts: Concept[]; cpc: { code: string; desc_zh: string; why: string }[]; query: string; exclude: string[]; refine: string[] }
export type Brief = { overview: string; clusters: { name_zh: string; summary_zh: string; ids: string[] }[]; compare: { owner: string; focus_zh: string; ids: string[] }[]; gaps: string }

// 斷詞：與 src/semisight/patents/search.py 的 tok() 一致
const STOP = new Set('a an the of and or to in on for with by at from as is are be this that which wherein said first second third least one more plurality each such'.split(' '))
const stem = (w: string) => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
export const tok = (s: string) => (s || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w && w.length > 1 && !STOP.has(w)).map(stem)

type Vocab = { n: number; n_abs: number; v: Record<string, string> }
let IDX: P3Index | null = null, VOC: Vocab | null = null, CPCN: Record<string, number> | null = null
const dec: Record<string, Uint32Array> = {}
async function j<T>(f: string): Promise<T> { const r = await fetch(BASE + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json() }
export async function loadEngine() {
  if (!IDX || !VOC || !CPCN) { const [a, b, c] = await Promise.all([j<P3Index>('p3_index.json'), j<Vocab>('search_vocab.json'), j<{ counts?: Record<string, number> } & Record<string, number>>('cpc_counts.json')]); IDX = a; VOC = b; CPCN = (c.counts ?? c) as Record<string, number> }
  return { idx: IDX!, voc: VOC!, cpcn: CPCN! }
}
function posting(w: string): Uint32Array {
  if (dec[w]) return dec[w]
  const s = VOC?.v[w]; if (!s) return (dec[w] = new Uint32Array(0))
  const p = s.split(','); const a = new Uint32Array(p.length); let x = 0
  for (let i = 0; i < p.length; i++) { x += parseInt(p[i], 16); a[i] = x }
  return (dec[w] = a)
}
const inter = (a: Uint32Array, b: Uint32Array) => { const o: number[] = []; let i = 0, k = 0; while (i < a.length && k < b.length) { if (a[i] === b[k]) { o.push(a[i]); i++; k++ } else if (a[i] < b[k]) i++; else k++ } return Uint32Array.from(o) }
// 一個詞組（多字）＝每個字都出現（不要求相鄰）
export function phrase(p: string): Uint32Array {
  const t = [...new Set(tok(p))]; if (!t.length) return new Uint32Array(0)
  return t.map(posting).sort((a, b) => a.length - b.length).reduce((a, b) => inter(a, b))
}
export function cpcHits(code: string): Uint32Array {
  const c = code.replace(/\s/g, '').toUpperCase(); const m = c.match(/^([A-H]\d\d[A-Z])(\d+)\/(\d*)$/); if (!m) return new Uint32Array(0)
  return posting('cpc:' + m[1] + m[2] + '/' + (m[3] || ''))
}
export const cpcCount = (code: string) => { if (!CPCN) return 0; const c = code.replace(/\s/g, '').toUpperCase(); if (/\/$/.test(c)) return cpcHits(c).length; return CPCN[c] ?? 0 }

export type Hit = { i: number; score: number; concepts: number[]; cpc: boolean; terms: string[] }
export type Filters = { y0: number; y1: number; status: number[]; cc: string; owner: number }
export function search(plan: Plan, on: Record<string, boolean>, cpcOn: Record<string, boolean>, extra: string[], f: Filters) {
  const N = VOC!.n; const idf = (n: number) => Math.log(1 + N / (1 + n))
  const groups: { sets: Uint32Array[]; terms: string[] }[] = plan.concepts.map(c => {
    const terms = c.en.filter(t => on[t] !== false); return { sets: terms.map(phrase), terms }
  })
  extra.forEach(t => groups.push({ sets: [phrase(t)], terms: [t] }))
  const sc = new Map<number, Hit>()
  groups.forEach((g, gi) => {
    const best = new Map<number, [number, string]>()
    g.sets.forEach((s, k) => { const w = idf(s.length); for (const d of s) { const b = best.get(d); if (!b || b[0] < w) best.set(d, [w, g.terms[k]]) } })
    best.forEach(([w, t], d) => { const h = sc.get(d) ?? { i: d, score: 0, concepts: [], cpc: false, terms: [] }; h.score += w; h.concepts.push(gi); h.terms.push(t); sc.set(d, h) })
  })
  const codes = plan.cpc.map(c => c.code).filter(c => cpcOn[c] !== false)
  for (const c of codes) for (const d of cpcHits(c)) { const h = sc.get(d) ?? { i: d, score: 0, concepts: [], cpc: false, terms: [] }; if (!h.cpc) { h.cpc = true; h.score += 1.5 }; sc.set(d, h) }
  const nG = groups.length; let need = nG >= 3 ? 2 : Math.max(1, nG); let relaxed = false
  const rows = IDX!.rows
  const pass = (h: Hit, need: number) => {
    const r = rows[h.i]; if (r[4] < f.y0 || r[4] > f.y1) return false
    if (!f.status.includes(r[6])) return false; if (f.cc && r[7] !== f.cc) return false; if (f.owner >= 0 && r[3] !== f.owner) return false
    return h.concepts.length >= need || (h.cpc && h.concepts.length >= Math.min(1, need))
  }
  let all = [...sc.values()].filter(h => pass(h, need))
  if (!all.length && need > 1) { need = 1; relaxed = true; all = [...sc.values()].filter(h => pass(h, need)) }
  all.sort((a, b) => b.concepts.length - a.concepts.length || b.score - a.score || rows[b.i][4] - rows[a.i][4])
  return { hits: all, need, relaxed, groups: nG }
}
const absCache: Record<number, Promise<Record<string, string>>> = {}
export async function abstracts(ids: number[]) {
  const bs = [...new Set(ids.map(i => i % 64))]
  const got = await Promise.all(bs.map(b => absCache[b] ??= j<Record<string, string>>('abs/' + String(b).padStart(2, '0') + '.json').catch(() => ({}))))
  const m: Record<number, string> = {}; got.forEach(g => Object.entries(g).forEach(([k, v]) => { m[+k] = v })); return m
}
let PRE: Promise<Record<string, { data: unknown; model: string }>> | null = null
async function preKey(k: string, q: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k + '\n' + q))
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24)
}
// 範例主題先查預先算好的結果（同一份真實模型輸出），沒有才即時呼叫 AI
export async function ai<T>(k: 'plan' | 'brief', q: string): Promise<{ data: T; model: string; cached?: boolean }> {
  try {
    PRE ??= j<{ items: Record<string, { data: unknown; model: string }> }>('ai_cache.json').then(o => o.items).catch(() => ({}))
    const hit = (await PRE)[await preKey(k, q)]
    if (hit) return { data: JSON.parse(JSON.stringify(hit.data)) as T, model: hit.model, cached: true }
  } catch { /* 查不到就即時算 */ }
  const r = await fetch(AI_URL, { method: 'POST', body: JSON.stringify({ a: 'ss', k, q }) })
  const o = await r.json(); if (!o.ok) throw new Error(o.err || 'AI 失敗'); return o
}
export const gp = (no: string) => `https://patents.google.com/patent/US${no}`
