// 件數的 95% 範圍。只用在「抽樣」或「事件次數」的數字；全量計數（例如專利件數）不套用。
const Z = 1.96
/** 比例（k 件中 n 件）的 Wilson 95% 範圍 */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 1]
  const p = k / n, z2 = Z * Z, c = p + z2 / (2 * n), h = Z * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)), dn = 1 + z2 / n
  return [Math.max(0, (c - h) / dn), Math.min(1, (c + h) / dn)]
}
/** 事件次數（每月發布幾件）的 95% 範圍，Byar 近似的 Poisson 區間 */
export function poisson(k: number): [number, number] {
  const lo = k === 0 ? 0 : k * (1 - 1 / (9 * k) - Z / (3 * Math.sqrt(k))) ** 3
  const m = k + 1
  return [Math.max(0, lo), m * (1 - 1 / (9 * m) + Z / (3 * Math.sqrt(m))) ** 3]
}
