import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Flag, Link2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { reactions, shares } from '../../lib/api'
import { copyText } from '../../lib/clipboard'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { vi } from '../../i18n/vi'
import { useAuth } from '../auth/useAuth'
import { useRequireMember } from '../auth/useRequireMember'
import { describeInteractionError } from './interactionErrors'
import { ReportDialog } from './ReportDialog'

const t = vi.post.interactions
const COPIED_MS = 3000

// Thích/Không thích, sao chép liên kết và báo cáo bài viết. Số đếm chưa có trong response thì ẩn.
export function PostInteractions({ post }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { status } = useAuth()
  const requireMember = useRequireMember()

  const [reaction, setReaction] = useState({ mine: post.myReaction, likeCount: post.likeCount, dislikeCount: post.dislikeCount })
  const [shareCount, setShareCount] = useState(post.shareCount)
  const [error, setError] = useState('')
  const [copy, setCopy] = useState('idle') // idle | copied | manual
  const [reporting, setReporting] = useState(false)
  const [reported, setReported] = useState(false)
  const [reactionPending, setReactionPending] = useState(false)
  const changingReaction = useRef(false)
  const timer = useRef(null)
  const alive = useRef(true)
  const linkRef = useRef(null)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      clearTimeout(timer.current)
    }
  }, [])

  const url = `${window.location.origin}/posts/${post.id}`

  async function toggleReaction(value) {
    if (!requireMember()) return
    if (changingReaction.current) return
    changingReaction.current = true
    setReactionPending(true)
    setError('')
    const before = reaction
    const next = before.mine === value ? null : value
    const updateCount = (count, kind) => count == null ? null
      : Math.max(0, count + Number(next === kind) - Number(before.mine === kind))
    const optimistic = {
      mine: next,
      likeCount: updateCount(before.likeCount, 'like'),
      dislikeCount: updateCount(before.dislikeCount, 'dislike'),
    }
    setReaction(optimistic) // cập nhật lạc quan
    try {
      const result = await reactions.set(post.id, next)
      if (alive.current) setReaction({
        mine: result.myReaction,
        likeCount: result.likeCount ?? optimistic.likeCount,
        dislikeCount: result.dislikeCount ?? optimistic.dislikeCount,
      })
    } catch (err) {
      if (!alive.current) return
      setReaction(before) // hoàn tác
      const described = describeInteractionError(err)
      if (described.kind === 'unauthorized') navigate(withRedirect('/login', pathname + search))
      else setError(described.message)
    } finally {
      changingReaction.current = false
      if (alive.current) setReactionPending(false)
    }
  }

  async function copyLink() {
    setError('')
    const ok = await copyText(url)
    if (!alive.current) return
    clearTimeout(timer.current)
    if (!ok) {
      setCopy('manual')
      setTimeout(() => { linkRef.current?.select() }, 0)
      return
    }
    setCopy('copied')
    timer.current = setTimeout(() => { if (alive.current) setCopy('idle') }, COPIED_MS)
    // Chỉ thành viên mới ghi lượt chia sẻ (API cần đăng nhập); khách vẫn sao chép được. Lỗi ở đây không làm hỏng việc sao chép.
    if (status === 'member') {
      shares.create(post.id)
        .then((result) => { if (alive.current && result.shareCount !== null) setShareCount(result.shareCount) })
        .catch(() => {})
    }
  }

  function startReport() {
    if (!requireMember()) return
    setReported(false)
    setReporting(true)
  }

  return (
    <section aria-label={t.groupLabel} className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={reaction.mine === 'like' ? 'accent' : 'secondary'} aria-pressed={reaction.mine === 'like'} disabled={reactionPending} onClick={() => toggleReaction('like')}>
          <ThumbsUp aria-hidden="true" size={18} strokeWidth={1.5} />
          {t.like}
          {reaction.likeCount != null && <span aria-label={t.likeCount(reaction.likeCount)}>{reaction.likeCount}</span>}
        </Button>
        <Button variant={reaction.mine === 'dislike' ? 'accent' : 'secondary'} aria-pressed={reaction.mine === 'dislike'} disabled={reactionPending} onClick={() => toggleReaction('dislike')}>
          <ThumbsDown aria-hidden="true" size={18} strokeWidth={1.5} />
          {t.dislike}
          {reaction.dislikeCount != null && <span aria-label={t.dislikeCount(reaction.dislikeCount)}>{reaction.dislikeCount}</span>}
        </Button>
        <Button variant="secondary" onClick={copyLink}>
          <Link2 aria-hidden="true" size={18} strokeWidth={1.5} />
          {t.copyLink}
        </Button>
        <Button variant="secondary" onClick={startReport}>
          <Flag aria-hidden="true" size={18} strokeWidth={1.5} />
          {t.reportPost}
        </Button>
        {shareCount !== null && <span className="text-sm text-ink-muted">{t.shareCount(shareCount)}</span>}
      </div>
      <div className="mt-3 space-y-3" aria-live="polite">
        {copy === 'copied' && <Alert tone="success">{t.copied}</Alert>}
        {reported && <Alert tone="success">{t.reported}</Alert>}
      </div>
      {copy === 'manual' && (
        <div className="mt-3 space-y-2">
          <Alert tone="warning">{t.copyManual}</Alert>
          <input ref={linkRef} readOnly aria-label={t.linkLabel} value={url} onFocus={(e) => e.target.select()}
            className="min-h-11 w-full rounded-control border border-border bg-white px-3 text-base" />
        </div>
      )}
      {error && <Alert tone="error" className="mt-3">{error}</Alert>}
      {reporting && (
        <ReportDialog targetType="POST" targetId={post.id} onClose={() => setReporting(false)}
          onReported={() => { setReporting(false); setReported(true) }} />
      )}
    </section>
  )
}
