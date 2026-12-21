// 只打包用得到的圖表種類（整包 echarts 太大，會拖慢第一次開啟）
import Core from 'echarts-for-react/lib/core'
import * as echarts from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, MapChart, RadarChart, ScatterChart } from 'echarts/charts'
import { GeoComponent, GridComponent, LegendComponent, LegendScrollComponent, MarkAreaComponent, MarkLineComponent, MarkPointComponent, RadarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { CSSProperties } from 'react'
echarts.use([BarChart, HeatmapChart, LineChart, MapChart, RadarChart, ScatterChart, GeoComponent, GridComponent, LegendComponent, LegendScrollComponent, MarkAreaComponent, MarkLineComponent, MarkPointComponent, RadarComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])
export { echarts }
export default function EChart(p: { option: object; style?: CSSProperties; notMerge?: boolean; onEvents?: Record<string, (e: never) => void> }) {
  return <Core echarts={echarts} {...p} />
}
