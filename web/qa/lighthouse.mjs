// 速度與無障礙評分（Google Lighthouse，手機模擬）。用法：node qa/lighthouse.mjs 網址 [路徑…]
import lighthouse from 'lighthouse'
import { chromium } from 'playwright'
const [base, ...routes] = process.argv.slice(2), port = 9333
const b = await chromium.launch({ args: [`--remote-debugging-port=${port}`] })
for (const r of routes.length ? routes : ['/']) {
  const { lhr } = await lighthouse(base + '#' + r, { port, onlyCategories: ['performance', 'accessibility', 'best-practices'], logLevel: 'error' })
  console.log(r, Object.values(lhr.categories).map(c => `${c.id} ${Math.round(c.score * 100)}`).join('｜'), ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift'].map(k => `${k} ${lhr.audits[k].displayValue}`).join('｜'))
  Object.values(lhr.audits).filter(a => a.score !== null && a.score < 0.9 && a.scoreDisplayMode === 'binary').forEach(a => console.log('   ✗', a.id, a.title))
}
await b.close()
