import { useEffect, useRef, useState } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { vi } from '../../i18n/vi'
import { describeInteractionError } from './interactionErrors'

export const MAX_COMMENT_LENGTH = 2000 // BE19: createCommentSchema max 2000
const t = vi.comments

// Ô viết bình luận hoặc trả lời. onSubmit(content) async: ném ApiError để hiện lỗi và giữ nguyên nội dung đã nhập.
// Nội dung chỉ được gửi dạng chuỗi thuần; hiển thị luôn là text (không HTML).
export function CommentForm({ label, submitLabel, onSubmit, onCancel, autoFocus = false }) {
  const [text, setText] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const sending = useRef(false)
  const alive = useRef(true)
  const areaRef = useRef(null)

  useEffect(() => {
    alive.current = true
    if (autoFocus) areaRef.current?.focus()
    return () => { alive.current = false }
  }, [autoFocus])

  async function submit(event) {
    event.preventDefault()
    if (sending.current) return
    const content = text.trim()
    if (!content) { setFieldError(t.validation.required); areaRef.current?.focus(); return }
    if ([...content].length > MAX_COMMENT_LENGTH) { setFieldError(t.validation.tooLong(MAX_COMMENT_LENGTH)); areaRef.current?.focus(); return }
    sending.current = true
    setSubmitting(true)
    setFieldError('')
    setError('')
    try {
      await onSubmit(content)
      if (alive.current) setText('')
    } catch (err) {
      if (!alive.current) return
      const described = describeInteractionError(err, { fieldNames: ['content', 'parent_id'] })
      if (described.kind === 'field') setFieldError(described.message)
      else setError(described.message)
    } finally {
      sending.current = false
      if (alive.current) setSubmitting(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-3">
      <TextArea ref={areaRef} label={label} value={text} error={fieldError} disabled={submitting} placeholder={t.placeholder}
        hint={t.counter([...text].length, MAX_COMMENT_LENGTH)}
        onChange={(e) => { setText(e.target.value); if (fieldError) setFieldError('') }} />
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={submitting}>{submitting ? t.sending : submitLabel}</Button>
        {onCancel && <Button variant="secondary" onClick={onCancel} disabled={submitting}>{t.cancel}</Button>}
      </div>
    </form>
  )
}
