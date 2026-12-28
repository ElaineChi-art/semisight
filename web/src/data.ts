import { useEffect, useState } from 'react'
import type { Finding } from './ui/kit'
import { useStore } from './store'

export type P1 = {
  provenance: import('./ui/prov').Prov
  generated: string; git: string; data_hash: string
  manifest: Record<string, string>
  quality: {
    n_samples: number; n_features: number; n_fail: number; fail_rate: number; time_from: string; time_to: string
    missing_overall: number; features_missing_gt50: number; missing_top: { f: string; rate: number }[]; missing_hist: number[]
    constant_features: string[]; n_constant: number; duplicate_rows: number; outlier_cells_z6: number; outlier_top: { f: string; n: number }[]
  }
  results: {
    split: Record<'train' | 'val' | 'test', { n: number; fail: number; from: string; to: string }>
    models: Record<string, Model>; baseline: { random_pr_auc: number; majority_mcc: number }; best: string
    cost: Record<string, { points: [number, number][]; best_threshold: number; best_cost: number; fp: number; fn: number }>
    shap: { model: string; n_features: number; mean_all: number; top: { f: string; mean_abs: number; ci95: [number, number]; top5_rate: number }[] }
    errors: ErrCase[]
    errors_meta: ErrMeta
    timeline: { ts: string; score: number; y: 0 | 1; split: string }[]
    drift: { f: string; psi: number; ks: number; ks_p: number }[]
    drift_summary: { psi_gt_0_25: number; psi_0_1_to_0_25: number }
    drift_null: { n_perm: number; mean: number; max: number }
    seconds: number
  }
  ledger: { findings: Finding[] }
  report: string
}
export type ErrCat = 'quality' | 'drift' | 'boundary' | 'other'
export type ErrCase = { sample_id: string; row: number; ts: string; type: 'FP' | 'FN'; score: number; missing_rate: number; category: ErrCat; flags: ErrCat[]; top: { f: string; shap: number; value: number | null; psi: number }[] }
export type CostK = { points: [number, number][]; best_threshold: number; best_cost: number; fp: number; fn: number }
export type ErrMeta = {
  model: string; threshold: number; n_test: number; positives: number; flagged: number; fp: number; fn: number; tp: number; fp_ci95: [number, number]; fn_ci95: [number, number]
  baselines: Record<'all_normal' | 'random_same_rate', { label: string; fp: number; fn: number }>; missing_cut: number
  rules: Record<ErrCat, string>; order: ErrCat[]; by_category: Record<ErrCat, { FP: number; FN: number }>; label_noise: string; cost: Record<string, CostK>
  seed_range: { n: number; cost_wins: Record<string, number>; fp: [number, number]; fn: [number, number]; pr_auc: [number, number] }
}
export type Model = {
  kind: 'classifier' | 'anomaly'; pr_auc: number; pr_auc_ci: [number, number]; roc_auc: number; recall_at_p20: number; recall_at_p10: number
  mcc: number; f1: number; threshold: number; tp: number; fp: number; fn: number; tn: number; val_pr_auc: number; brier?: number
  calibration?: [number, number][]; pr_curve: [number, number][]
}

let cache: P1 | null = null
export function useP1() {
  const [d, setD] = useState<P1 | null>(cache)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (cache) return
    fetch(import.meta.env.BASE_URL + 'data/p1.json').then(r => { if (!r.ok) throw new Error(r.status + ''); return r.json() })
      .then(j => { cache = j; setD(j) }).catch(e => setErr('資料載入失敗：' + e.message))
  }, [])
  return { d, err }
}

