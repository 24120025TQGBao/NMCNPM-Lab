import { useId, useRef, useState } from 'react'
import { Film, ImagePlus, Trash2 } from 'lucide-react'
import { uploads } from '../../lib/api'
import { MAX_POST_ATTACHMENTS, validateMediaFile } from '../../lib/mediaValidation'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { vi } from '../../i18n/vi'

const t = vi.createPost.media

// Component tải ảnh/video dùng chung cho bài đăng công thức (US14) và bài đánh giá (US15).
export function MediaUploader({
  items = [],
  onChange,
  disabled = false,
  allowVideo = true,
  maxItems = MAX_POST_ATTACHMENTS,
  error: externalError = '',
}) {
  const inputId = useId()
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const accept = allowVideo
    ? '.jpg,.jpeg,.png,.webp,.mp4,image/jpeg,image/png,image/webp,video/mp4'
    : '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'

  async function handleFileChange(event) {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (selected.length === 0) return

    setError('')
    if (items.length + selected.length > maxItems) {
      setError(t.maxExceeded(maxItems))
      return
    }

    const validFiles = []
    const invalidMessages = []
    for (const file of selected) {
      const check = validateMediaFile(file, { allowVideo })
      if (!check.ok) {
        invalidMessages.push(`${file.name}: ${check.error}`)
      } else {
        validFiles.push(file)
      }
    }

    if (invalidMessages.length > 0) {
      setError(invalidMessages.join(' '))
      if (validFiles.length === 0) return
    }

    setUploading(true)
    const uploaded = []
    try {
      for (const file of validFiles) {
        const res = await uploads.uploadPostMedia(file)
        uploaded.push({
          path: res.path,
          url: res.url,
          type: res.type,
          name: file.name,
        })
      }
      if (uploaded.length > 0) {
        onChange?.([...items, ...uploaded])
      }
    } catch (err) {
      if (uploaded.length > 0) {
        onChange?.([...items, ...uploaded])
      }
      setError(err?.message || t.uploadFailed)
    } finally {
      setUploading(false)
    }
  }

  function removeItem(pathToRemove) {
    onChange?.(items.filter((item) => item.path !== pathToRemove))
    setError('')
  }

  const displayError = error || externalError

  return (
    <fieldset className="space-y-3">
      <legend className="font-serif text-2xl font-semibold">{t.title}</legend>
      <p className="text-sm text-ink-muted">{t.hint}</p>

      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          multiple
          aria-label={t.inputLabel}
          className="sr-only"
          disabled={disabled || uploading || items.length >= maxItems}
          onChange={handleFileChange}
        />
        <Button
          variant="secondary"
          disabled={disabled || uploading || items.length >= maxItems}
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus aria-hidden="true" size={18} strokeWidth={1.5} />
          {uploading ? t.uploading : t.selectButton}
        </Button>
        <span className="text-sm text-ink-muted">
          {items.length}/{maxItems}
        </span>
      </div>

      {displayError && <Alert tone="error">{displayError}</Alert>}

      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label={t.title}>
          {items.map((item) => (
            <li
              key={item.path}
              className="relative overflow-hidden rounded-card border border-border bg-white"
            >
              {item.type === 'VIDEO' ? (
                item.url ? (
                  <video
                    src={item.url}
                    controls
                    preload="metadata"
                    className="h-36 w-full bg-black object-cover"
                  />
                ) : (
                  <div className="flex h-36 items-center justify-center gap-2 bg-surface text-sm text-ink-muted">
                    <Film aria-hidden="true" size={20} />
                    <span>{t.videoBadge}</span>
                  </div>
                )
              ) : (
                <img
                  src={item.url || ''}
                  alt={item.name || 'Ảnh đính kèm'}
                  className="h-36 w-full object-cover"
                />
              )}
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="truncate text-xs text-ink-muted">{item.name || item.path}</span>
                <Button
                  variant="secondary"
                  aria-label={t.remove(item.name || item.path)}
                  disabled={disabled || uploading}
                  onClick={() => removeItem(item.path)}
                >
                  <Trash2 aria-hidden="true" size={16} strokeWidth={1.5} />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}
