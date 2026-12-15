// QA diagnostic only: real product UI and local synthetic Auth/API/PostgreSQL.
// Requires the local runtime started by qa08-comment-postgrest-e2e.mjs.
const { chromium, firefox } = require(process.env.QA_PLAYWRIGHT)
const { readFileSync, writeFileSync, mkdirSync } = require('node:fs')
const { execFileSync } = require('node:child_process')
const { createHmac, randomBytes } = require('node:crypto')
const { createRequire } = require('node:module')
const path = require('node:path')
const assert = require('node:assert/strict')
const source = path.resolve(__dirname, '..'), runtime = path.resolve(source, '../_qa08-b01-runtime')
const owner = JSON.parse(readFileSync(path.join(runtime, 'owner.json'), 'utf8'))
assert.equal(owner.owner, 'QA08-B01'); assert.equal(owner.project, 'nmcnpm-qa08-b01-20261211'); assert.equal(owner.hostedAccess, false)
const fixture = JSON.parse(readFileSync(path.join(runtime, 'browser-fixture.json'), 'utf8'))
const config = Object.fromEntries(readFileSync(path.join(runtime, '.env'), 'utf8').trim().split('\n').map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1)] }))
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const unsigned = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role: 'anon', iss: 'qa08-local', exp: Math.floor(Date.now() / 1000) + 3600 })}`
const anon = unsigned + '.' + createHmac('sha256', config.QA_JWT_SECRET).update(unsigned).digest('base64url')
const compose = ['compose', '--env-file', path.join(runtime, '.env'), '-f', path.join(runtime, 'compose.yaml')]
const output = process.env.QA_UI_OUTPUT
if (!output) throw Error('QA_UI_OUTPUT required')
mkdirSync(output, { recursive: true })
const { createClient } = createRequire(path.join(source, 'backend/package.json'))('@supabase/supabase-js')
const storageKey = createClient('http://127.0.0.1:55991', 'local-test-storage-key', { auth: { persistSession: false } }).auth.storageKey
const apiBase = 'http://127.0.0.1:55994', uiBase = 'http://127.0.0.1:55995'
const results = [], apiResults = [], runtimeErrors = [], networkDiagnostics = []
const quote = value => "'" + String(value).replaceAll("'", "''") + "'"
function sql(text) {
  try { return execFileSync('docker', [...compose, 'exec', '-T', 'db', 'psql', '-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'qa08'], { input: text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim() }
  catch { throw Error('Owned local SQL fixture operation failed') }
}
async function call(route, { session = fixture.session, method = 'GET', body } = {}) {
  const response = await fetch(apiBase + route, { method, headers: { ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) })
  return { status: response.status, body: await response.json() }
}
async function contextFor(browser, width, session) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  if (session) await context.addInitScript(({ key, session }) => { if (location.origin === 'http://127.0.0.1:55995') localStorage.setItem(key, JSON.stringify(session)) }, { key: storageKey, session })
  return context
}

;(async () => {
  const name = 'Tôm QA08 D5'
  const existingIngredient = sql(`SELECT ma_nl FROM public.nguyen_lieu WHERE ten_nl=${quote(name)};`)
  const ingredientId = Number(existingIngredient || sql(`INSERT INTO public.nguyen_lieu(ten_nl) VALUES (${quote(name)}) RETURNING ma_nl;`))
  assert.ok(ingredientId > 0)
  const restrictions = { allergy_group_ids: [], ingredient_restrictions: [{ ingredient_id: ingredientId, type: 'ALLERGY' }] }
  const put = await call('/api/me/allergies', { method: 'PUT', body: restrictions })
  const get = await call('/api/me/allergies')
  assert.equal(put.status, 200); assert.equal(get.status, 200)
  assert.equal(put.body.data.ingredient_restrictions[0].name, name)
  assert.equal(get.body.data.ingredient_restrictions[0].name, name)
  apiResults.push({ id: 'D5-canonical-name-GET-and-PUT', status: 'PASS', getStatus: get.status, putStatus: put.status, canonicalName: name, ingredientId })
  assert.equal((await call('/api/admin/reports', { session: null })).status, 401)
  assert.equal((await call('/api/admin/reports')).status, 403)
  apiResults.push({ id: 'admin-API-guest-401-member-403', status: 'PASS' })

  const registered = await fetch('http://127.0.0.1:55991/auth/v1/signup', { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `qa08-review-admin-${Date.now()}@example.test`, password: randomBytes(20).toString('base64url'), data: { display_name: 'QA08 Review Admin' } }) })
  assert.equal(registered.status, 200)
  const adminSession = await registered.json()
  assert.ok(adminSession.access_token && adminSession.user?.id)
  sql(`INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi,vai_tro,trang_thai) VALUES (${quote(adminSession.user.id)},'QA08 Review Admin','ADMIN','ACTIVE') ON CONFLICT(ma_nd) DO UPDATE SET vai_tro='ADMIN',trang_thai='ACTIVE';`)
  assert.equal((await call('/api/admin/reports', { session: adminSession })).status, 200)
  apiResults.push({ id: 'admin-API-real-admin-200', status: 'PASS' })

  for (const [engine, type] of [['chromium', chromium], ['firefox', firefox]]) {
    const browser = await type.launch({ headless: true })
    try {
      for (const width of [1440, 390]) {
        async function check(id, session, run) {
          if (process.env.QA_ONLY_CASE && process.env.QA_ONLY_CASE !== id) return
          const context = await contextFor(browser, width, session)
          const page = await context.newPage(); page.setDefaultTimeout(15000)
          const observations = {}
          page.on('pageerror', error => runtimeErrors.push({ id, engine, width, message: error.message.slice(0, 300), stack: String(error.stack || '').slice(0, 1000) }))
          page.on('requestfailed', request => networkDiagnostics.push({ id, engine, width, method: request.method(), pathname: new URL(request.url()).pathname, failure: request.failure()?.errorText }))
          page.on('response', response => { if (response.url().includes('/auth/v1/logout')) networkDiagnostics.push({ id, engine, width, method: response.request().method(), pathname: new URL(response.url()).pathname, httpStatus: response.status() }) })
          try {
            await run(page, observations)
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow')
            if (id.startsWith('D5-') || id.startsWith('logout-network-') || id === 'post-signout-clears-reaction-without-reload') await page.screenshot({ path: path.join(output, `${engine}-${width}-${id}.png`), fullPage: true })
            results.push({ id, engine, width, status: 'PASS', observations })
          }
          catch (error) { await page.screenshot({ path: path.join(output, `${engine}-${width}-${id}.png`), fullPage: true }).catch(() => {}); results.push({ id, engine, width, status: 'FAIL', reason: String(error.message).slice(0, 600), observations }) }
          finally { await context.close() }
        }
        await check('guest-protected-route-guards', null, async page => {
          for (const target of ['/me/profile', '/posts/new?dish=33', '/admin/reports']) {
            await page.goto(uiBase + target, { waitUntil: 'networkidle' })
            await page.waitForURL('**/login?redirectTo=**')
            assert.equal(new URL(page.url()).searchParams.get('redirectTo'), target)
          }
        })
        await check('member-admin-route-denied', fixture.session, async page => {
          await page.goto(uiBase + '/admin/reports', { waitUntil: 'networkidle' })
          await page.getByRole('heading', { name: 'Bạn không có quyền truy cập', exact: true }).waitFor()
        })
        await check('admin-route-real-report-API', adminSession, async page => {
          const [response] = await Promise.all([page.waitForResponse(r => r.url().includes('/api/admin/reports') && r.status() === 200), page.goto(uiBase + '/admin/reports', { waitUntil: 'networkidle' })])
          const data = await response.json(); assert.ok(Array.isArray(data.data)); assert.ok(Number.isInteger(data.meta.total))
          await page.getByRole('heading', { name: 'Kiểm duyệt nội dung', exact: true }).waitFor()
        })
        await check('profile-notes-save-reload', fixture.session, async page => {
          await page.goto(uiBase + '/me/profile', { waitUntil: 'networkidle' })
          const notes = `QA08 persisted notes ${engine} ${width}`
          await page.getByRole('textbox', { name: 'Ghi chú ăn uống', exact: true }).fill(notes)
          const [saved] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/me/profile') && r.request().method() === 'PUT'), page.getByRole('button', { name: 'Lưu thông tin', exact: true }).click()])
          assert.equal(saved.status(), 200)
          await page.reload({ waitUntil: 'networkidle' })
          assert.equal(await page.getByRole('textbox', { name: 'Ghi chú ăn uống', exact: true }).inputValue(), notes)
        })
        await check('D5-profile-restriction-name-after-reload', fixture.session, async (page, observations) => {
          await page.goto(uiBase + '/me/profile', { waitUntil: 'networkidle' })
          const list = page.getByRole('list', { name: 'Nguyên liệu hạn chế', exact: true }); await list.waitFor()
          observations.apiGetHasCanonicalName = get.body.data.ingredient_restrictions[0].name === name
          observations.initialUiText = await list.innerText()
          const [saved] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/me/allergies') && r.request().method() === 'PUT'), page.getByRole('button', { name: 'Lưu dị ứng và kiêng kỵ', exact: true }).click()])
          assert.equal(saved.status(), 200)
          const data = await saved.json(); observations.apiPutHasCanonicalName = data.data.ingredient_restrictions[0].name === name
          const sent = saved.request().postDataJSON(); observations.putSentNoName = !Object.hasOwn(sent.ingredient_restrictions[0], 'name')
          await page.reload({ waitUntil: 'networkidle' }); await list.waitFor()
          observations.reloadedUiText = await list.innerText()
          observations.expectedName = name; observations.fallbackVisible = observations.reloadedUiText.includes(`Nguyên liệu #${ingredientId}`)
          assert.ok(observations.apiPutHasCanonicalName && observations.putSentNoName)
          assert.ok(observations.reloadedUiText.includes(name), 'UI discarded canonical ingredient name returned by GET/PUT; displays ID fallback after reload')
        })
        await check('post-dislike-save-reload', fixture.session, async (page, observations) => {
          assert.equal((await call(`/api/posts/${fixture.postId}/reaction`, { method: 'PUT', body: { value: null } })).status, 200)
          await page.goto(uiBase + '/posts/' + fixture.postId, { waitUntil: 'networkidle' })
          const button = page.getByRole('button', { name: /^Không thích/ })
          const [response] = await Promise.all([page.waitForResponse(r => r.url().endsWith(`/api/posts/${fixture.postId}/reaction`) && r.request().method() === 'PUT'), button.click()])
          assert.equal(response.status(), 200); assert.equal((await response.json()).data.my_reaction, 'dislike')
          const [reloaded] = await Promise.all([
            page.waitForResponse(r => r.url().endsWith(`/api/posts/${fixture.postId}`) && r.request().method() === 'GET'),
            page.reload({ waitUntil: 'networkidle' }),
          ])
          await button.waitFor()
          const publicDetail = await reloaded.json()
          const authenticatedDetail = await call(`/api/posts/${fixture.postId}`)
          assert.equal(authenticatedDetail.status, 200)
          observations.savedReaction = 'dislike'
          observations.authenticatedApiMyReaction = authenticatedDetail.body.data.my_reaction
          observations.uiGetSentBearer = Boolean(reloaded.request().headers().authorization)
          observations.uiApiMyReaction = publicDetail.data.my_reaction
          observations.uiDislikePressed = await button.getAttribute('aria-pressed')
          observations.uiDislikeCount = publicDetail.data.dislike_count
          assert.equal(authenticatedDetail.body.data.my_reaction, 'dislike', 'Authenticated API must retain the saved reaction')
          assert.ok(observations.uiGetSentBearer, 'Member detail must send the current session token')
          assert.equal(observations.uiDislikePressed, 'true')
          await page.screenshot({ path: path.join(output, `${engine}-${width}-post-dislike-selected-after-reload.png`), fullPage: true })
          for (const expected of ['like', null]) {
            const [changed] = await Promise.all([
              page.waitForResponse(r => r.url().endsWith(`/api/posts/${fixture.postId}/reaction`) && r.request().method() === 'PUT'),
              page.getByRole('button', { name: /^Thích/ }).click(),
            ])
            assert.equal(changed.status(), 200); assert.equal((await changed.json()).data.my_reaction, expected)
            await page.reload({ waitUntil: 'networkidle' })
            assert.equal(await page.getByRole('button', { name: /^Thích/ }).getAttribute('aria-pressed'), String(expected === 'like'))
            assert.equal(await button.getAttribute('aria-pressed'), 'false')
          }
          observations.verifiedSequence = ['dislike', 'like', null]
        })
        await check('logout-network-error-feedback', fixture.session, async (page, observations) => {
          await page.goto(uiBase + '/posts/' + fixture.postId, { waitUntil: 'networkidle' })
          // Explicit transport fault injection on the owned local Auth endpoint.
          // Business API responses and the database are not mocked.
          await page.route('**/auth/v1/logout*', route => route.abort('failed'))
          await page.locator('button[aria-haspopup="menu"]').click()
          await page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click()
          const alert = page.getByRole('alert').filter({ hasText: 'Chưa thể xác nhận đăng xuất hoàn tất. Vui lòng kiểm tra kết nối.' })
          await alert.waitFor({ timeout: 4000 })
          observations.faultInjection = 'Aborted only the local Auth logout transport'
          observations.feedbackVisible = true
          observations.stayedOnPost = new URL(page.url()).pathname === '/posts/' + fixture.postId
        })
        if (engine === 'firefox' && width === 390) await check('post-signout-clears-reaction-without-reload', adminSession, async (page, observations) => {
          assert.equal((await call(`/api/posts/${fixture.postId}/reaction`, { session: adminSession, method: 'PUT', body: { value: 'like' } })).status, 200)
          await page.goto(uiBase + '/posts/' + fixture.postId, { waitUntil: 'networkidle' })
          const like = page.getByRole('button', { name: /^Thích/ }); await like.waitFor()
          assert.equal(await like.getAttribute('aria-pressed'), 'true')
          await page.locator('button[aria-haspopup="menu"]').click()
          const [publicResponse] = await Promise.all([
            page.waitForResponse(r => r.url().endsWith(`/api/posts/${fixture.postId}`) && r.request().method() === 'GET' && !r.request().headers().authorization),
            page.getByRole('menuitem', { name: 'Đăng xuất', exact: true }).click(),
          ])
          assert.equal((await publicResponse.json()).data.my_reaction, null)
          await like.waitFor(); assert.equal(await like.getAttribute('aria-pressed'), 'false')
          assert.equal(new URL(page.url()).pathname, '/posts/' + fixture.postId)
          observations.stayedOnPublicPost = true; observations.refetchedAsGuest = true; observations.previousActorSelectionCleared = true
        })
      }
    } finally { await browser.close() }
  }
})().catch(error => results.push({ id: 'local-diagnostic-setup', status: 'BLOCKED_ENVIRONMENT', reason: String(error.message).slice(0, 500) })).finally(() => {
  const report = { checkedAt: new Date().toISOString(), sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim(), scope: 'Working branch product; real local Auth/PostgREST/PostgreSQL/API, mock false; synthetic data only; explicit local logout transport fault injection; no hosted access', selectedCase: process.env.QA_ONLY_CASE || null, apiResults, results, runtimeErrors, networkDiagnostics }
  report.summary = Object.fromEntries([...new Set(results.map(r => r.status))].map(s => [s, results.filter(r => r.status === s).length]))
  writeFileSync(path.join(output, 'results.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify({ summary: report.summary, apiChecks: apiResults.length, runtimeErrors: runtimeErrors.length }))
  if (results.some(r => r.status !== 'PASS') || runtimeErrors.length) process.exitCode = 1
})
