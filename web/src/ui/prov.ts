// Artifact 契約的前端檢查（與 schemas/artifact.schema.json 的必填欄位一致）。
// 缺任何一項，來源徽章與 <Sourced> 就拒絕顯示內容，改顯示「來源不完整」。
export type ProvInput = { name: string; sha256?: string; source_url: string; retrieved: string; license: string; version?: string; note?: string }
export type Prov = {
  artifact_id: string; title: string; generated_at: string; code_version: string; producer: string; runner?: string
  inputs: ProvInput[]; method: string; limitations: string[]; params?: Record<string, unknown>; realtime?: false
}

export function provProblems(p: unknown): string[] {
  if (!p || typeof p !== 'object') return ['沒有 provenance']
  const x = p as Partial<Prov>, out: string[] = []
  if (!x.artifact_id || !/^[a-z0-9_]+(\.[a-z0-9_]+)+\.v\d+$/.test(x.artifact_id)) out.push('artifact_id')
  if (!x.title) out.push('title')
  if (!x.generated_at || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x.generated_at)) out.push('generated_at')
  if (!x.code_version || !/^git:[0-9a-f]{7,40}$/.test(x.code_version)) out.push('code_version')
  if (!x.producer) out.push('producer')
  if (!x.method || x.method.length < 10) out.push('method')
  if (!Array.isArray(x.limitations) || !x.limitations.length) out.push('limitations')
  if (!Array.isArray(x.inputs) || !x.inputs.length) out.push('inputs')
  else x.inputs.forEach((i, k) => {
    if (!i || !i.name || !/^https?:\/\//.test(i.source_url || '') || !/^\d{4}-\d{2}-\d{2}/.test(i.retrieved || '') || !i.license) out.push(`inputs[${k}]`)
  })
  if (x.realtime === (true as unknown)) out.push('realtime（本站不可標成即時）')
  return out
}

/** 徽章上的一行字：來源 · 取得日 · 版本 */
export function provLine(p: Prov): string {
  const src = [...new Set(p.inputs.map(i => i.name.split(/[（(：:]/)[0].trim()))].slice(0, 2).join('、')
  const got = p.inputs.map(i => i.retrieved).sort().slice(-1)[0]
  return `${src} · 取得 ${got} · ${p.artifact_id} · ${p.code_version}`
}
