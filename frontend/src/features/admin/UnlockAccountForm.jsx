import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { admin } from '../../lib/api'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { vi } from '../../i18n/vi'
import { describeAdminError } from './adminErrors'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const t = vi.admin.unlock

// Contract chưa có API liệt kê tài khoản bị khóa nên mở khóa theo mã tài khoản (UUID).
export function UnlockAccountForm({ onUnlocked }) {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [userId, setUserId] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState({})
  const [generalError, setGeneralError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const sending = useRef(false)

  async function submit(event) {
    event.preventDefault()
    if (sending.current) return
    const next = {}
    if (!UUID_RE.test(userId.trim())) next.userId = t.idInvalid
    if (!reason.trim()) next.reason = vi.admin.dialog.reasonRequired
    setErrors(next)
    setGeneralError('')
    if (next.userId || next.reason) return
    sending.current = true
    setSubmitting(true)
    try {
      await admin.setUserStatus(userId.trim(), { status: 'ACTIVE', reason: reason.trim() })
      setUserId('')
      setReason('')
      onUnlocked()
    } catch (err) {
      const described = describeAdminError(err, 'lock')
      if (described.kind === 'unauthorized') {
        navigate(withRedirect('/login', pathname + search))
        return
      }
      if (described.reason) setErrors({ reason: described.reason })
      else setGeneralError(described.general)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  return (
    <section aria-labelledby="unlock-title" className="mt-10 rounded-card border border-border bg-white p-5">
      <h2 id="unlock-title" className="font-serif text-2xl font-semibold">{t.title}</h2>
      <p className="mt-1 text-ink-muted">{t.hint}</p>
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        <TextField label={t.idLabel} value={userId} error={errors.userId} disabled={submitting} autoComplete="off" onChange={(e) => setUserId(e.target.value)} />
        <TextArea label={vi.admin.dialog.reasonLabel} value={reason} error={errors.reason} disabled={submitting} onChange={(e) => setReason(e.target.value)} />
        {generalError && <Alert tone="error">{generalError}</Alert>}
        <Button type="submit" disabled={submitting}>{submitting ? vi.admin.dialog.sending : t.submit}</Button>
      </form>
    </section>
  )
}
