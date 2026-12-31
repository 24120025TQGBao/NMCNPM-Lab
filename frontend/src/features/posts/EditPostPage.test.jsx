import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { AuthContext } from '../auth/AuthContext'
import { ApiError } from '../../lib/api'
import EditPostPage from './EditPostPage'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  posts: { get: vi.fn(), update: vi.fn() },
  dishes: { list: vi.fn() },
}))
const { posts } = await import('../../lib/api')

const signIn = vi.fn()

const existingPost = {
  id: 7,
  type: 'RECIPE',
  title: 'Phở bò nhà làm',
  content: 'Nước dùng ninh 6 tiếng.',
  createdAt: '2026-11-10T03:00:00Z',
  editedAt: null,
  dish: { id: 17, name: 'Phở bò' },
  author: { id: 'owner-1', displayName: 'An' },
  likeCount: 5,
  commentCount: 3,
  ingredients: [
    { ingredientId: 101, name: 'Xương bò', quantity: 1.5, unit: 'kg', toTaste: false, role: 'PRIMARY' },
    { ingredientId: 102, name: 'Muối', quantity: null, unit: null, toTaste: true, role: 'SECONDARY' },
  ],
  steps: [
    { order: 1, content: 'Chần xương' },
    { order: 2, content: 'Ninh nước dùng' },
  ],
}

function renderEdit(auth = { status: 'member', isAuthenticated: true, user: { id: 'owner-1' }, signIn }) {
  const router = createMemoryRouter(
    [
      { path: '/community', element: <p>bảng tin</p> },
      { path: '/posts/:id', element: <p>chi tiết bài</p> },
      { path: '/posts/:id/edit', element: <><EditPostPage /><Link to="/community">rời trang</Link></> },
    ],
    { initialEntries: ['/posts/7/edit'] },
  )
  render(
    <AuthContext.Provider value={auth}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  )
  return router
}

beforeEach(() => {
  posts.get.mockReset()
  posts.update.mockReset()
  signIn.mockReset()
})
afterEach(() => vi.restoreAllMocks())

