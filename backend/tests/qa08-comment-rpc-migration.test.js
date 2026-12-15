import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
const A = '11111111-1111-4111-8111-111111111111';
const LOCKED = '22222222-2222-4222-8222-222222222222';
let db;
const sql = name => readFile(new URL(`../../supabase/${name}`, import.meta.url), 'utf8');
async function identity(id, role = 'authenticated') {
  await db.exec(`set local role ${role}`);
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
}
async function comment(post, parent, content = 'Reply') {
  return (await db.query('select public.create_post_comment($1,$2,$3) as value', [post, content, parent])).rows[0].value;
}
async function comments(post, page = 1, limit = 20) {
  return (await db.query('select public.get_public_post_comments($1,$2,$3) as value', [post, page, limit])).rows[0].value;
}
beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(await readFile(new URL('./fixtures/sprint1-schema.sql', import.meta.url), 'utf8'));
  const baseline = await sql('migrations/202612100001_hosted_baseline.sql');
  const old = baseline.match(/CREATE OR REPLACE FUNCTION public\.create_post_comment\(p_post_id bigint, p_content text\)[\s\S]*?\$function\$;/);
  expect(old).not.toBeNull();
  await db.exec(old[0]);
  await db.exec(await sql('migrations/202612100004_like_dislike.sql'));
  expect((await db.query("select to_regprocedure('public.get_public_post_comments(bigint,integer,integer)') as get, to_regprocedure('public.create_post_comment(bigint,text,bigint)') as create")).rows)
    .toEqual([{ get: null, create: null }]);
  await db.exec(await sql('migrations/202612110001_post_comments_read_reply.sql'));
  await db.query("insert into nguoi_dung(ma_nd,ten_hien_thi,trang_thai) values ($1,'A','ACTIVE'),($2,'Locked','LOCKED')", [A, LOCKED]);
  await db.exec("insert into mon_an values (1,'Dish','ACTIVE');");
  await db.query("insert into cong_thuc(ma_mon,ma_nguoi_tao,ten_ct) values (1,$1,'Recipe')", [A]);
  await db.query("insert into bai_dang(ma_tac_gia,loai_bai,ma_ct,tieu_de,noi_dung,trang_thai) values ($1,'RECIPE',1,'Post A','Text','PUBLIC'),($1,'RECIPE',1,'Post B','Text','PUBLIC')", [A]);
}, 30000);
beforeEach(async () => { await db.exec('begin'); });
afterEach(async () => { await db.exec('rollback'); });
afterAll(async () => { await db?.close(); });

it('installs public read and authenticated-only reply grants while keeping the old signature unambiguous', async () => {
  expect((await db.query("select pronargs::int as args, pronargdefaults::int as defaults from pg_proc where proname='create_post_comment' order by pronargs")).rows)
    .toEqual([{ args: 2, defaults: 0 }, { args: 3, defaults: 0 }]);
  expect((await db.query("select has_function_privilege('anon','public.get_public_post_comments(bigint,integer,integer)','execute') as read, has_function_privilege('anon','public.create_post_comment(bigint,text,bigint)','execute') as write, has_function_privilege('authenticated','public.create_post_comment(bigint,text,bigint)','execute') as member")).rows)
    .toEqual([{ read: true, write: false, member: true }]);
  await identity('', 'anon');
  expect(await comments(1)).toEqual({ total: 0, data: [] });
});

it('persists root and reply and returns parent IDs through the public paginated reader', async () => {
  await identity(A);
  const root = await comment(1, null, ' Root ');
  const reply = await comment(1, root.id);
  expect(root).toMatchObject({ post_id: 1, parent_id: null, content: 'Root' });
  expect(reply).toMatchObject({ parent_id: root.id });
  await identity('', 'anon');
  expect((await comments(1, 1, 1))).toMatchObject({ total: 2, data: [{ id: root.id, parent_id: null }] });
  expect((await comments(1, 2, 1))).toMatchObject({ total: 2, data: [{ id: reply.id, parent_id: root.id }] });
});

it('hides parent content while retaining the public child relation', async () => {
  await identity(A);
  const root = await comment(1, null, 'Private after hiding');
  const reply = await comment(1, root.id);
  await db.exec('reset role');
  await db.query("update binh_luan set trang_thai='HIDDEN' where ma_bl=$1", [root.id]);
  await identity('', 'anon');
  const result = await comments(1);
  expect(result.data).toHaveLength(1);
  expect(result.data[0]).toMatchObject({ id: reply.id, parent_id: root.id });
  expect(JSON.stringify(result)).not.toContain('Private after hiding');
});

it.each(['different-post', 'hidden', 'missing'])('rejects a %s parent without inserting', async kind => {
  await identity(A);
  const root = await comment(kind === 'different-post' ? 2 : 1, null);
  if (kind === 'hidden') {
    await db.exec('reset role');
    await db.query("update binh_luan set trang_thai='HIDDEN' where ma_bl=$1", [root.id]);
    await identity(A);
  }
  const parent = kind === 'missing' ? 999 : root.id;
  await db.exec('savepoint invalid_parent');
  await expect(comment(1, parent)).rejects.toThrow('ERR_INVALID_PARENT');
  await db.exec('rollback to savepoint invalid_parent');
  await db.exec('reset role');
  expect((await db.query('select count(*)::int as n from binh_luan')).rows[0].n).toBe(1);
});

it('rejects a locked identity and non-public posts', async () => {
  await identity(LOCKED);
  await db.exec('savepoint locked_identity');
  await expect(comment(1, null)).rejects.toThrow('ERR_FORBIDDEN');
  await db.exec('rollback to savepoint locked_identity');
  await db.exec("reset role; update bai_dang set trang_thai='HIDDEN' where ma_bai=1");
  await identity(A);
  expect(await comments(1)).toBeNull();
  await expect(comment(1, null)).rejects.toThrow('ERR_POST_NOT_FOUND');
});

it('leaves Like/Dislike RPC and counts unchanged', async () => {
  await identity(A);
  expect((await db.query("select public.set_post_reaction(1,'dislike'::text) as value")).rows[0].value)
    .toMatchObject({ my_reaction: 'dislike', like_count: 0, dislike_count: 1 });
  await comment(1, null);
  expect((await db.query('select public.get_public_post(1) as value')).rows[0].value)
    .toMatchObject({ like_count: 0, dislike_count: 1, comment_count: 1 });
});
