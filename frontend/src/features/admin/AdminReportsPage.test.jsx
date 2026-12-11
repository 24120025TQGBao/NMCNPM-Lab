import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { parseApiError } from '../../lib/api/errors'
import { renderRoutes } from '../../test/renderWithAuth'
import { RequireRole } from '../auth/RequireRole'
import AdminReportsPage from './AdminReportsPage'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  admin: { listReports: vi.fn(), resolveReport: vi.fn(), setUserStatus: vi.fn() },
}))
const { admin } = await import('../../lib/api')

const ME = '99999999-9999-4999-8999-999999999999'
const AUTHOR = '44444444-4444-4444-8444-444444444444'
const adminAuth = { status: 'member', isAuthenticated: true, user: { id: ME }, profile: { vai_tro: 'ADMIN' } }

const report = (id, overrides = {}) => ({
  id, targetType: 'POST', targetId: 50 + id, targetAuthorId: AUTHOR, reason: `Lý do ${id}`, status: 'PENDING', reporterId: 'r',
  resolvedBy: null, resolvedAt: null, resolutionReason: null, createdAt: '2026-12-07T01:00:00.000Z', ...overrides,
})
const pageOf = (items, total = items.length) => ({ data: items, meta: { page: 1, limit: 20, total } })
const apiError = (status, body) => parseApiError(status, body)
const deferred = () => {
  let resolve
  const promise = new Promise((r) => { resolve = r })
  return { promise, resolve }
}

function renderPage(authValue = adminAuth) {
  return renderRoutes(
    [
      { path: '/login', element: <p>trang đăng nhập</p> },
      { path: '/posts/:id', element: <p>chi tiết bài</p> },
      { element: <RequireRole role="ADMIN" />, children: [{ path: '/admin/reports', element: <AdminReportsPage /> }] },
    ],
    { authValue, initialEntry: '/admin/reports' },
  )
}

const row = (id) => screen.getByRole('listitem', { name: `Báo cáo #${id}` })
const dialog = () => screen.getByRole('dialog')
const typeReason = (user, text) => user.type(within(dialog()).getByLabelText('Lý do (bắt buộc)'), text)

beforeEach(() => {
  admin.listReports.mockReset()
  admin.resolveReport.mockReset()
  admin.setUserStatus.mockReset()
})

describe('AdminReportsPage list', () => {
  it('shows pending reports by default with a link to the post or the comment code, and no content excerpt', async () => {
    admin.listReports.mockResolvedValue(pageOf([report(2, { targetType: 'COMMENT', targetId: 302 }), report(1)]))
    renderPage()
    expect(await screen.findByRole('list', { name: 'Danh sách báo cáo' })).toBeInTheDocument()
    expect(admin.listReports).toHaveBeenCalledWith(expect.objectContaining({ status: 'PENDING', page: 1 }))
    const postRow = row(1)
    expect(within(postRow).getByRole('link', { name: 'Xem bài viết #51' })).toHaveAttribute('href', '/posts/51')
    expect(within(postRow).getByText('Lý do 1')).toBeInTheDocument()
    const commentRow = row(2)
    expect(within(commentRow).getByText('Mã bình luận: 302')).toBeInTheDocument()
    expect(within(commentRow).queryByRole('link')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Chờ xử lý' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows an empty state', async () => {
    admin.listReports.mockResolvedValue(pageOf([]))
    renderPage()
    expect(await screen.findByText('Không có báo cáo nào')).toBeInTheDocument()
  })

  it('shows a retryable error on 500', async () => {
    admin.listReports.mockRejectedValueOnce(apiError(500, null)).mockResolvedValueOnce(pageOf([report(1)]))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ đang gặp sự cố')
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('listitem', { name: 'Báo cáo #1' })).toBeInTheDocument()
  })

  it('shows "no permission" on 403', async () => {
    admin.listReports.mockRejectedValue(apiError(403, { error: { code: 'FORBIDDEN', message: '' } }))
    renderPage()
    expect(await screen.findByText('Bạn không có quyền xem báo cáo')).toBeInTheDocument()
  })

  it('sends the admin to login with redirectTo on 401', async () => {
    admin.listReports.mockRejectedValue(apiError(401, { error: { code: 'UNAUTHORIZED', message: '' } }))
    const router = renderPage()
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/admin/reports')
  })

  it('filters by status and sends no status for "Tất cả"', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([report(1)]))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(screen.getByRole('button', { name: 'Tất cả' }))
    await waitFor(() => expect(admin.listReports).toHaveBeenLastCalledWith(expect.objectContaining({ status: undefined, page: 1 })))
    await user.click(screen.getByRole('button', { name: 'Đã xử lý' }))
    await waitFor(() => expect(admin.listReports).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'RESOLVED' })))
    await user.click(screen.getByRole('button', { name: 'Đã bỏ qua' }))
    await waitFor(() => expect(admin.listReports).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'DISMISSED' })))
  })

  it('paginates by meta.total and resets to page 1 when the filter changes', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([report(1)], 45))
    renderPage()
    expect(await screen.findByText('Trang 1 / 3 · 45 báo cáo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Trang sau' }))
    await waitFor(() => expect(admin.listReports).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })))
    expect(await screen.findByText('Trang 2 / 3 · 45 báo cáo')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Tất cả' }))
    await waitFor(() => expect(admin.listReports).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, status: undefined })))
  })
})

