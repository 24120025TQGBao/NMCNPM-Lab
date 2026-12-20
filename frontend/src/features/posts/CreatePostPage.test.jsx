import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { AuthContext } from '../auth/AuthContext'
import { ApiError } from '../../lib/api'
import { parseApiError } from '../../lib/api/errors'
import CreatePostPage from './CreatePostPage'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  posts: { create: vi.fn() },
  drafts: { get: vi.fn(), create: vi.fn(), update: vi.fn(), publish: vi.fn() },
  dishes: { list: vi.fn(), get: vi.fn() },
}))
const { posts, drafts, dishes } = await import('../../lib/api')

const signIn = vi.fn()

function renderPage(initialEntry = '/posts/new') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>bảng tin</p> },
      { path: '/me/drafts', element: <p>danh sách nháp</p> },
      { path: '/posts/new', element: <><CreatePostPage /><Link to="/">rời trang</Link></> },
      { path: '/posts/:id', element: <p>chi tiết bài</p> },
    ],
    { initialEntries: [initialEntry] },
  )
  render(
    <AuthContext.Provider value={{ status: 'member', isAuthenticated: true, user: { id: 'u1' }, signIn }}>
      <RouterProvider router={router} />
    </AuthContext.Provider>,
  )
  return router
}

async function fillValid(user, { primary = true } = {}) {
  await screen.findByRole('option', { name: 'Phở bò' })
  await user.selectOptions(await screen.findByLabelText('Món ăn'), 'Phở bò')
  await user.type(screen.getByLabelText('Tiêu đề'), 'Phở bò nhà làm')
  await user.type(screen.getByLabelText('Tên nguyên liệu 1'), 'Xương bò')
  await user.type(screen.getByLabelText('Định lượng 1'), '1,5')
  await user.type(screen.getByLabelText('Đơn vị 1'), 'kg')
  if (primary) await user.click(screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 1' }))
  await user.type(screen.getByLabelText('Bước 1'), 'Ninh xương')
}

beforeEach(() => {
  posts.create.mockReset()
  drafts.get.mockReset()
  drafts.create.mockReset()
  drafts.update.mockReset()
  drafts.publish.mockReset()
  signIn.mockReset()
  dishes.list.mockReset()
  dishes.get.mockReset()
  dishes.list.mockResolvedValue({ data: [{ id: 3, name: 'Phở bò' }], meta: { page: 1, limit: 20, total: 1 } })
  dishes.get.mockResolvedValue({ id: 3, name: 'Phở bò' })
})
afterEach(() => vi.restoreAllMocks())

describe('CreatePostPage', () => {
  it('shows validation errors under the right fields and does not submit', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))
    expect(posts.create).not.toHaveBeenCalled()
    expect(await screen.findByText('Chọn một món ăn trong danh sách.')).toBeInTheDocument()
    expect(screen.getByText('Tiêu đề cần từ 3 đến 150 ký tự.')).toBeInTheDocument()
    expect(screen.getByText('Nhập tên nguyên liệu.')).toBeInTheDocument()
    expect(screen.getByText('Nhập nội dung bước này.')).toBeInTheDocument()
  })

  it('submits the chosen roles, then goes to the new post with a success flag', async () => {
    const user = userEvent.setup()
    posts.create.mockResolvedValue({ id: 42 })
    const router = renderPage()
    await fillValid(user, { primary: false })
    await user.click(screen.getByLabelText('Tùy khẩu vị, nguyên liệu 1'))
    expect(screen.getByLabelText('Định lượng 1')).toBeDisabled()
    await user.click(screen.getByLabelText('Tùy khẩu vị, nguyên liệu 1'))
    const primary = screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 1' })
    await user.tab()
    expect(primary).toHaveFocus()
    await user.keyboard(' ')
    expect(primary).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Thêm nguyên liệu' }))
    await user.type(screen.getByLabelText('Tên nguyên liệu 2'), 'Muối')
    await user.click(screen.getByLabelText('Tùy khẩu vị, nguyên liệu 2'))
    expect(screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 2' })).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))
    expect(await screen.findByText('chi tiết bài')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/posts/42')
    expect(router.state.location.state).toEqual({ posted: true })
    expect(posts.create).toHaveBeenCalledWith(
      {
        dishId: 3, title: 'Phở bò nhà làm',
        ingredients: [
          { name: 'Xương bò', quantity: 1.5, unit: 'kg', toTaste: false, role: 'PRIMARY' },
          { name: 'Muối', quantity: null, unit: null, toTaste: true, role: 'SECONDARY' },
        ],
        steps: [{ content: 'Ninh xương' }],
      },
      expect.any(Object),
    )
  })

  it('blocks an otherwise valid recipe without a selected primary ingredient', async () => {
    const user = userEvent.setup()
    renderPage()
    await fillValid(user, { primary: false })
    const group = screen.getByRole('group', { name: 'Nguyên liệu' })
    expect(group).toHaveAccessibleDescription('Đánh dấu nguyên liệu chính để hệ thống gợi ý món chính xác hơn.')
    expect(within(group).getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 1' })).not.toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))

    const error = within(group).getByRole('alert')
    expect(error).toHaveTextContent('Chọn ít nhất một nguyên liệu chính.')
    await waitFor(() => expect(error).toHaveFocus())
    expect(posts.create).not.toHaveBeenCalled()
  })

  it('shows the backend ingredients error in the group and preserves input and selection', async () => {
    const user = userEvent.setup()
    posts.create.mockRejectedValue(parseApiError(400, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Công thức phải có ít nhất một nguyên liệu chính',
        details: [{ field: 'ingredients', message: 'Chọn ít nhất một nguyên liệu có role PRIMARY' }],
      },
    }))
    renderPage()
    await fillValid(user)
    await user.type(screen.getByLabelText('Nội dung (không bắt buộc)'), 'Cách nấu tại nhà')
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))

    const group = screen.getByRole('group', { name: 'Nguyên liệu' })
    const error = await within(group).findByRole('alert')
    expect(error).toHaveTextContent('Chọn ít nhất một nguyên liệu có role PRIMARY')
    await waitFor(() => expect(error).toHaveFocus())
    expect(screen.getByLabelText('Món ăn')).toHaveValue('3')
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Phở bò nhà làm')
    expect(screen.getByLabelText('Nội dung (không bắt buộc)')).toHaveValue('Cách nấu tại nhà')
    expect(screen.getByLabelText('Tên nguyên liệu 1')).toHaveValue('Xương bò')
    expect(screen.getByLabelText('Định lượng 1')).toHaveValue('1,5')
    expect(screen.getByLabelText('Đơn vị 1')).toHaveValue('kg')
    expect(screen.getByLabelText('Bước 1')).toHaveValue('Ninh xương')
    expect(within(group).getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 1' })).toBeChecked()
    expect(posts.create).toHaveBeenCalledTimes(1)
  })

  it('keeps checked and unchecked roles attached to their respective rows after removing a primary', async () => {
    const user = userEvent.setup()
    renderPage()
    const addIngredient = screen.getByRole('button', { name: 'Thêm nguyên liệu' })
    await user.click(addIngredient)
    await user.click(addIngredient)
    await user.click(screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 1' }))
    await user.type(screen.getByLabelText('Tên nguyên liệu 2'), 'Muối')
    await user.type(screen.getByLabelText('Tên nguyên liệu 3'), 'Xương bò')
    await user.click(screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 3' }))

    await user.click(screen.getByRole('button', { name: 'Xóa nguyên liệu 1' }))

    expect(screen.getByLabelText('Tên nguyên liệu 1')).toHaveValue('Muối')
    expect(screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 1' })).not.toBeChecked()
    expect(screen.getByLabelText('Tên nguyên liệu 2')).toHaveValue('Xương bò')
    expect(screen.getByRole('checkbox', { name: 'Nguyên liệu chính, dòng 2' })).toBeChecked()
  })

  it('shows 400 field errors under the matching inputs and keeps the data', async () => {
    const user = userEvent.setup()
    posts.create.mockRejectedValue(new ApiError({
      status: 400, code: 'VALIDATION_ERROR', message: 'sai',
      fields: { 'ingredients[0].quantity': 'Định lượng phải là số lớn hơn 0', title: 'Tiêu đề quá ngắn' },
    }))
    renderPage()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))
    expect(await screen.findByText('Định lượng phải là số lớn hơn 0')).toBeInTheDocument()
    expect(screen.getByLabelText('Định lượng 1')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Phở bò nhà làm')
    expect(screen.getByLabelText('Bước 1')).toHaveValue('Ninh xương')
  })

  it('keeps all data and shows an alert on server error', async () => {
    const user = userEvent.setup()
    posts.create.mockRejectedValue(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'Máy chủ lỗi' }))
    renderPage()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ lỗi')
    expect(screen.getByLabelText('Tên nguyên liệu 1')).toHaveValue('Xương bò')
    expect(screen.getByRole('button', { name: 'Đăng bài' })).toBeEnabled()
  })

  it('on 401 opens a re-login dialog, then resubmits without retyping', async () => {
    const user = userEvent.setup()
    posts.create.mockRejectedValueOnce(new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'hết hạn' }))
    posts.create.mockResolvedValueOnce({ id: 9 })
    signIn.mockResolvedValue()
    const router = renderPage()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))
    const dialog = await screen.findByRole('dialog', { name: 'Đăng nhập lại để đăng bài' })
    expect(dialog).toBeInTheDocument()
    const mockPassword = 'x'.repeat(12)
    await user.type(screen.getByLabelText('Email'), 'a@b.vn')
    await user.type(screen.getByLabelText('Mật khẩu'), mockPassword)
    await user.click(screen.getByRole('button', { name: 'Đăng nhập và đăng bài' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/posts/9'))
    expect(signIn).toHaveBeenCalledWith({ email: expect.any(String), password: mockPassword })
    expect(posts.create).toHaveBeenCalledTimes(2)
    expect(posts.create.mock.calls[1][0]).toEqual(posts.create.mock.calls[0][0])
  })

  it('keeps the form when the re-login dialog is cancelled', async () => {
    const user = userEvent.setup()
    posts.create.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'hết hạn' }))
    renderPage()
    await fillValid(user)
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))
    await user.click(await screen.findByRole('button', { name: 'Để sau' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Phở bò nhà làm')
  })

  it('searches dishes through the API with the typed text', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByRole('option', { name: 'Phở bò' })
    await user.type(screen.getByLabelText('Tìm món ăn'), 'bún')
    await waitFor(() => expect(dishes.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'bún', limit: 20 })))
  })

  it('adds and removes ingredient and step rows (at least one remains)', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Thêm nguyên liệu' }))
    expect(screen.getByLabelText('Tên nguyên liệu 2')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Xóa nguyên liệu 2' }))
    expect(screen.queryByLabelText('Tên nguyên liệu 2')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Xóa nguyên liệu 1' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Thêm bước' }))
    expect(screen.getByLabelText('Bước 2')).toBeInTheDocument()
  })

  it('asks before leaving with unsent data, and lets the user stay', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const router = renderPage()
    await user.type(screen.getByLabelText('Tiêu đề'), 'Dở dang')
    await user.click(screen.getByRole('link', { name: 'rời trang' }))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(router.state.location.pathname).toBe('/posts/new')
    confirm.mockReturnValue(true)
    await user.click(screen.getByRole('link', { name: 'rời trang' }))
    expect(await screen.findByText('bảng tin')).toBeInTheDocument()
  })

  it('does not warn when the form is empty', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm')
    renderPage()
    await user.click(screen.getByRole('link', { name: 'rời trang' }))
    expect(await screen.findByText('bảng tin')).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()
  })

  it('saves a partial draft, updates it on subsequent clicks, and clears dirty state', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm')
    drafts.create.mockResolvedValue({ id: 95, type: 'RECIPE', data: { title: 'Nháp phở' }, updatedAt: '2026-12-16T05:00:00Z' })
    drafts.update.mockResolvedValue({ id: 95, type: 'RECIPE', data: { title: 'Nháp phở 2' }, updatedAt: '2026-12-16T05:01:00Z' })
    renderPage()

    // Form rỗng -> báo lỗi nhẹ và không gọi API.
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nhập ít nhất một thông tin trước khi lưu nháp.')
    expect(drafts.create).not.toHaveBeenCalled()

    // Chỉ nhập tiêu đề -> vẫn lưu nháp được.
    await user.type(screen.getByLabelText('Tiêu đề'), 'Nháp phở')
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await screen.findByText('Đã lưu bản nháp.')).toBeInTheDocument()
    expect(drafts.create).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Xem bản nháp của tôi' })).toHaveAttribute('href', '/me/drafts')

    // Lưu lần 2 gọi update cùng id 95.
    await user.type(screen.getByLabelText('Tiêu đề'), ' 2')
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await screen.findByText('Đã cập nhật bản nháp.')).toBeInTheDocument()
    expect(drafts.update).toHaveBeenCalledWith('95', expect.objectContaining({ title: 'Nháp phở 2' }), expect.any(Object))

    // Rời trang sau khi đã lưu nháp -> không hiện confirm.
    await user.click(screen.getByRole('link', { name: 'rời trang' }))
    expect(await screen.findByText('bảng tin')).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()
  })

  it('preserves input when saving a draft fails', async () => {
    const user = userEvent.setup()
    drafts.create.mockRejectedValueOnce(new ApiError({ status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'too large' }))
    renderPage()
    await user.type(screen.getByLabelText('Tiêu đề'), 'Nháp dài')
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Nội dung quá lớn/)
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Nháp dài')

    drafts.create.mockRejectedValueOnce(new ApiError({ status: 404, code: 'NOT_FOUND', message: 'not found' }))
    await user.click(screen.getByRole('button', { name: 'Lưu nháp' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Chức năng bản nháp chưa sẵn sàng trên máy chủ/)
  })

  it('loads an existing draft via ?draft=:id and publishes via drafts.update + drafts.publish', async () => {
    const user = userEvent.setup()
    drafts.get.mockResolvedValue({
      id: 95,
      type: 'RECIPE',
      updatedAt: '2026-12-16T05:00:00Z',
      data: {
        dishId: 3,
        dishName: null,
        title: 'Phở bò từ nháp',
        content: 'Nước dùng ngọt',
        ingredients: [{ ingredientId: null, name: 'Xương bò', quantity: 1, unit: 'kg', toTaste: false, role: 'PRIMARY' }],
        steps: [{ order: 1, content: 'Ninh xương' }],
      },
    })
    drafts.update.mockResolvedValue({ id: 95 })
    drafts.publish.mockResolvedValue({ id: 200 })
    const router = renderPage('/posts/new?draft=95')

    expect(await screen.findByRole('heading', { level: 1, name: 'Chỉnh sửa bản nháp' })).toBeInTheDocument()
    expect(screen.getByLabelText('Tiêu đề')).toHaveValue('Phở bò từ nháp')
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }))

    expect(await screen.findByText('chi tiết bài')).toBeInTheDocument()
    expect(drafts.update).toHaveBeenCalledWith('95', expect.objectContaining({ title: 'Phở bò từ nháp' }), expect.any(Object))
    expect(drafts.publish).toHaveBeenCalledWith('95', expect.any(Object))
    expect(posts.create).not.toHaveBeenCalled()
    expect(router.state.location.pathname).toBe('/posts/200')
    expect(router.state.location.state).toEqual({ posted: true })
  })

  it('shows unavailable state when opening a missing or foreign draft (404)', async () => {
    drafts.get.mockRejectedValue(new ApiError({ status: 404, code: 'NOT_FOUND', message: 'not found' }))
    renderPage('/posts/new?draft=999')
    expect(await screen.findByText('Không tìm thấy bản nháp')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Về danh sách bản nháp' })).toHaveAttribute('href', '/me/drafts')
  })
})
