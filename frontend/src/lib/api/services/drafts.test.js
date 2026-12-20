import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let session = null
vi.mock('../../supabase', () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session } }) } },
}))

const { posts } = await import('./posts')
const { drafts } = await import('./drafts')

function respond(status, body) {
  return Promise.resolve({
    status,
    ok: status >= 200 && status < 300,
    json: () => (status === 204 ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
  })
}

let fetchMock
beforeEach(() => {
  session = { access_token: 'tok-be24', user: { id: 'u1' } }
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('BE24 post edit/delete & drafts API services', () => {
  it('posts.update sends PUT /api/posts/:id and maps edited_at', async () => {
    fetchMock.mockReturnValue(respond(200, {
      data: {
        id: 7,
        type: 'RECIPE',
        title: 'Phở bò mới',
        content: 'Ngon hơn',
        edited_at: '2026-12-16T05:00:00.000Z',
        like_count: 5,
        comment_count: 3,
        ingredients: [{ ingredient_id: 1, name: 'Xương bò', quantity: 1, unit: 'kg', role: 'PRIMARY' }],
        steps: [{ order: 1, content: 'Ninh' }],
      },
    }))
    const updated = await posts.update(7, {
      dishId: 17,
      title: 'Phở bò mới',
      content: 'Ngon hơn',
      ingredients: [{ ingredientId: 1, name: 'Xương bò', quantity: 1, unit: 'kg', toTaste: false, role: 'PRIMARY' }],
      steps: [{ content: 'Ninh' }],
    })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/posts/7')
    expect(init.method).toBe('PUT')
    expect(init.headers.Authorization).toBe('Bearer tok-be24')
    expect(JSON.parse(init.body)).toMatchObject({ dish_id: 17, title: 'Phở bò mới' })
    expect(updated).toMatchObject({ id: 7, title: 'Phở bò mới', editedAt: '2026-12-16T05:00:00.000Z', likeCount: 5, commentCount: 3 })
  })

  it('posts.remove sends DELETE /api/posts/:id and accepts 204', async () => {
    fetchMock.mockReturnValue(respond(204, null))
    await expect(posts.remove(7)).resolves.toBeUndefined()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/posts/7')
    expect(init.method).toBe('DELETE')
    expect(init.headers.Authorization).toBe('Bearer tok-be24')
  })

  it('drafts service calls all contract 10.9 endpoints with exact methods and payloads', async () => {
    const rawDraft = { id: 95, type: 'RECIPE', data: { title: 'Nháp phở', ingredients: [], steps: [] }, updated_at: '2026-12-16T05:00:00.000Z' }

    fetchMock.mockReturnValueOnce(respond(201, { data: rawDraft }))
    const created = await drafts.create({ dishId: null, title: 'Nháp phở', content: '', ingredients: [], steps: [] })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/drafts')
    expect(fetchMock.mock.calls[0][1].method).toBe('POST')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ data: { title: 'Nháp phở', ingredients: [], steps: [] } })
    expect(created.id).toBe(95)

    fetchMock.mockReturnValueOnce(respond(200, { data: [rawDraft], meta: { page: 1, limit: 20, total: 1 } }))
    const list = await drafts.list({ page: 1, limit: 20 })
    expect(fetchMock.mock.calls[1][0]).toBe('/api/me/drafts?page=1&limit=20')
    expect(list.data[0].data.title).toBe('Nháp phở')

    fetchMock.mockReturnValueOnce(respond(200, { data: rawDraft }))
    expect((await drafts.get(95)).id).toBe(95)
    expect(fetchMock.mock.calls[2][0]).toBe('/api/drafts/95')

    fetchMock.mockReturnValueOnce(respond(200, { data: rawDraft }))
    await drafts.update(95, { dishId: 17, title: 'Nháp phở', content: '', ingredients: [], steps: [] })
    expect(fetchMock.mock.calls[3][0]).toBe('/api/drafts/95')
    expect(fetchMock.mock.calls[3][1].method).toBe('PUT')

    fetchMock.mockReturnValueOnce(respond(201, { data: { id: 101, type: 'RECIPE', title: 'Nháp phở', ingredients: [], steps: [] } }))
    const published = await drafts.publish(95)
    expect(fetchMock.mock.calls[4][0]).toBe('/api/drafts/95/publish')
    expect(fetchMock.mock.calls[4][1].method).toBe('POST')
    expect(fetchMock.mock.calls[4][1].body).toBeUndefined()
    expect(published.id).toBe(101)

    fetchMock.mockReturnValueOnce(respond(204, null))
    await expect(drafts.remove(95)).resolves.toBeUndefined()
    expect(fetchMock.mock.calls[5][0]).toBe('/api/drafts/95')
    expect(fetchMock.mock.calls[5][1].method).toBe('DELETE')
  })
})