// 帳本結論 + 本機審查決定 合併成目前狀態
export function useFindings(): Finding[] {
  const { d } = useP1()
  const { d: p3 } = useJSON<{ ledger: { findings: Finding[] } }>('p3.json')
  const dec = useStore(s => s.decisions)
  if (!d) return []
  return [...d.ledger.findings, ...(p3?.ledger.findings ?? [])].map(f => {
    const ds = dec[f.finding_id] ?? []
    if (!ds.length) return f
    const last = ds[ds.length - 1]
    let prev = f.review_status
    const log = [...f.review_log, ...ds.map(x => { const r = { at: x.at, old_status: prev, new_status: x.status, reviewer: `${x.who}（本機）`, note: x.note }; prev = x.status; return r })]
    return { ...f, review_status: last.status, reviewer: last.who, review_log: log }
  })
}
export const pct = (x: number, d = 1) => (x * 100).toFixed(d) + '%'
export const f3 = (x: number) => x.toFixed(3)

export type FRDoc = { title: string; publication_date: string; type: string; html_url: string; document_number: string; effective_on: string | null; abstract: string; action: string | null; semiconductor: boolean }
export type FR = { provenance: import('./ui/prov').Prov; generated: string; source: string; agency: string; since: string; months: string[]; monthly_all: number[]; monthly_rule: number[]; monthly_semi: number[]; by_type: Record<string, number>; n: number; n_semi: number; docs: FRDoc[] }
const jcache: Record<string, unknown> = {}
export function useJSON<T>(name: string) {
  const [d, setD] = useState<T | null>((jcache[name] as T) ?? null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (jcache[name]) return
    fetch(import.meta.env.BASE_URL + 'data/' + name).then(r => { if (!r.ok) throw new Error(r.status + ''); return r.json() })
      .then(j => { jcache[name] = j; setD(j) }).catch(e => setErr('資料載入失敗：' + e.message))
  }, [name])
  return { d, err }
}
export const useFR = () => useJSON<FR>('p4_fr.json')
export function ago(iso: string) {
  if (iso.length <= 10) { const n = Math.round((new Date(new Date().toDateString()).getTime() - new Date(iso + 'T00:00:00').getTime()) / 864e5); return n <= 0 ? '今天' : n === 1 ? '昨天' : `${n} 天前` }
  const s = (Date.now() - new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso).getTime()) / 1000
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} 分鐘前`
  if (s < 86400) return `${Math.round(s / 3600)} 小時前`
  return `${Math.round(s / 86400)} 天前`
}

export type Owner = { name: string; role: string; cc: string | null; n_all: number; n_adv: number; by_year: number[]; by_node: Record<string, number>; granted: number; abandoned: number; pending: number; early: number; late: number }
export type PRow = { app: string; no: string | null; title: string; owner: string; cc: string | null; filed: string; granted: string | null; status: string; cpc: string[]; pub: string | null }
export type P3 = {
  provenance: import('./ui/prov').Prov
  generated: string; source: { name: string; mirror: string; license: string; rows: number; extracted_at: string; sources: { year: number; declared_count: number }[]; cpc_regex: string }
  summary: { n: number; n_adv: number; granted: number; pending: number; abandoned: number; years: number[]; full_years: number[]; by_year: number[]; adv_by_year: number[] }
  nodes: { k: string; label: string; cpc: string[]; n: number; by_year: number[]; granted: number }[]; adv_nodes: string[]
  owners: Owner[]; countries: { cc: string; zh: string; map: string | null; n: number }[]; roles: Record<string, number[]>
  shifts: { owner: string; node: string; early: number; late: number; chg: number }[]; examples: Record<string, PRow[]>
  ledger: { findings: import('./ui/kit').Finding[] }; report: string
}
export type P3Index = { owners: string[]; nodes: string[]; rows: [string, string, string, number, number, number, number, string][] }
export const useP3 = () => useJSON<P3>('p3.json')
export const patentUrl = (app: string) => `https://patentcenter.uspto.gov/applications/${app}`
export const pubUrl = (pub: string) => `https://patents.google.com/patent/${pub}`

export type P3Verify = { provenance: import('./ui/prov').Prov; checked_at: string; ok: boolean; report: string[]; sample: [string, string][] }
export const useP3Verify = () => useJSON<P3Verify>('p3_verify.json')

