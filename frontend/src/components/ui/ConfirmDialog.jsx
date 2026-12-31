import { useEffect, useId, useRef } from 'react'
import { Alert } from './Alert'
import { Button } from './Button'

// Hộp thoại xác nhận dùng chung (xóa bài, xóa bản nháp...).
// Khóa cả hai nút khi đang xử lý; phím Escape đóng khi chưa bận; khôi phục focus khi đóng.
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  busyLabel,
  cancelLabel,
  confirmVariant = 'danger',
  busy = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  const titleId = useId()
  const bodyId = useId()
  const cancelRef = useRef(null)

  useEffect(() => {
    const previous = document.activeElement
    cancelRef.current?.focus()
    return () => previous?.focus?.()
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
      onKeyDown={(e) => { if (e.key === 'Escape' && !busy) onCancel() }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="max-h-full w-full max-w-md overflow-y-auto rounded-card bg-surface p-6 shadow-card"
      >
        <h2 id={titleId} className="font-serif text-2xl font-semibold">{title}</h2>
        <p id={bodyId} className="mt-2 text-ink-muted">{body}</p>
        {error && <Alert tone="error" className="mt-4">{error}</Alert>}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant={confirmVariant} onClick={onConfirm} disabled={busy}>
            {busy ? (busyLabel || confirmLabel) : confirmLabel}
          </Button>
          <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
