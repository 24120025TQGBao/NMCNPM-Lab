import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { AuthContext } from '../auth/AuthContext'
import { ApiError } from '../../lib/api'
import DraftsPage from './DraftsPage'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  drafts: { list: vi.fn(), publish: vi.fn(), remove: vi.fn() },
}))
const { drafts } = await import('../../lib/api')

const mkDraft = (id, extraData = {}) => ({
  id,
  type: 'RECIPE',
  updatedAt: '2026-12-16T05:00:00.000Z',
  data: {
    dishId: 17,
    dishName: 'Phở bò',
    title: `Bản nháp ${id}`,
    content: 'Đang viết dở',
    ingredients: [{ ingredientId: null, name: 'Xương bò', quantity: 1, unit: 'kg', toTaste: false, role: 'PRIMARY' }],
    steps: [{ order: 1, content: 'Ninh xương' }],
    ...extraData,
  },
})

function renderDrafts(auth = { status: 'member', isAuthenticated: true, user: { id: 'u1' } }) {
  const router = createMemoryRouter(
    [
      { path: '/me/drafts', element: <DraftsPage /> },
      { path: '/posts/new', element: <p>form bài viết</p> },
      { path: '/posts/:id', element: <p>chi tiết bài đã đăng</p> },
      { path: '/login', element: <p>đăng nhập</p> },
    ],
    { initialEntries: ['/me/drafts'] },
  )
  const view = (value) => (
    <AuthContext.Provider value={value}>
      <RouterProvider router={router} />
    </AuthContext.Provider>
  )
  const utils = render(view(auth))
  return { router, rerenderAuth: (next) => utils.rerender(view(next)) }
}

beforeEach(() => {
  drafts.list.mockReset()
  drafts.publish.mockReset()
  drafts.remove.mockReset()
})

describe('DraftsPage', () => {
  it('shows empty state when the owner has no drafts', async () => {
    drafts.list.mockResolvedValue({ data: [], meta: { page: 1, limit: 20, total: 0 } })
    renderDrafts()
    expect(await screen.findByText('Bạn chưa có bản nháp nào')).toBeInTheDocument()
  })

  it('lists owner drafts with edit link to /posts/new?draft=:id and untitled fallback', async () => {
    drafts.list.mockResolvedValue({
      data: [mkDraft(11), mkDraft(12, { title: '', dishId: null, dishName: null, content: '', ingredients: [], steps: [] })],
      meta: { page: 1, limit: 20, total: 2 },
    })
    renderDrafts()
    expect(await screen.findByRole('heading', { level: 2, name: 'Bản nháp 11' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Bản nháp chưa có tiêu đề' })).toBeInTheDocument()
    const editLinks = screen.getAllByRole('link', { name: 'Mở để sửa' })
    expect(editLinks[0]).toHaveAttribute('href', '/posts/new?draft=11')
    expect(editLinks[1]).toHaveAttribute('href', '/posts/new?draft=12')
  })

  it('publishes a complete draft and navigates to the published post', async () => {
    const user = userEvent.setup()
    drafts.list.mockResolvedValue({ data: [mkDraft(11)], meta: { page: 1, limit: 20, total: 1 } })
    drafts.publish.mockResolvedValue({ id: 88 })
    const { router } = renderDrafts()

    await user.click(await screen.findByRole('button', { name: 'Đăng bài' }))
    expect(await screen.findByText('chi tiết bài đã đăng')).toBeInTheDocument()
    expect(drafts.publish).toHaveBeenCalledWith(11)
    expect(router.state.location.pathname).toBe('/posts/88')
    expect(router.state.location.state).toEqual({ posted: true })
  })

  it('keeps the draft intact and shows field errors when publishing an incomplete draft returns 400', async () => {
    const user = userEvent.setup()
    drafts.list.mockResolvedValue({ data: [mkDraft(11)], meta: { page: 1, limit: 20, total: 1 } })
    drafts.publish.mockRejectedValue(new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Thiếu dữ liệu',
      fields: { dish_id: 'Chọn một món ăn', steps: 'Cần ít nhất 1 bước' },
    }))
    renderDrafts()

    await user.click(await screen.findByRole('button', { name: 'Đăng bài' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/Bản nháp chưa đủ thông tin để đăng/)
    expect(alert).toHaveTextContent('Chọn một món ăn')
    expect(screen.getByRole('heading', { level: 2, name: 'Bản nháp 11' })).toBeInTheDocument()
  })

  it('confirms before deleting a draft and removes it on success', async () => {
    const user = userEvent.setup()
    drafts.list.mockResolvedValue({ data: [mkDraft(11)], meta: { page: 1, limit: 20, total: 1 } })
    drafts.remove.mockResolvedValue()
    renderDrafts()

    await user.click(await screen.findByRole('button', { name: 'Xóa nháp' }))
    const dialog = screen.getByRole('dialog', { name: 'Xóa bản nháp?' })
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }))
    expect(drafts.remove).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Xóa nháp' }))
    const dialog2 = screen.getByRole('dialog', { name: 'Xóa bản nháp?' })
    await user.click(within(dialog2).getByRole('button', { name: 'Xóa nháp' }))

    await waitFor(() => expect(drafts.remove).toHaveBeenCalledWith(11))
    expect(await screen.findByText('Đã xóa bản nháp.')).toBeInTheDocument()
    expect(screen.getByText('Bạn chưa có bản nháp nào')).toBeInTheDocument()
  })

  it('keeps the draft and shows an error inside the dialog when delete fails', async () => {
    const user = userEvent.setup()
    drafts.list.mockResolvedValue({ data: [mkDraft(11)], meta: { page: 1, limit: 20, total: 1 } })
    drafts.remove.mockRejectedValue(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'Máy chủ lỗi' }))
    renderDrafts()

    await user.click(await screen.findByRole('button', { name: 'Xóa nháp' }))
    const dialog = screen.getByRole('dialog', { name: 'Xóa bản nháp?' })
    await user.click(within(dialog).getByRole('button', { name: 'Xóa nháp' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Máy chủ lỗi')
    expect(screen.getByRole('heading', { level: 2, name: 'Bản nháp 11' })).toBeInTheDocument()
  })

  it('refetches drafts when switching accounts so drafts only appear for their owner', async () => {
    drafts.list
      .mockResolvedValueOnce({ data: [mkDraft(11, { title: 'Nháp của A' })], meta: { page: 1, limit: 20, total: 1 } })
      .mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 20, total: 0 } })
    const { rerenderAuth } = renderDrafts({ status: 'member', isAuthenticated: true, user: { id: 'user-a' } })
    expect(await screen.findByRole('heading', { level: 2, name: 'Nháp của A' })).toBeInTheDocument()

    rerenderAuth({ status: 'member', isAuthenticated: true, user: { id: 'user-b' } })
    expect(await screen.findByText('Bạn chưa có bản nháp nào')).toBeInTheDocument()
    expect(screen.queryByText('Nháp của A')).not.toBeInTheDocument()
  })
})
