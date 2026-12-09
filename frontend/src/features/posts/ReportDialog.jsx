import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { reports } from '../../lib/api'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { vi } from '../../i18n/vi'
import { describeInteractionError } from './interactionErrors'

const t = vi.report

// Hộp thoại báo cáo bài viết hoặc bình luận (POST /api/reports). targetType: 'POST' | 'COMMENT'.
// Cả hai nút bị vô hiệu khi đang gửi. 409 (đã báo cáo) và 404 hiện ngay trong hộp thoại.
export function ReportDialog({ targetType, targetId, onClose, onReported }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const sending = useRef(false)
  const alive = useRef(true)
  const textRef = useRef(null)

  useEffect(() => {
    alive.current = true
    const previous = document.activeElement
    textRef.current?.focus()
    return () => {
      alive.current = false
      previous?.focus?.()
    }
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (sending.current) return
    if (!reason.trim()) {
      setFieldError(t.reasonRequired)
      textRef.current?.focus()
      return
    }
    sending.current = true
    setSubmitting(true)
    setFieldError('')
    setError('')
    try {
      await reports.create({ targetType, targetId, reason: reason.trim() })
      onReported()
    } catch (err) {
      if (!alive.current) return
      if (err.status === 401) { navigate(withRedirect('/login', pathname + search)); return }
      if (err.status === 409) setError(t.duplicate)
      else if (err.status === 404) setError(t.notFound)
      else {
        const described = describeInteractionError(err, { fieldNames: ['reason'] })
        if (described.kind === 'field') setFieldError(described.message)
        else setError(described.message)
      }
    } finally {
      sending.current = false
      if (alive.current) setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" onKeyDown={(e) => { if (e.key === 'Escape' && !sending.current) onClose() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="report-dialog-title" className="max-h-full w-full max-w-md overflow-y-auto rounded-card bg-surface p-6 shadow-card">
        <h2 id="report-dialog-title" className="font-serif text-2xl font-semibold">{targetType === 'POST' ? t.postTitle : t.commentTitle}</h2>
        <p className="mt-2 text-ink-muted">{t.body}</p>
        <form noValidate onSubmit={submit} className="mt-4 space-y-4">
          <TextArea ref={textRef} label={t.reasonLabel} value={reason} error={fieldError} disabled={submitting}
            onChange={(e) => { setReason(e.target.value); if (fieldError) setFieldError('') }} />
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={submitting}>{submitting ? t.sending : t.submit}</Button>
            <Button variant="secondary" onClick={onClose} disabled={submitting}>{t.cancel}</Button>
          </div>
        </form>
      </div>
    </div>
  )
}
