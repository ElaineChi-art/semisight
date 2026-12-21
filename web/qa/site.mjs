// 全站驗收：每一頁在電腦與手機寬度各開一次。任何一項不合格就 exit 1。
// 檢查：程式錯誤、無障礙（axe 嚴重問題）、左右溢出、圖表都有出處、畫面數字＝資料檔數字、讀取失敗時有說明、互動真的會改變答案。
// 用法：npm run build && npm run qa   （--shots 目錄 可另存截圖；QA_URL 可指定線上網址）
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const here = new URL('.', import.meta.url).pathname, DIST = join(here, '../dist')
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }
const srv = createServer(async (q, r) => {
  try { const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); const f = join(DIST, p === '/' ? 'index.html' : p); if (!f.startsWith(DIST)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': T[extname(f)] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(404); r.end() }
})
await new Promise(k => srv.listen(0, '127.0.0.1', k))
const URL0 = process.env.QA_URL ?? `http://127.0.0.1:${srv.address().port}/`
const si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : null
if (SHOTS) await mkdir(SHOTS, { recursive: true })
const ROUTES = ['/', '/feed', '/search?q=漂移', '/research', '/p1', '/p1/quality', '/p1/models', '/p1/anomaly', '/p1/errors', '/p1/drift', '/p1/explain', '/p1/run', '/p2',
  '/p3', '/p3/landscape', '/p3/assignees', '/p3/regions', '/p3/evolution', '/p3/search', '/p3/claims', '/p3/evidence', '/p4', '/evidence', '/review', '/history', '/reports', '/exports',
  '/admin/sources', '/admin/models', '/admin/roles', '/admin/audit', '/admin/health', '/methods', '/data', '/limits']
const FRAME = /^\/(p1|p3|p4)/
const axe = await readFile(join(here, '../node_modules/axe-core/axe.min.js'), 'utf8')
const bad = [], arts = {}
const art = async id => arts[id] ??= await (async () => { const m = JSON.parse(await readFile(join(DIST, 'data/manifest.json'), 'utf8')); const f = m.artifacts.find(a => a.provenance.artifact_id === id)?.file; return f && JSON.parse(await readFile(join(DIST, 'data', f), 'utf8')) })()
const b = await chromium.launch()
const settle = async pg => { await pg.waitForFunction(() => document.querySelector('main') && !document.querySelector('main [role=status]') && !/^載入中/.test(document.querySelector('main').innerText), null, { timeout: 25000 }); await pg.waitForTimeout(700) }
async function check(route, name, viewport, again = true) {
  const cx = await b.newContext({ viewport, reducedMotion: 'reduce' }), pg = await cx.newPage(), at = `${name} ${route}`
  pg.on('pageerror', e => bad.push(`${at}｜程式錯誤：${e.message}`))
  try {
    await pg.goto(URL0 + '#' + route); await settle(pg)
    const r = await pg.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, frame: !!document.querySelector('[data-frame]'), head: document.querySelector('[data-frame] h2')?.textContent ?? '',
      charts: [...document.querySelectorAll('main canvas')].filter(c => { let e = c; for (let i = 0; i < 9 && e; i++, e = e.parentElement) if (e.querySelector('[data-chart-source]')) return false; return true }).length,
      nums: [...document.querySelectorAll('[data-art]')].map(e => [e.dataset.art, e.dataset.path, e.dataset.v]) }))
    if (r.over > 1) bad.push(`${at}｜左右溢出 ${r.over}px`)
    if (FRAME.test(route) && (!r.frame || !r.head.endsWith('？'))) bad.push(`${at}｜沒有「問句—答案—決策」版型`)
    if (r.charts) bad.push(`${at}｜${r.charts} 張圖沒有出處`)
    for (const [id, path, v] of r.nums) { const a = await art(id), x = path.split('.').reduce((o, k) => o?.[k], a); if (Number(x) !== Number(v)) bad.push(`${at}｜數字不符 ${id}:${path} 畫面 ${v}／資料 ${x}`) }
    await pg.evaluate(axe)
    const v = await pg.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] }).then(x => x.violations.filter(y => ['serious', 'critical'].includes(y.impact)).map(y => `${y.id}（${y.nodes.length}）${y.nodes.slice(0, 2).map(n => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '').slice(0, 130)).join(' ‖ ')}`)))
    v.forEach(x => bad.push(`${at}｜無障礙 ${x}`))
    if (SHOTS) await pg.screenshot({ path: join(SHOTS, `${name}${route.replace(/[^\w]/g, '_')}.png`), fullPage: true })
  } catch (e) {
    await cx.close()
    // 只有「逾時沒跑完」才重試一次（雲端機器偶爾太忙）；檢查不合格不重試
    if (again && /Timeout/.test(e.message)) { console.log(`… ${at} 逾時，重試一次`); return check(route, name, viewport, false) }
    bad.push(`${at}｜無法完成：${e.message.split('\n')[0]}`); return
  }
  await cx.close()
}
/** 互動：操作後答案文字必須改變 */
async function acts(route, fn, sel = '[aria-label="答案"]') {
  const cx = await b.newContext({ viewport: { width: 1440, height: 1000 } }), pg = await cx.newPage()
  try { await pg.goto(URL0 + '#' + route); await settle(pg); const a = await pg.locator(sel).first().innerText(); await fn(pg); await pg.waitForTimeout(400); if (a === await pg.locator(sel).first().innerText()) bad.push(`互動 ${route}｜操作後內容沒有改變`) } catch (e) { bad.push(`互動 ${route}｜${e.message.split('\n')[0]}`) }
  await cx.close()
}
/** 資料檔讀不到時必須說明，不能空白或一直轉 */
async function broken(route) {
  const cx = await b.newContext(), pg = await cx.newPage()
  await pg.route('**/data/*.json', r => r.fulfill({ status: 500, body: '' })); await pg.goto(URL0 + '#' + route); await pg.waitForTimeout(2500)
  if (!/失敗/.test(await pg.locator('main').innerText())) bad.push(`資料讀取失敗 ${route}｜畫面沒有說明`)
  await cx.close()
}
const jobs = [...ROUTES.flatMap(r => [() => check(r, 'desktop', { width: 1440, height: 1000 }), () => check(r, 'mobile', { width: 390, height: 844 })]),
  () => acts('/p1/anomaly', p => p.getByLabel('期間').selectOption('train')), () => acts('/p1/anomaly', p => p.getByLabel('筆數').selectOption('100')),
  () => acts('/p1/models', p => p.getByRole('button', { name: '1', exact: true }).click(), '[aria-label="決策"]'), () => acts('/p1/errors', p => p.getByRole('button', { name: '資料品質', exact: true }).click(), 'table'),
  () => acts('/p3/assignees', p => p.locator('tbody tr').nth(2).click()), () => acts('/p3/search', p => p.getByLabel('搜尋專利').fill('hybrid bonding')), () => acts('/p3/search', p => p.getByLabel('技術').selectOption('1')), () => acts('/p3/search', p => p.getByLabel('狀態').selectOption('2')),
  () => acts('/p4', p => p.getByRole('checkbox').check(), 'ol'), () => acts('/p4', p => p.getByLabel('文件類型').selectOption('Rule'), 'ol'), () => acts('/p4', p => p.getByLabel('搜尋法規').fill('semiconductor'), 'ol'),
  () => acts('/evidence', p => p.locator('tbody tr').first().click(), 'body'),
  ...['/', '/feed', '/p1', '/p3', '/p4', '/evidence', '/research', '/reports', '/methods'].map(r => () => broken(r))]
const total = jobs.length
await Promise.all(Array.from({ length: process.env.CI ? 4 : 8 }, async () => { while (jobs.length) await jobs.shift()() }))
await b.close(); srv.close()
bad.sort().forEach(x => console.log('✗ ' + x)); console.log(bad.length ? `全站驗收：失敗 ${bad.length} 項` : `全站驗收：通過（${ROUTES.length} 頁 × 電腦與手機，共 ${total} 項工作）`)
process.exit(bad.length ? 1 : 0)
