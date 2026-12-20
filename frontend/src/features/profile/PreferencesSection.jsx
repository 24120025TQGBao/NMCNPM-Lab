import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { dishAttributes, me } from '../../lib/api'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { useAllergyFilter } from '../allergy/useAllergyFilter'
import { vi } from '../../i18n/vi'

const t = vi.profile.preferences

function chipClass(pressed) {
  return `inline-flex min-h-11 items-center rounded-full border px-4 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
    pressed ? 'border-jungle-green bg-jungle-green text-white' : 'border-border bg-white text-ink hover:bg-surface'
  }`
}

export function PreferencesSection() {
  const navigate = useNavigate()
  const { profileChanged } = useAllergyFilter()
  const { pathname, search } = useLocation()
  const loginUrl = withRedirect('/login', pathname + search)

  const [load, setLoad] = useState({ status: 'loading', error: '' }) // loading | ready | error | missing
  const [reload, setReload] = useState(0)
  const [catalog, setCatalog] = useState({ status: 'loading', items: [] }) // loading | ready | error
  const [catalogReload, setCatalogReload] = useState(0)
  const [selected, setSelected] = useState([])
  const [savedAttributes, setSavedAttributes] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState(false)
  const [formError, setFormError] = useState('')
  const sending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    me.getPreferences({ signal: controller.signal })
      .then((data) => {
        setSelected(data.attributeIds)
        setSavedAttributes(data.attributes)
        setLoad({ status: 'ready', error: '' })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err.status === 401) { navigate(loginUrl); return }
        setLoad({ status: err.status === 409 ? 'missing' : 'error', error: err.message || vi.errors.generic })
      })
    return () => controller.abort()
  }, [reload, navigate, loginUrl])

  useEffect(() => {
    const controller = new AbortController()
    dishAttributes.list({ signal: controller.signal })
      .then((items) => setCatalog({ status: 'ready', items }))
      .catch(() => { if (!controller.signal.aborted) setCatalog({ status: 'error', items: [] }) })
    return () => controller.abort()
  }, [catalogReload])

  const retry = () => { setLoad({ status: 'loading', error: '' }); setReload((n) => n + 1) }
  const retryCatalog = () => { setCatalog({ status: 'loading', items: [] }); setCatalogReload((n) => n + 1) }
  const touch = () => { setSaved(false); setFormError('') }

  const toggleAttribute = (id) => {
    touch()
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const clearSelection = () => {
    touch()
    setSelected([])
  }

  async function save() {
    if (sending.current) return
    sending.current = true
    setSubmitting(true)
    setSaved(false)
    setFormError('')
    try {
      const data = await me.updatePreferences({ attributeIds: selected })
      setSelected(data.attributeIds)
      setSavedAttributes(data.attributes)
      setSaved(true)
      profileChanged()
    } catch (err) {
      if (err.status === 401) { navigate(loginUrl); return }
      if (err.status === 409) { setFormError(vi.profile.missing); return }
      const detail = Object.values(err.fields ?? {}).join(' ')
      setFormError(detail || err.message || vi.errors.generic)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  if (load.status === 'loading') return <Spinner label={t.loading} />
  if (load.status === 'missing') return <Alert tone="error">{vi.profile.missing}</Alert>
  if (load.status === 'error') {
    return (
      <div className="mt-8 space-y-3">
        <Alert tone="error">{load.error}</Alert>
        <Button variant="secondary" onClick={retry}>{vi.profile.retry}</Button>
      </div>
    )
  }

  const savedById = new Map(savedAttributes.map((item) => [item.id, item]))
  const knownIds = new Set(catalog.items.map((item) => item.id))
  const categories = catalog.items.filter((item) => item.group === 'CATEGORY')
  const flavors = catalog.items.filter((item) => item.group === 'FLAVOR')

  const orphanCategories = []
  const orphanFlavors = []
  const orphanUnknown = []
  for (const id of selected) {
    if (knownIds.has(id)) continue
    const savedAttr = savedById.get(id)
    if (savedAttr?.group === 'CATEGORY') orphanCategories.push(savedAttr)
    else if (savedAttr?.group === 'FLAVOR') orphanFlavors.push(savedAttr)
    else orphanUnknown.push({ id, name: savedAttr?.name || t.unknownAttribute(id) })
  }

  const categoryItems = [...categories, ...orphanCategories]
  const flavorItems = [...flavors, ...orphanFlavors]

  return (
    <section aria-labelledby="preferences-title" className="mt-8 rounded-card border border-border bg-white p-5">
      <h2 id="preferences-title" className="font-serif text-2xl font-semibold">{t.title}</h2>
      <p className="mt-1 text-ink-muted">{t.intro}</p>

      {catalog.status === 'loading' && <div className="mt-4"><Spinner label={t.optionsLoading} /></div>}
      {catalog.status === 'error' && (
        <div className="mt-4 space-y-3">
          <Alert tone="warning">{t.optionsFailed}</Alert>
          <Button variant="secondary" onClick={retryCatalog}>{vi.profile.retry}</Button>
        </div>
      )}

      <h3 className="mt-5 font-semibold">{t.categoriesTitle}</h3>
      {categoryItems.length === 0 && catalog.status === 'ready' ? (
        <p className="mt-2 text-ink-muted">{t.emptyCategories}</p>
      ) : (
        <div role="group" aria-label={t.categoriesTitle} className="mt-2 flex flex-wrap gap-2">
          {categoryItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={chipClass(selected.includes(item.id))}
              aria-pressed={selected.includes(item.id)}
              disabled={submitting}
              onClick={() => toggleAttribute(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}

      <h3 className="mt-6 font-semibold">{t.flavorsTitle}</h3>
      {flavorItems.length === 0 && catalog.status === 'ready' ? (
        <p className="mt-2 text-ink-muted">{t.emptyFlavors}</p>
      ) : (
        <div role="group" aria-label={t.flavorsTitle} className="mt-2 flex flex-wrap gap-2">
          {flavorItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={chipClass(selected.includes(item.id))}
              aria-pressed={selected.includes(item.id)}
              disabled={submitting}
              onClick={() => toggleAttribute(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}

      {orphanUnknown.length > 0 && (
        <>
          <h3 className="mt-6 font-semibold">{t.otherTitle}</h3>
          <div role="group" aria-label={t.otherTitle} className="mt-2 flex flex-wrap gap-2">
            {orphanUnknown.map((item) => (
              <button
                key={`unknown-${item.id}`}
                type="button"
                className={chipClass(true)}
                aria-pressed
                disabled={submitting}
                onClick={() => toggleAttribute(item.id)}
              >
                {item.name}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="mt-5 space-y-3">
        {formError && <Alert tone="error">{formError}</Alert>}
        {saved && <Alert tone="success">{vi.profile.saved}</Alert>}
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={submitting} onClick={save}>{submitting ? vi.profile.saving : t.save}</Button>
          {selected.length > 0 && (
            <Button variant="secondary" disabled={submitting} onClick={clearSelection}>{t.clear}</Button>
          )}
        </div>
      </div>
    </section>
  )
}
