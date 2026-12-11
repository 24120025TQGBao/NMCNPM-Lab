import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { allergyGroups, me } from '../../lib/api'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { useAllergyFilter } from '../allergy/useAllergyFilter'
import { vi } from '../../i18n/vi'
import { IngredientSearchInput } from './IngredientSearchInput'

const t = vi.profile.allergies
const INPUT_ID = 'restriction-input'

function chipClass(pressed) {
  return `inline-flex min-h-11 items-center rounded-full border px-4 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
    pressed ? 'border-jungle-green bg-jungle-green text-white' : 'border-border bg-white text-ink hover:bg-surface'
  }`
}

export function AllergySection() {
  const navigate = useNavigate()
  const { profileChanged } = useAllergyFilter() // FE14: kết quả gợi ý đã lọc theo hồ sơ cũ phải bị xóa
  const { pathname, search } = useLocation()
  const loginUrl = withRedirect('/login', pathname + search)

  const [load, setLoad] = useState({ status: 'loading', error: '' }) // loading | ready | error | missing
  const [reload, setReload] = useState(0)
  const [groups, setGroups] = useState({ status: 'loading', items: [] }) // loading | ready | error
  const [groupsReload, setGroupsReload] = useState(0)
  const [selected, setSelected] = useState([])
  const [restrictions, setRestrictions] = useState([]) // { ingredientId, type }
  // API chỉ trả ID nguyên liệu nên tên chỉ biết với các nguyên liệu vừa chọn trong phiên này.
  const [names, setNames] = useState({})
  const [addError, setAddError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState(false)
  const [formError, setFormError] = useState('')
  const sending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    me.getAllergies({ signal: controller.signal })
      .then((data) => {
        setSelected(data.allergyGroupIds)
        setRestrictions(data.ingredientRestrictions)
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
    allergyGroups.list({ signal: controller.signal })
      .then((items) => setGroups({ status: 'ready', items }))
      .catch(() => { if (!controller.signal.aborted) setGroups({ status: 'error', items: [] }) })
    return () => controller.abort()
  }, [groupsReload])

  const retry = () => { setLoad({ status: 'loading', error: '' }); setReload((n) => n + 1) }
  const retryGroups = () => { setGroups({ status: 'loading', items: [] }); setGroupsReload((n) => n + 1) }
  const touch = () => { setSaved(false); setFormError('') }

  const toggleGroup = (id) => {
    touch()
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const nameOf = (ingredientId) => names[ingredientId] || t.ingredientFallback(ingredientId)

  function addIngredient(item) {
    const ingredientId = Number(item?.id)
    if (!Number.isSafeInteger(ingredientId) || ingredientId <= 0) return
    const name = item.name || t.ingredientFallback(ingredientId)
    if (restrictions.some((row) => row.ingredientId === ingredientId)) {
      setAddError(t.duplicate(name))
      return
    }
    touch()
    setAddError('')
    setNames((prev) => ({ ...prev, [ingredientId]: name }))
    setRestrictions((prev) => [...prev, { ingredientId, type: 'ALLERGY' }])
  }

  const changeType = (ingredientId, type) => {
    touch()
    setRestrictions((prev) => prev.map((row) => (row.ingredientId === ingredientId ? { ...row, type } : row)))
  }
  const removeIngredient = (ingredientId) => {
    touch()
    setAddError('')
    setRestrictions((prev) => prev.filter((row) => row.ingredientId !== ingredientId))
  }

  async function save() {
    if (sending.current) return
    sending.current = true
    setSubmitting(true)
    setSaved(false)
    setFormError('')
    try {
      // Gửi đủ cả hai mảng (rỗng là []), kể cả nhóm đã lưu mà danh sách nhóm chưa tải được.
      const data = await me.updateAllergies({ allergyGroupIds: selected, ingredientRestrictions: restrictions })
      setSelected(data.allergyGroupIds)
      setRestrictions(data.ingredientRestrictions)
      setSaved(true)
      profileChanged()
    } catch (err) {
      if (err.status === 401) { navigate(loginUrl); return }
      if (err.status === 409) { setFormError(vi.profile.missing); return }
      const detail = Object.values(err.fields ?? {}).join(' ')
      setFormError(detail || err.message || vi.errors.generic) // giữ nguyên danh sách đang chọn
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  if (load.status === 'loading') return <Spinner label={vi.profile.loading} />
  if (load.status === 'missing') return <Alert tone="error">{vi.profile.missing}</Alert>
  if (load.status === 'error') {
    return (
      <div className="space-y-3">
        <Alert tone="error">{load.error}</Alert>
        <Button variant="secondary" onClick={retry}>{vi.profile.retry}</Button>
      </div>
    )
  }

  const known = new Set(groups.items.map((g) => g.id))
  const orphanIds = selected.filter((id) => !known.has(id)) // nhóm đã lưu nhưng chưa có tên (danh sách chưa tải được)

  return (
    <section aria-labelledby="allergy-title" className="mt-8 rounded-card border border-border bg-white p-5">
      <h2 id="allergy-title" className="font-serif text-2xl font-semibold">{t.title}</h2>
      <p className="mt-1 text-ink-muted">{t.intro}</p>

      <h3 className="mt-5 font-semibold">{t.groupsTitle}</h3>
      {groups.status === 'loading' && <Spinner label={t.groupsLoading} />}
      {groups.status === 'error' && (
        <div className="mt-2 space-y-3">
          <Alert tone="warning">{t.groupsFailed}</Alert>
          <Button variant="secondary" onClick={retryGroups}>{vi.profile.retry}</Button>
        </div>
      )}
      <div role="group" aria-label={t.groupsTitle} className="mt-2 flex flex-wrap gap-2">
        {groups.items.map((group) => (
          <button key={group.id} type="button" className={chipClass(selected.includes(group.id))} aria-pressed={selected.includes(group.id)}
            disabled={submitting} onClick={() => toggleGroup(group.id)}>
            {group.name}
          </button>
        ))}
        {orphanIds.map((id) => (
          <button key={`unknown-${id}`} type="button" className={chipClass(true)} aria-pressed disabled={submitting} onClick={() => toggleGroup(id)}>
            {t.unknownGroup(id)}
          </button>
        ))}
      </div>

      <h3 className="mt-6 font-semibold">{t.ingredientsTitle}</h3>
      <label htmlFor={INPUT_ID} className="mt-2 mb-1 block text-sm font-semibold">{t.ingredientInputLabel}</label>
      <IngredientSearchInput id={INPUT_ID} placeholder={t.ingredientPlaceholder} disabled={submitting} onSelect={addIngredient} error={addError} />
      {restrictions.length === 0 ? (
        <p className="mt-3 text-ink-muted">{t.noRestrictions}</p>
      ) : (
        <ul aria-label={t.listLabel} className="mt-3 divide-y divide-border rounded-control border border-border">
          {restrictions.map((row) => {
            const name = nameOf(row.ingredientId)
            return (
              <li key={row.ingredientId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2">
                <span className="font-medium break-words">{name}</span>
                <span className="flex items-center gap-2">
                  <select aria-label={t.typeLabel(name)} value={row.type} disabled={submitting}
                    onChange={(e) => changeType(row.ingredientId, e.target.value)}
                    className="min-h-11 rounded-control border border-border bg-white px-3">
                    <option value="ALLERGY">{t.types.ALLERGY}</option>
                    <option value="AVOID">{t.types.AVOID}</option>
                  </select>
                  <Button variant="secondary" disabled={submitting} onClick={() => removeIngredient(row.ingredientId)} aria-label={t.remove(name)}>×</Button>
                </span>
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-5 space-y-3">
        {formError && <Alert tone="error">{formError}</Alert>}
        {saved && <Alert tone="success">{vi.profile.saved}</Alert>}
        <Button disabled={submitting} onClick={save}>{submitting ? vi.profile.saving : t.save}</Button>
      </div>
    </section>
  )
}