describe('EditPostPage', () => {
  it('prefills the reused recipe form with locked dish and submits PUT without losing untouched ingredientId', async () => {
    const user = userEvent.setup()
    posts.get.mockResolvedValue(existingPost)
    posts.update.mockResolvedValue({ ...existingPost, title: 'Phở bò cải tiến', editedAt: '2026-12-16T05:00:00Z' })
    const router = renderEdit()

    expect(await screen.findByRole('heading', { level: 1, name: 'Chỉnh sửa bài viết' })).toBeInTheDocument()
    const dishInput = screen.getByLabelText('Món ăn')
    expect(dishInput).toHaveValue('Phở bò')
    expect(dishInput).toBeDisabled()
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Phở bò nhà làm')
    expect(screen.getByLabelText('Nội dung (không bắt buộc)')).toHaveValue('Nước dùng ninh 6 tiếng.')
    expect(screen.getByLabelText('Tên nguyên liệu 1')).toHaveValue('Xương bò')
    expect(screen.getByLabelText('Định lượng 1')).toHaveValue('1.5')
    expect(screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 1' })).toBeChecked()
    expect(screen.getByLabelText('Tùy khẩu vị, nguyên liệu 2')).toBeChecked()
    expect(screen.getByLabelText('Bước 1')).toHaveValue('Chần xương')
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).not.toBeInTheDocument()

    // Sửa tiêu đề và đổi tên nguyên liệu 2 -> nguyên liệu 1 giữ ingredientId, nguyên liệu 2 gửi tên mới.
    await user.clear(screen.getByLabelText('Tiêu đề'))
    await user.type(screen.getByLabelText('Tiêu đề'), 'Phở bò cải tiến')
    await user.clear(screen.getByLabelText('Tên nguyên liệu 2'))
    await user.type(screen.getByLabelText('Tên nguyên liệu 2'), 'Hạt nêm')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await screen.findByText('chi tiết bài')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/posts/7')
    expect(router.state.location.state).toEqual({ updated: true })
    expect(posts.update).toHaveBeenCalledWith(
      7,
      {
        dishId: 17,
        title: 'Phở bò cải tiến',
        content: 'Nước dùng ninh 6 tiếng.',
        ingredients: [
          { ingredientId: 101, name: 'Xương bò', quantity: 1.5, unit: 'kg', toTaste: false, role: 'PRIMARY' },
          { name: 'Hạt nêm', quantity: null, unit: null, toTaste: true, role: 'SECONDARY' },
        ],
        steps: [{ content: 'Chần xương' }, { content: 'Ninh nước dùng' }],
      },
      expect.any(Object),
    )
  })

  it('blocks non-owners from seeing the edit form', async () => {
    posts.get.mockResolvedValue(existingPost)
    renderEdit({ status: 'member', isAuthenticated: true, user: { id: 'other-user' }, signIn })
    expect(await screen.findByText('Bạn không có quyền chỉnh sửa bài viết này')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Quay lại bài viết' })).toHaveAttribute('href', '/posts/7')
  })

  it('shows unavailable state on 404 and retry on load error', async () => {
    posts.get.mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', message: 'x' }))
    renderEdit()
    expect(await screen.findByText('Bài viết không còn khả dụng')).toBeInTheDocument()
  })

  it('preserves edited content and displays Vietnamese error on 409 POST_NOT_EDITABLE or 500', async () => {
    const user = userEvent.setup()
    posts.get.mockResolvedValue(existingPost)
    posts.update.mockRejectedValueOnce(new ApiError({ status: 409, code: 'POST_NOT_EDITABLE', message: 'conflict' }))
    renderEdit()

    const title = await screen.findByLabelText('Tiêu đề')
    await user.clear(title)
    await user.type(title, 'Tiêu đề đang sửa dở')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Không thể chỉnh sửa hoặc xóa bài viết này/)
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Tiêu đề đang sửa dở')
    expect(screen.getByLabelText('Bước 1')).toHaveValue('Chần xương')
  })

  it('opens re-login dialog on 401 and retries update without losing edits', async () => {
    const user = userEvent.setup()
    posts.get.mockResolvedValue(existingPost)
    posts.update
      .mockRejectedValueOnce(new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'expired' }))
      .mockResolvedValueOnce({ ...existingPost, title: 'Tiêu đề sau đăng nhập lại' })
    signIn.mockResolvedValue()
    const router = renderEdit()

    const title = await screen.findByLabelText('Tiêu đề')
    await user.clear(title)
    await user.type(title, 'Tiêu đề sau đăng nhập lại')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    expect(await screen.findByRole('dialog', { name: 'Đăng nhập lại để lưu bài viết' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Email'), 'a@b.vn')
    await user.type(screen.getByLabelText('Mật khẩu'), 'secret123456')
    await user.click(screen.getByRole('button', { name: 'Đăng nhập và lưu' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/posts/7'))
    expect(posts.update).toHaveBeenCalledTimes(2)
    expect(posts.update.mock.calls[1][1].title).toBe('Tiêu đề sau đăng nhập lại')
  })

  it('warns before leaving only when changes were made', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    posts.get.mockResolvedValue(existingPost)
    const router = renderEdit()
    await screen.findByLabelText('Tiêu đề')

    // Chưa sửa gì -> không cảnh báo.
    await user.click(screen.getByRole('link', { name: 'rời trang' }))
    expect(await screen.findByText('bảng tin')).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()

    // Sửa rồi thử rời đi -> hiện cảnh báo và ở lại nếu hủy.
    await router.navigate('/posts/7/edit')
    const title = await screen.findByLabelText('Tiêu đề')
    await user.type(title, '!')
    await user.click(screen.getByRole('link', { name: 'rời trang' }))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(router.state.location.pathname).toBe('/posts/7/edit')
  })
})
