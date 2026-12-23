import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { parseApiError } from '../../lib/api/errors'
import { renderRoutes } from '../../test/renderWithAuth'
import { CommentsSection } from './CommentsSection'

const flags = vi.hoisted(() => ({ replies: true }))
vi.mock('../../lib/config', async (orig) => ({
  ...(await orig()),
  get COMMENT_REPLIES_ENABLED() { return flags.replies },
}))
vi.mock('../../lib/api', async (orig) => ({
  ...(await orig()),
  comments: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
  reports: { create: vi.fn() },
}))
const { comments, reports } = await import('../../lib/api')

const member = { status: 'member', isAuthenticated: true }
const apiError = (status, body = null) => parseApiError(status, body)
const author = (name) => ({ id: `id-${name}`, displayName: name })
let tick = 0
const comment = (id, parentId, name, content = `Nội dung ${id}`) => ({
  id, postId: 7, parentId, content, author: author(name),
  createdAt: `2026-12-07T01:${String(++tick).padStart(2, '0')}:00.000Z`, editedAt: null, edited: false,
})
const pageOf = (items, total = items.length) => ({ data: items, meta: { page: 1, limit: 50, total } })
// Chuỗi 4 cấp: 1 → 2 → 3 → 4, cộng một bình luận gốc khác.
const THREAD = () => [comment(1, null, 'An'), comment(2, 1, 'Bình'), comment(3, 2, 'Chi'), comment(4, 3, 'Dũng'), comment(5, null, 'Em')]

function renderIt(authValue = member, entry = '/posts/7?x=1') {
  return renderRoutes(
    [
      { path: '/login', element: <p>trang đăng nhập</p> },
      { path: '/posts/:id', element: <CommentsSection postId={7} /> },
    ],
    { authValue, initialEntry: entry },
  )
}
const article = (text) => screen.getByText(text).closest('article')
const replyButton = (name) => within(article(name)).getByRole('button', { name: /^Trả lời bình luận của/ })
const dialog = () => screen.getByRole('dialog')

beforeEach(() => {
  vi.clearAllMocks()
  comments.update.mockReset()
  comments.remove.mockReset()
  flags.replies = true
  comments.list.mockResolvedValue(pageOf(THREAD()))
})