describe('AdminReportsPage resolve and dismiss', () => {
  it('requires a reason and does not call the API without one', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([report(1)]))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Ẩn nội dung' }))
    await user.type(within(dialog()).getByLabelText('Lý do (bắt buộc)'), '   ')
    await user.click(within(dialog()).getByRole('button', { name: 'Ẩn nội dung' }))
    expect(await within(dialog()).findByText('Nhập lý do xử lý.')).toBeInTheDocument()
    expect(admin.resolveReport).not.toHaveBeenCalled()
  })

  it('hides content and reloads the count for all reports of the target', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValueOnce(pageOf([report(2, { targetId: 51 }), report(1)]))
      .mockResolvedValueOnce(pageOf([]))
    admin.resolveReport.mockResolvedValue({ id: 1, status: 'RESOLVED' })
    renderPage()
    expect(await screen.findByText('Trang 1 / 1 · 2 báo cáo')).toBeInTheDocument()
    await user.click(within(row(1)).getByRole('button', { name: 'Ẩn nội dung' }))
    await typeReason(user, 'Đã xác minh vi phạm')
    await user.click(within(dialog()).getByRole('button', { name: 'Ẩn nội dung' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(admin.resolveReport).toHaveBeenCalledWith(1, { decision: 'RESOLVED', reason: 'Đã xác minh vi phạm' })
    expect(await screen.findByText('Không có báo cáo nào')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Đã ẩn nội dung của báo cáo #1.')
    expect(admin.listReports).toHaveBeenCalledTimes(2)
  })

  it('dismisses: sends DISMISSED and updates the row in place under "Tất cả"', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValueOnce(pageOf([report(2), report(1)]))
      .mockResolvedValueOnce(pageOf([report(2), report(1)]))
      .mockResolvedValueOnce(pageOf([report(2, { status: 'DISMISSED', resolutionReason: 'Không vi phạm' }), report(1)]))
    admin.resolveReport.mockResolvedValue({ id: 2, status: 'DISMISSED' })
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(screen.getByRole('button', { name: 'Tất cả' }))
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(2)).getByRole('button', { name: 'Bỏ qua' }))
    await typeReason(user, 'Không vi phạm')
    await user.click(within(dialog()).getByRole('button', { name: 'Bỏ qua báo cáo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(admin.resolveReport).toHaveBeenCalledWith(2, { decision: 'DISMISSED', reason: 'Không vi phạm' })
    const updated = row(2)
    expect(await within(updated).findByText('Đã bỏ qua')).toBeInTheDocument()
    expect(within(updated).getByText(/Không vi phạm/)).toBeInTheDocument()
    expect(within(updated).queryByRole('button', { name: 'Ẩn nội dung' })).not.toBeInTheDocument()
    expect(within(row(1)).getByRole('button', { name: 'Ẩn nội dung' })).toBeInTheDocument()
    expect(screen.getByText('Trang 1 / 1 · 2 báo cáo')).toBeInTheDocument()
  })

  it('reloads when the last row of the page is removed but other pages remain', async () => {
    const user = userEvent.setup()
    admin.listReports
      .mockResolvedValueOnce(pageOf([report(1)], 21))
      .mockResolvedValueOnce(pageOf([report(3), report(2)], 20))
    admin.resolveReport.mockResolvedValue({ id: 1, status: 'DISMISSED' })
    renderPage()
    await screen.findByText('Trang 1 / 2 · 21 báo cáo')
    await user.click(within(row(1)).getByRole('button', { name: 'Bỏ qua' }))
    await typeReason(user, 'ok')
    await user.click(within(dialog()).getByRole('button', { name: 'Bỏ qua báo cáo' }))
    expect(await screen.findByText('Trang 1 / 1 · 20 báo cáo')).toBeInTheDocument()
    expect(admin.listReports).toHaveBeenCalledTimes(2)
  })

  it('disables both dialog buttons while sending and never sends twice', async () => {
    const user = userEvent.setup()
    const pending = deferred()
    admin.listReports.mockResolvedValue(pageOf([report(1)]))
    admin.resolveReport.mockReturnValue(pending.promise)
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Ẩn nội dung' }))
    await typeReason(user, 'Vi phạm')
    await user.click(within(dialog()).getByRole('button', { name: 'Ẩn nội dung' }))
    const confirm = await within(dialog()).findByRole('button', { name: 'Đang gửi…' })
    expect(confirm).toBeDisabled()
    expect(within(dialog()).getByRole('button', { name: 'Hủy' })).toBeDisabled()
    await user.click(confirm)
    await user.keyboard('{Escape}')
    expect(admin.resolveReport).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    pending.resolve({ id: 1, status: 'RESOLVED' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows "không có quyền" on 403 and keeps the dialog open for a retry', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([report(1)]))
    admin.resolveReport.mockRejectedValue(apiError(403, { error: { code: 'FORBIDDEN', message: '' } }))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Bỏ qua' }))
    await typeReason(user, 'ok')
    await user.click(within(dialog()).getByRole('button', { name: 'Bỏ qua báo cáo' }))
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Bạn không có quyền thực hiện thao tác này.')
    expect(within(dialog()).getByRole('button', { name: 'Bỏ qua báo cáo' })).toBeEnabled()
  })

  it('on 409 after another admin processed the target, reloads the list', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValueOnce(pageOf([report(1)]))
      .mockResolvedValueOnce(pageOf([]))
    admin.resolveReport.mockRejectedValue(apiError(409, { error: { code: 'REPORT_ALREADY_PROCESSED', message: '' } }))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Ẩn nội dung' }))
    await typeReason(user, 'Vi phạm')
    await user.click(within(dialog()).getByRole('button', { name: 'Ẩn nội dung' }))
    expect(await screen.findByText('Báo cáo đã được xử lý hoặc không còn. Danh sách đã được tải lại.')).toBeInTheDocument()
    expect(await screen.findByText('Không có báo cáo nào')).toBeInTheDocument()
    expect(admin.listReports).toHaveBeenCalledTimes(2)
  })

  it('on 404 while dismissing, tells the admin the report is gone and reloads the list', async () => {
    const user = userEvent.setup()
    admin.listReports
      .mockResolvedValueOnce(pageOf([report(1)]))
      .mockResolvedValueOnce(pageOf([]))
    admin.resolveReport.mockRejectedValue(apiError(404, { error: { code: 'NOT_FOUND', message: '' } }))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Bỏ qua' }))
    await typeReason(user, 'ok')
    await user.click(within(dialog()).getByRole('button', { name: 'Bỏ qua báo cáo' }))
    expect(await screen.findByText('Báo cáo đã được xử lý hoặc không còn. Danh sách đã được tải lại.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Không có báo cáo nào')).toBeInTheDocument()
    expect(admin.listReports).toHaveBeenCalledTimes(2)
  })

  it('shows the server field error under the reason on 400', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([report(1)]))
    admin.resolveReport.mockRejectedValue(apiError(400, {
      error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details: [{ field: 'reason', message: 'Lý do quá ngắn' }] },
    }))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Bỏ qua' }))
    await typeReason(user, 'a')
    await user.click(within(dialog()).getByRole('button', { name: 'Bỏ qua báo cáo' }))
    expect(await within(dialog()).findByText('Lý do quá ngắn')).toBeInTheDocument()
  })

  it('shows "thử lại" on 500', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([report(1)]))
    admin.resolveReport.mockRejectedValue(apiError(500, null))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Bỏ qua' }))
    await typeReason(user, 'ok')
    await user.click(within(dialog()).getByRole('button', { name: 'Bỏ qua báo cáo' }))
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Hãy thử lại')
  })

  it('cancelling closes the dialog without calling the API', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([report(1)]))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Ẩn nội dung' }))
    await user.click(within(dialog()).getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(admin.resolveReport).not.toHaveBeenCalled()
  })
})

