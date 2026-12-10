import { readFile } from 'node:fs/promises';

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it
} from 'vitest';

import { PGlite } from '@electric-sql/pglite';

const USER = '11111111-1111-4111-8111-111111111111';
const LOCKED = '22222222-2222-4222-8222-222222222222';

let db;

const tables = [
  'bai_dang',
  'cong_thuc',
  'nguyen_lieu',
  'ct_nguyen_lieu',
  'buoc_cong_thuc'
];

async function identity(role, id = '') {
  await db.exec('reset role');

  await db.query(
    "select set_config('request.jwt.claim.sub', $1, false)",
    [id]
  );

  await db.exec(`set role ${role}`);
}

async function create(overrides = {}) {
  const args = {
    dish: 17,
    title: 'QA recipe',
    content: null,

    ingredients: [
      {
        name: 'Salt',
        quantity: null,
        unit: null,
        role: 'PRIMARY'
      },
      {
        name: 'Water',
        quantity: 100,
        unit: 'ml'
      }
    ],

    steps: [
      { content: 'Prepare' },
      { content: 'Cook' }
    ],

    ...overrides
  };

  const result = await db.query(
    'select public.create_post_with_recipe($1, $2, $3, $4::jsonb, $5::jsonb) as post',
    [
      args.dish,
      args.title,
      args.content,
      JSON.stringify(args.ingredients),
      JSON.stringify(args.steps)
    ]
  );

  return result.rows[0].post;
}

async function publicFeed(page = 1, limit = 20) {
  const { rows } = await db.query(
    'select public.get_public_posts($1, $2) as feed',
    [page, limit]
  );

  return rows[0].feed;
}

async function detail(id) {
  const { rows } = await db.query(
    'select public.get_public_post($1) as post',
    [id]
  );

  return rows[0].post;
}

async function counts() {
  await db.exec('reset role');

  const values = [];

  for (const table of tables) {
    const result = await db.query(
      `select count(*) as n from ${table}`
    );

    values.push(
      Number(result.rows[0].n)
    );
  }

  return values;
}

beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(await readFile(new URL('./fixtures/sprint1-schema.sql', import.meta.url), 'utf8'));
  for (const file of [
    'create_post_with_recipe.sql',
    'get_public_posts.sql',
    'legacy-migrations/202611300002_require_primary_ingredient.sql'
  ]) {
    await db.exec(await readFile(new URL(`../../supabase/${file}`, import.meta.url), 'utf8'));
  }
}, 30000);

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.exec(`
    RESET ROLE;

    TRUNCATE
      bai_dang,
      buoc_cong_thuc,
      ct_nguyen_lieu,
      nguyen_lieu,
      cong_thuc,
      mon_an,
      nguoi_dung
    RESTART IDENTITY CASCADE;

    INSERT INTO nguoi_dung (
      ma_nd,
      ten_hien_thi,
      email,
      trang_thai
    )
    VALUES
      ('${USER}', 'QA member', 'private@example.test', 'ACTIVE'),
      ('${LOCKED}', 'Locked member', 'locked@example.test', 'LOCKED');

    INSERT INTO mon_an
    VALUES
      (17, 'Phở bò', 'ACTIVE'),
      (18, 'Hidden dish', 'HIDDEN');
  `);

  await identity('authenticated', USER);
});

