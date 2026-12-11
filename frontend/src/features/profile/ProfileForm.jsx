import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { me } from '../../lib/api'
import { MAX_DIETARY_NOTES_LENGTH } from '../../lib/config'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { vi } from '../../i18n/vi'
import { useAuth } from '../auth/useAuth'
import { PROFILE_FIELD_BY_API, validateProfile } from './profileValidation'

const t = vi.profile
const EMPTY = { displayName: '', avatarUrl: '', dietaryNotes: '' }
const toValues = (profile) => ({ displayName: profile.displayName, avatarUrl: profile.avatarUrl ?? '', dietaryNotes: profile.dietaryNotes ?? '' })

export function ProfileForm() {
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const { refreshProfile } = useAuth()
  const loginUrl = withRedirect('/login', pathname + search)

  const [load, setLoad] = useState({ status: 'loading', error: '' }) // loading | ready | error | missing
  const [reload, setReload] = useState(0)
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState(false)
  const [formError, setFormError] = useState('')
  const sending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    me.getProfile({ signal: controller.signal })
      .then((profile) => {
        setValues(toValues(profile))
        setLoad({ status: 'ready', error: '' })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err.status === 401) { navigate(loginUrl); return }
        setLoad({ status: err.status === 409 ? 'missing' : 'error', error: err.message || vi.errors.generic })
      })
    return () => controller.abort()
  }, [reload, navigate, loginUrl])

  const retry = () => {
    setLoad({ status: 'loading', error: '' })
    setReload((n) => n + 1)
  }
  const edit = (field) => (event) => {
    setValues((prev) => ({ ...prev, [field]: event.target.value }))
    setSaved(false)
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  async function submit(event) {
    event.preventDefault()
    if (sending.current) return
    setSaved(false)
    setFormError('')
    const found = validateProfile(values)
    setErrors(found)
    const first = ['displayName', 'avatarUrl', 'dietaryNotes'].find((key) => found[key])
    if (first) {
      event.currentTarget.elements[first]?.focus()
      return
    }
    sending.current = true
    setSubmitting(true)
    try {
      const profile = await me.updateProfile(values)
      setValues(toValues(profile)) // dữ liệu khớp response của server
      setSaved(true)
      // Cập nhật tên ở header. Lỗi làm mới không ảnh hưởng việc đã lưu.
      refreshProfile?.().catch(() => {})
    } catch (err) {
      if (err.status === 401) { navigate(loginUrl); return }
      if (err.status === 409) { setFormError(t.missing); return }
      const fields = {}
      for (const [apiField, message] of Object.entries(err.fields ?? {})) {
        const key = PROFILE_FIELD_BY_API[apiField]
        if (key) fields[key] = message
      }
      setErrors(fields)
      // Giữ nguyên dữ liệu đã nhập; lỗi 400 có trường thì hiện dưới trường, còn lại hiện chung.
      if (!Object.keys(fields).length) setFormError(err.message || vi.errors.generic)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  if (load.status === 'loading') return <Spinner label={t.loading} />
  if (load.status === 'missing') return <Alert tone="error">{t.missing}</Alert>
  if (load.status === 'error') {
    return (
      <div className="space-y-3">
        <Alert tone="error">{load.error}</Alert>
        <Button variant="secondary" onClick={retry}>{t.retry}</Button>
      </div>
    )
  }

  return (
    <section aria-labelledby="profile-info-title" className="rounded-card border border-border bg-white p-5">
      <h2 id="profile-info-title" className="font-serif text-2xl font-semibold">{t.info.title}</h2>
      <form noValidate onSubmit={submit} className="mt-4 space-y-4">
        <TextField label={t.info.displayName} name="displayName" autoComplete="nickname"
          value={values.displayName} onChange={edit('displayName')} error={errors.displayName} disabled={submitting} />
        <TextField label={t.info.avatarUrl} name="avatarUrl" type="url" autoComplete="off" hint={t.info.avatarHint}
          value={values.avatarUrl} onChange={edit('avatarUrl')} error={errors.avatarUrl} disabled={submitting} />
        <TextArea label={t.info.dietaryNotes} name="dietaryNotes" rows={4}
          hint={t.info.dietaryHint([...values.dietaryNotes].length, MAX_DIETARY_NOTES_LENGTH)}
          value={values.dietaryNotes} onChange={edit('dietaryNotes')} error={errors.dietaryNotes} disabled={submitting} />
        {formError && <Alert tone="error">{formError}</Alert>}
        {saved && <Alert tone="success">{t.saved}</Alert>}
        <Button type="submit" disabled={submitting}>{submitting ? t.saving : t.info.save}</Button>
      </form>
    </section>
  )
}
