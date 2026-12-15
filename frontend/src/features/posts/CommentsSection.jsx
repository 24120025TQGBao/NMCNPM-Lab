import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { comments as commentsApi } from '../../lib/api'
import { COMMENT_REPLIES_ENABLED } from '../../lib/config'
import { formatDateTime } from '../../lib/format'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { vi } from '../../i18n/vi'
import { useAuth } from '../auth/useAuth'
import { useRequireMember } from '../auth/useRequireMember'
import { buildCommentThread } from './commentTree'
import { CommentForm } from './CommentForm'
import { ReportDialog } from './ReportDialog'

const t = vi.comments
const PAGE_LIMIT = 50
const MAX_PAGES = 4 // tối đa 200 bình luận mỗi lần tải

// Tải hết các trang (danh sách phẳng) để dựng cây.
async function loadAll(postId, signal) {
  const items = []
  let total = 0
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await commentsApi.list(postId, { page, limit: PAGE_LIMIT, signal })
    items.push(...result.data)
    total = result.meta.total
    if (!result.data.length || items.length >= total) break
  }
  return { items, total }
}

function CommentNode({ node, replyingTo, onReply, onReport, onSubmitReply, onCancelReply }) {
  const { comment } = node
  const name = comment.author?.displayName || t.unknownAuthor
  const when = formatDateTime(comment.createdAt)
  return (
    <li>
      <article className="rounded-control border border-border bg-white p-4">
        <p className="text-sm text-ink-muted">
          <span className="font-semibold text-ink">{name}</span>
          {when && <> · <time dateTime={comment.createdAt}>{when}</time></>}
          {comment.edited && <> · {t.edited}</>}
        </p>
        {/* Luôn là text thuần: React tự escape, không dùng dangerouslySetInnerHTML. */}
        <p className="mt-1 break-words whitespace-pre-line">{comment.content}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {COMMENT_REPLIES_ENABLED && (
            <Button variant="secondary" aria-label={t.replyTo(name)} onClick={() => onReply(node)}>{t.reply}</Button>
          )}
          <Button variant="secondary" aria-label={t.reportComment(name)} onClick={() => onReport(comment)}>{t.report}</Button>
        </div>
        {replyingTo === comment.id && (
          <div className="mt-3">
            <CommentForm label={t.replyLabel(name)} submitLabel={t.sendReply} autoFocus
              onSubmit={(content) => onSubmitReply(content, node.replyToId)} onCancel={onCancelReply} />
          </div>
        )}
      </article>
      {node.replies.length > 0 && (
        <ul className="mt-3 ml-4 space-y-3 border-l-2 border-border pl-4 sm:ml-8">
          {node.replies.map((child) => (
            <CommentNode key={child.comment.id} node={child} replyingTo={replyingTo} onReply={onReply} onReport={onReport}
              onSubmitReply={onSubmitReply} onCancelReply={onCancelReply} />
          ))}
        </ul>
      )}
    </li>
  )
}

// Khung bình luận của một bài. Khách đọc được nhưng bấm Viết/Trả lời/Báo cáo thì chuyển sang đăng nhập.
export function CommentsSection({ postId }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { status } = useAuth()
  const requireMember = useRequireMember()
  const loginUrl = withRedirect('/login', pathname + search)

  const [load, setLoad] = useState({ status: 'loading', items: [], total: 0, truncated: false })
  const [reload, setReload] = useState(0)
  // Bình luận vừa gửi trong phiên này. Giữ riêng để vẫn hiện khi API danh sách chưa có (BE19) hoặc bị lỗi.
  const [posted, setPosted] = useState([])
  const [replyingTo, setReplyingTo] = useState(null)
  const [reporting, setReporting] = useState(null)
  const [reported, setReported] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    loadAll(postId, controller.signal)
      .then(({ items, total }) => setLoad({ status: 'ready', items, total, truncated: items.length < total }))
      .catch((err) => {
        if (controller.signal.aborted) return
        setLoad({ status: 'error', items: [], total: 0, truncated: false, message: err.message })
      })
    return () => controller.abort()
  }, [postId, reload])

  const retry = () => {
    setLoad({ status: 'loading', items: [], total: 0, truncated: false })
    setReload((n) => n + 1)
  }

  const all = useMemo(() => {
    const seen = new Set(load.items.map((c) => c.id))
    return [...load.items, ...posted.filter((c) => !seen.has(c.id))]
  }, [load.items, posted])
  const thread = useMemo(() => buildCommentThread(all), [all])

  async function submit(content, parentId) {
    try {
      const comment = await commentsApi.create(postId, { content, parentId })
      setPosted((prev) => [...prev, comment])
      setReplyingTo(null)
    } catch (err) {
      if (err.status === 401) { navigate(loginUrl); return }
      throw err
    }
  }

  const startReply = (node) => {
    if (!requireMember()) return
    setReplyingTo(node.comment.id)
  }
  const startReport = (comment) => {
    if (!requireMember()) return
    setReported(false)
    setReporting(comment.id)
  }

  const loaded = load.status === 'ready'
  const count = loaded ? Math.max(load.total, all.length) : posted.length || null

  return (
    <section aria-labelledby="comments-title" className="mt-10">
      <h2 id="comments-title" className="font-serif text-2xl font-semibold">
        {t.title}{count !== null && <> ({count})</>}
      </h2>

      <div className="mt-4">
        {status === 'member' ? (
          <CommentForm label={t.label} submitLabel={t.send} onSubmit={(content) => submit(content, null)} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => requireMember()}>{t.write}</Button>
            <span className="text-ink-muted">{t.loginToComment}</span>
          </div>
        )}
      </div>

      {reported && <Alert tone="success" className="mt-4">{vi.post.interactions.reported}</Alert>}

      <div className="mt-6 space-y-4">
        {load.status === 'loading' && <Spinner label={t.loading} />}
        {load.status === 'error' && (
          <div className="space-y-3">
            <Alert tone="error">{t.loadFailed}</Alert>
            <Button variant="secondary" onClick={retry}>{t.retry}</Button>
          </div>
        )}
        {load.truncated && <Alert tone="info">{t.truncated}</Alert>}
        {thread.length > 0 && (
          <ul aria-label={t.listLabel} className="space-y-3">
            {thread.map((node) => (
              <CommentNode key={node.comment.id} node={node} replyingTo={replyingTo} onReply={startReply} onReport={startReport}
                onSubmitReply={submit} onCancelReply={() => setReplyingTo(null)} />
            ))}
          </ul>
        )}
        {loaded && thread.length === 0 && <p className="text-ink-muted">{t.empty}</p>}
      </div>

      {reporting !== null && (
        <ReportDialog targetType="COMMENT" targetId={reporting} onClose={() => setReporting(null)}
          onReported={() => { setReporting(null); setReported(true) }} />
      )}
    </section>
  )
}