describe('Sprint 1 proposal rules against PostgreSQL RPCs', () => {
  it('Anon cannot execute recipe creation', async () => {
    await identity('anon', USER);

    await expect(
      create()
    ).rejects.toMatchObject({
      code: '42501'
    });

    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it('Authenticated role without JWT cannot create recipe', async () => {
    await identity('authenticated');

    await expect(
      create()
    ).rejects.toThrow('ERR_UNAUTHORIZED');

    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it('Locked account cannot create data', async () => {
    await identity('authenticated', LOCKED);

    await expect(
      create()
    ).rejects.toThrow('ERR_FORBIDDEN');

    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it.each([18, 999999])(
    'Rejects inactive or nonexistent dish %s',
    async dish => {
      await expect(
        create({ dish })
      ).rejects.toThrow('ERR_DISH_NOT_FOUND');

      expect(await counts()).toEqual([0, 0, 0, 0, 0]);
    }
  );

  it('Persists recipe graph with JWT owner', async () => {
    const post = await create();

    expect(post.author).toEqual({
      id: USER,
      display_name: 'QA member'
    });

    expect(post.dish).toEqual({
      id: 17,
      name: 'Phở bò'
    });

    expect(post.content).toBe(post.title);
    expect(post.steps).toEqual([{ order: 1, content: 'Prepare' }, { order: 2, content: 'Cook' }]);
    expect(post.ingredients).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Salt', quantity: null, unit: null, role: 'PRIMARY' }),
      expect.objectContaining({ name: 'Water', quantity: 100, unit: 'ml', role: 'SECONDARY' }),
    ]));
    expect(await counts()).toEqual([1, 1, 2, 2, 2]);
    const { rows } = await db.query(`select b.ma_tac_gia, c.ma_nguoi_tao, c.ma_mon,
      (select count(*)::int from ct_nguyen_lieu i where i.ma_ct = c.ma_ct) as ingredients,
      (select count(*)::int from buoc_cong_thuc s where s.ma_ct = c.ma_ct) as steps
      from bai_dang b join cong_thuc c using (ma_ct) where b.ma_bai = $1`, [post.id]);
    expect(rows).toEqual([{ ma_tac_gia: USER, ma_nguoi_tao: USER, ma_mon: 17, ingredients: 2, steps: 2 }]);
    const savedIngredients = await db.query(`select n.ten_nl, i.vai_tro_nl
      from bai_dang p join ct_nguyen_lieu i using (ma_ct)
      join nguyen_lieu n using (ma_nl) where p.ma_bai = $1 order by n.ten_nl`, [post.id]);
    expect(savedIngredients.rows).toEqual([
      { ten_nl: 'Salt', vai_tro_nl: 'PRIMARY' },
      { ten_nl: 'Water', vai_tro_nl: 'SECONDARY' }
    ]);
  });

  it('Anon reads public detail without private data', async () => {
    const created = await create();

    await identity('anon');

    const post = await detail(created.id);

    expect(post.id).toBe(created.id);

    expect(post.author).toEqual({
      id: USER,
      display_name: 'QA member'
    });

    expect(JSON.stringify(post))
      .not.toMatch(/email|vai_tro|trang_thai|private@example/);

    await expect(
      db.query('select * from nguoi_dung')
    ).rejects.toMatchObject({
      code: '42501'
    });
  });

  it.each(['HIDDEN', 'DELETED', 'DRAFT'])(
    'Changing public post to %s removes it from feed',
    async status => {
      const post = await create();

      await identity('anon');

      expect(
        (await publicFeed()).data.map(p => p.id)
      ).toEqual([post.id]);

      await db.exec('reset role');

      await db.query(
        'update bai_dang set trang_thai = $1 where ma_bai = $2',
        [status, post.id]
      );

      await identity('anon');

      expect(await publicFeed()).toEqual({
        total: 0,
        data: []
      });

      expect(await detail(post.id)).toBeNull();
    }
  );

  it('Public recipe feed excludes review posts', async () => {
    const post = await create();

    await db.exec('reset role');

    await db.query(
      "update bai_dang set loai_bai = 'REVIEW' where ma_bai = $1",
      [post.id]
    );

    await identity('anon');

    expect(await publicFeed()).toEqual({
      total: 0,
      data: []
    });

    expect(await detail(post.id)).toBeNull();
    expect(await detail(999999)).toBeNull();
  });

  it('Pagination uses newest first and stable ID ordering', async () => {
    const first = await create({
      title: 'First recipe'
    });

    const second = await create({
      title: 'Second recipe'
    });

    const third = await create({
      title: 'Third recipe'
    });

    await db.exec(`
      RESET ROLE;

      UPDATE bai_dang
      SET tao_luc = '2026-11-15T00:00:00Z';
    `);

    await db.query(
      "update bai_dang set tao_luc = '2026-11-14T00:00:00Z' where ma_bai = $1",
      [third.id]
    );

    await identity('anon');

    const pages = await Promise.all(
      [1, 2, 3, 4].map(
        page => publicFeed(page, 1)
      )
    );

    expect(
      pages.map(p => p.total)
    ).toEqual([3, 3, 3, 3]);

    expect(
      pages.flatMap(
        p => p.data.map(post => post.id)
      )
    ).toEqual([
      second.id,
      first.id,
      third.id
    ]);
  });

  it('rolls back recipe, newly inserted ingredient and relations when a later ingredient is missing', async () => {
    await expect(create({ ingredients: [{ name: 'Rollback new ingredient', role: 'PRIMARY' }, { ingredient_id: 999999 }] }))
      .rejects.toThrow('ERR_INGREDIENT_NOT_FOUND');
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it('Rollback on late step constraint failure', async () => {
    await expect(
      create({
        steps: [
          { content: 'Valid first step' },
          { content: '   ' }
        ]
      })
    ).rejects.toMatchObject({
      code: '23514'
    });

    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it('Detects duplicate ingredient and preserves existing data', async () => {
    const existing = await create();

    const salt = existing.ingredients.find(
      i => i.name === 'Salt'
    );

    const before = await counts();

    await identity('authenticated', USER);
    await expect(create({ ingredients: [
      { name: 'Rollback new ingredient', role: 'PRIMARY' }, { ingredient_id: salt.ingredient_id }, { name: 'SALT' }
    ] }))
      .rejects.toThrow('ERR_INGREDIENT_DUPLICATE');
    expect(await counts()).toEqual(before);

    await identity('anon');

    // BE19: RPC đọc bài trả thêm các trường tương tác.
    expect(await detail(existing.id)).toEqual({
      ...existing,

      like_count: 0,
      comment_count: 0,
      share_count: 0,
      my_reaction: null
    });
  });

  it.each([
    ['omitted roles', [{ name: 'Salt' }]],
    ['only SECONDARY roles', [{ name: 'Salt', role: 'SECONDARY' }]],
    ['an empty list', []]
  ])('rejects a direct RPC call with %s before writing rows', async (_scenario, ingredients) => {
    await expect(create({ ingredients })).rejects.toThrow('ERR_PRIMARY_INGREDIENT_REQUIRED');
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it.each(['MAIN', '', null])('rejects explicit role %s even when another role is PRIMARY', async role => {
    await expect(create({ ingredients: [{ name: 'Salt', role: 'PRIMARY' }, { name: 'Water', role }] }))
      .rejects.toThrow('ERR_INGREDIENT_ROLE_INVALID');
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });
});
