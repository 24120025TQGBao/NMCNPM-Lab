// Actual unchanged production UI + GET-only backend; no API response interception.
const { chromium, firefox } = require(process.env.QA_PLAYWRIGHT)
const { mkdirSync, writeFileSync, rmSync } = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const base = process.env.QA_UI_BASE || 'http://127.0.0.1:5189'
const output = process.env.QA_UI_OUTPUT
if (!output || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw Error('Loopback QA_UI_BASE and QA_UI_OUTPUT required')
mkdirSync(output, { recursive: true })
const results = [], attemptedWrites = [], runtimeErrors = []
;(async () => {
  for (const [engine, type] of [['chromium', chromium], ['firefox', firefox]]) {
    const browser = await type.launch({ headless: true })
    try {
      for (const width of [1440, 390]) {
        const context = await browser.newContext({ viewport: { width, height: 900 } })
        const page = await context.newPage()
        page.setDefaultTimeout(15000)
        page.on('pageerror', e => runtimeErrors.push({ engine, width, message: e.message }))
        await page.route('**/*', async route => {
          if (!['GET', 'HEAD'].includes(route.request().method())) {
            attemptedWrites.push({ engine, width, method: route.request().method(), pathname: new URL(route.request().url()).pathname })
            await route.abort()
          } else await route.continue()
        })
        async function check(id, run) {
          try { await run(); results.push({ id, engine, width, status: 'PASS' }) }
          catch (e) { results.push({ id, engine, width, status: 'FAIL', reason: String(e.message).slice(0, 500) }) }
          writeFileSync(path.join(output, 'progress.json'), JSON.stringify(results, null, 2) + '\n')
        }
        async function screenshot(id) {
          await page.screenshot({ path: path.join(output, `${engine}-${width}-${id}.png`), fullPage: true })
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Horizontal overflow')
        }
        await check('home-public-layout', async () => {
          await page.goto(base, { waitUntil: 'networkidle' })
          assert.ok(await page.locator('main').isVisible())
          await screenshot('home')
        })
        await check('search-public-real-api', async () => {
          await Promise.all([
            page.waitForResponse(r => r.url().includes('/api/dishes?') && r.status() === 200),
            page.goto(base + '/search', { waitUntil: 'domcontentloaded' }),
          ])
          await screenshot('search')
        })
        await check('allergy-real-api-and-session', async () => {
          const groupResponse = await page.request.get(base + '/api/allergy-groups')
          assert.equal(groupResponse.status(), 200)
          const groups = (await groupResponse.json()).data
          assert.ok(groups.length > 0)
          await page.goto(base + '/goi-y', { waitUntil: 'networkidle' })
          const button = page.getByRole('button', { name: groups[0].name, exact: true })
          await Promise.all([
            page.waitForResponse(r => r.url().includes('/api/suggestions?') && r.url().includes('allergy_group_ids') && r.status() === 200),
            button.click(),
          ])
          await button.waitFor({ state: 'visible' })
          assert.equal(await button.getAttribute('aria-pressed'), 'true')
          assert.ok(await page.evaluate(id => JSON.parse(sessionStorage.getItem('hnag.guestAllergyGroups') || '[]').includes(id), groups[0].id))
          await screenshot('allergy-discover')
          await page.getByRole('tab', { name: 'Nguyên liệu', exact: true }).click()
          assert.ok(page.url().includes('tab=nguyen-lieu'))
          await page.reload({ waitUntil: 'networkidle' })
          assert.equal(await page.getByRole('button', { name: groups[0].name, exact: true }).getAttribute('aria-pressed'), 'true')
          await screenshot('ingredient-tab')
        })
        await check('community-public-real-api', async () => {
          await Promise.all([
            page.waitForResponse(r => r.url().includes('/api/posts?') && r.status() === 200),
            page.goto(base + '/community', { waitUntil: 'domcontentloaded' }),
          ])
          await screenshot('community')
        })
        for (const route of ['/posts/new?dish=33', '/me/profile', '/admin/reports']) {
          await check('guest-guard-' + route.split('?')[0], async () => {
            await page.goto(base + route, { waitUntil: 'networkidle' })
            await page.waitForURL('**/login?redirectTo=**')
            const target = new URL(page.url())
            assert.equal(target.pathname, '/login')
            assert.equal(target.searchParams.get('redirectTo'), route)
            await screenshot(route.startsWith('/admin') ? 'admin-guard' : route.startsWith('/me') ? 'profile-guard' : 'create-guard')
          })
        }
        await context.close()
      }
    } finally { await browser.close() }
  }
})().catch(error => results.push({ id: 'browser-harness', status: 'BLOCKED_ENVIRONMENT', reason: String(error.message).slice(0, 500) })).finally(() => {
  const report = { checkedAt: new Date().toISOString(), fixedSource: '09928d5743652f72e5b5cc3cf164ba9e07357d0c', scope: 'Actual production bundle, mock flags false, real public GET Supabase; guest browsers only, not authenticated E2E', results, attemptedWrites, runtimeErrors }
  report.summary = Object.fromEntries([...new Set(results.map(r => r.status))].map(s => [s, results.filter(r => r.status === s).length]))
  writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2) + '\n')
  rmSync(path.join(output, 'progress.json'), { force: true })
  console.log(JSON.stringify({ summary: report.summary, attemptedWrites: attemptedWrites.length, runtimeErrors: runtimeErrors.length }))
  if (results.some(r => r.status !== 'PASS') || attemptedWrites.length || runtimeErrors.length) process.exitCode = 1
})
