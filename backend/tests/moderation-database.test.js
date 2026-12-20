import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';

const MEMBER = '11111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
let db;

async function runSqlFile(path) {
  await db.exec(await readFile(new URL(`../../supabase/${path}`, import.meta.url), 'utf8'));
}

async function authenticateAs(id) {
  await db.exec('set local role authenticated');
  await db.query("select set_config('request.jwt.claim.sub', $1, true)", [id]);
}

async function auditFor(targetType, targetId) {
  const { rows } = await db.query(`select trang_thai_sau, ma_nguoi_thuc_hien, vai_tro_luc_xu_ly,
    ly_do, thoi_diem is not null as has_timestamp
    from nhat_ky_kiem_duyet where loai_doi_tuong = $1 and ma_doi_tuong = $2
    order by ma_su_kien`, [targetType, String(targetId)]);
  return rows;
}

function auditEntry(status, reason) {
  return {
    trang_thai_sau: status, ma_nguoi_thuc_hien: ADMIN, vai_tro_luc_xu_ly: 'ADMIN',
    ly_do: reason, has_timestamp: true
  };
}

beforeAll(async () => {
  db = await PGlite.create();
  await runSqlFile('tests/fixture.sql');
  for (const file of [
    '202611110001_integrity.sql',
    '202611110002_access.sql',
    '202611110003_moderation.sql'
  ]) {
    await runSqlFile(`legacy-migrations/${file}`);
  }
  await runSqlFile('migrations/202612100003_resolve_reports.sql');
  await db.query('insert into auth.users(id) values ($1), ($2)', [MEMBER, ADMIN]);
  await db.query(`insert into nguoi_dung (ma_nd, ten_hien_thi, vai_tro)
    values ($1, 'Member', 'USER'), ($2, 'Admin', 'ADMIN')`, [MEMBER, ADMIN]);
  await db.exec("insert into mon_an(ma_mon, ten_mon) values (17, 'Test dish')");
  await db.query(`insert into cong_thuc(ma_ct, ma_mon, ma_nguoi_tao, ten_ct)
    values (1, 17, $1, 'Test recipe')`, [MEMBER]);
  await db.query(`insert into bai_dang(ma_bai, ma_tac_gia, loai_bai, ma_ct, tieu_de, noi_dung, trang_thai)
    values (51, $1, 'RECIPE', 1, 'Test title', 'Test body', 'PUBLIC')`, [MEMBER]);
  await db.query(`insert into binh_luan(ma_bl, ma_bai, ma_tac_gia, noi_dung)
    values (61, 51, $1, 'Test comment')`, [MEMBER]);
}, 30000);

beforeEach(async () => {
  await db.exec('begin');
  await db.query("select set_config('request.jwt.claim.role', 'authenticated', true)");
});

afterEach(async () => { await db.exec('rollback'); });
afterAll(async () => { await db?.close(); });

it.each([
  ['bai_dang', 'ma_bai', 51, 'RESOLVED'],
  ['binh_luan', 'ma_bl', 61, 'RESOLVED'],
  ['bai_dang', 'ma_bai', 51, 'DISMISSED']
])('keeps the %s row with key %s=%i and audits %s', async (table, column, id, decision) => {
  await authenticateAs(MEMBER);
  const { rows: [report] } = await db.query(`insert into bao_cao(ma_nguoi_bao_cao, ${column}, ly_do)
    values (auth.uid(), $1, 'Report reason') returning ma_bao_cao, trang_thai`, [id]);
  expect(report.trang_thai).toBe('PENDING');
  await authenticateAs(ADMIN);
  expect(await auditFor('bao_cao', report.ma_bao_cao)).toEqual([]);
  const reason = 'Review reason';
  await db.query('select public.resolve_report($1, $2, $3)', [report.ma_bao_cao, decision, reason]);
  const { rows: target } = await db.query(`select trang_thai from ${table} where ${column} = $1`, [id]);
  const { rows: records } = await db.query(`select trang_thai, ma_nguoi_xu_ly, ly_do_xu_ly
    from bao_cao where ma_bao_cao = $1`, [report.ma_bao_cao]);

  expect(records).toEqual([{ trang_thai: decision, ma_nguoi_xu_ly: ADMIN, ly_do_xu_ly: reason }]);
  expect(await auditFor('bao_cao', report.ma_bao_cao)).toEqual([auditEntry(decision, reason)]);
  expect(target).toEqual([{ trang_thai: decision === 'RESOLVED' ? 'HIDDEN' : 'PUBLIC' }]);
  expect(await auditFor(table, id)).toEqual(decision === 'RESOLVED' ? [auditEntry('HIDDEN', reason)] : []);
});