describe('thread display', () => {
  it('shows a flat list as a tree and the count', async () => {
    renderIt()
    expect(await screen.findByText('Nội dung 3')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bình luận (5)' })).toBeInTheDocument()
    expect(comments.list).toHaveBeenCalledWith(7, expect.objectContaining({ page: 1, limit: 50 }))
    const list = screen.getByRole('list', { name: 'Danh sách bình luận' })
    expect(within(list).getAllByRole('article')).toHaveLength(5)
    // Bình luận 2 nằm trong danh sách con của bình luận 1.
    expect(article('Nội dung 1').closest('li').querySelector('ul')).toContainElement(article('Nội dung 2'))
    expect(article('Nội dung 5').closest('ul')).toBe(list)
  })

  it('indents at most 3 levels: a level-4 reply sits at the same indent as level 3', async () => {
    renderIt()
    await screen.findByText('Nội dung 4')
    const level = (text) => {
      let depth = 0
      for (let li = article(text).closest('li'); li; li = li.parentElement?.closest('li')) depth += 1
      return depth
    }
    expect([level('Nội dung 1'), level('Nội dung 2'), level('Nội dung 3'), level('Nội dung 4')]).toEqual([1, 2, 3, 3])
    expect(article('Nội dung 4').closest('ul')).toBe(article('Nội dung 3').closest('ul'))
  })

  it('shows a comment whose parent was hidden at root level', async () => {
    comments.list.mockResolvedValue(pageOf([comment(10, 99, 'Mồ côi'), comment(11, 10, 'Con')]))
    renderIt()
    await screen.findByText('Nội dung 10')
    const list = screen.getByRole('list', { name: 'Danh sách bình luận' })
    expect(article('Nội dung 10').closest('ul')).toBe(list)
    expect(article('Nội dung 11').closest('ul')).not.toBe(list)
  })

  it('renders comment content as plain text, never as HTML', async () => {
    const evil = '<img src=x onerror="alert(1)"><script>alert(2)</script> **đậm**'
    comments.list.mockResolvedValue(pageOf([comment(20, null, 'Kẻ xấu', evil)]))
    const { container } = { container: document.body }
    renderIt()
    expect(await screen.findByText(evil)).toBeInTheDocument()
    expect(container.querySelector('img[src="x"]')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
  })

  it('shows loading, then an empty state', async () => {
    comments.list.mockResolvedValue(pageOf([]))
    renderIt()
    expect(screen.getByText('Đang tải bình luận…')).toBeInTheDocument()
    expect(await screen.findByText(/Chưa có bình luận nào/)).toBeInTheDocument()
  })

  it('loads every page until the total is reached', async () => {
    const first = Array.from({ length: 50 }, (_, i) => comment(100 + i, null, 'A'))
    const second = [comment(200, null, 'B', 'Trang hai')]
    comments.list.mockResolvedValueOnce(pageOf(first, 51)).mockResolvedValueOnce({ data: second, meta: { page: 2, limit: 50, total: 51 } })
    renderIt()
    expect(await screen.findByText('Trang hai')).toBeInTheDocument()
    expect(comments.list).toHaveBeenCalledTimes(2)
    expect(comments.list).toHaveBeenLastCalledWith(7, expect.objectContaining({ page: 2 }))
    expect(screen.getByRole('heading', { name: 'Bình luận (51)' })).toBeInTheDocument()
  })

  it('shows a retryable error when the list cannot load (production today: no GET route)', async () => {
    comments.list.mockRejectedValueOnce(apiError(404)).mockResolvedValueOnce(pageOf([comment(1, null, 'An')]))
    renderIt()
    expect(await screen.findByText('Chưa tải được danh sách bình luận.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Nội dung 1')).toBeInTheDocument()
    expect(screen.queryByText('Chưa tải được danh sách bình luận.')).not.toBeInTheDocument()
  })
})

describe('writing as a member', () => {
  const write = async (user, text, label = 'Bình luận của bạn') => {
    await user.type(screen.getByLabelText(label), text)
  }

  it('posts a root comment, shows it, clears the box', async () => {
    const user = userEvent.setup()
    comments.create.mockResolvedValue(comment(50, null, 'Tôi', 'Mình đã thử'))
    renderIt()
    await screen.findByText('Nội dung 1')
    await write(user, '  Mình đã thử  ')
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    expect(await screen.findByText('Mình đã thử')).toBeInTheDocument()
    expect(comments.create).toHaveBeenCalledWith(7, { content: 'Mình đã thử', parentId: null })
    expect(screen.getByLabelText('Bình luận của bạn')).toHaveValue('')
    expect(screen.getByRole('heading', { name: 'Bình luận (6)' })).toBeInTheDocument()
  })

  it('still shows a posted comment when the list API is unavailable', async () => {
    const user = userEvent.setup()
    comments.list.mockRejectedValue(apiError(404))
    comments.create.mockResolvedValue(comment(50, null, 'Tôi', 'Vẫn thấy'))
    renderIt()
    await screen.findByText('Chưa tải được danh sách bình luận.')
    await write(user, 'Vẫn thấy')
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    expect(await screen.findByText('Vẫn thấy')).toBeInTheDocument()
  })

  it('validates: required and at most 2000 characters, without calling the API', async () => {
    const user = userEvent.setup()
    renderIt()
    await screen.findByText('Nội dung 1')
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    expect(await screen.findByText('Nhập nội dung bình luận.')).toBeInTheDocument()
    await user.click(screen.getByLabelText('Bình luận của bạn'))
    await user.paste('x'.repeat(2001))
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    expect(await screen.findByText('Bình luận tối đa 2000 ký tự.')).toBeInTheDocument()
    expect(comments.create).not.toHaveBeenCalled()
  })

  it('keeps the text and shows the server message on 400 / 403 / 404 / 500', async () => {
    const user = userEvent.setup()
    renderIt()
    await screen.findByText('Nội dung 1')
    await write(user, 'Nội dung của tôi')
    const send = () => user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    comments.create.mockRejectedValueOnce(apiError(400, { error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details: [{ field: 'content', message: 'Nội dung không hợp lệ' }] } }))
    await send()
    expect(await screen.findByText('Nội dung không hợp lệ')).toBeInTheDocument()
    comments.create.mockRejectedValueOnce(apiError(403, { error: { code: 'FORBIDDEN', message: '' } }))
    await send()
    expect(await screen.findByText('Bạn không có quyền thực hiện thao tác này.')).toBeInTheDocument()
    comments.create.mockRejectedValueOnce(apiError(404, { error: { code: 'NOT_FOUND', message: '' } }))
    await send()
    expect(await screen.findByText('Bài viết không còn khả dụng.')).toBeInTheDocument()
    comments.create.mockRejectedValueOnce(apiError(500))
    await send()
    expect(await screen.findByText(/Máy chủ đang gặp sự cố/)).toBeInTheDocument()
    expect(screen.getByLabelText('Bình luận của bạn')).toHaveValue('Nội dung của tôi')
  })

  it('goes to login on 401 keeping the page as redirectTo', async () => {
    const user = userEvent.setup()
    comments.create.mockRejectedValue(apiError(401, { error: { code: 'UNAUTHORIZED', message: '' } }))
    const router = renderIt()
    await screen.findByText('Nội dung 1')
    await write(user, 'x')
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/posts/7?x=1')
  })

  it('disables the form while sending so it cannot be sent twice', async () => {
    const user = userEvent.setup()
    let finish
    comments.create.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    renderIt()
    await screen.findByText('Nội dung 1')
    await write(user, 'Một lần thôi')
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    const sending = await screen.findByRole('button', { name: 'Đang gửi…' })
    expect(sending).toBeDisabled()
    await user.click(sending)
    expect(comments.create).toHaveBeenCalledTimes(1)
    finish(comment(51, null, 'Tôi', 'Một lần thôi'))
    await screen.findAllByText('Một lần thôi')
  })
})

describe('replying', () => {
  it('replies to a root comment with its id as parentId, shown nested under it', async () => {
    const user = userEvent.setup()
    comments.create.mockResolvedValue(comment(60, 5, 'Tôi', 'Cảm ơn bạn'))
    renderIt()
    await screen.findByText('Nội dung 5')
    await user.click(replyButton('Nội dung 5'))
    await user.type(screen.getByLabelText('Trả lời Em'), 'Cảm ơn bạn')
    await user.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
    expect(await screen.findByText('Cảm ơn bạn')).toBeInTheDocument()
    expect(comments.create).toHaveBeenCalledWith(7, { content: 'Cảm ơn bạn', parentId: 5 })
    expect(article('Nội dung 5').closest('li').querySelector('ul')).toContainElement(article('Cảm ơn bạn'))
    expect(screen.queryByLabelText('Trả lời Em')).not.toBeInTheDocument() // form đóng lại
  })

  it('replying to a level-3 comment attaches to it; replying to a level-4 comment attaches to its level-3 ancestor', async () => {
    const user = userEvent.setup()
    comments.create.mockImplementation(async (_post, { content, parentId }) => comment(70 + tick, parentId, 'Tôi', content))
    renderIt()
    await screen.findByText('Nội dung 4')
    await user.click(replyButton('Nội dung 3'))
    await user.type(screen.getByLabelText('Trả lời Chi'), 'Trả lời cấp 3')
    await user.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
    await screen.findByText('Trả lời cấp 3')
    expect(comments.create).toHaveBeenLastCalledWith(7, { content: 'Trả lời cấp 3', parentId: 3 })
    await user.click(replyButton('Nội dung 4'))
    await user.type(screen.getByLabelText('Trả lời Dũng'), 'Trả lời cấp 4')
    await user.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
    await screen.findByText('Trả lời cấp 4')
    expect(comments.create).toHaveBeenLastCalledWith(7, { content: 'Trả lời cấp 4', parentId: 3 }) // gắn vào cấp 3 của nhánh
    // Cả hai hiển thị cùng mức thụt lề với cấp 3.
    expect(article('Trả lời cấp 4').closest('ul')).toBe(article('Nội dung 3').closest('ul'))
  })

  it('opens one reply form at a time and cancel closes it', async () => {
    const user = userEvent.setup()
    renderIt()
    await screen.findByText('Nội dung 5')
    await user.click(replyButton('Nội dung 5'))
    expect(screen.getByLabelText('Trả lời Em')).toBeInTheDocument()
    await user.click(replyButton('Nội dung 1'))
    expect(screen.queryByLabelText('Trả lời Em')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Trả lời An')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByLabelText('Trả lời An')).not.toBeInTheDocument()
  })

  it('shows the server error for a bad parent and keeps the form open with the text', async () => {
    const user = userEvent.setup()
    comments.create.mockRejectedValue(apiError(400, { error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details: [{ field: 'parent_id', message: 'Bình luận cha không hợp lệ' }] } }))
    renderIt()
    await screen.findByText('Nội dung 5')
    await user.click(replyButton('Nội dung 5'))
    await user.type(screen.getByLabelText('Trả lời Em'), 'Giữ nguyên')
    await user.click(screen.getByRole('button', { name: 'Gửi trả lời' }))
    expect(await screen.findByText('Bình luận cha không hợp lệ')).toBeInTheDocument()
    expect(screen.getByLabelText('Trả lời Em')).toHaveValue('Giữ nguyên')
  })
})

describe('editing and deleting own comments', () => {
  const asAuthor = (name) => ({ ...member, user: { id: author(name).id } })
  const edit = (text) => within(article(text)).getByRole('button', { name: 'Sửa bình luận' })
  const remove = (text) => within(article(text)).getByRole('button', { name: 'Xóa bình luận' })
  const confirmation = () => screen.getByRole('group', { name: 'Bạn muốn xóa bình luận này?' })

  it('shows edit and delete only for the signed-in author', async () => {
    renderIt(asAuthor('Bình'))
    await screen.findByText('Nội dung 2')
    expect(edit('Nội dung 2')).toBeInTheDocument()
    expect(remove('Nội dung 2')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Sửa bình luận' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Xóa bình luận' })).toHaveLength(1)
  })

  it('lets the owner edit a reply and shows the server content and edited marker in the same thread', async () => {
    const user = userEvent.setup()
    const items = THREAD()
    comments.list.mockResolvedValue(pageOf(items))
    comments.update.mockResolvedValue({ ...items[1], content: 'Nội dung mới', edited: true, editedAt: '2026-12-22T10:00:00Z' })
    renderIt(asAuthor('Bình'))
    await screen.findByText('Nội dung 2')
    await user.click(edit('Nội dung 2'))
    const field = screen.getByRole('textbox', { name: 'Sửa bình luận' })
    expect(field).toHaveValue('Nội dung 2')
    await user.clear(field)
    await user.type(field, ' Nội dung mới ')
    await user.click(screen.getByRole('button', { name: 'Lưu chỉnh sửa' }))
    expect(await screen.findByText('Nội dung mới')).toBeInTheDocument()
    expect(comments.update).toHaveBeenCalledWith(7, 2, { content: 'Nội dung mới' })
    expect(within(article('Nội dung mới')).getByText(/đã chỉnh sửa/)).toBeInTheDocument()
    expect(article('Nội dung 1').closest('li').querySelector('ul')).toContainElement(article('Nội dung mới'))
    expect(screen.getByRole('heading', { name: 'Bình luận (5)' })).toBeInTheDocument()
  })

  it('keeps the unsaved edit on failure and restores the original on cancel', async () => {
    const user = userEvent.setup()
    comments.update.mockRejectedValue(apiError(403))
    renderIt(asAuthor('An'))
    await screen.findByText('Nội dung 1')
    await user.click(edit('Nội dung 1'))
    const field = screen.getByRole('textbox', { name: 'Sửa bình luận' })
    await user.clear(field)
    await user.type(field, 'Bản sửa')
    await user.click(screen.getByRole('button', { name: 'Lưu chỉnh sửa' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn không có quyền')
    expect(field).toHaveValue('Bản sửa')
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.getByText('Nội dung 1')).toBeInTheDocument()
  })

  it('keeps a confirmed edit when a retry of the comment list returns stale data', async () => {
    const user = userEvent.setup()
    const original = comment(50, null, 'An', 'Bình luận mới')
    let finishLoad
    comments.list.mockRejectedValueOnce(apiError(500))
      .mockReturnValueOnce(new Promise((resolve) => { finishLoad = resolve }))
    comments.create.mockResolvedValue(original)
    comments.update.mockResolvedValue({ ...original, content: 'Đã lưu nội dung mới', edited: true })
    renderIt(asAuthor('An'))
    await screen.findByText('Chưa tải được danh sách bình luận.')
    await user.type(screen.getByLabelText('Bình luận của bạn'), original.content)
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }))
    await screen.findByText(original.content)
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    await user.click(edit(original.content))
    const field = screen.getByRole('textbox', { name: 'Sửa bình luận' })
    await user.clear(field)
    await user.type(field, 'Đã lưu nội dung mới')
    await user.click(screen.getByRole('button', { name: 'Lưu chỉnh sửa' }))
    await screen.findByText('Đã lưu nội dung mới')
    await act(() => finishLoad(pageOf([original])))
    expect(screen.queryByText(original.content)).not.toBeInTheDocument()
    expect(screen.getAllByText('Đã lưu nội dung mới')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Bình luận (1)' })).toBeInTheDocument()
  })

  it('confirms deletion, decrements the count once and preserves replies', async () => {
    const user = userEvent.setup()
    comments.remove.mockResolvedValue(undefined)
    renderIt(asAuthor('An'))
    await screen.findByText('Nội dung 1')
    await user.click(remove('Nội dung 1'))
    await user.click(within(confirmation()).getByRole('button', { name: 'Hủy' }))
    expect(comments.remove).not.toHaveBeenCalled()
    await user.click(remove('Nội dung 1'))
    await user.click(within(confirmation()).getByRole('button', { name: 'Xóa bình luận' }))
    await waitFor(() => expect(screen.queryByText('Nội dung 1')).not.toBeInTheDocument())
    expect(comments.remove).toHaveBeenCalledOnce()
    expect(comments.remove).toHaveBeenCalledWith(7, 1)
    expect(article('Nội dung 2').closest('ul')).toBe(screen.getByRole('list', { name: 'Danh sách bình luận' }))
    expect(screen.getByRole('heading', { name: 'Bình luận (4)' })).toBeInTheDocument()
  })

  it('keeps the comment and count when deleting fails, and lets the owner retry', async () => {
    const user = userEvent.setup()
    comments.remove.mockRejectedValueOnce(apiError(500)).mockResolvedValueOnce(undefined)
    renderIt(asAuthor('Em'))
    await screen.findByText('Nội dung 5')
    await user.click(remove('Nội dung 5'))
    const confirm = () => user.click(within(confirmation()).getByRole('button', { name: 'Xóa bình luận' }))
    await confirm()
    expect(await within(confirmation()).findByRole('alert')).toHaveTextContent(/Máy chủ đang gặp sự cố/)
    expect(screen.getByText('Nội dung 5')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bình luận (5)' })).toBeInTheDocument()
    await confirm()
    await waitFor(() => expect(screen.queryByText('Nội dung 5')).not.toBeInTheDocument())
  })

  it('redirects a signed-in author with an expired session to login', async () => {
    const user = userEvent.setup()
    comments.remove.mockRejectedValue(apiError(401))
    const router = renderIt(asAuthor('An'))
    await screen.findByText('Nội dung 1')
    await user.click(remove('Nội dung 1'))
    await user.click(within(confirmation()).getByRole('button', { name: 'Xóa bình luận' }))
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(new URLSearchParams(router.state.location.search).get('redirectTo')).toBe('/posts/7?x=1')
  })
})

