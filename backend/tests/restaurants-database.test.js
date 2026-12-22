// BE21 trên PostgreSQL thật (PGlite): baseline + hai migration DB18 + migration BE21 (20261222000100).
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from 'vitest';

const OWNER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';
const LAT = 10.7868;
const LNG = 106.6915;
// 0,0005 độ vĩ ≈ 55 m; 0,0015 độ ≈ 167 m.
const NEAR = 0.0005;
const FAR = 0.0015;

let db;
const file = name => readFile(new URL(`../../supabase/${name}`, import.meta.url), 'utf8');

async function as(role, id = OWNER) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.query("select set_config('request.jwt.claim.role', $1, false)", [role]);
  await db.exec(`set role ${role}`);
}

async function seed(name, { dLat = 0, status = 'ACTIVE', lat = LAT + dLat, lng = LNG, owner = OWNER } = {}) {
  const { rows } = await db.query(
    `insert into quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do, trang_thai)
     values ($1, $2, 'Địa chỉ thử', $3, $4, $5) returning ma_quan`,
    [owner, name, lat, lng, status]
  );
  return rows[0].ma_quan;
}

async function rejects(run, code) {
  await db.exec('savepoint probe');
  await expect(run()).rejects.toMatchObject({ code });
  await db.exec('rollback to savepoint probe');
}

