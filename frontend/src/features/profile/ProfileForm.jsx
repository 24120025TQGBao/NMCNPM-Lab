import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ImagePlus, Trash2 } from 'lucide-react'
import { me, uploads } from '../../lib/api'
import { validateMediaFile } from '../../lib/mediaValidation'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { TextField } from '../../components/ui/TextField'
import { vi } from '../../i18n/vi'
import { useAuth } from '../auth/useAuth'
import { PROFILE_FIELD_BY_API, validateProfile } from './profileValidation'

const t = vi.profile
const EMPTY = { displayName: '', avatarUrl: '' }
const toValues = (profile) => ({ displayName: profile.displayName, avatarUrl: profile.avatarUrl ?? '' })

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
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarNotice, setAvatarNotice] = useState('')
  const [avatarUploadError, setAvatarUploadError] = useState('')
  const [saved, setSaved] = useState(false)
  const [formError, setFormError] = useState('')
  const sending = useRef(false)
  const avatarInputRef = useRef(null)
  const avatarInputId = useId()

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
    if (field === 'avatarUrl') {
      setAvatarNotice('')
      setAvatarUploadError('')
    }
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  async function handleAvatarSelect(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setAvatarNotice('')
    setAvatarUploadError('')
    setSaved(false)

    const check = validateMediaFile(file, { allowVideo: false })
    if (!check.ok) {
      setAvatarUploadError(check.error)
      return
    }

    setUploadingAvatar(true)
    try {
      const uploaded = await uploads.uploadAvatar(file)
      if (uploaded?.url) {
        setValues((prev) => ({ ...prev, avatarUrl: uploaded.url }))
        setErrors((prev) => ({ ...prev, avatarUrl: undefined }))
        setAvatarNotice(t.info.avatarUploaded)
      }
    } catch (err) {
      if (err.status === 401) { navigate(loginUrl); return }
      setAvatarUploadError(err.message || t.info.avatarUploadFailed)
    } finally {
      setUploadingAvatar(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (sending.current) return
    setSaved(false)
    setFormError('')
    const found = validateProfile(values)
    setErrors(found)
    const first = ['displayName', 'avatarUrl'].find((key) => found[key])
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

        <div className="space-y-3 rounded-card border border-border bg-surface/50 p-4">
          <div className="flex flex-wrap items-center gap-4">
            {values.avatarUrl ? (
              <img
                src={values.avatarUrl}
                alt={values.displayName || t.info.avatarUrl}
                className="size-16 rounded-full border border-border object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-16 items-center justify-center rounded-full bg-lime-zest text-xl font-bold text-jungle-green"
              >
                {values.displayName.trim().charAt(0).toUpperCase() || '?'}
              </span>
            )}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={avatarInputRef}
                  id={avatarInputId}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  aria-label={t.info.avatarUploadLabel}
                  className="sr-only"
                  disabled={submitting || uploadingAvatar}
                  onChange={handleAvatarSelect}
                />
                <Button
                  variant="secondary"
                  disabled={submitting || uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  <ImagePlus aria-hidden="true" size={18} strokeWidth={1.5} />
                  {uploadingAvatar ? t.info.avatarUploading : t.info.avatarUploadButton}
                </Button>
                {values.avatarUrl && (
                  <Button
                    variant="secondary"
                    disabled={submitting || uploadingAvatar}
                    onClick={() => {
                      setValues((prev) => ({ ...prev, avatarUrl: '' }))
                      setAvatarNotice('')
                      setAvatarUploadError('')
                      setSaved(false)
                    }}
                  >
                    <Trash2 aria-hidden="true" size={16} strokeWidth={1.5} />
                    {t.info.avatarRemove}
                  </Button>
                )}
              </div>
              <p className="text-xs text-ink-muted">{t.info.avatarUploadHint}</p>
            </div>
          </div>
          {avatarUploadError && <Alert tone="error">{avatarUploadError}</Alert>}
          {avatarNotice && <Alert tone="success">{avatarNotice}</Alert>}
        </div>

        <TextField label={t.info.avatarUrl} name="avatarUrl" type="url" autoComplete="off" hint={t.info.avatarHint}
          value={values.avatarUrl} onChange={edit('avatarUrl')} error={errors.avatarUrl} disabled={submitting || uploadingAvatar} />
        {formError && <Alert tone="error">{formError}</Alert>}
        {saved && <Alert tone="success">{t.saved}</Alert>}
        <Button type="submit" disabled={submitting || uploadingAvatar}>{submitting ? t.saving : t.info.save}</Button>
      </form>
    </section>
  )
}
