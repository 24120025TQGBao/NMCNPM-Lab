import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import express from 'express';
import request from 'supertest';

import {
  createDishesRouter
} from '../src/routes/dishes.routes.js';

import * as allergyUtils
  from '../src/utils/allergy.js';

import * as supabase
  from '../src/lib/supabase.js';

const dishes = [
  {
    id: 1,
    name: 'Món A',
    description: null,
    image_url: null
  },
  {
    id: 2,
    name: 'Món B',
    description: null,
    image_url: null
  },
  {
    id: 3,
    name: 'Món C',
    description: null,
    image_url: null
  },
  {
    id: 4,
    name: 'Món D',
    description: null,
    image_url: null
  }
];

const recipes = {
  1: [{
    id: 101,
    prep_time_minutes: 15,
    incomplete: false
  }],

  2: [{
    id: 102,
    prep_time_minutes: 15,
    incomplete: false
  }, {
    id: 103,
    prep_time_minutes: 45,
    incomplete: false
  }],

  3: [{
    id: 104,
    prep_time_minutes: 20,
    incomplete: false
  }],

  4: []
};

function setup({
  allergyError = null,
  dishRows = dishes,
  recipeRows = recipes
} = {}) {

  const catalogClient = {
    rpc: vi.fn(async (name, args) => {

      if (
        name === 'search_public_dishes' ||
        name === 'search_catalog_dishes'
      ) {
        const start =
          (args.p_page - 1) * args.p_limit;

        return {
          data: {
            data: dishRows.slice(
              start,
              start + args.p_limit
            ),
            total: dishRows.length
          },
          error: null
        };
      }

      if (name === 'get_catalog_dish') {
        return {
          data: {
            id: args.p_id,
            recipes: recipeRows[args.p_id] ?? []
          },
          error: null
        };
      }

      if (name === 'get_catalog_recipe') {
        return {
          data: {
            id: args.p_id,

            ingredients:
              args.p_id === 103
                ? [{ ingredient_id: 5 }]
                : [
                    { ingredient_id: 5 },
                    { ingredient_id: 6 }
                  ]
          },
          error: null
        };
      }

      throw new Error(`Unexpected RPC: ${name}`);
    })
  };

  const allergyClient = {
    from: vi.fn(() => ({
      select: () => ({ in: (_column, ids) => Promise.resolve({ data: ids.map(id => ({ ma_nl: id, ten_nl: `Nguyên liệu ${id}` })), error: null }) })
    })),
    rpc: vi.fn(async (name, args) => {

      if (name !== 'recipe_allergy_assessment') {
        throw new Error(`Unexpected RPC: ${name}`);
      }

      if (args.p_group_ids.includes(999999)) {
        return {
          data: null,
          error: { code: '22023' }
        };
      }

      if (
        allergyError &&
        args.p_recipe_id !== null
      ) {
        return {
          data: null,
          error: allergyError
        };
      }

      return {
        data: [{
          excluded: [101, 102].includes(
            args.p_recipe_id
          ),

          unknown_ingredient_ids:
            args.p_recipe_id === 104
              ? ['5', '6']
              : []
        }],
        error: null
      };
    })
  };

  vi.spyOn(
    allergyUtils,
    'getAllergyClient'
  ).mockResolvedValue(allergyClient);

  const app = express();

  app.use(
    '/api/dishes',
    createDishesRouter(catalogClient)
  );

  return {
    app,
    catalogClient,
    allergyClient
  };
}

