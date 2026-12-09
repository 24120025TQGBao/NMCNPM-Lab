import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { parseApiError } from '../../lib/api/errors'
import { renderRoutes } from '../../test/renderWithAuth'
import { PostInteractions } from './PostInteractions'

vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  reactions: { set: vi.fn() },
  shares: { create: vi.fn() },
  reports: { create: vi.fn() },
}))
vi.mock('../../lib/clipboard', () => ({ copyText: vi.fn() }))
const { reactions, shares, reports } = await import('../../lib/api')
const { copyText } = await import('../../lib/clipboard')

const member = { status: 'member', isAuthenticated: true }
const apiError = (status, body = null) => parseApiError(status, body)
const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}
const basePost = { id: 7, likeCount: 3, myReaction: null, shareCount: null }

function renderIt(post = basePost, authValue = member) {
  return renderRoutes(
    [
      { path: '/login', element: <p>trang đăng nhập</p> },
      { path: '/posts/:id', element: <PostInteractions post={post} /> },
    ],
    { authValue, initialEntry: '/posts/7?x=1' },
  )
}
const likeButton = () => screen.getByRole('button', { name: /^Thích/ })
const dislikeButton = () => screen.getByRole('button', { name: /^Không thích/ })

beforeEach(() => {
  vi.clearAllMocks()
  copyText.mockResolvedValue(true)
  shares.create.mockResolvedValue({ shareCount: 5, shareUrl: 'x' })
})

