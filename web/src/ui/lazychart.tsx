// 圖表引擎較大，等畫面文字先出來再載入
import { lazy, Suspense, type ComponentProps } from 'react'
const E = lazy(() => import('./echart')), W = lazy(() => import('./worldmap'))
const Wait = ({ h }: { h?: number | string }) => <div role="status" className="grid place-items-center text-[12px] text-t2" style={{ height: h ?? 300 }}>圖表載入中…</div>
export default function EChart(p: ComponentProps<typeof E>) { return <Suspense fallback={<Wait h={p.style?.height as number} />}><E {...p} /></Suspense> }
export function WorldMap(p: ComponentProps<typeof W>) { return <Suspense fallback={<Wait h={p.height} />}><W {...p} /></Suspense> }
