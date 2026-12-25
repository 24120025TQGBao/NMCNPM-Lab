import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { AuthContext } from '../auth/AuthContext'
import { ApiError } from '../../lib/api'
import CommunityPage from './CommunityPage'
import PostDetailPage from '../posts/PostDetailPage'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  posts: { list: vi.fn(), search: vi.fn(), get: vi.fn() },
  comments: { list: vi.fn() },
}))
const { posts, comments } = await import('../../lib/api')

const mk = (id, extra = {}) => ({
  id, title: `Bài ${id}`, content: '', createdAt: '2026-11-10T03:00:00Z',
  dish: { id: 1, name: 'Phở bò' }, author: { id: 'u1', displayName: 'An' },
  ingredientCount: 0, stepCount: 0, ...extra,
})
const page = (ids, total, extra, limit = ids.length || 20) => ({ data: ids.map((i) => mk(i, extra)), meta: { limit, total } })

function renderFeed(auth = { isAuthenticated: false }, entry = '/') {
  const router = createMemoryRouter([
    { path: '/', element: <CommunityPage /> },
    { path: '/community', element: <CommunityPage /> },
    { path: '/posts/:id', element: <PostDetailPage /> },
  ], { initialEntries: [entry] })
  return { router, ...render(
    <AuthContext.Provider value={auth}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  ) }
}

beforeEach(() => {
  posts.list.mockReset()
  posts.search.mockReset()
  posts.get.mockReset()
  comments.list.mockReset().mockResolvedValue(page([], 0))
})