describe('reporting a comment', () => {
  const reportButton = (text) => within(article(text)).getByRole('button', { name: /^Báo cáo bình luận của/ })

  it('reports the comment id as COMMENT', async () => {
    const user = userEvent.setup()
    reports.create.mockResolvedValue(undefined)
    renderIt()
    await screen.findByText('Nội dung 2')
    await user.click(reportButton('Nội dung 2'))
    await user.type(within(dialog()).getByLabelText('Lý do báo cáo (bắt buộc)'), 'Spam')
    await user.click(within(dialog()).getByRole('button', { name: 'Gửi báo cáo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(reports.create).toHaveBeenCalledWith({ targetType: 'COMMENT', targetId: 2, reason: 'Spam' })
    expect(screen.getByText(/Đã gửi báo cáo/)).toBeInTheDocument()
  })

  it('shows "Bạn đã báo cáo nội dung này." on 409', async () => {
    const user = userEvent.setup()
    reports.create.mockRejectedValue(apiError(409, { error: { code: 'REPORT_ALREADY_EXISTS', message: '' } }))
    renderIt()
    await screen.findByText('Nội dung 2')
    await user.click(reportButton('Nội dung 2'))
    await user.type(within(dialog()).getByLabelText('Lý do báo cáo (bắt buộc)'), 'Spam')
    await user.click(within(dialog()).getByRole('button', { name: 'Gửi báo cáo' }))
    expect(await within(dialog()).findByText('Bạn đã báo cáo nội dung này.')).toBeInTheDocument()
  })
})

describe('as a guest', () => {
  const loginRedirect = (router) => new URLSearchParams(router.state.location.search).get('redirectTo')

  it('can read comments but the write button sends them to login', async () => {
    const user = userEvent.setup()
    const router = renderIt({ status: 'guest' })
    expect(await screen.findByText('Nội dung 3')).toBeInTheDocument()
    expect(screen.queryByLabelText('Bình luận của bạn')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Viết bình luận' }))
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(loginRedirect(router)).toBe('/posts/7?x=1')
    expect(comments.create).not.toHaveBeenCalled()
  })

  it('Trả lời and Báo cáo also send them to login without opening anything', async () => {
    const user = userEvent.setup()
    const router = renderIt({ status: 'guest' })
    await screen.findByText('Nội dung 5')
    await user.click(replyButton('Nội dung 5'))
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(loginRedirect(router)).toBe('/posts/7?x=1')
    expect(screen.queryByLabelText('Trả lời Em')).not.toBeInTheDocument()
    expect(comments.create).not.toHaveBeenCalled()
  })

  it('Báo cáo sends a guest to login and never calls the API', async () => {
    const user = userEvent.setup()
    renderIt({ status: 'guest' })
    await screen.findByText('Nội dung 5')
    await user.click(within(article('Nội dung 5')).getByRole('button', { name: /^Báo cáo bình luận của/ }))
    expect(await screen.findByText('trang đăng nhập')).toBeInTheDocument()
    expect(reports.create).not.toHaveBeenCalled()
  })
})

describe('COMMENT_REPLIES_ENABLED flag', () => {
  it('on: every comment has a Reply button', async () => {
    flags.replies = true
    renderIt()
    await screen.findByText('Nội dung 3')
    expect(screen.getAllByRole('button', { name: /^Trả lời bình luận của/ })).toHaveLength(5)
  })

  it('off: hides every Reply button but keeps Report and the new-comment form', async () => {
    flags.replies = false
    renderIt()
    await screen.findByText('Nội dung 3')
    expect(screen.queryAllByRole('button', { name: /^Trả lời bình luận của/ })).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Trả lời' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Báo cáo bình luận của/ })).toHaveLength(5)
    expect(screen.getByRole('button', { name: 'Gửi bình luận' })).toBeInTheDocument()
  })

  it('off: comments that already have a parentId still show nested', async () => {
    flags.replies = false
    renderIt()
    await screen.findByText('Nội dung 3')
    expect(article('Nội dung 1').closest('li').querySelector('ul')).toContainElement(article('Nội dung 2'))
    expect(article('Nội dung 2').closest('li').querySelector('ul')).toContainElement(article('Nội dung 3'))
    expect(screen.getAllByRole('article')).toHaveLength(5)
  })
})