describe('Catalog allergy filtering', () => {

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads canonical warning names once for the returned page instead of every candidate', async () => {
    const { app, allergyClient } = setup();
    allergyClient.rpc.mockResolvedValue({ data: [{ excluded: false, unknown_ingredient_ids: ['5', '6'] }], error: null });
    const response = await request(app).get('/api/dishes?allergy_group_ids=2&limit=2');
    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(4);
    expect(response.body.data.map(dish => dish.id)).toEqual([1, 2]);
    for (const dish of response.body.data) {
      expect(dish.unknown_allergy_ingredients).toEqual([{ id: 5, name: 'Nguyên liệu 5' }, { id: 6, name: 'Nguyên liệu 6' }]);
    }
    expect(allergyClient.from).toHaveBeenCalledTimes(1);
  });

  it('continues eligible work while one dish is slow and keeps result ordering', async () => {
    const dishRows = Array.from({ length: 8 }, (_, index) => ({ ...dishes[0], id: index + 1 }));
    const recipeRows = Object.fromEntries(dishRows.map(dish => [dish.id, [{ id: 100 + dish.id, prep_time_minutes: 15, incomplete: false }]]));
    const { app, catalogClient, allergyClient } = setup({ dishRows, recipeRows });
    const implementation = catalogClient.rpc.getMockImplementation();
    let releaseFirst;
    const slowFirst = new Promise(resolve => { releaseFirst = resolve; });
    catalogClient.rpc.mockImplementation(async (name, args) => {
      if (name === 'get_catalog_dish' && args.p_id === 1) await slowFirst;
      return implementation(name, args);
    });
    allergyClient.rpc.mockResolvedValue({ data: [{ excluded: false, unknown_ingredient_ids: [] }], error: null });
    const responsePromise = request(app).get('/api/dishes?allergy_group_ids=2').then(response => response);
    try {
      await vi.waitFor(() => {
        const started = catalogClient.rpc.mock.calls.filter(([name]) => name === 'get_catalog_dish').map(([, args]) => args.p_id);
        expect(started).toContain(8);
      });
    } finally { releaseFirst(); }
    const response = await responsePromise;
    expect(response.status).toBe(200);
    expect(response.body.data.map(dish => dish.id)).toEqual(dishRows.map(dish => dish.id));
  });

  it('keeps old behavior without allergy filters', async () => {

    const { app, allergyClient } = setup();

    const response = await request(app)
      .get('/api/dishes');

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(4);

    expect(allergyClient.rpc)
      .not.toHaveBeenCalled();
  });

  it('excludes dishes with only conflicting recipes', async () => {

    const { app } = setup();

    const response = await request(app).get(
      '/api/dishes?allergy_group_ids=2'
    );

    expect(response.status).toBe(200);

    expect(
      response.body.data.map(dish => dish.id)
    ).toEqual([2, 3, 4]);

    expect(response.body.meta.total).toBe(3);
  });

  it('chooses another recipe when the first conflicts', async () => {

    const { app } = setup();

    const response = await request(app).get(
      '/api/dishes?allergy_group_ids=2'
    );

    expect(response.status).toBe(200);

    const dish = response.body.data.find(
      item => item.id === 2
    );

    expect(dish.recipe_id).toBe(103);
  });

  it('returns unknown ingredient warnings', async () => {

    const { app } = setup();

    const response = await request(app).get(
      '/api/dishes?allergy_group_ids=2'
    );

    expect(response.status).toBe(200);

    const dish = response.body.data.find(
      item => item.id === 3
    );

    expect(
      dish.unknown_allergy_ingredient_ids
    ).toEqual([5, 6]);
    expect(dish.unknown_allergy_ingredients).toEqual([{ id: 5, name: 'Nguyên liệu 5' }, { id: 6, name: 'Nguyên liệu 6' }]);
  });

  it('marks a dish without public recipes as incomplete', async () => {

    const { app } = setup();

    const response = await request(app).get(
      '/api/dishes?allergy_group_ids=2'
    );

    expect(response.status).toBe(200);

    const dish = response.body.data.find(
      item => item.id === 4
    );

    expect(dish).toMatchObject({
      recipe_id: null,
      is_incomplete: true
    });
  });

  it('filters before pagination and recalculates total', async () => {

    const { app } = setup();

    const first = await request(app).get(
      '/api/dishes?allergy_group_ids=2&page=1&limit=1'
    );

    const second = await request(app).get(
      '/api/dishes?allergy_group_ids=2&page=2&limit=1'
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    expect(first.body.data[0].id).toBe(2);
    expect(second.body.data[0].id).toBe(3);

    expect(first.body.meta.total).toBe(3);
    expect(second.body.meta.total).toBe(3);
  });

  it('reads later RPC pages before applying allergy filters', async () => {

    const dishRows = Array.from(
      { length: 51 },
      (_, i) => ({
        id: i + 1,
        name: `Món ${i + 1}`
      })
    );

    const recipeRows = Object.fromEntries(
      dishRows.map(dish => [
        dish.id,
        [{
          id: dish.id === 51 ? 103 : 101,
          prep_time_minutes: 20,
          incomplete: false
        }]
      ])
    );

    const { app, catalogClient } = setup({
      dishRows,
      recipeRows
    });

    const response = await request(app).get(
      '/api/dishes?allergy_group_ids=2&limit=1'
    );

    expect(response.status).toBe(200);
    expect(response.body.meta.total).toBe(1);
    expect(response.body.data[0].id).toBe(51);

    expect(catalogClient.rpc).toHaveBeenCalledWith(
      'search_public_dishes',
      expect.objectContaining({
        p_page: 2,
        p_limit: 50
      })
    );
  });

  it('applies cook time to the eligible recipe', async () => {

    const { app } = setup();

    const response = await request(app).get(
      '/api/dishes?max_cook_time=20&allergy_group_ids=2'
    );

    expect(response.status).toBe(200);

    expect(
      response.body.data.map(dish => dish.id)
    ).toEqual([3]);
  });

  it('applies ingredient filters to the eligible recipe', async () => {

    const { app } = setup();

    const response = await request(app).get(
      '/api/dishes?ingredients=5,6&allergy_group_ids=2'
    );

    expect(response.status).toBe(200);

    expect(
      response.body.data.map(dish => dish.id)
    ).toEqual([3]);
  });

  it('uses the same filter for the legacy search route', async () => {

    const { app } = setup();

    const first = await request(app).get(
      '/api/dishes?search=mon&allergy_group_ids=2'
    );

    const second = await request(app).get(
      '/api/dishes/search?q=mon&allergy_group_ids=2'
    );

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);

    expect(first.body).toEqual(second.body);
  });

  it.each([
    '',
    'abc',
    '0',
    '-1',
    '2,2',
    '1,,2',
    '999999'
  ])('rejects invalid allergy groups: %j', async value => {

    const { app } = setup();

    const response = await request(app).get(
      `/api/dishes?allergy_group_ids=${value}`
    );

    expect(response.status).toBe(400);

    expect(response.body.error.code)
      .toBe('VALIDATION_ERROR');
  });

  it('does not bypass the allergy filter on RPC errors', async () => {

    const { app } = setup({
      allergyError: { code: '42501' }
    });

    const response = await request(app).get(
      '/api/dishes?allergy_group_ids=2'
    );

    expect(response.status).toBe(500);
    expect(response.body.data).toBeUndefined();
  });

  it.each([
    '/api/dishes',
    '/api/dishes/search'
  ])('filters saved member allergies on %s', async url => {

    const { app, allergyClient } = setup();

    vi.spyOn(
      supabase,
      'getAnonClient'
    ).mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: {
            user: { id: 'test-user' }
          },
          error: null
        })
      }
    });

    const response = await request(app)
      .get(url)
      .set(
        'Authorization',
        'Bearer test-token'
      );

    expect(response.status).toBe(200);

    expect(
      allergyUtils.getAllergyClient
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: {
          userId: 'test-user',
          accessToken: 'test-token'
        }
      })
    );

    expect(allergyClient.rpc)
      .toHaveBeenCalledWith(
        'recipe_allergy_assessment',
        expect.objectContaining({
          p_group_ids: []
        })
      );

    expect(
      response.body.data.map(dish => dish.id)
    ).toEqual([2, 3, 4]);
  });

  it.each([
    '/api/dishes',
    '/api/dishes/search'
  ])('rejects invalid authorization on %s', async url => {

    const { app } = setup();

    const response = await request(app)
      .get(url)
      .set(
        'Authorization',
        'InvalidToken'
      );

    expect(response.status).toBe(401);
  });
});