it('audits lock and unlock as the authenticated administrator and restores active access', async () => {
  const changes = [['LOCKED', 'Violation'], ['ACTIVE', 'Appeal']];
  for (const [status, reason] of changes) {
    await authenticateAs(ADMIN);
    await db.query('select public.set_account_state($1, $2, $3)', [MEMBER, status, reason]);

    await authenticateAs(MEMBER);
    const { rows } = await db.query('select app_private.active_user() as active');
    expect(rows).toEqual([{ active: status === 'ACTIVE' }]);
  }
  await authenticateAs(ADMIN);
  expect(await auditFor('nguoi_dung', MEMBER)).toEqual(changes.map(([status, reason]) => auditEntry(status, reason)));
});

it('rejects locking the caller’s own admin account under the existing SQL rule', async () => {
  await authenticateAs(ADMIN);
  await expect(db.query("select public.set_account_state(auth.uid(), 'LOCKED', 'Reason')"))
    .rejects.toMatchObject({ code: '22023' });
});

it('resolves all pending reports for one target, preserves older decisions and accepts a hidden target', async () => {
  await authenticateAs(MEMBER);
  const { rows: [first] } = await db.query("insert into bao_cao(ma_nguoi_bao_cao,ma_bai,ly_do) values (auth.uid(),51,'First') returning ma_bao_cao");
  await authenticateAs(ADMIN);
  const { rows: [second] } = await db.query("insert into bao_cao(ma_nguoi_bao_cao,ma_bai,ly_do) values (auth.uid(),51,'Second') returning ma_bao_cao");
  await authenticateAs(ADMIN);
  await db.query('select public.resolve_report($1,$2,$3)', [first.ma_bao_cao, 'RESOLVED', 'Violation']);
  const { rows } = await db.query('select trang_thai,ma_nguoi_xu_ly,ly_do_xu_ly from bao_cao where ma_bao_cao in ($1,$2) order by ma_bao_cao', [first.ma_bao_cao, second.ma_bao_cao]);
  expect(rows).toEqual(Array.from({ length: 2 }, () => ({ trang_thai: 'RESOLVED', ma_nguoi_xu_ly: ADMIN, ly_do_xu_ly: 'Violation' })));
  const { rows: [target] } = await db.query('select trang_thai from bai_dang where ma_bai=51');
  expect(target.trang_thai).toBe('HIDDEN');
  await db.exec('savepoint conflict_check');
  await expect(db.query('select public.resolve_report($1,$2,$3)', [second.ma_bao_cao, 'DISMISSED', 'Overwrite']))
    .rejects.toMatchObject({ code: 'P0001' });
  await db.exec('rollback to savepoint conflict_check');
});

it('dismisses only the selected report', async () => {
  await authenticateAs(MEMBER);
  const { rows: [first] } = await db.query("insert into bao_cao(ma_nguoi_bao_cao,ma_bai,ly_do) values (auth.uid(),51,'First') returning ma_bao_cao");
  await authenticateAs(ADMIN);
  const { rows: [second] } = await db.query("insert into bao_cao(ma_nguoi_bao_cao,ma_bai,ly_do) values (auth.uid(),51,'Second') returning ma_bao_cao");
  await authenticateAs(ADMIN);
  await db.query('select public.resolve_report($1,$2,$3)', [first.ma_bao_cao, 'DISMISSED', 'Not violation']);
  const { rows } = await db.query('select ma_bao_cao,trang_thai from bao_cao where ma_bao_cao in ($1,$2) order by ma_bao_cao', [first.ma_bao_cao, second.ma_bao_cao]);
  expect(rows).toEqual([{ ma_bao_cao: first.ma_bao_cao, trang_thai: 'DISMISSED' }, { ma_bao_cao: second.ma_bao_cao, trang_thai: 'PENDING' }]);
});

it('C21 rolls back hiding and every report update when audit insertion fails', async () => {
  await authenticateAs(MEMBER);
  const { rows: [report] } = await db.query("insert into bao_cao(ma_nguoi_bao_cao,ma_bai,ly_do) values (auth.uid(),51,'Atomicity') returning ma_bao_cao");
  await db.exec('reset role');
  await db.exec(`create function public.qa08_reject_audit() returns trigger language plpgsql as $$
    begin raise exception 'QA08 synthetic audit failure'; end $$;
    create trigger qa08_reject_audit before insert on public.nhat_ky_kiem_duyet
    for each row execute function public.qa08_reject_audit();`);
  await authenticateAs(ADMIN);
  await db.exec('savepoint audit_failure');
  await expect(db.query('select public.resolve_report($1,$2,$3)', [report.ma_bao_cao, 'RESOLVED', 'Violation']))
    .rejects.toThrow('QA08 synthetic audit failure');
  await db.exec('rollback to savepoint audit_failure');
  expect((await db.query('select trang_thai from bai_dang where ma_bai=51')).rows).toEqual([{ trang_thai: 'PUBLIC' }]);
  expect((await db.query('select trang_thai,ma_nguoi_xu_ly from bao_cao where ma_bao_cao=$1', [report.ma_bao_cao])).rows)
    .toEqual([{ trang_thai: 'PENDING', ma_nguoi_xu_ly: null }]);
  expect(await auditFor('bao_cao', report.ma_bao_cao)).toEqual([]);
});