export type DDPeer = { name: string; role: string; sim: number; n_adv: number; comp_nodes: string[] }
export type DDCard = {
  name: string; role: string; cc: string | null; n_all: number; n_adv: number; n_hbm: number; n_bond: number; n_tsv: number; n_chiplet: number
  granted: number; pending: number; abandoned: number; decided: number
  grant_rate: number | null; abandon_rate: number; pending_rate: number
  diamond_adv: number; diamond_rate_adv: number; diamond_all: number; diamond_rate_all: number
  lowq_hiv: number; nov_median: number | null; abs_n: number
  early: number; late: number; growth: number | null; hhi: number
  top_nodes: { k: string; label: string; n: number }[]
  substitutes: DDPeer[]; complements: DDPeer[]
  star_patents: { app: string; no: string; title: string; year: number; q: string; v: string }[]
}
export type P3Ops = {
  provenance: import('./ui/prov').Prov
  generated: string
  book: { title: string; authors: string; methods_covered: string[] }
  market_benchmark: { full_years: number[]; years: number[]; adv_early: number; adv_late: number; adv_growth: number; n_all: number; n_adv: number; n_abstracts: number }
  qv: {
    grades: string[]; matrix_all: number[][]; matrix_adv: number[][]
    diamond_all: number; diamond_adv: number; diamond_adv_rate: number; lowq_hiv_adv: number; low_both_adv: number
    validation: { abandoned_total: number; abandoned_in_q_cd: number; abandoned_in_q_cd_rate: number; granted_total: number; granted_in_q_a_plus: number; granted_in_q_a_plus_rate: number }
    methodology_note: string
  }
  dd_cards: DDCard[]
  lifecycle: { k: string; label: string; is_adv: boolean; n: number; granted: number; granted_ratio: number; by_year: number[]; cum_pct: number[] }[]
  joint_ownership: { source_ref: string; countries: string[]; laws: string[]; rows: { action: string; vals: string[] }[] }
  ma_dd_checklist: { stage: string; item: string; status: string; source: string }[]
  litigation_checklist: string[]
}
export const useP3Ops = () => useJSON<P3Ops>('p3_ops.json')

export type P3ML = {
  provenance: import('./ui/prov').Prov
  generated: string
  book: { title: string; author: string; chapters_applied: string[] }
  supervised: {
    n_decided: number; n_granted: number; n_abandoned: number; n_pending_scored: number; cv_folds: number
    models: { key: string; name: string; roc_auc: number; pr_auc_grant: number; pr_auc_abandon: number; brier: number }[]
    logreg_coefs: { feature: string; coef: number; odds_ratio: number; direction: string }[]
    pipeline_valuation: { name: string; role: string; granted: number; pending: number; abandoned: number; avg_pending_grant_prob: number | null; expected_pending_grants: number; risk_adjusted_total: number }[]
    cart_rules: { conditions: string[]; n: number; grant_rate: number; abandon_rate: number; risk_tag: string }[]
  }
  clustering: {
    n_companies: number; n_features: number; pca_variance_ratio: number[]; silhouette_score: number
    pc1_loadings: { feature: string; loading: number }[]; pc2_loadings: { feature: string; loading: number }[]
    clusters: { id: number; name: string; count: number; avg_adv: number; avg_hbm_share: number; avg_diamond_rate: number; members: string[] }[]
    points: { name: string; role: string; cluster: number; cluster_name: string; x: number; y: number; n_adv: number; n_hbm: number; diamond_rate: number }[]
  }
  nmf_topics: {
    n_abstracts: number; n_vocab: number; n_topics: number; reconstruction_err: number
    topics: { id: number; label: string; top_words: string[]; n_docs: number; share: number }[]
    company_topics: { name: string; n_abs: number; shares: number[] }[]
  }
  pagerank: {
    damping: number
    nodes: { k: string; label: string; pagerank: number; n_patents: number; co_edges: number; top_partners: { label: string; n: number }[] }[]
  }
}
export const useP3ML = () => useJSON<P3ML>('p3_ml.json')
