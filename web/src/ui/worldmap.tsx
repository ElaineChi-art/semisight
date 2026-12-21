// 世界地圖：圖資載入後才註冊；和圖表引擎一起延後載入
import EChart, { echarts } from './echart'
export default function WorldMap({ geo, option, height }: { geo: object; option: object; height: number }) {
  if (!echarts.getMap('world')) echarts.registerMap('world', geo as never)
  return <EChart style={{ height }} notMerge option={option} />
}
