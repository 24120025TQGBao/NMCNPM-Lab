// Run explicitly after `supabase db reset --no-seed` on the unlinked local stack.
// This script refuses any non-loopback API URL and only creates disposable local data.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import request from 'supertest';

const workdir = process.env.SPRINT3_SUPABASE_WORKDIR || '/private/tmp/nmcnpm-s3-local';
const raw = execFileSync('supabase', ['status', '--workdir', workdir, '-o', 'json'], { encoding: 'utf8' });
const local = JSON.parse(raw);
const api = new URL(local.API_URL);
assert.ok(['127.0.0.1', 'localhost'].includes(api.hostname), 'Local API only');
assert.ok(local.SERVICE_ROLE_KEY && local.ANON_KEY, 'Local stack keys required');
process.env.SUPABASE_URL = local.API_URL;
process.env.SUPABASE_ANON_KEY = local.ANON_KEY;
process.env.SUPABASE_SERVICE_ROLE_KEY = local.SERVICE_ROLE_KEY;
process.env.NODE_ENV = 'test';
const { default: app } = await import('../src/app.js');
const service = createClient(local.API_URL, local.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(local.API_URL, local.ANON_KEY, { auth: { persistSession: false } });
const stamp = Date.now();

function literal(value) {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function localSql(sql) {
  return execFileSync('docker', ['exec', 'supabase_db_nmcnpm-s3-local', 'psql',
    '-At', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres', '-c', sql],
  { encoding: 'utf8' }).trim();
}

async function user(label, role) {
  const email = `s3-${label}-${stamp}@example.invalid`;
  const password = 'LocalOnlyStrongPass123!';
  const made = await service.auth.admin.createUser({ email, password, email_confirm: true });
  assert.ifError(made.error);
  const id = made.data.user.id;
  localSql(`INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi,vai_tro)
    VALUES (${literal(id)},${literal(label)},${literal(role)})
    ON CONFLICT (ma_nd) DO UPDATE SET ten_hien_thi=excluded.ten_hien_thi,vai_tro=excluded.vai_tro`);
  const signed = await anon.auth.signInWithPassword({ email, password });
  assert.ifError(signed.error);
  return { id, token: signed.data.session.access_token };
}

async function insert(table, value) {
  assert.match(table, /^[a-z_]+$/);
  const columns = Object.keys(value);
  assert.ok(columns.every(column => /^[a-z_]+$/.test(column)));
  const sql = `WITH inserted AS (INSERT INTO public.${table} (${columns.join(',')})
    VALUES (${Object.values(value).map(literal).join(',')}) RETURNING *)
    SELECT row_to_json(inserted) FROM inserted`;
  return JSON.parse(localSql(sql));
}

const [member, second, admin] = await Promise.all([
  user('member', 'USER'), user('second', 'USER'), user('admin', 'ADMIN')
]);
const ingredient = await insert('nguyen_lieu', { ten_nl: `S3 API ingredient ${stamp}` });
const group = await insert('nhom_di_ung', { slug: `s3-api-${stamp}`, ten_nhom: 'S3 API group' });
let res = await request(app).get('/api/me/profile').set('Authorization', `Bearer ${member.token}`);
assert.equal(res.status, 200, JSON.stringify(res.body));
res = await request(app).put('/api/me/profile').set('Authorization', `Bearer ${member.token}`)
  .send({ display_name: 'Updated member', avatar_url: null });
assert.equal(res.status, 200, JSON.stringify(res.body));
res = await request(app).put('/api/me/allergies').set('Authorization', `Bearer ${member.token}`)
  .send({ allergy_group_ids: [group.ma_nhom], ingredient_restrictions: [{ ingredient_id: ingredient.ma_nl, type: 'AVOID' }] });
assert.equal(res.status, 200, JSON.stringify(res.body));
res = await request(app).get('/api/me/allergies').set('Authorization', `Bearer ${member.token}`);
assert.equal(res.status, 200, JSON.stringify(res.body));
assert.deepEqual(res.body.data.allergy_group_ids, [group.ma_nhom]);
assert.equal(res.body.data.ingredient_restrictions[0].name, ingredient.ten_nl);
const memberClient = createClient(local.API_URL, local.ANON_KEY,
  { global: { headers: { Authorization: `Bearer ${member.token}` } }, auth: { persistSession: false } });
const hidden = await memberClient.from('nguoi_dung').select('ma_nd').eq('ma_nd', second.id);
assert.ifError(hidden.error);
assert.deepEqual(hidden.data, []);
const crossWrite = await memberClient.from('nguoi_dung')
  .update({ ten_hien_thi: 'unauthorized' }).eq('ma_nd', second.id).select('ma_nd');
assert.ifError(crossWrite.error);
assert.deepEqual(crossWrite.data, []);
const crossRestriction = await memberClient.from('han_che_an_uong')
  .select('ma_nd').eq('ma_nd', second.id);
assert.ifError(crossRestriction.error);
assert.deepEqual(crossRestriction.data, []);
const privateTable = await memberClient.schema('app_private').from('du_lieu_tho').select('id').limit(1);
assert.ok(privateTable.error, 'private crawler table must not be exposed through PostgREST');
const guestClient = createClient(local.API_URL, local.ANON_KEY, { auth: { persistSession: false } });
const guestProfile = await guestClient.rpc('get_own_allergies');
assert.ok(guestProfile.error,
  'guest must not execute the private allergy reader');

const dish = await insert('mon_an', { ten_mon: `S3 API dish ${stamp}`, trang_thai: 'ACTIVE' });
const postCountBeforeDirectRpc = Number(localSql('SELECT count(*) FROM public.bai_dang'));
const directMissingPrimary = await memberClient.rpc('create_post_with_recipe', {
  p_dish_id: dish.ma_mon, p_title: 'Direct missing primary', p_content: null,
  p_ingredients: [], p_steps: [{ content: 'Cook' }]
});
assert.match(directMissingPrimary.error?.message ?? '', /ERR_PRIMARY_INGREDIENT_REQUIRED/);
const directInvalidRole = await memberClient.rpc('create_post_with_recipe', {
  p_dish_id: dish.ma_mon, p_title: 'Direct invalid role', p_content: null,
  p_ingredients: [{ ingredient_id: ingredient.ma_nl, role: 'INVALID' }],
  p_steps: [{ content: 'Cook' }]
});
assert.match(directInvalidRole.error?.message ?? '', /ERR_INGREDIENT_ROLE_INVALID/);
const guestDirectPost = await guestClient.rpc('create_post_with_recipe', {
  p_dish_id: dish.ma_mon, p_title: 'Guest direct post', p_content: null,
  p_ingredients: [{ ingredient_id: ingredient.ma_nl, role: 'PRIMARY' }],
  p_steps: [{ content: 'Cook' }]
});
assert.ok(guestDirectPost.error, 'guest must not execute recipe creation RPC');
assert.equal(Number(localSql('SELECT count(*) FROM public.bai_dang')), postCountBeforeDirectRpc);
const recipe = await insert('cong_thuc', {
  ma_mon: dish.ma_mon, ma_nguoi_tao: member.id, ten_ct: 'S3 API recipe',
  thoi_gian_phut: 10, trang_thai_thanh_phan: 'COMPLETE', trang_thai: 'ACTIVE'
});
await insert('ct_nguyen_lieu', { ma_ct: recipe.ma_ct, ma_nl: ingredient.ma_nl,
  vai_tro_nl: 'PRIMARY', so_luong: 1, don_vi: 'g' });
await insert('buoc_cong_thuc', { ma_ct: recipe.ma_ct, stt: 1, noi_dung: 'Cook' });
const post = await insert('bai_dang', { ma_tac_gia: member.id, loai_bai: 'RECIPE',
  ma_ct: recipe.ma_ct, tieu_de: 'S3 API post', noi_dung: 'Local E2E', trang_thai: 'PUBLIC' });
res = await request(app).get('/api/dishes/match')
  .query({ ingredients: String(ingredient.ma_nl), pantry: 'false' });
assert.equal(res.status, 200, JSON.stringify(res.body));
assert.ok(res.body.data.some(row => row.id === dish.ma_mon && row.recipe_id === recipe.ma_ct),
  JSON.stringify(res.body));
res = await request(app).get('/api/dishes/match')
  .set('Authorization', `Bearer ${member.token}`)
  .query({ ingredients: String(ingredient.ma_nl), pantry: 'false' });
assert.equal(res.status, 200, JSON.stringify(res.body));
assert.ok(!res.body.data.some(row => row.id === dish.ma_mon), JSON.stringify(res.body));
res = await request(app).put(`/api/posts/${post.ma_bai}/reaction`)
  .set('Authorization', `Bearer ${second.token}`).send({ value: 'like' });
assert.equal(res.status, 200, JSON.stringify(res.body));
assert.deepEqual(res.body.data, { my_reaction: 'like', like_count: 1 });
res = await request(app).put(`/api/posts/${post.ma_bai}/reaction`)
  .set('Authorization', `Bearer ${second.token}`).send({ value: 'dislike' });
assert.equal(res.status, 400, JSON.stringify(res.body));
assert.equal(res.body.error.code, 'VALIDATION_ERROR');
const legacyClient = createClient(local.API_URL, local.ANON_KEY,
  { global: { headers: { Authorization: `Bearer ${second.token}` } }, auth: { persistSession: false } });
let legacy = await legacyClient.rpc('set_post_reaction', { p_post_id: post.ma_bai, p_liked: true });
assert.ifError(legacy.error);
assert.equal(legacy.data.my_reaction, 'like');
assert.equal(legacy.data.like_count, 1);
legacy = await legacyClient.rpc('set_post_reaction', { p_post_id: post.ma_bai, p_liked: false });
assert.ifError(legacy.error);
assert.equal(legacy.data.my_reaction, null);
res = await request(app).put(`/api/posts/${post.ma_bai}/reaction`)
  .set('Authorization', `Bearer ${second.token}`).send({ value: 'like' });
assert.equal(res.status, 200, JSON.stringify(res.body));
res = await request(app).get(`/api/posts/${post.ma_bai}`).set('Authorization', `Bearer ${second.token}`);
assert.equal(res.status, 200, JSON.stringify(res.body));
assert.equal(res.body.data.my_reaction, 'like');
assert.equal(res.body.data.like_count, 1);
assert.ok(!Object.hasOwn(res.body.data, 'dislike_count'));
res = await request(app).put(`/api/posts/${post.ma_bai}/reaction`)
  .set('Authorization', `Bearer ${second.token}`).send({ value: null });
assert.equal(res.status, 200, JSON.stringify(res.body));
assert.deepEqual(res.body.data, { my_reaction: null, like_count: 0 });
res = await request(app).put(`/api/posts/${post.ma_bai}/reaction`).send({ value: 'like' });
assert.equal(res.status, 401);

const report1 = await insert('bao_cao', { ma_nguoi_bao_cao: second.id,
  ma_bai: post.ma_bai, ly_do: 'Local report A' });
const report2 = await insert('bao_cao', { ma_nguoi_bao_cao: admin.id,
  ma_bai: post.ma_bai, ly_do: 'Local report B' });
res = await request(app).put(`/api/admin/reports/${report1.ma_bao_cao}/resolution`)
  .set('Authorization', `Bearer ${second.token}`).send({ decision: 'RESOLVED', reason: 'Local test' });
assert.equal(res.status, 403);
res = await request(app).put(`/api/admin/reports/${report1.ma_bao_cao}/resolution`)
  .set('Authorization', `Bearer ${admin.token}`).send({ decision: 'RESOLVED', reason: 'Local test' });
assert.equal(res.status, 200, JSON.stringify(res.body));
const reports = JSON.parse(localSql(`SELECT json_agg(row_to_json(r)) FROM
  (SELECT trang_thai,ly_do_xu_ly FROM public.bao_cao
  WHERE ma_bao_cao IN (${report1.ma_bao_cao},${report2.ma_bao_cao})) r`));
assert.equal(reports.length, 2);
assert.ok(reports.every(row => row.trang_thai === 'RESOLVED' && row.ly_do_xu_ly === 'Local test'));
console.log('PASS local API/JWT: profile, allergies, RLS, D4, direct recipe RPC, reactions, 401/403, D2 fan-out');