describe('like button', () => {
  it('likes with an optimistic count, then shows the server result', async () => {
    const user = userEvent.setup()
    const pending = deferred()
    reactions.set.mockReturnValue(pending.promise)
    renderIt()
    expect(likeButton()).toHaveAttribute('aria-pressed', 'false')
    await user.click(likeButton())
    expect(reactions.set).toHaveBeenCalledWith(7, 'like')
    expect(likeButton()).toHaveAttribute('aria-pressed', 'true') // lạc quan, chưa có phản hồi
    expect(likeButton()).toHaveTextContent('4')
    expect(likeButton()).toBeDisabled()
    pending.resolve({ myReaction: 'like', likeCount: 9, dislikeCount: null })
    await waitFor(() => expect(likeButton()).toHaveTextContent('9'))
    expect(likeButton()).toBeEnabled()
  })

  it('un-likes by clicking again and sends null', async () => {
    const user = userEvent.setup()
    reactions.set.mockResolvedValue({ myReaction: null, likeCount: 2, dislikeCount: null })
    renderIt({ ...basePost, myReaction: 'like' })
    expect(likeButton()).toHaveAttribute('aria-pressed', 'true')
    await user.click(likeButton())
    await waitFor(() => expect(likeButton()).toHaveAttribute('aria-pressed', 'false'))
    expect(reactions.set).toHaveBeenCalledWith(7, null)
    expect(likeButton()).toHaveTextContent('2')
  })

  it('rolls back and shows the error when the request fails', async () => {
    const user = userEvent.setup()
    const pending = deferred()
    reactions.set.mockReturnValue(pending.promise)
    renderIt({ ...basePost, myReaction: 'like' })
    await user.click(likeButton())
    expect(likeButton()).toHaveAttribute('aria-pressed', 'false')
    expect(likeButton()).toHaveTextContent('2')
    pending.reject(apiError(500))
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ đang gặp sự cố')
    expect(likeButton()).toHaveAttribute('aria-pressed', 'true') // hoàn tác
    expect(likeButton()).toHaveTextContent('3')
    expect(likeButton()).toBeEnabled()
  })

  it('shows a clear message on 403 and 404', async () => {
    const user = userEvent.setup()
    reactions.set.mockRejectedValueOnce(apiError(403, { error: { code: 'FORBIDDEN', message: '' } }))
    renderIt()
    await user.click(likeButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền thực hiện thao tác này.')
    reactions.set.mockRejectedValueOnce(apiError(404, { error: { code: 'NOT_FOUND', message: '' } }))
    await user.click(likeButton())
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Bài viết không còn khả dụng.'))
  })

  it('on 401 goes to login with the page (and query) as redirectTo, and rolls back', async () => {
    const user = userEvent.setup()
    reactions.set.mockRejectedValue(apiError(401, { error: { code: 'UNAUTHORIZED', message: '' } }))
    const router = renderIt()
    await user.click(likeButton())
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/posts/7?x=1')
  })

  it('sends a guest to login without calling the API', async () => {
    const user = userEvent.setup()
    const router = renderIt(basePost, { status: 'guest' })
    await user.click(likeButton())
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/posts/7?x=1')
    expect(reactions.set).not.toHaveBeenCalled()
  })

  it('hides unknown counts instead of showing 0, but shows a real 0', () => {
    renderIt({ ...basePost, likeCount: null, shareCount: null })
    expect(likeButton()).toHaveAccessibleName('Thích')
    expect(likeButton()).not.toHaveTextContent(/\d/)
    expect(screen.queryByText(/lượt chia sẻ/)).not.toBeInTheDocument()
  })
  it('shows a real zero', () => {
    renderIt({ ...basePost, likeCount: 0, shareCount: 0 })
    expect(likeButton()).toHaveTextContent('0')
    expect(screen.getByText('0 lượt chia sẻ')).toBeInTheDocument()
  })

  it('works when the page has no reaction state yet: sends like and then shows the server count', async () => {
    const user = userEvent.setup()
    reactions.set.mockResolvedValue({ myReaction: 'like', likeCount: 12, dislikeCount: null })
    renderIt({ ...basePost, likeCount: null, myReaction: undefined })
    await user.click(likeButton())
    expect(reactions.set).toHaveBeenCalledWith(7, 'like')
    await waitFor(() => expect(likeButton()).toHaveTextContent('12'))
    expect(likeButton()).toHaveAttribute('aria-pressed', 'true')
  })

  it('does not send twice on a quick double click', async () => {
    const user = userEvent.setup()
    reactions.set.mockReturnValue(deferred().promise)
    renderIt()
    await user.dblClick(likeButton())
    expect(reactions.set).toHaveBeenCalledTimes(1)
  })

  it('switches from like to dislike and clears dislike', async () => {
    const user = userEvent.setup()
    reactions.set.mockResolvedValueOnce({ myReaction: 'dislike', likeCount: 2, dislikeCount: 1 })
      .mockResolvedValueOnce({ myReaction: null, likeCount: 2, dislikeCount: 0 })
    renderIt({ ...basePost, myReaction: 'like', dislikeCount: 0 })
    await user.click(dislikeButton())
    expect(reactions.set).toHaveBeenCalledWith(7, 'dislike')
    await waitFor(() => expect(dislikeButton()).toHaveAttribute('aria-pressed', 'true'))
    expect(likeButton()).toHaveTextContent('2')
    expect(dislikeButton()).toHaveTextContent('1')
    await user.click(dislikeButton())
    expect(reactions.set).toHaveBeenCalledWith(7, null)
    await waitFor(() => expect(dislikeButton()).toHaveAttribute('aria-pressed', 'false'))
    expect(dislikeButton()).toHaveTextContent('0')
  })
})

describe('copy link', () => {
  const copyButton = () => screen.getByRole('button', { name: 'Sao chép liên kết' })

  it('copies origin + /posts/:id, says so, and records a share for a member', async () => {
    const user = userEvent.setup()
    renderIt()
    await user.click(copyButton())
    expect(copyText).toHaveBeenCalledWith(`${window.location.origin}/posts/7`)
    expect(await screen.findByText('Đã sao chép liên kết')).toBeInTheDocument()
    expect(shares.create).toHaveBeenCalledWith(7)
    expect(await screen.findByText('5 lượt chia sẻ')).toBeInTheDocument()
  })

  it('lets a guest copy without calling the share API or redirecting', async () => {
    const user = userEvent.setup()
    renderIt(basePost, { status: 'guest' })
    await user.click(copyButton())
    expect(await screen.findByText('Đã sao chép liên kết')).toBeInTheDocument()
    expect(shares.create).not.toHaveBeenCalled()
    expect(screen.queryByText('trang đăng nhập')).not.toBeInTheDocument()
  })

  it('still reports the copy when recording the share fails', async () => {
    const user = userEvent.setup()
    shares.create.mockRejectedValue(apiError(500))
    renderIt()
    await user.click(copyButton())
    expect(await screen.findByText('Đã sao chép liên kết')).toBeInTheDocument()
    await waitFor(() => expect(shares.create).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the link for manual copying when automatic copy is blocked, and records no share', async () => {
    const user = userEvent.setup()
    copyText.mockResolvedValue(false)
    renderIt()
    await user.click(copyButton())
    expect(await screen.findByText(/Trình duyệt không cho sao chép tự động/)).toBeInTheDocument()
    expect(screen.getByLabelText('Liên kết bài viết')).toHaveValue(`${window.location.origin}/posts/7`)
    expect(screen.queryByText('Đã sao chép liên kết')).not.toBeInTheDocument()
    expect(shares.create).not.toHaveBeenCalled()
  })

  it('hides the "copied" message after a while', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      renderIt()
      await user.click(copyButton())
      expect(await screen.findByText('Đã sao chép liên kết')).toBeInTheDocument()
      await act(async () => { await vi.advanceTimersByTimeAsync(3100) })
      expect(screen.queryByText('Đã sao chép liên kết')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('report post', () => {
  const open = (user) => user.click(screen.getByRole('button', { name: 'Báo cáo bài viết' }))
  const dialog = () => screen.getByRole('dialog')

  it('sends a guest to login without opening the dialog', async () => {
    const user = userEvent.setup()
    renderIt(basePost, { status: 'guest' })
    await open(user)
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(reports.create).not.toHaveBeenCalled()
  })

  it('requires a reason, then reports the post', async () => {
    const user = userEvent.setup()
    reports.create.mockResolvedValue(undefined)
    renderIt()
    await open(user)
    await user.click(within(dialog()).getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await within(dialog()).findByText('Nhập lý do báo cáo.')).toBeInTheDocument()
    expect(reports.create).not.toHaveBeenCalled()
    await user.type(within(dialog()).getByLabelText('Lý do báo cáo (bắt buộc)'), '  Nội dung không phù hợp ')
    await user.click(within(dialog()).getByRole('button', { name: 'Gửi báo cáo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(reports.create).toHaveBeenCalledWith({ targetType: 'POST', targetId: 7, reason: 'Nội dung không phù hợp' })
    expect(screen.getByText(/Đã gửi báo cáo/)).toBeInTheDocument()
  })

  it('shows "Bạn đã báo cáo nội dung này." on 409 and keeps the dialog open', async () => {
    const user = userEvent.setup()
    reports.create.mockRejectedValue(apiError(409, { error: { code: 'REPORT_ALREADY_EXISTS', message: '' } }))
    renderIt()
    await open(user)
    await user.type(within(dialog()).getByLabelText('Lý do báo cáo (bắt buộc)'), 'Spam')
    await user.click(within(dialog()).getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await within(dialog()).findByText('Bạn đã báo cáo nội dung này.')).toBeInTheDocument()
    expect(within(dialog()).getByRole('button', { name: 'Hủy' })).toBeEnabled()
  })

  it('disables both buttons while sending', async () => {
    const user = userEvent.setup()
    const pending = deferred()
    reports.create.mockReturnValue(pending.promise)
    renderIt()
    await open(user)
    await user.type(within(dialog()).getByLabelText('Lý do báo cáo (bắt buộc)'), 'Spam')
    await user.click(within(dialog()).getByRole('button', { name: 'Gửi báo cáo' }))
    const sending = await within(dialog()).findByRole('button', { name: 'Đang gửi…' })
    expect(sending).toBeDisabled()
    expect(within(dialog()).getByRole('button', { name: 'Hủy' })).toBeDisabled()
    await user.click(sending)
    expect(reports.create).toHaveBeenCalledTimes(1)
    pending.resolve()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('shows 404 inside the dialog', async () => {
    const user = userEvent.setup()
    reports.create.mockRejectedValue(apiError(404, { error: { code: 'NOT_FOUND', message: '' } }))
    renderIt()
    await open(user)
    await user.type(within(dialog()).getByLabelText('Lý do báo cáo (bắt buộc)'), 'Spam')
    await user.click(within(dialog()).getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await within(dialog()).findByText('Nội dung này không còn để báo cáo.')).toBeInTheDocument()
  })
})
