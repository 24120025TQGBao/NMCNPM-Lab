// Real local PostgreSQL + GoTrue + PostgREST + unchanged Express backend.
// No hosted URL, credential, data dump or mocked response is used.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHmac, randomBytes } from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const source = fileURLToPath(new URL('..', import.meta.url))
const runtime = path.resolve(source, '../_qa08-b01-runtime')
const owner = JSON.parse(readFileSync(path.join(runtime, 'owner.json'), 'utf8'))
assert.equal(owner.owner, 'QA08-B01')
assert.equal(owner.project, 'nmcnpm-qa08-b01-20261211')
assert.equal(owner.hostedAccess, false)
const config = Object.fromEntries(readFileSync(path.join(runtime, '.env'), 'utf8').trim().split('\n').map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1)] }))
const compose = ['compose', '--env-file', path.join(runtime, '.env'), '-f', path.join(runtime, 'compose.yaml')]
const out = process.argv[2]
if (!out) throw Error('Pass a sanitized output.json path')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
function sql(text) {
  try {
    return execFileSync('docker', [...compose, 'exec', '-T', 'db', 'psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'qa08'], { input: text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000 }).trim()
  } catch (e) { throw Error('Local SQL failed: ' + String(e.stderr || '').slice(0, 700)) }
}
function jwt(role) {
  const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'qa08-local', iat: Math.floor(Date.now()/1000), exp: Math.floor(Date.now()/1000)+7200 })}`
  return body + '.' + createHmac('sha256', config.QA_JWT_SECRET).update(body).digest('base64url')
}
const anonKey = jwt('anon'), serviceKey = jwt('service_role')
const gatewayBase = 'http://127.0.0.1:55991', apiBase = 'http://127.0.0.1:55994'
const realFetch = globalThis.fetch
globalThis.fetch = (input, options) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'Refusing a non-loopback request')
  return realFetch(input, options)
}
async function call(base, route, { method = 'GET', token, body } = {}) {
  const response = await fetch(base + route, { method, headers: { apikey: anonKey, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000) })
  const text = await response.text()
  let data
  try { data = JSON.parse(text) } catch { data = null }
  return { status: response.status, data, headers: Object.fromEntries(response.headers) }
}
async function ready(url) {
  for (let i = 0; i < 30; i++) {
    try { if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return } catch { /* local startup */ }
    await sleep(1000)
  }
  throw Error('Local service did not become ready: ' + new URL(url).port)
}
const results = [], migrationFiles = [], before = []
let gateway, backend
const diagnostics = new Set(), originalError = console.error
console.error = (...args) => { for (const x of args) if (x && typeof x === 'object' && /^[A-Z0-9]{5,12}$/.test(x.code || '')) diagnostics.add(x.code) }
async function check(id, caseIds, fn) {
  diagnostics.clear()
  try { await fn(); results.push({ id, cases: caseIds, status: 'PASS' }) }
  catch (e) { results.push({ id, cases: caseIds, status: 'FAIL', reason: String(e.message).slice(0, 700), databaseCodes: [...diagnostics] }) }
}
const q = value => "'" + String(value).replaceAll("'", "''") + "'"
try {
  console.log('QA08: bootstrap local roles and real Auth service')
  sql(readFileSync(path.join(runtime, 'bootstrap.sql'), 'utf8'))
  execFileSync('docker', [...compose, 'up', '-d', 'auth'], { stdio: 'pipe', timeout: 30000 })
  await ready('http://127.0.0.1:55992/health')
  // Only the current active chain; the legacy read/reply SQL is never loaded.
  for (const name of ['202612100001_hosted_baseline.sql', '202612100002_be13_profile_allergy.sql', '202612100003_resolve_reports.sql', '202612100004_like_dislike.sql', '202612100005_match_recipe_priority.sql', '20261210044605_secure_recipe_view.sql', '20261210131208_secure_post_recipe_rpc.sql']) {
    sql(readFileSync(path.join(source, 'supabase/migrations', name), 'utf8'))
    migrationFiles.push(name)
  }
  gateway = http.createServer((req, res) => {
    const auth = req.url.startsWith('/auth/v1/')
    const rest = req.url.startsWith('/rest/v1/')
    if (!auth && !rest) { res.writeHead(404).end(); return }
    // The isolated gateway must support actual browser Auth calls, including
    // logout preflight. These headers are limited to the owned local preview.
    const uiOrigin = 'http://127.0.0.1:55995'
    const corsHeaders = req.headers.origin === uiOrigin ? {
      'access-control-allow-origin': uiOrigin,
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'access-control-allow-headers': 'apikey, authorization, content-type, x-client-info, x-supabase-api-version',
      vary: 'Origin',
    } : {}
    if (req.method === 'OPTIONS') {
      res.writeHead(req.headers.origin === uiOrigin ? 204 : 403, corsHeaders).end()
      return
    }
    const pathname = req.url.slice(auth ? '/auth/v1'.length : '/rest/v1'.length)
    const upstream = http.request({ hostname: '127.0.0.1', port: auth ? 55992 : 55993, path: pathname, method: req.method, headers: req.headers }, incoming => { res.writeHead(incoming.statusCode, { ...incoming.headers, ...corsHeaders }); incoming.pipe(res) })
    upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end() })
    req.pipe(upstream)
  })
  await new Promise(resolve => gateway.listen(55991, '127.0.0.1', resolve))
  execFileSync('docker', [...compose, 'up', '-d', 'rest'], { stdio: 'pipe', timeout: 30000 })
  await ready('http://127.0.0.1:55993/')
  await check('local-browser-auth-preflight', ['C57'], async () => {
    const probe = await fetch(gatewayBase + '/auth/v1/logout', { method: 'OPTIONS', headers: {
      Origin: 'http://127.0.0.1:55995', 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'apikey,authorization,content-type,x-client-info,x-supabase-api-version',
    } })
    assert.equal(probe.status, 204)
    assert.equal(probe.headers.get('access-control-allow-origin'), 'http://127.0.0.1:55995')
    assert.match(probe.headers.get('access-control-allow-headers'), /x-supabase-api-version/)
    const actual = await fetch(gatewayBase + '/auth/v1/health', { headers: { Origin: 'http://127.0.0.1:55995' } })
    assert.equal(actual.status, 200)
    assert.equal(actual.headers.get('access-control-allow-origin'), 'http://127.0.0.1:55995', 'Do not duplicate upstream CORS headers')
    const denied = await fetch(gatewayBase + '/auth/v1/logout', { method: 'OPTIONS', headers: { Origin: 'https://untrusted.example' } })
    assert.equal(denied.status, 403)
  })
  const users = {}
  for (const label of ['A', 'B', 'ADMIN', 'LOCKED']) {
    const email = `qa08-${label.toLowerCase()}-${Date.now()}@example.test`, password = randomBytes(20).toString('base64url')
    const signed = await call(gatewayBase, '/auth/v1/signup', { method: 'POST', body: { email, password, data: { display_name: `QA08 ${label}` } } })
    assert.equal(signed.status, 200, 'Local Auth signup failed: ' + signed.status)
    assert.ok(signed.data.access_token && signed.data.user?.id, 'Auth did not issue a real session')
    users[label] = { id: signed.data.user.id, token: signed.data.access_token, email, password, session: signed.data }
    sql(`INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi,vai_tro,trang_thai) VALUES (${q(users[label].id)},${q('QA08 '+label)},${q(label==='ADMIN'?'ADMIN':'USER')},${q(label==='LOCKED'?'LOCKED':'ACTIVE')}) ON CONFLICT(ma_nd) DO UPDATE SET vai_tro=excluded.vai_tro,trang_thai=excluded.trang_thai;`)
  }
  const dish = JSON.parse(sql("INSERT INTO public.mon_an(ten_mon) VALUES ('QA08 isolated dish') RETURNING row_to_json(mon_an);"))
  const recipe = JSON.parse(sql(`INSERT INTO public.cong_thuc(ma_mon,ma_nguoi_tao,ten_ct) VALUES (${dish.ma_mon},${q(users.A.id)},'QA08 recipe') RETURNING row_to_json(cong_thuc);`))
  const posts = []
  for (const label of ['A', 'B', 'HIDE']) posts.push(JSON.parse(sql(`INSERT INTO public.bai_dang(ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai) VALUES (${q(users.A.id)},'RECIPE',${recipe.ma_ct},${q('QA08 post '+label)},'Synthetic QA content','PUBLIC') RETURNING row_to_json(bai_dang);`)))
  process.env.SUPABASE_URL = gatewayBase
  process.env.SUPABASE_ANON_KEY = anonKey
  process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey
  process.env.NODE_ENV = 'test'
  process.env.CORS_ORIGINS = 'http://localhost:5173,http://127.0.0.1:55995'
  const { createApp } = await import('../backend/src/app.js')
  backend = createApp().listen(55994, '127.0.0.1')
  await ready(apiBase + '/api/health')
  const commentsPath = `/api/posts/${posts[0].ma_bai}/comments`
  console.log('QA08: verify the fixed-head failure through real HTTP before applying the patch')
  const oldGet = await call(apiBase, commentsPath)
  const oldCreate = await call(apiBase, commentsPath, { method: 'POST', token: users.A.token, body: { content: 'Before patch root' } })
  before.push({ id: 'read-before-patch', expected: 500, actual: oldGet.status, code: oldGet.data?.error?.code }, { id: 'create-before-patch', expected: 500, actual: oldCreate.status, code: oldCreate.data?.error?.code })
  assert.equal(oldGet.status, 500)
  assert.equal(oldCreate.status, 500)
  assert.equal(sql("SELECT count(*) FROM public.binh_luan;"), '0', 'Failed prepatch request inserted a comment')
  const interactionContract = readFileSync(path.join(source, 'supabase/tests/sprint3_post_interactions_contract.sql'), 'utf8')
  assert.throws(() => sql(interactionContract), /Sprint 3 missing RPC/, 'Final-chain check must reject a chain missing the reply migration')
  before.push({ id: 'final-chain-contract-before-patch', expected: 'reject missing RPC', actual: 'rejected' })
  const patch = '202612110001_post_comments_read_reply.sql'
  sql(readFileSync(path.join(source, 'supabase/migrations', patch), 'utf8'))
  migrationFiles.push(patch)
  // The isolated baseline has no category SELECT grant. Exercise the actual
  // service_role query before and after the incremental KAN-297 migration.
  assert.throws(() => sql(interactionContract), /Missing service_role category read privileges/)
  sql("INSERT INTO public.thuoc_tinh_mon (nhom_tt, gia_tri) VALUES ('LOAI_MON', 'QA Category')")
  diagnostics.clear()
  const oldCategories = await call(apiBase, '/api/dishes/categories')
  assert.equal(oldCategories.status, 500)
  assert.ok(diagnostics.has('42501'), 'Expected insufficient privilege before category grant')
  before.push({ id: 'categories-before-grant', expected: 500, actual: oldCategories.status, code: '42501' })
  const categoryGrant = '202612130001_categories_service_role_read.sql'
  sql(readFileSync(path.join(source, 'supabase/migrations', categoryGrant), 'utf8'))
  migrationFiles.push(categoryGrant)
  const likeOnly = '20261220104123_post_reactions_like_only.sql'
  sql(readFileSync(path.join(source, 'supabase/migrations', likeOnly), 'utf8'))
  migrationFiles.push(likeOnly)
  await check('active-chain-post-interactions-contract', ['C31', 'C55', 'C60'], async () => {
    sql(interactionContract)
    const legacyColumnExists = sql(`SELECT EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = 'public.cam_xuc'::regclass
        AND attname = 'loai_cam_xuc' AND NOT attisdropped
    );`)
    assert.equal(legacyColumnExists, 'f', 'Like-only schema must omit loai_cam_xuc')
  })
  await check('category-read-after-grant', ['KAN-297'], async () => {
    const response = await call(apiBase, '/api/dishes/categories')
    assert.equal(response.status, 200)
    assert.ok(response.data.data.some(row => row.code === 'QA_CATEGORY' && row.name === 'QA Category'))
  })
  for (let i = 0; i < 20; i++) {
    const probe = await call(apiBase, commentsPath)
    if (probe.status === 200) break
    await sleep(250)
    if (i === 19) throw Error('PostgREST schema reload did not expose comment RPC')
  }
  console.log('QA08: run the post-patch API/PostgREST/JWT/RLS cases')
  let root, reply, otherRoot
  await check('public-empty-list', ['C31','C56'], async () => {
    const r = await call(apiBase, commentsPath)
    assert.equal(r.status, 200); assert.deepEqual(r.data.data, []); assert.equal(r.data.meta.total, 0)
  })
  await check('create-root-by-real-user-A', ['C32'], async () => {
    const r = await call(apiBase, commentsPath, { method: 'POST', token: users.A.token, body: { content: ' QA08 root ' } })
    assert.equal(r.status, 201); root=r.data.data
    assert.equal(root.parent_id, null); assert.equal(root.content,'QA08 root'); assert.equal(root.author.id,users.A.id)
  })
  await check('create-reply-by-real-user-B', ['C32'], async () => {
    assert.ok(root)
    const r = await call(apiBase, commentsPath, { method: 'POST', token: users.B.token, body: { content: 'QA08 reply', parent_id: root.id } })
    assert.equal(r.status,201); reply=r.data.data; assert.equal(reply.parent_id,root.id); assert.equal(reply.author.id,users.B.id)
  })
  await check('public-page-and-parent-ids', ['C31','C32','C56'], async () => {
    const first=await call(apiBase,commentsPath+'?page=1&limit=1'), second=await call(apiBase,commentsPath+'?page=2&limit=1')
    assert.equal(first.status,200); assert.equal(second.status,200); assert.equal(first.data.meta.total,2)
    assert.equal(first.data.data[0].id,root.id); assert.equal(second.data.data[0].id,reply.id); assert.equal(second.data.data[0].parent_id,root.id)
  })
  await check('legacy-two-argument-postgrest-call', ['C60'], async () => {
    const r=await call(gatewayBase,'/rest/v1/rpc/create_post_comment',{method:'POST',token:users.A.token,body:{p_post_id:posts[0].ma_bai,p_content:'Legacy client'}})
    assert.equal(r.status,200); assert.ok(r.data.id)
  })
  await check('guest-and-invalid-jwt-denied', ['C33'], async () => {
    for(const token of [undefined,'invalid.qa08.jwt']) {
      const r=await call(apiBase,commentsPath,{method:'POST',token,body:{content:'Forbidden'}}); assert.equal(r.status,401)
    }
    const direct=await call(gatewayBase,'/rest/v1/rpc/get_public_post_comments',{method:'POST',token:'invalid.qa08.jwt',body:{p_post_id:posts[0].ma_bai,p_page:1,p_limit:20}})
    assert.equal(direct.status,401,'PostgREST must verify JWT signature')
  })
  await check('locked-real-jwt-denied', ['C33'], async () => {
    const r=await call(apiBase,commentsPath,{method:'POST',token:users.LOCKED.token,body:{content:'Locked'}}); assert.equal(r.status,403)
  })
  await check('blank-and-missing-parent-denied', ['C33'], async () => {
    for(const body of [{content:'   '},{content:'Bad parent',parent_id:99999999}]) {
      const r=await call(apiBase,commentsPath,{method:'POST',token:users.A.token,body}); assert.equal(r.status,400)
    }
  })
  await check('different-post-parent-denied', ['C33'], async () => {
    const made=await call(apiBase,`/api/posts/${posts[1].ma_bai}/comments`,{method:'POST',token:users.A.token,body:{content:'Other post root'}})
    assert.equal(made.status,201);otherRoot=made.data.data
    const r=await call(apiBase,commentsPath,{method:'POST',token:users.A.token,body:{content:'Cross post',parent_id:otherRoot.id}});assert.equal(r.status,400)
  })
  await check('parent-hidden-through-real-admin-api', ['C34'], async () => {
    const report=await call(apiBase,'/api/reports',{method:'POST',token:users.B.token,body:{target_type:'COMMENT',target_id:root.id,reason:'QA hide parent'}})
    assert.equal(report.status,201)
    const resolved=await call(apiBase,`/api/admin/reports/${report.data.data.id}/resolution`,{method:'PUT',token:users.ADMIN.token,body:{decision:'RESOLVED',reason:'QA confirmed'}})
    assert.equal(resolved.status,200)
    const r=await call(apiBase,commentsPath);assert.equal(r.status,200)
    assert.ok(!r.data.data.some(c=>c.id===root.id));assert.equal(r.data.data.find(c=>c.id===reply.id)?.parent_id,root.id)
    assert.ok(!JSON.stringify(r.data).includes('QA08 root'))
  })
  await check('hidden-parent-reply-denied', ['C33','C34'], async () => {
    const r=await call(apiBase,commentsPath,{method:'POST',token:users.A.token,body:{content:'Hidden parent',parent_id:root.id}});assert.equal(r.status,400)
  })
  await check('direct-public-table-rls-does-not-leak-hidden-parent', ['C34','C56'], async () => {
    const r=await call(gatewayBase,`/rest/v1/binh_luan?select=ma_bl,parent_id,noi_dung&ma_bai=eq.${posts[0].ma_bai}`,{token:anonKey})
    assert.equal(r.status,200);assert.ok(!r.data.some(c=>c.ma_bl===root.id));assert.ok(r.data.some(c=>c.ma_bl===reply.id))
  })
  await check('cross-user-account-rls', ['C60'], async () => {
    const r=await call(gatewayBase,`/rest/v1/nguoi_dung?select=ma_nd&ma_nd=eq.${users.B.id}`,{token:users.A.token})
    assert.equal(r.status,200);assert.deepEqual(r.data,[])
  })
  await check('like-only-preserves-comment-counts', ['C60'], async () => {
    const postPath = `/api/posts/${posts[0].ma_bai}`
    const react = value => call(apiBase, postPath + '/reaction', { method: 'PUT', token: users.A.token, body: { value } })
    const liked = await react('like')
    assert.equal(liked.status, 200)
    assert.deepEqual(liked.data.data, { my_reaction: 'like', like_count: 1 })
    const rejected = await react('dislike')
    assert.equal(rejected.status, 400)
    assert.equal(rejected.data.error.code, 'VALIDATION_ERROR')
    const list = await call(apiBase, commentsPath)
    assert.equal(list.status, 200)
    const post = await call(apiBase, postPath, { token: users.A.token })
    assert.equal(post.status, 200)
    assert.equal(post.data.data.my_reaction, 'like')
    assert.equal(post.data.data.like_count, 1)
    assert.ok(!Object.hasOwn(post.data.data, 'dislike_count'))
    assert.equal(post.data.data.comment_count, list.data.meta.total)
    const removed = await react(null)
    assert.equal(removed.status, 200)
    assert.deepEqual(removed.data.data, { my_reaction: null, like_count: 0 })
    const after = await call(apiBase, postPath, { token: users.A.token })
    assert.equal(after.status, 200)
    assert.equal(after.data.data.my_reaction, null)
    assert.equal(after.data.data.like_count, 0)
    assert.equal(after.data.data.comment_count, list.data.meta.total)
  })
  await check('nonpublic-post-and-unknown-post-hidden', ['C33','C56'], async () => {
    const report=await call(apiBase,'/api/reports',{method:'POST',token:users.B.token,body:{target_type:'POST',target_id:posts[2].ma_bai,reason:'QA hide post'}})
    assert.equal(report.status,201)
    const hidden=await call(apiBase,`/api/admin/reports/${report.data.data.id}/resolution`,{method:'PUT',token:users.ADMIN.token,body:{decision:'RESOLVED',reason:'QA confirmed'}});assert.equal(hidden.status,200)
    for(const postId of [posts[2].ma_bai,99999999]) {
      const get=await call(apiBase,`/api/posts/${postId}/comments`), made=await call(apiBase,`/api/posts/${postId}/comments`,{method:'POST',token:users.A.token,body:{content:'Not public'}})
      assert.equal(get.status,404);assert.equal(made.status,404)
    }
  })
  await check('anonymous-direct-write-denied-and-overloads-precise', ['C60'], async () => {
    const r=await call(gatewayBase,'/rest/v1/rpc/create_post_comment',{method:'POST',token:anonKey,body:{p_post_id:posts[0].ma_bai,p_content:'Anon',p_parent_id:null}})
    assert.ok([401,403].includes(r.status))
    const functions=JSON.parse(sql("SELECT json_agg(x) FROM (SELECT pronargs,pronargdefaults FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='create_post_comment' ORDER BY pronargs) x;"))
    assert.deepEqual(functions,[{pronargs:2,pronargdefaults:0},{pronargs:3,pronargdefaults:0}])
  })
  if (process.env.QA08_INTEGRATION === 'true') {
    await check('C25-real-auth-ban-login-refresh-and-unlock', ['C25'], async () => {
      const target=users.B
      const locked=await call(apiBase,`/api/admin/users/${target.id}/status`,{method:'PUT',token:users.ADMIN.token,body:{status:'LOCKED',reason:'QA local ban'}})
      assert.equal(locked.status,200,'Auth ban sync must succeed')
      const old=await call(apiBase,'/api/me/profile',{token:target.token});assert.ok([401,403].includes(old.status),'Old token must be denied')
      const login=await call(gatewayBase,'/auth/v1/token?grant_type=password',{method:'POST',body:{email:target.email,password:target.password}})
      assert.ok(login.status>=400 && !login.data?.access_token,'Banned login must not issue a token')
      const refreshed=await call(gatewayBase,'/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:target.session.refresh_token}})
      assert.ok(refreshed.status>=400 && !refreshed.data?.access_token,'Banned refresh must not issue a token')
      const unlocked=await call(apiBase,`/api/admin/users/${target.id}/status`,{method:'PUT',token:users.ADMIN.token,body:{status:'ACTIVE',reason:'QA local unlock'}});assert.equal(unlocked.status,200)
      const restored=await call(gatewayBase,'/auth/v1/token?grant_type=password',{method:'POST',body:{email:target.email,password:target.password}})
      assert.equal(restored.status,200);assert.ok(restored.data?.access_token)
      assert.equal((await call(apiBase,'/api/me/profile',{token:restored.data.access_token})).status,200)
    })
    await check('C41-reaction-race-on-distinct-postgres-connections', ['C41'], async () => {
      const postId = posts[0].ma_bai
      const react = (user, value) => call(apiBase, `/api/posts/${postId}/reaction`, {
        method: 'PUT', token: user.token, body: { value }
      })
      assert.equal((await react(users.A, 'like')).status, 200)
      assert.equal((await react(users.B, null)).status, 200)
      sql(`CREATE TABLE app_private.qa08_reaction_connections(pid integer,tx bigint);
        CREATE FUNCTION app_private.qa08_record_reaction_connection() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
        BEGIN INSERT INTO app_private.qa08_reaction_connections VALUES(pg_backend_pid(),txid_current());
          PERFORM pg_sleep(0.05); RETURN coalesce(NEW,OLD); END $$;
        CREATE TRIGGER qa08_record_reaction_connection AFTER INSERT OR UPDATE OR DELETE ON public.cam_xuc
        FOR EACH ROW EXECUTE FUNCTION app_private.qa08_record_reaction_connection();`)
      const raced = await Promise.all([react(users.A, null), react(users.A, 'like'), react(users.B, 'like')])
      for(const response of raced)assert.equal(response.status,200)
      const connections=JSON.parse(sql("SELECT json_build_object('pids',count(distinct pid),'transactions',count(distinct tx)) FROM app_private.qa08_reaction_connections;"))
      assert.ok(connections.pids>=2,'Race must actually use at least two database connections')
      assert.ok(connections.transactions>=2)
      const actual = JSON.parse(sql(`SELECT coalesce(json_agg(ma_nd), '[]') FROM public.cam_xuc WHERE ma_bai=${postId};`))
      assert.equal(actual.filter(id => id === users.B.id).length, 1)
      assert.ok(actual.filter(id => id === users.A.id).length <= 1)
      const detail = await call(apiBase, `/api/posts/${postId}`, { token: users.A.token })
      assert.equal(detail.status, 200)
      assert.equal(detail.data.data.my_reaction, actual.includes(users.A.id) ? 'like' : null)
      assert.equal(detail.data.data.like_count, actual.length)
      assert.ok(!Object.hasOwn(detail.data.data, 'dislike_count'))
      writeFileSync(path.join(runtime,'reaction-race.json'),JSON.stringify(connections)+'\n')
    })
    await check('C55-real-feed-detail-counts-and-private-cache', ['C55'], async () => {
      const feed=await call(apiBase,'/api/posts?page=1&limit=50'),detail=await call(apiBase,`/api/posts/${posts[0].ma_bai}`,{token:users.A.token}),list=await call(apiBase,commentsPath)
      assert.equal(feed.status,200);assert.equal(detail.status,200)
      for (const item of [...feed.data.data, detail.data.data]) {
        assert.ok(!Object.hasOwn(item, 'dislike_count'))
        for (const key of ['like_count', 'comment_count', 'share_count']) {
          assert.ok(Number.isInteger(item[key]) && item[key] >= 0)
        }
      }
      assert.equal(detail.data.data.comment_count,list.data.meta.total)
      assert.match(detail.headers['cache-control'],/private/);assert.match(detail.headers['cache-control'],/no-store/)
      assert.match(detail.headers.vary,/Authorization/i)
    })
    await check('prepare-real-authenticated-ui-root', ['C57'], async () => {
      const content='QA08 integration browser root'
      const root=await call(apiBase,commentsPath,{method:'POST',token:users.A.token,body:{content}})
      assert.equal(root.status,201)
      // This private fixture is outside the Git worktree and deleted on cleanup.
      writeFileSync(path.join(runtime,'browser-fixture.json'),JSON.stringify({session:users.A.session,postId:posts[0].ma_bai,rootId:root.data.data.id,rootContent:content})+'\n')
    })
  }
} catch(e) {
  results.push({id:'environment-or-bootstrap',cases:['C60'],status:'FAIL',reason:String(e.message).slice(0,1000)})
} finally {
  console.error=originalError
  const keep=process.env.QA08_KEEP_SERVERS==='true'&&results.length&&!results.some(r=>r.status!=='PASS')
  if(backend&&!keep) await new Promise(resolve=>backend.close(resolve))
  if(gateway&&!keep) await new Promise(resolve=>gateway.close(resolve))
  globalThis.fetch=realFetch
  const ids=process.env.QA08_INTEGRATION==='true'?['C25','C31','C32','C33','C34','C41','C55','C56','C60']:['C31','C32','C33','C34','C56','C60']
  const caseResults=ids.map(id=>{
    const checks=results.filter(r=>r.cases.includes(id));return {id,status:checks.length&&checks.every(r=>r.status==='PASS')?'PASS_LOCAL':'FAIL',checks:checks.map(r=>r.id)}
  })
  const report={checkedAt:new Date().toISOString(),fixedBase:'09928d5743652f72e5b5cc3cf164ba9e07357d0c',patchSource:'b8711a8',scope:'Actual local PostgreSQL17 + GoTrue issued sessions + PostgREST14 + unchanged Express API; synthetic data only; no hosted access or backup restore',migrationFiles,beforePatch:before,results,caseResults}
  report.summary=Object.fromEntries([...new Set(results.map(r=>r.status))].map(s=>[s,results.filter(r=>r.status===s).length]))
  writeFileSync(out,JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify({summary:report.summary,cases:caseResults.map(x=>({id:x.id,status:x.status}))}))
  if(results.some(r=>r.status!=='PASS')||caseResults.some(c=>c.status!=='PASS_LOCAL'))process.exitCode=1
}
