// E2E against a disposable local PostgREST pointing at a restored hosted copy.
// Never accepts a hosted URL or DB name. Run explicitly; not part of npm test.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const db = process.env.SPRINT3_COPY_DB;
const base = new URL(process.env.SPRINT3_COPY_API || 'http://127.0.0.1:54325/');
const envFile = process.env.SPRINT3_COPY_PGRST_ENV_FILE;
assert.match(db ?? '', /^s3_hosted_copy_[0-9]{14}$/);
assert.ok(['127.0.0.1', 'localhost'].includes(base.hostname));
assert.ok(envFile?.startsWith('/private/tmp/'));

const config = Object.fromEntries(readFileSync(envFile, 'utf8').trim().split('\n').map(line => {
  const i = line.indexOf('=');
  return [line.slice(0, i), line.slice(i + 1)];
}));
assert.ok(config.PGRST_DB_URI.endsWith(`/${db}`));
const local = JSON.parse(execFileSync('supabase', ['status', '--workdir',
  '/private/tmp/nmcnpm-s3-local', '-o', 'json'], { encoding: 'utf8' }));
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(local.API_URL).hostname));
const service = createClient(local.API_URL, local.SERVICE_ROLE_KEY,
  { auth: { persistSession: false } });
const anon = createClient(local.API_URL, local.ANON_KEY,
  { auth: { persistSession: false } });

function sql(query) {
  return execFileSync('docker', ['exec', 'supabase_db_nmcnpm-s3-local', 'psql',
    '-h', '/var/run/postgresql', '-U', 'supabase_admin', '-d', db,
    '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim();
}
function quote(value) { return `'${String(value).replaceAll("'", "''")}'`; }
async function api(path, { jwt, method = 'GET', body, prefer } = {}) {
  const response = await fetch(new URL(path, base), {
    method,
    headers: {
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(prefer ? { Prefer: prefer } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const raw = await response.text();
  return { status: response.status, body: raw ? JSON.parse(raw) : null };
}

const created = [];
const stamp = Date.now();
try {
  const users = [];
  for (const label of ['owner', 'other']) {
    const email = `s3-copy-${label}-${stamp}@example.invalid`;
    const password = `${randomUUID()}-LocalOnly!`;
    const made = await service.auth.admin.createUser({ email, password, email_confirm: true });
    assert.ifError(made.error);
    const id = made.data.user.id;
    created.push(id);
    const signed = await anon.auth.signInWithPassword({ email, password });
    assert.ifError(signed.error);
    users.push({ id, jwt: signed.data.session.access_token });
    sql(`INSERT INTO auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
      VALUES (${quote(id)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated',
      ${quote(email)},'x',now(),now(),now());
      INSERT INTO public.nguoi_dung(ma_nd,ten_hien_thi) VALUES (${quote(id)},${quote(label)})
      ON CONFLICT (ma_nd) DO UPDATE SET ten_hien_thi=excluded.ten_hien_thi;`);
  }
  const [{ id: owner, jwt: ownerJwt }, { id: other }] = users;
  const guest = await api('rpc/get_own_allergies', { method: 'POST', body: {} });
  assert.equal(guest.status, 401, JSON.stringify(guest.body));
  const invalid = await api('rpc/get_own_allergies', { method: 'POST', body: {}, jwt: 'invalid.jwt.token' });
  assert.equal(invalid.status, 401, JSON.stringify(invalid.body));

  const own = await api(`ho_so_an_uong?select=ma_nd&ma_nd=eq.${owner}`, { jwt: ownerJwt });
  assert.equal(own.status, 200, JSON.stringify(own.body));
  assert.equal(own.body.length, 1);
  const crossRead = await api(`ho_so_an_uong?select=ma_nd&ma_nd=eq.${other}`, { jwt: ownerJwt });
  assert.deepEqual(crossRead, { status: 200, body: [] });
  const crossWrite = await api(`ho_so_an_uong?ma_nd=eq.${other}&select=ma_nd`, {
    jwt: ownerJwt, method: 'PATCH', body: { ghi_chu_an_uong: 'forbidden' },
    prefer: 'return=representation'
  });
  assert.deepEqual(crossWrite, { status: 200, body: [] });

  const updated = await api('rpc/update_own_profile', { jwt: ownerJwt, method: 'POST', body: {
    p_display_name: 'S3 copy owner', p_avatar_url: null, p_dietary_notes: 'Copy only'
  } });
  assert.equal(updated.status, 204, JSON.stringify(updated.body));
  const ids = sql('SELECT (SELECT min(ma_nhom) FROM public.nhom_di_ung)::text || \',\' || (SELECT min(ma_nl) FROM public.nguyen_lieu)::text')
    .split(',').map(Number);
  assert.ok(ids.every(Number.isSafeInteger));
  const replaced = await api('rpc/replace_own_allergies', { jwt: ownerJwt, method: 'POST', body: {
    p_group_ids: [ids[0]], p_ingredient_restrictions: [{ ingredient_id: ids[1], type: 'AVOID' }]
  } });
  assert.equal(replaced.status, 204, JSON.stringify(replaced.body));
  const allergies = await api('rpc/get_own_allergies', { jwt: ownerJwt, method: 'POST', body: {} });
  assert.equal(allergies.status, 200, JSON.stringify(allergies.body));
  assert.deepEqual(allergies.body.allergy_group_ids, [ids[0]]);
  assert.equal(allergies.body.ingredient_restrictions[0].ingredient_id, ids[1]);
  const crossRestrictions = await api(`han_che_an_uong?select=ma_nd&ma_nd=eq.${other}`, { jwt: ownerJwt });
  assert.deepEqual(crossRestrictions, { status: 200, body: [] });
  console.log('PASS restored-copy PostgREST/JWT: guest 401, invalid JWT 401, own profile/allergies, cross-user RLS');
} finally {
  if (created.length) {
    const ids = created.map(quote).join(',');
    sql(`BEGIN; DELETE FROM public.han_che_an_uong WHERE ma_nd IN (${ids});
      DELETE FROM auth.users WHERE id IN (${ids}); COMMIT;`);
    for (const id of created) {
      const deleted = await service.auth.admin.deleteUser(id);
      assert.ifError(deleted.error);
    }
  }
}