describe('CommunityPage', () => {
  it('loads the restaurant review tab through the REVIEW contract', async () => {
    posts.list.mockImplementation(({ type }) => Promise.resolve(type === 'REVIEW'
      ? page([2], 1, { type: 'REVIEW', restaurant: { id: 12, name: 'Quán A' }, rating: 4 })
      : page([1], 1)))
    renderFeed()
    await screen.findByRole('link', { name: 'Bài 1' })
    await userEvent.click(screen.getByRole('tab', { name: 'Quán ăn' }))
    expect(await screen.findByRole('link', { name: 'Bài 2' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Quán A' })).toHaveAttribute('href', '/restaurants/12')
    expect(posts.list).toHaveBeenCalledWith(expect.objectContaining({ type: 'REVIEW' }))
    expect(posts.list).toHaveBeenCalledWith(expect.objectContaining({ type: 'RECIPE' }))
  })
  it('shows loading then posts, without a save button', async () => {
    posts.list.mockResolvedValue(page([1, 2], 2))
    renderFeed()
    expect(screen.getByText('Đang tải bài viết…')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Bài 1' })).toHaveAttribute('href', '/posts/1')
    expect(screen.getAllByText(/Đăng bởi An/)).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /lưu/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đăng nhập để đăng bài' })).toHaveAttribute('href', '/login?redirectTo=%2F')
  })

  it('shows empty state with first-post hint when signed in', async () => {
    posts.list.mockResolvedValue(page([], 0))
    renderFeed({ isAuthenticated: true })
    expect(await screen.findByText('Chưa có công thức nào')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đăng bài đầu tiên' })).toHaveAttribute('href', '/posts/new')
  })

  it('shows error with retry that reloads', async () => {
    posts.list.mockRejectedValueOnce(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'Máy chủ lỗi' }))
    posts.list.mockResolvedValueOnce(page([1], 1))
    renderFeed()
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ lỗi')
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('link', { name: 'Bài 1' })).toBeInTheDocument()
  })

  it('appends the next page on "Xem thêm"', async () => {
    posts.list.mockResolvedValueOnce(page([1, 2], 3))
    posts.list.mockResolvedValueOnce(page([3], 3, undefined, 2))
    renderFeed()
    await userEvent.click(await screen.findByRole('button', { name: 'Xem thêm' }))
    expect(await screen.findByRole('link', { name: 'Bài 3' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bài 1' })).toBeInTheDocument()
    expect(posts.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, type: 'RECIPE' }))
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument()
  })

  it('keeps loaded posts when loading more fails', async () => {
    posts.list.mockResolvedValueOnce(page([1, 2], 3))
    posts.list.mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Mất mạng' }))
    renderFeed()
    await userEvent.click(await screen.findByRole('button', { name: 'Xem thêm' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Mất mạng')
    expect(screen.getByRole('link', { name: 'Bài 1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bài 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
  })

  it('ignores repeated clicks while loading more', async () => {
    let resolve
    posts.list.mockResolvedValueOnce(page([1], 2))
    posts.list.mockReturnValueOnce(new Promise((r) => { resolve = r }))
    renderFeed()
    await userEvent.click(await screen.findByRole('button', { name: 'Xem thêm' }))
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument()
    expect(posts.list).toHaveBeenCalledTimes(2)
    resolve(page([2], 2))
    expect(await screen.findByRole('link', { name: 'Bài 2' })).toBeInTheDocument()
  })

  it('shows secondary line only when data exists', async () => {
    posts.list.mockResolvedValue({
      data: [
        mk(1, { content: 'Giống tiêu đề' , title: 'Giống tiêu đề' }),
        mk(2, { content: 'Món nước thơm ngon', ingredientCount: 5, stepCount: 3 }),
      ],
      meta: { page: 1, limit: 20, total: 2 },
    })
    renderFeed()
    await screen.findByRole('link', { name: 'Giống tiêu đề' })
    const items = screen.getAllByRole('listitem')
    expect(within(items[0]).queryByText(/nguyên liệu/)).not.toBeInTheDocument()
    expect(within(items[0]).getAllByText('Giống tiêu đề')).toHaveLength(1)
    expect(within(items[1]).getByText('Món nước thơm ngon')).toBeInTheDocument()
    expect(within(items[1]).getByText('5 nguyên liệu · 3 bước')).toBeInTheDocument()
  })

  it('aborts the request on unmount', async () => {
    let signal
    posts.list.mockImplementation((opts) => { signal = opts.signal; return new Promise(() => {}) })
    const { unmount } = renderFeed()
    await waitFor(() => expect(signal).toBeDefined())
    unmount()
    expect(signal.aborted).toBe(true)
  })
})

describe('CommunityPage post search', () => {
  const field = () => screen.getByRole('searchbox', { name: 'Tìm kiếm bài đăng' })

  it('uses the new tab when the form is submitted immediately after switching', async () => {
    posts.list.mockResolvedValue(page([1], 1))
    posts.search.mockResolvedValue(page([21], 1, { type: 'REVIEW' }))
    const { router } = renderFeed(undefined, '/community')
    await userEvent.type(field(), 'phở')
    const tab = screen.getByRole('tab', { name: 'Quán ăn' })
    const form = screen.getByRole('search')
    await act(async () => {
      tab.click()
      form.requestSubmit()
    })
    expect(new URLSearchParams(router.state.location.search).get('type')).toBe('REVIEW')
    expect(posts.search).toHaveBeenCalledWith(expect.objectContaining({ type: 'REVIEW', q: 'phở' }))
    expect(posts.search).toHaveBeenCalledTimes(1)
  })

  it('searches the selected type and keeps the submitted keyword when changing tabs', async () => {
    posts.list.mockResolvedValue(page([1], 1))
    posts.search.mockResolvedValueOnce(page([2], 1)).mockResolvedValueOnce(page([21], 1, { type: 'REVIEW' }))
    const { router } = renderFeed(undefined, '/community')
    await screen.findByRole('link', { name: 'Bài 1' })
    await userEvent.type(field(), '  phở  {enter}')
    expect(await screen.findByRole('link', { name: 'Bài 2' })).toBeInTheDocument()
    expect(posts.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'phở', type: 'RECIPE', page: 1 }))
    await userEvent.click(screen.getByRole('tab', { name: 'Quán ăn' }))
    expect(await screen.findByRole('link', { name: 'Bài 21' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Bài 2' })).not.toBeInTheDocument()
    expect(posts.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'phở', type: 'REVIEW', page: 1 }))
    expect(new URLSearchParams(router.state.location.search).get('q')).toBe('phở')
    expect(field()).toHaveValue('phở')
  })

  it.each(['feed link', 'browser history'])('restores search and tab after opening a result and returning via %s', async (method) => {
    posts.search.mockResolvedValue(page([21], 1, { type: 'REVIEW' }))
    posts.get.mockResolvedValue(mk(21, { type: 'REVIEW', ingredients: [], steps: [] }))
    const { router } = renderFeed(undefined, '/community?type=REVIEW&q=pho')
    await userEvent.click(await screen.findByRole('link', { name: 'Bài 21' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Bài 21' })).toBeInTheDocument()
    const back = screen.getByRole('link', { name: 'Về bảng tin' })
    expect(back).toHaveAttribute('href', '/community?type=REVIEW&q=pho')
    if (method === 'feed link') await userEvent.click(back)
    else await act(() => router.navigate(-1))
    expect(await screen.findByRole('link', { name: 'Bài 21' })).toBeInTheDocument()
    expect(field()).toHaveValue('pho')
    expect(screen.getByRole('tab', { name: 'Quán ăn' })).toHaveAttribute('aria-selected', 'true')
  })

  it('shows search errors, retries with the same query, and clears an empty search', async () => {
    posts.search.mockRejectedValueOnce(new Error('Máy chủ lỗi')).mockResolvedValueOnce(page([], 0))
    posts.list.mockResolvedValue(page([1], 1))
    renderFeed(undefined, '/community?q=khong+co')
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ lỗi')
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Không tìm thấy bài đăng')).toBeInTheDocument()
    expect(posts.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'khong co', type: 'RECIPE', page: 1 }))
    await userEvent.click(screen.getByRole('button', { name: 'Xóa từ khóa' }))
    expect(await screen.findByRole('link', { name: 'Bài 1' })).toBeInTheDocument()
    expect(field()).toHaveValue('')
  })

  it('keeps the keyword and type while loading another page', async () => {
    posts.search.mockResolvedValueOnce(page([21], 2, { type: 'REVIEW' }))
      .mockResolvedValueOnce(page([22], 2, { type: 'REVIEW' }))
    renderFeed(undefined, '/community?type=REVIEW&q=pho')
    await userEvent.click(await screen.findByRole('button', { name: 'Xem thêm' }))
    expect(await screen.findByRole('link', { name: 'Bài 22' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Bài 21' })).toBeInTheDocument()
    expect(posts.search).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'pho', type: 'REVIEW', page: 2 }))
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument()
  })

  it('rejects too-short terms and ignores results that arrive after a tab change', async () => {
    let finishRecipe
    posts.list.mockResolvedValue(page([1], 1))
    posts.search.mockImplementationOnce(() => new Promise((resolve) => { finishRecipe = resolve }))
      .mockResolvedValueOnce(page([21], 1, { type: 'REVIEW' }))
    renderFeed(undefined, '/community')
    await userEvent.type(field(), 'x{enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Từ khóa phải có từ 2 đến 150 ký tự.')
    expect(posts.search).not.toHaveBeenCalled()
    await userEvent.clear(field())
    await userEvent.type(field(), 'pho{enter}')
    const [{ signal }] = posts.search.mock.calls[0]
    await userEvent.click(screen.getByRole('tab', { name: 'Quán ăn' }))
    expect(signal.aborted).toBe(true)
    expect(await screen.findByRole('link', { name: 'Bài 21' })).toBeInTheDocument()
    await act(() => finishRecipe(page([2], 1)))
    expect(screen.queryByRole('link', { name: 'Bài 2' })).not.toBeInTheDocument()
  })
})
