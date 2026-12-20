// Copy into backend/tests on BE26. Actual HTTP router and services, in-memory data and Auth.
import { describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { createApp } from '../src/app.js'

vi.mock('../src/lib/supabase.js', () => ({
  getAnonClient: () => ({
    auth: { getUser: async id => ({ data: { user: { id } } }) },
  }),
}))

function setup() {
  const tables = {
    so_thich_nguoi_dung: [{ ma_nd: 'A', ma_tt: 1 }, { ma_nd: 'B', ma_tt: 2 }],
    thuoc_tinh_mon: ['Loại món', 'Khẩu vị', 'Khác'].map((nhom_tt, i) => ({ ma_tt: i + 1, nhom_tt })),
    mon_an: [1, 2, 3, 4, 5].map(ma_mon => ({
      ma_mon, ten_mon: 'Món ' + ma_mon, trang_thai: 'ACTIVE', hinh_anh: 'image', mo_ta_ngan: 'Mẫu',
    })),
    // 1 usual, 2 outside, 3 outside but excluded by allergy RPC, 4 irrelevant, 5 mixed.
    mon_an_thuoc_tinh: [[1, 1], [2, 2], [3, 2], [4, 3], [5, 1], [5, 2]]
      .map(([ma_mon, ma_tt]) => ({ ma_mon, ma_tt })),
    mon_an_tag: [],
    cong_thuc: [],
  }
  const rpc = vi.fn(async () => ({
    data: [1, 2, 4, 5].map(ma_mon => ({
      ma_mon, ma_ct: ma_mon, unknown_allergy_ingredients: [], is_incomplete: ma_mon === 5,
    })),
  }))
  const client = {
    rpc,
    from(name) {
      let data = tables[name]
      if (!data) throw Error('Unexpected table ' + name)
      return {
        select() { return this },
        eq(key, value) { data = data.filter(row => row[key] === value); return this },
        in(key, values) { data = data.filter(row => values.includes(row[key])); return this },
        then(resolve) { resolve({ data }) },
      }
    },
  }
  const app = createApp({ suggestionsClient: client })
  const explore = (user, query = {}) => request(app).get('/api/suggestions/explore')
    .set('Authorization', 'Bearer ' + user).query({ limit: 10, ...query })
  return { explore, rpc }
}

describe('QA11 S07 member exploration', () => {
  it('keeps only outside attributes, honors eligible IDs and retains uncertainty', async () => {
    const { explore, rpc } = setup()
    const { body } = await explore('A').expect(200)
    expect(body.data.map(row => row.id)).toEqual([2, 5])
    expect(body.data[1].is_incomplete).toBe(true)
    expect(rpc).toHaveBeenCalledWith('match_dishes_v2', expect.objectContaining({ p_allergy_group_ids: [] }))
  })
  it('respects exclusion and does not fall back when exhausted', async () => {
    const { explore } = setup()
    expect((await explore('A', { exclude: '2' }).expect(200)).body.data.map(row => row.id)).toEqual([5])
    expect((await explore('A', { exclude: '2,5' }).expect(200)).body.data).toEqual([])
  })
  it('scopes preferences by authenticated ID', async () => {
    const { explore } = setup()
    expect((await explore('B').expect(200)).body.data.map(row => row.id)).toEqual([1, 5])
  })
  it('requires preferences before exploration', async () => {
    const { explore } = setup()
    const { body } = await explore('C').expect(400)
    expect(body.error.code).toBe('VALIDATION_ERROR')
    expect(body.error.message).toMatch(/lưu sở thích/i)
  })
})