async function find(name, { lat = LAT, lng = LNG, exclude = null, radius = 100, min = 0.5 } = {}) {
  const { rows } = await db.query(
    'select * from public.find_duplicate_restaurants($1, $2, $3, $4, $5, $6)',
    [lat, lng, name, exclude, radius, min]
  );
  return rows;
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pg_trgm, unaccent } });
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('request.jwt.claim.role',true),'') $$;
    CREATE SCHEMA IF NOT EXISTS extensions;
  `);
  for (const name of [
    'migrations/202612100001_hosted_baseline.sql',
    'migrations/202612150001_db18_restaurants.sql',
    'migrations/202612170002_restaurant_review_score.sql',
    'migrations/20261222000100_be21_restaurants.sql'
  ]) {
    await db.exec(await file(name));
  }
  await db.query('insert into auth.users(id) values ($1), ($2), ($3)', [OWNER, OTHER, ADMIN]);
  await db.query(
    `insert into nguoi_dung(ma_nd, ten_hien_thi, vai_tro)
     values ($1, 'Owner', 'USER'), ($2, 'Other', 'USER'), ($3, 'Admin', 'ADMIN')`,
    [OWNER, OTHER, ADMIN]
  );
  await db.exec("insert into mon_an(ten_mon) values ('Phở bò')");
}, 60000);

beforeEach(() => db.exec('begin'));
afterEach(async () => {
  await db.exec('reset role');
  await db.exec('rollback');
});
afterAll(() => db?.close());

describe('find_duplicate_restaurants', () => {
  it('bắt tên chứa trọn tên kia trong 100 m, trả khoảng cách và độ tương đồng', async () => {
    const id = await seed('Phở Hòa Pasteur', { dLat: NEAR });
    const rows = await find('Phở Hòa');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ma_quan: id, ten_quan: 'Phở Hòa Pasteur', is_exact: false });
    expect(rows[0].distance_metres).toBeGreaterThan(50);
    expect(rows[0].distance_metres).toBeLessThan(60);
    expect(rows[0].similarity).toBeGreaterThan(0);
  });

  it('chuẩn hóa dấu, hoa thường và khoảng trắng thừa', async () => {
    await seed('  PHO   hoa ', { dLat: NEAR });
    const rows = await find('Phở Hòa');
    expect(rows).toHaveLength(1);
    expect(rows[0].similarity).toBe(1);
    expect(rows[0].is_exact).toBe(false);
  });

  it('bắt tên giống ngưỡng trigram dù không chứa nhau', async () => {
    await seed('Bún bò Huế Ngon', { dLat: NEAR });
    expect(await find('Bun bo Hue Ngan')).toHaveLength(1);
    expect(await find('Bun bo Hue Ngan', { min: 0.99 })).toHaveLength(0);
  });

  it('bỏ quán xa hơn bán kính, bán kính chỉnh được', async () => {
    await seed('Phở Hòa Pasteur', { dLat: FAR });
    expect(await find('Phở Hòa')).toHaveLength(0);
    expect(await find('Phở Hòa', { radius: 300 })).toHaveLength(1);
  });

  it('bỏ quán gần nhưng tên khác hẳn', async () => {
    await seed('Cơm Tấm Sài Gòn', { dLat: NEAR });
    expect(await find('Phở Hòa')).toEqual([]);
  });

  it('chỉ xét quán ACTIVE', async () => {
    await seed('Phở Hòa', { dLat: NEAR, status: 'HIDDEN' });
    await seed('Phở Hòa', { dLat: -NEAR, status: 'DELETED' });
    expect(await find('Phở Hòa')).toEqual([]);
  });

  it('loại trừ chính quán đang sửa', async () => {
    const self = await seed('Phở Hòa');
    const other = await seed('Phở Hòa 2', { dLat: NEAR });
    expect((await find('Phở Hòa', { exclude: self })).map(r => r.ma_quan)).toEqual([other]);
    expect((await find('Phở Hòa')).map(r => r.ma_quan)).toEqual([self, other]);
  });

  it('đánh dấu is_exact khi trùng hệt tên và tọa độ, khớp index quan_an_exact_unique', async () => {
    await seed(' phở hòa ', { dLat: 0 });
    expect((await find('PHỞ HÒA'))[0].is_exact).toBe(true);
    expect((await find('Phở Hòa', { lat: LAT + 0.00001 }))[0].is_exact).toBe(false);
    await db.exec('savepoint dup');
    await expect(seed('PHỞ HÒA', { dLat: 0 })).rejects.toMatchObject({ code: '23505' });
    await db.exec('rollback to savepoint dup');
  });

  it('sắp theo khoảng cách rồi độ tương đồng', async () => {
    const far = await seed('Phở Hòa', { dLat: NEAR * 1.5 });
    const near = await seed('Phở Hòa', { dLat: NEAR / 2 });
    expect((await find('Phở Hòa')).map(r => r.ma_quan)).toEqual([near, far]);
  });

  it.each([
    ['vĩ độ vượt biên', { lat: 91 }, 'Phở'],
    ['kinh độ vượt biên', { lng: -181 }, 'Phở'],
    ['bán kính không dương', { radius: 0 }, 'Phở'],
    ['bán kính vô hạn', { radius: Infinity }, 'Phở'],
    ['ngưỡng ngoài 0–1', { min: 1.5 }, 'Phở'],
    ['tên rỗng', {}, ' '],
    ['tên NULL', {}, null]
  ])('từ chối đầu vào sai: %s', async (_label, options, name) => {
    await rejects(() => find(name, options), '22023');
  });

  it('chỉ thành viên đăng nhập được gọi', async () => {
    await as('anon');
    await rejects(() => find('Phở Hòa'), '42501');
    await as('authenticated');
    expect(await find('Phở Hòa')).toEqual([]);
  });

  it('theo RLS của người gọi: không lộ quán HIDDEN của người khác, không phải ACTIVE nên cũng không xét', async () => {
    await seed('Phở Hòa', { dLat: NEAR, status: 'HIDDEN' });
    await as('authenticated', OTHER);
    expect(await find('Phở Hòa')).toEqual([]);
  });
});

async function review(shop, score, { status = 'PUBLIC', type = 'REVIEW', author = OWNER } = {}) {
  await db.query(
    `insert into bai_dang(ma_tac_gia, loai_bai, ma_quan, tieu_de, noi_dung, trang_thai, diem_danh_gia)
     values ($1, $2, $3, 'T', 'N', $4, $5)`, [author, type, shop, status, score]);
}

async function ratings(ids) {
  const { rows } = await db.query('select * from public.get_restaurant_ratings($1::bigint[])', [ids]);
  return rows.map(r => ({ id: r.ma_quan, average: Number(r.average_rating), count: Number(r.rating_count) }));
}

describe('get_restaurant_ratings', () => {
  it('tính average và count trên cùng một tập: REVIEW, PUBLIC, có diem_danh_gia', async () => {
    const shop = await seed('Quán chấm sao');
    for (const score of [5, 4, 4]) await review(shop, score);
    await review(shop, null); // bài PUBLIC chưa chấm sao: không vào cả average lẫn count
    await review(shop, 1, { status: 'DELETED' });
    await review(shop, 1, { status: 'HIDDEN' });
    await review(shop, 1, { status: 'DRAFT' });
    expect(await ratings([shop])).toEqual([{ id: shop, average: 4.3, count: 3 }]);
  });

  it('chỉ có bài chưa chấm sao hoặc không PUBLIC thì quán không có dòng', async () => {
    const shop = await seed('Quán chưa có sao');
    await review(shop, null);
    await review(shop, 5, { status: 'DELETED' });
    expect(await ratings([shop])).toEqual([]);
  });

  it('một lần gọi cho nhiều quán, không trộn điểm giữa các quán, bỏ id lạ và id lặp', async () => {
    const a = await seed('Quán A', { dLat: 0 });
    const b = await seed('Quán B', { dLat: NEAR });
    const c = await seed('Quán C', { dLat: -NEAR });
    await review(a, 5);
    await review(a, 4);
    await review(b, 2);
    await review(c, 3);
    expect(await ratings([b, a, a, 99999])).toEqual([
      { id: a, average: 4.5, count: 2 },
      { id: b, average: 2, count: 1 }
    ]);
  });

  it('làm tròn 1 chữ số thập phân, .25 làm tròn lên', async () => {
    const shop = await seed('Quán làm tròn');
    for (const score of [4, 5, 4, 4]) await review(shop, score);
    expect(await ratings([shop])).toEqual([{ id: shop, average: 4.3, count: 4 }]);
  });

  it('mảng rỗng hoặc NULL trả về không dòng nào', async () => {
    expect(await ratings([])).toEqual([]);
    expect(await ratings(null)).toEqual([]);
  });

  it('anon và thành viên gọi được, thấy cùng kết quả; service_role không được cấp', async () => {
    const shop = await seed('Quán công khai');
    await review(shop, 4);
    await review(shop, 5, { status: 'DELETED' });
    for (const role of ['anon', 'authenticated']) {
      await as(role, OTHER);
      expect(await ratings([shop])).toEqual([{ id: shop, average: 4, count: 1 }]);
    }
    await as('service_role');
    await rejects(() => ratings([shop]), '42501');
  });

  it('admin gọi cũng không tính bài DELETED/DRAFT dù RLS cho admin đọc', async () => {
    const shop = await seed('Quán admin xem');
    await review(shop, 3);
    await review(shop, 5, { status: 'DELETED' });
    await review(shop, 5, { status: 'DRAFT' });
    await as('authenticated', ADMIN);
    expect(await ratings([shop])).toEqual([{ id: shop, average: 3, count: 1 }]);
  });
});

describe('DB18 và quyền thao tác quán của thành viên', () => {
  it('có các cột DB18 và diem_danh_gia chỉ nhận 1–5 cho REVIEW', async () => {
    const { rows } = await db.query(`select column_name from information_schema.columns
      where (table_name = 'quan_an' and column_name in ('gio_mo_cua', 'mo_ta', 'la_du_lieu_mau'))
         or (table_name = 'bai_dang' and column_name = 'diem_danh_gia') order by 1`);
    expect(rows.map(r => r.column_name)).toEqual(['diem_danh_gia', 'gio_mo_cua', 'la_du_lieu_mau', 'mo_ta']);
    const shop = await seed('Quán chấm sao');
    const insert = score => db.query(
      `insert into bai_dang(ma_tac_gia, loai_bai, ma_quan, tieu_de, noi_dung, trang_thai, diem_danh_gia)
       values ($1, 'REVIEW', $2, 'T', 'N', 'PUBLIC', $3)`, [OWNER, shop, score]);
    await db.exec('savepoint ok');
    await insert(5);
    await insert(null);
    await db.exec('release savepoint ok');
    for (const bad of [6, 0]) {
      await db.exec('savepoint bad');
      await expect(insert(bad)).rejects.toMatchObject({ code: '23514', constraint: 'bai_dang_review_score_check' });
      await db.exec('rollback to savepoint bad');
    }
  });

  it('thành viên thêm quán qua RLS; trigger chặn tự đánh dấu quán demo', async () => {
    await as('authenticated');
    const ok = await db.query(
      `insert into quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do, gio_mo_cua, mo_ta)
       values ($1, 'Quán mới', 'Địa chỉ thử', 1, 1, '06:00–22:00', 'Mô tả') returning trang_thai, la_du_lieu_mau`, [OWNER]);
    expect(ok.rows[0]).toEqual({ trang_thai: 'ACTIVE', la_du_lieu_mau: false });
    await rejects(() => db.query(
      `insert into quan_an(ma_chu_so_huu, ten_quan, dia_chi, vi_do, kinh_do, la_du_lieu_mau)
       values ($1, 'Quán demo', 'Địa chỉ thử', 2, 2, true)`, [OWNER]), '42501');
  });

  it('chủ quán xóa mềm được, người khác không sửa được quán của người ta', async () => {
    const id = await seed('Quán A');
    await as('authenticated', OTHER);
    const stolen = await db.query("update quan_an set ten_quan = 'Hack' where ma_quan = $1 returning 1", [id]);
    expect(stolen.rows).toEqual([]);
    await as('authenticated', OWNER);
    const done = await db.query("update quan_an set trang_thai = 'DELETED' where ma_quan = $1 returning trang_thai", [id]);
    expect(done.rows).toEqual([{ trang_thai: 'DELETED' }]);
  });
});

// Lỗ hổng baseline: policy chỉ kiểm tra chủ sở hữu nên chủ quán tự bỏ ẩn quán và ghi thực đơn của quán không ACTIVE.
describe('trigger chặn quán HIDDEN và thực đơn của quán không ACTIVE', () => {
  const dropGuards = () => db.exec(`
    drop trigger guard_hidden_restaurant_status on public.quan_an;
    drop trigger guard_inactive_restaurant_menu on public.thuc_don;`);
  const status = async id => (await db.query('select trang_thai from quan_an where ma_quan = $1', [id])).rows[0].trang_thai;
  const restore = (id, to = 'ACTIVE') => db.query('update quan_an set trang_thai = $2 where ma_quan = $1', [id, to]);
  const addMenu = id => db.query('insert into thuc_don(ma_quan, ma_mon, gia_ban) values ($1, 1, 65000)', [id]);

  it('tái hiện lỗ hổng cũ khi chưa có trigger, rồi chứng minh trigger chặn', async () => {
    const hidden = await seed('Quán bị ẩn', { status: 'HIDDEN' });
    await db.exec('savepoint before_fix');
    await dropGuards();
    await as('authenticated');
    expect((await restore(hidden)).rowCount).toBe(1);
    expect(await status(hidden)).toBe('ACTIVE');
    await db.exec('reset role');
    await db.exec('rollback to savepoint before_fix');

    await as('authenticated');
    await rejects(() => restore(hidden), '42501');
    expect(await status(hidden)).toBe('HIDDEN');
  });

  it('chủ quán HIDDEN không chuyển được sang ACTIVE hoặc DELETED', async () => {
    const hidden = await seed('Quán bị ẩn', { status: 'HIDDEN' });
    await as('authenticated');
    await rejects(() => restore(hidden, 'ACTIVE'), '42501');
    await rejects(() => restore(hidden, 'DELETED'), '42501');
    expect(await status(hidden)).toBe('HIDDEN');
  });

  it('chủ quán ACTIVE vẫn sửa và xóa mềm quán của mình', async () => {
    const shop = await seed('Quán tốt');
    await as('authenticated');
    expect((await db.query("update quan_an set mo_ta = 'Mới' where ma_quan = $1", [shop])).rowCount).toBe(1);
    await restore(shop, 'DELETED');
    expect(await status(shop)).toBe('DELETED');
  });

  it('tái hiện việc ghi thực đơn quán HIDDEN khi chưa có trigger, rồi chứng minh bị chặn', async () => {
    const hidden = await seed('Quán bị ẩn', { status: 'HIDDEN' });
    await db.exec('savepoint before_fix');
    await dropGuards();
    await as('authenticated');
    expect((await addMenu(hidden)).rowCount).toBe(1);
    await db.exec('reset role');
    await db.exec('rollback to savepoint before_fix');

    await as('authenticated');
    await rejects(() => addMenu(hidden), '42501');
  });

  it.each(['HIDDEN', 'DELETED'])('chủ quán %s không thêm, sửa, xóa được thực đơn', async state => {
    const shop = await seed('Quán không hoạt động');
    await db.exec(`insert into thuc_don(ma_quan, ma_mon, gia_ban) values (${shop}, 1, 50000)`);
    await db.query('update quan_an set trang_thai = $2 where ma_quan = $1', [shop, state]);
    await as('authenticated');
    await rejects(() => db.query('update thuc_don set gia_ban = 1 where ma_quan = $1', [shop]), '42501');
    await rejects(() => db.query('delete from thuc_don where ma_quan = $1', [shop]), '42501');
    await rejects(() => db.query('insert into thuc_don(ma_quan, ma_mon, gia_ban) values ($1, 1, 1)', [shop]), '42501');
    await db.exec('reset role');
    expect((await db.query('select gia_ban from thuc_don where ma_quan = $1', [shop])).rows).toEqual([{ gia_ban: '50000.00' }]);
  });

  it('chủ quán ACTIVE vẫn thêm, sửa, xóa thực đơn', async () => {
    const shop = await seed('Quán tốt');
    await as('authenticated');
    await addMenu(shop);
    expect((await db.query('update thuc_don set gia_ban = 70000 where ma_quan = $1', [shop])).rowCount).toBe(1);
    expect((await db.query('delete from thuc_don where ma_quan = $1', [shop])).rowCount).toBe(1);
  });

  it('không chuyển được thực đơn sang quán không ACTIVE bằng cách đổi ma_quan', async () => {
    const active = await seed('Quán tốt');
    const hidden = await seed('Quán bị ẩn', { dLat: NEAR * 20, status: 'HIDDEN' });
    await db.exec(`insert into thuc_don(ma_quan, ma_mon, gia_ban) values (${active}, 1, 1)`);
    await as('authenticated');
    await rejects(() => db.query('update thuc_don set ma_quan = $2 where ma_quan = $1', [active, hidden]), '42501');
  });

  it('admin vẫn đổi được trạng thái và ghi thực đơn của quán mình', async () => {
    const hidden = await seed('Quán admin', { status: 'HIDDEN', owner: ADMIN });
    await as('authenticated', ADMIN);
    await addMenu(hidden);
    await restore(hidden);
    expect(await status(hidden)).toBe('ACTIVE');
  });

  it('người bảo trì kết nối trực tiếp (không qua anon/authenticated) vẫn bỏ ẩn được', async () => {
    const hidden = await seed('Quán bị ẩn', { status: 'HIDDEN' });
    await db.exec('reset role');
    await restore(hidden);
    expect(await status(hidden)).toBe('ACTIVE');
    await restore(hidden, 'HIDDEN');
    await addMenu(hidden);
  });
});
