// 概念圖用的插畫（純 SVG，不用外部圖片）
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5BE3FF" /><stop offset="1" stopColor="#1E7BE0" /></linearGradient></defs>
      <path d="M24 3 42 13.5v21L24 45 6 34.5v-21Z" fill="none" stroke="url(#lg)" strokeWidth="3" />
      <path d="M32 16H20a4 4 0 0 0 0 8h8a4 4 0 0 1 0 8H16" fill="none" stroke="url(#lg)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}
export function Globe({ className = '' }: { className?: string }) {
  const lat = [-60, -40, -20, 0, 20, 40, 60], lon = [-75, -50, -25, 0, 25, 50, 75]
  return (
    <svg viewBox="0 0 600 600" className={className} aria-hidden>
      <defs>
        <radialGradient id="gg" cx=".45" cy=".35" r=".7"><stop offset="0" stopColor="#1B4F8C" stopOpacity=".9" /><stop offset=".7" stopColor="#0B2240" stopOpacity=".85" /><stop offset="1" stopColor="#07111F" stopOpacity="0" /></radialGradient>
        <radialGradient id="gl" cx=".5" cy=".5" r=".5"><stop offset=".86" stopColor="#20C7F7" stopOpacity="0" /><stop offset=".97" stopColor="#20C7F7" stopOpacity=".55" /><stop offset="1" stopColor="#20C7F7" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="300" cy="300" r="290" fill="url(#gl)" />
      <circle cx="300" cy="300" r="260" fill="url(#gg)" />
      <g fill="none" stroke="#3FA9F5" strokeOpacity=".22" strokeWidth="1">
        {lat.map(a => { const y = 300 - 260 * Math.sin(a * Math.PI / 180), rx = 260 * Math.cos(a * Math.PI / 180); return <ellipse key={a} cx="300" cy={y} rx={rx} ry={rx * .18} /> })}
        {lon.map(a => <ellipse key={a} cx="300" cy="300" rx={Math.abs(260 * Math.sin(a * Math.PI / 180)) || 1} ry="260" />)}
      </g>
      <g fill="#FFD27A">{[[250, 210], [270, 230], [330, 200], [360, 250], [215, 280], [390, 215], [300, 260], [420, 290], [240, 330], [345, 310]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.6 : 2.6} opacity=".85" />)}</g>
      <g fill="none" stroke="#5BE3FF" strokeWidth="1.4" strokeOpacity=".7">
        <path d="M250 210 Q300 120 390 215" /><path d="M215 280 Q290 200 360 250" /><path d="M240 330 Q330 260 420 290" />
      </g>
    </svg>
  )
}
export function Wafer() {
  const cells = []
  for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) if (x * x + y * y <= 36) cells.push([x, y])
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden>
      <defs><radialGradient id="wf" cx=".35" cy=".3"><stop offset="0" stopColor="#C9D6E8" /><stop offset=".5" stopColor="#6C7F9C" /><stop offset="1" stopColor="#2A3A55" /></radialGradient></defs>
      <circle cx="100" cy="100" r="92" fill="url(#wf)" />
      <g>{cells.map(([x, y], i) => <rect key={i} x={100 + x * 13 - 5.5} y={100 + y * 13 - 5.5} width="11" height="11" rx="1" fill={(x * 7 + y * 3) % 11 === 0 ? '#F4B740' : '#1E2F48'} opacity=".75" />)}</g>
    </svg>
  )
}
export function Docs() {
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      {[0, 1, 2].map(i => (
        <g key={i} transform={`translate(${30 + i * 28} ${18 + i * 14}) skewY(-6)`}>
          <rect width="110" height="120" rx="6" fill="#16365C" stroke="#4F8BD6" strokeOpacity=".7" />
          {[0, 1, 2, 3, 4, 5].map(j => <rect key={j} x="12" y={16 + j * 14} width={j === 0 ? 60 : 86 - (j % 3) * 14} height="5" rx="2" fill={j === 0 ? '#20C7F7' : '#4F8BD6'} opacity={j === 0 ? .9 : .45} />)}
        </g>))}
    </svg>
  )
}
export function Network() {
  const n = [[30, 40], [70, 20], [110, 55], [150, 30], [180, 70], [60, 90], [120, 110], [165, 125], [90, 140], [30, 125]]
  const e = [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [5, 6], [6, 7], [6, 8], [8, 9], [5, 9], [2, 6], [4, 7], [0, 5]]
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <g stroke="#9A7BD1" strokeOpacity=".55">{e.map(([a, b], i) => <line key={i} x1={n[a][0]} y1={n[a][1]} x2={n[b][0]} y2={n[b][1]} />)}</g>
      {n.map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r={i % 3 ? 6 : 9} fill="#9B8AFB" opacity=".18" /><circle cx={x} cy={y} r={i % 3 ? 2.5 : 4} fill={i % 4 ? '#B9A8FF' : '#20C7F7'} /></g>)}
    </svg>
  )
}
export function Scales() {
  return (
    <svg viewBox="0 0 200 160" className="h-full w-full" aria-hidden>
      <g stroke="#E8B26A" strokeWidth="3" fill="none" strokeLinecap="round">
        <path d="M100 20v118M60 140h80M40 40h120" /><path d="M40 40 22 90M40 40l18 50M160 40l-18 50M160 40l18 50" strokeWidth="1.5" />
      </g>
      <path d="M16 90a24 9 0 0 0 48 0Z" fill="#E18A52" opacity=".85" /><path d="M136 90a24 9 0 0 0 48 0Z" fill="#E18A52" opacity=".85" />
      <circle cx="100" cy="18" r="6" fill="#F4B740" />
    </svg>
  )
}
export function Chip() {
  return (
    <svg viewBox="0 0 220 140" className="h-full w-full" aria-hidden>
      <defs><linearGradient id="cp" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#2C5DA8" /><stop offset="1" stopColor="#0E1F3A" /></linearGradient></defs>
      <g transform="translate(110 70) scale(1 .55) rotate(45)">
        <rect x="-52" y="-52" width="104" height="104" rx="8" fill="#0A1A30" stroke="#20C7F7" strokeOpacity=".6" />
        <rect x="-36" y="-36" width="72" height="72" rx="4" fill="url(#cp)" stroke="#5BE3FF" />
        {Array.from({ length: 9 }, (_, i) => -40 + i * 10).map(v => <g key={v} stroke="#5BE3FF" strokeOpacity=".7"><line x1={v} y1="-52" x2={v} y2="-62" /><line x1={v} y1="52" x2={v} y2="62" /><line x1="-52" y1={v} x2="-62" y2={v} /><line x1="52" y1={v} x2="62" y2={v} /></g>)}
      </g>
      <ellipse cx="110" cy="112" rx="90" ry="12" fill="#20C7F7" opacity=".12" />
    </svg>
  )
}
export function Spark({ data, color = '#20C7F7', w = 120, h = 36 }: { data: number[]; color?: string; w?: number; h?: number }) {
  if (data.length < 2) return null
  const mx = Math.max(...data, 1), mn = Math.min(...data, 0)
  const pts = data.map((v, i) => [i * (w / (data.length - 1)), h - 3 - ((v - mn) / (mx - mn || 1)) * (h - 6)])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  const id = 'sp' + color.slice(1)
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".35" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={`url(#${id})`} /><path d={d} fill="none" stroke={color} strokeWidth="1.6" />
    </svg>
  )
}
