import { useEffect, useRef, useState } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { vi } from '../../i18n/vi'

const t = vi.admin.dialog

// Hộp thoại xác nhận bắt buộc nhập lý do.
//  - onConfirm(reason): async. Ném lỗi để hộp thoại hiện lỗi; resolve thì phía gọi tự đóng hộp thoại.
//  - describeError(err): { reason?, general? } để gắn lỗi vào ô lý do hoặc hiện chung.
//  - Cả hai nút bị vô hiệu khi đang gửi; ref chặn gửi hai lần.
//  - blockedMessage: nếu có thì không cho gửi và hiện thông báo này.
export function ReasonDialog({ title, description, confirmLabel, confirmVariant = 'primary', blockedMessage, onConfirm, onCancel, describeError }) {
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [generalError, setGeneralError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const sending = useRef(false)
  const textareaRef = useRef(null)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    const previous = document.activeElement
    textareaRef.current?.focus()
    return () => {
      alive.current = false
      previous?.focus?.()
    }
  }, [])

  async function submit(event) {
    event.preventDefault()
    if (sending.current || blockedMessage) return
    if (!reason.trim()) {
      setFieldError(t.reasonRequired)
      textareaRef.current?.focus()
      return
    }
    sending.current = true
    setSubmitting(true)
    setFieldError('')
    setGeneralError('')
    try {
      await onConfirm(reason.trim())
    } catch (err) {
      if (!alive.current) return
      const described = describeError(err)
      setFieldError(described.reason ?? '')
      setGeneralError(described.general ?? '')
      if (described.reason) textareaRef.current?.focus()
    } finally {
      sending.current = false
      if (alive.current) setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4" onKeyDown={(e) => { if (e.key === 'Escape' && !sending.current) onCancel() }}>
      <div role="dialog" aria-modal="true" aria-labelledby="reason-dialog-title" className="max-h-full w-full max-w-md overflow-y-auto rounded-card bg-surface p-6 shadow-card">
        <h2 id="reason-dialog-title" className="font-serif text-2xl font-semibold">{title}</h2>
        {description && <p className="mt-2 text-ink-muted">{description}</p>}
        <form noValidate onSubmit={submit} className="mt-4 space-y-4">
          <TextArea
            ref={textareaRef}
            label={t.reasonLabel}
            value={reason}
            error={fieldError}
            disabled={submitting}
            onChange={(e) => { setReason(e.target.value); if (fieldError) setFieldError('') }}
          />
          {blockedMessage && <Alert tone="warning">{blockedMessage}</Alert>}
          {generalError && <Alert tone="error">{generalError}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant={confirmVariant} disabled={submitting || Boolean(blockedMessage)}>
              {submitting ? t.sending : confirmLabel}
            </Button>
            <Button variant="secondary" onClick={onCancel} disabled={submitting}>{t.cancel}</Button>
          </div>
        </form>
      </div>
    </div>
  )
}
