// Run against a local build using the QA07 public dataset. Only GET on loopback.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { once } from 'node:events'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'

const root = resolve(process.argv[2] || '.')
const require = createRequire(join(root, 'backend/package.json'))
const express = require('express')
const engines = require(process.env.QA_PLAYWRIGHT || 'playwright-core')
const dir = join(root, 'frontend/dist')
const index = readFileSync(join(dir, 'index.html'))
const target = new URL(process.env.SUPABASE_URL)
const oracle = JSON.parse(
  readFileSync(join(root, 'backend/tests/fixtures/sprint3-qa07-minimal.json'), 'utf8'),
)
if (target.origin !== 'https://' + oracle.project_ref + '.supabase.co')
  throw Error('Unexpected Supabase project')

async function run(p, origin, checks) {
  p.setDefaultTimeout(25000)
  await p.route('**/*', (route) => {
    const req = route.request()
    return req.method() === 'GET' && req.url().startsWith(origin + '/') ? route.continue() : route.abort()
  })
  await p.goto(origin + '/search')
  await p.locator('option[value="MON_NUOC"]').waitFor({ state: 'attached' })
  const box = p.getByRole('searchbox'),
    go = p.locator('form[role=search] button[type=submit]')
  const select = (key, value) => p.locator('select[name=' + key + ']').selectOption(value)
  await box.fill('pho')
  await select('category', 'MON_NUOC')
  await go.click()
  await p.getByText('Tìm thấy 4 món ăn').waitFor()
  checks.push('pho+MON_NUOC=4')
  await select('flavor', 'THANH')
  await select('max_cook_time', '120')
  const response = p.waitForResponse(
    (r) =>
      r.url().includes('/api/dishes?') &&
      r.url().includes('flavor=THANH') &&
      r.url().includes('max_cook_time=120'),
  )
  await go.click()
  const positive = await (await response).json()
  assert.deepEqual(positive.data.map((x) => x.id).sort(), [39, 40, 41, 42])
  await p.locator('a[href="/dishes/42"]').waitFor()
  checks.push('pho+MON_NUOC+THANH+120')

  await p.locator('a[href^="/dishes/"]').first().click()
  await p.waitForURL('**/dishes/*')
  await p.goBack()
  await p.getByText('Tìm thấy 4 món ăn').waitFor()
  assert.equal(await box.inputValue(), 'pho')
  assert.equal(await p.locator('select[name=category]').inputValue(), 'MON_NUOC')
  checks.push('back')
  assert.equal(await p.locator('select[name=flavor]').inputValue(), 'THANH')
  assert.equal(await p.locator('select[name=max_cook_time]').inputValue(), '120')
  await select('flavor', 'CAY')
  await select('max_cook_time', '60')
  await go.click()
  await p.getByText('Không tìm thấy món phù hợp').waitFor()
  for (const [k, v] of Object.entries({
    category: 'MON_NUOC',
    flavor: 'CAY',
    max_cook_time: '60',
    search: 'pho',
  }))
    assert.equal(new URL(p.url()).searchParams.get(k), v)
  checks.push('empty 4 filters')
  await p.reload()
  await p.getByText('Không tìm thấy món phù hợp').waitFor()
  await box.fill('')
  await p.getByRole('button', { name: 'pho', exact: true }).click()
  assert.equal(await box.inputValue(), 'pho')
  await p.getByText('Xóa lịch sử').click()
  await p.reload()
  await p.getByText('Không tìm thấy món phù hợp').waitFor()
  assert.equal(await p.getByText('Xóa lịch sử').count(), 0)
  checks.push('restore and clear')
  await p.goto(origin + '/goi-y')
  const suggested = p.getByRole('link', { name: 'Nấu món này' })
  await suggested.waitFor()
  const original = await suggested.getAttribute('href')
  await p.getByRole('button', { name: 'Xem gợi ý khác' }).click()
  await p
    .locator('a[href^="/dishes/"]:not([href="' + original + '"])')
    .first()
    .waitFor()
  assert.notEqual(await suggested.getAttribute('href'), original)
  await p.getByRole('button', { name: 'Xem lại món trước đó' }).click()
  await p.locator('a[href="' + original + '"]').waitFor()
  assert.equal(await suggested.getAttribute('href'), original)
  checks.push('R02')
  await suggested.click()
  await p.getByRole('heading', { level: 1 }).waitFor()
  assert.equal(new URL(p.url()).pathname, original)
  checks.push('R01')
  await p.goto(origin + '/dishes/42')
  await p.getByRole('link', { name: 'Tự nấu' }).click()
  const recipeLink = p.getByRole('link', { name: 'Xem công thức' }).first()
  await recipeLink.waitFor()
  const recipeHref = await recipeLink.getAttribute('href')
  checks.push('R03-list')
  await recipeLink.click()
  await p.locator('article h1').waitFor()
  assert.equal(new URL(p.url()).pathname, recipeHref)
  const raw = await (await p.request.get(origin + '/api' + recipeHref)).json()
  const content = await p.locator('article').innerText()
  assert.ok(raw.data.ingredients.length > 0)
  assert.ok(raw.data.steps.length > 0)
  assert.ok(raw.data.ingredients.every((item) => item.name && content.includes(item.name)))
  assert.ok(raw.data.steps.every((step) => step.content && content.includes(step.content)))
  checks.push('R04-recipe')
}

const app = express()
const server = app.listen(0, '127.0.0.1')
try {
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  process.env.CORS_ORIGINS = origin
  const { createApp } = await import(pathToFileURL(join(root, 'backend/src/app.js')))
  const api = createApp()
  app.use((req, res, next) => {
    if (req.method !== 'GET') return res.sendStatus(405)
    if (req.path.startsWith('/api/')) return api(req, res, next)
    next()
  })
  app.use(express.static(dir))
  app.get(/.*/, (_, res) => res.type('html').send(index))
  for (const engine of ['chromium', 'firefox']) {
    const checks = []
    const errors = []
    let browser
    try {
      browser = await engines[engine].launch({ headless: true })
      const page = await browser.newPage({ viewport: { width: 1180, height: 800 } })
      page.on('pageerror', (e) => errors.push(e.name))
      await run(page, origin, checks)
      assert.deepEqual(errors, [])
    } catch (error) {
      console.error(engine, error.name, 'after', checks.length, 'checks')
      process.exitCode = 1
    } finally {
      console.log(JSON.stringify({ engine, version: browser?.version(), checks, errors }))
      await browser?.close()
    }
  }
} finally {
  server.close()
}
