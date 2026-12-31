import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';

function appWithGroups(result) {
  const order = vi.fn().mockResolvedValue(result);
  const select = vi.fn(() => ({ order }));
  const from = vi.fn(() => ({ select }));
  return { app: createApp({ allergyGroupsClient: { from } }), from, select, order };
}

describe('GET /api/allergy-groups', () => {
  it('returns only the public catalog fields from the database without authentication', async () => {
    const { app, from, select, order } = appWithGroups({
      data: [{ ma_nhom: 2, slug: 'seafood', ten_nhom: 'Hải sản', private_value: 'do not expose' }],
      error: null
    });
    const response = await request(app).get('/api/allergy-groups');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ data: [{ id: 2, slug: 'seafood', name: 'Hải sản' }] });
    expect(from).toHaveBeenCalledWith('nhom_di_ung');
    expect(select).toHaveBeenCalledWith('ma_nhom, slug, ten_nhom');
    expect(order).toHaveBeenCalledWith('ma_nhom', { ascending: true });
  });

  it('returns an empty list when the catalog has no rows', async () => {
    const { app } = appWithGroups({ data: [], error: null });
    expect((await request(app).get('/api/allergy-groups')).body).toEqual({ data: [] });
  });

  it('does not expose database details on failure', async () => {
    const { app } = appWithGroups({ data: null, error: { message: 'private schema detail' } });
    const response = await request(app).get('/api/allergy-groups');
    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe('INTERNAL_ERROR');
    expect(response.text).not.toContain('private schema detail');
  });
});