describe('AdminReportsPage lock author', () => {
  async function openLock(user, items = [report(1)]) {
    admin.listReports.mockResolvedValue(pageOf(items))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    await user.click(within(row(1)).getByRole('button', { name: 'Khóa tác giả' }))
  }

  it('locks the author from target_author_id even when the target is hidden', async () => {
    const user = userEvent.setup()
    admin.setUserStatus.mockResolvedValue({ id: AUTHOR, status: 'LOCKED' })
    await openLock(user)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await typeReason(user, 'Vi phạm quy định')
    await user.click(within(dialog()).getByRole('button', { name: 'Khóa tài khoản' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(admin.setUserStatus).toHaveBeenCalledWith(AUTHOR, { status: 'LOCKED', reason: 'Vi phạm quy định' })
  })

  it('supports COMMENT authors and disables a report without an author', async () => {
    const user = userEvent.setup()
    admin.listReports.mockResolvedValue(pageOf([
      report(1, { targetType: 'COMMENT', targetId: 302 }),
      report(2, { targetAuthorId: null }),
    ]))
    renderPage()
    await screen.findByRole('list', { name: 'Danh sách báo cáo' })
    expect(within(row(1)).getByRole('button', { name: 'Khóa tác giả' })).toBeEnabled()
    expect(within(row(2)).getByRole('button', { name: 'Khóa tác giả' })).toBeDisabled()
    await user.click(within(row(1)).getByRole('button', { name: 'Khóa tác giả' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('refuses to lock your own account', async () => {
    const user = userEvent.setup()
    await openLock(user, [report(1, { targetAuthorId: ME })])
    expect(await screen.findByText('Bạn không thể khóa chính tài khoản của mình.')).toBeInTheDocument()
    expect(within(dialog()).getByRole('button', { name: 'Khóa tài khoản' })).toBeDisabled()
    expect(admin.setUserStatus).not.toHaveBeenCalled()
  })

  it('shows a clear message when the server rejects the lock with 400', async () => {
    const user = userEvent.setup()
    admin.setUserStatus.mockRejectedValue(apiError(400, { error: { code: 'VALIDATION_ERROR', message: 'Không thể tự khóa', details: [] } }))
    await openLock(user)
    await typeReason(user, 'x')
    await user.click(within(dialog()).getByRole('button', { name: 'Khóa tài khoản' }))
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('không thể tự khóa chính mình')
  })

  it('on 500 asks the admin to resend and does not retry by itself', async () => {
    const user = userEvent.setup()
    admin.setUserStatus.mockRejectedValueOnce(apiError(500, null)).mockResolvedValueOnce({ id: AUTHOR, status: 'LOCKED' })
    await openLock(user)
    await typeReason(user, 'Vi phạm')
    await user.click(within(dialog()).getByRole('button', { name: 'Khóa tài khoản' }))
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Chưa đồng bộ xong, hãy gửi lại.')
    expect(admin.setUserStatus).toHaveBeenCalledTimes(1)
    await user.click(within(dialog()).getByRole('button', { name: 'Khóa tài khoản' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(admin.setUserStatus).toHaveBeenCalledTimes(2)
  })
})

describe('AdminReportsPage unlock by id', () => {
  const fill = async (user, id, reason) => {
    admin.listReports.mockResolvedValue(pageOf([]))
    renderPage()
    await screen.findByText('Không có báo cáo nào')
    if (id) await user.type(screen.getByLabelText('Mã tài khoản (UUID)'), id)
    if (reason) await user.type(screen.getByLabelText('Lý do (bắt buộc)'), reason)
    await user.click(screen.getByRole('button', { name: 'Mở khóa' }))
  }

  it('validates the UUID and the reason before calling the API', async () => {
    const user = userEvent.setup()
    await fill(user, 'abc', '')
    expect(await screen.findByText(/Mã tài khoản phải là UUID/)).toBeInTheDocument()
    expect(screen.getByText('Nhập lý do xử lý.')).toBeInTheDocument()
    expect(admin.setUserStatus).not.toHaveBeenCalled()
  })

  it('unlocks with status ACTIVE and clears the form', async () => {
    const user = userEvent.setup()
    admin.setUserStatus.mockResolvedValue({ id: AUTHOR, status: 'ACTIVE' })
    await fill(user, AUTHOR, 'Khiếu nại đúng')
    expect(await screen.findByText('Đã mở khóa tài khoản.')).toBeInTheDocument()
    expect(admin.setUserStatus).toHaveBeenCalledWith(AUTHOR, { status: 'ACTIVE', reason: 'Khiếu nại đúng' })
    expect(screen.getByLabelText('Mã tài khoản (UUID)')).toHaveValue('')
  })

  it('shows 404 and 500 messages and keeps the input', async () => {
    const user = userEvent.setup()
    admin.setUserStatus.mockRejectedValueOnce(apiError(404, { error: { code: 'NOT_FOUND', message: '' } }))
    await fill(user, AUTHOR, 'lý do')
    expect(await screen.findByText('Không tìm thấy tài khoản này.')).toBeInTheDocument()
    expect(screen.getByLabelText('Mã tài khoản (UUID)')).toHaveValue(AUTHOR)
    admin.setUserStatus.mockRejectedValueOnce(apiError(500, null))
    await user.click(screen.getByRole('button', { name: 'Mở khóa' }))
    expect(await screen.findByText('Chưa đồng bộ xong, hãy gửi lại.')).toBeInTheDocument()
    expect(admin.setUserStatus).toHaveBeenCalledTimes(2)
  })
})

describe('AdminReportsPage access', () => {
  it('does not render for a USER and never calls the API', () => {
    renderPage({ status: 'member', isAuthenticated: true, user: { id: ME }, profile: { vai_tro: 'USER' } })
    expect(screen.getByText('Bạn không có quyền truy cập')).toBeInTheDocument()
    expect(admin.listReports).not.toHaveBeenCalled()
  })

  it('sends a guest to login', async () => {
    renderPage({ status: 'guest' })
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(admin.listReports).not.toHaveBeenCalled()
  })
})
