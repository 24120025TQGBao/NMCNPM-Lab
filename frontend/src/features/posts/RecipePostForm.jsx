import { useEffect, useId, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate } from 'react-router-dom'
import { Plus, Save, Trash2 } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { TextArea } from '../../components/ui/TextArea'
import { TextField } from '../../components/ui/TextField'
import { ReloginDialog } from '../auth/ReloginDialog'
import { DishPicker } from './DishPicker'
import { describeDraftError, describePostMutationError } from './postErrors'
import {
  hasAnyDraftContent,
  toDraftInput,
  toPostInput,
  validateDraftForm,
  validatePostForm,
} from './postFormValidation'
import { vi } from '../../i18n/vi'

const t = vi.createPost
const MAX_ROWS = 50

let nextKey = 0
const newIngredient = () => ({ key: ++nextKey, ingredientId: null, name: '', quantity: '', unit: '', toTaste: false, role: 'SECONDARY' })
const newStep = () => ({ key: ++nextKey, content: '' })

function buildInitialIngredients(list) {
  if (!Array.isArray(list) || list.length === 0) return [newIngredient()]
  return list.map((ing) => ({
    key: ++nextKey,
    ingredientId: ing.ingredientId ?? null,
    name: ing.name ?? '',
    quantity: ing.quantity === null || ing.quantity === undefined ? '' : String(ing.quantity),
    unit: ing.unit ?? '',
    toTaste: ing.toTaste ?? ing.quantity === null,
    role: ing.role === 'PRIMARY' ? 'PRIMARY' : 'SECONDARY',
  }))
}

function buildInitialSteps(list) {
  if (!Array.isArray(list) || list.length === 0) return [newStep()]
  return [...list]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((s) => ({ key: ++nextKey, content: s.content ?? '' }))
}

function serializeForm(form) {
  return JSON.stringify({
    dishId: form.dishId ?? null,
    title: form.title,
    content: form.content,
    ingredients: form.ingredients.map((r) => ({
      name: r.name,
      quantity: r.quantity,
      unit: r.unit,
      toTaste: r.toTaste,
      role: r.role,
    })),
    steps: form.steps.map((s) => s.content),
  })
}

// Form công thức dùng chung cho đăng bài mới (/posts/new), chỉnh sửa nháp (?draft=), và sửa bài (/posts/:id/edit).
export function RecipePostForm({
  initialValues = null,
  dishLocked = false,
  submitLabel = t.submit,
  submittingLabel = t.submitting,
  submitFailedMessage = t.submitFailed,
  leaveConfirmMessage = t.leaveConfirm,
  reloginTitle = vi.relogin.title,
  reloginSubmitLabel = vi.relogin.submit,
  cancelTo = null,
  cancelLabel = vi.editPost.cancel,
  hasExistingDraft = false,
  onSubmit,
  onSaveDraft = null,
}) {
  const navigate = useNavigate()
  const dishLockedId = useId()
  const ingredientsHintId = useId()
  const ingredientsErrorId = `${ingredientsHintId}-error`
  const formRef = useRef(null)
  const submittedRef = useRef(false)
  const submitControllerRef = useRef(null)

  const [dish, setDish] = useState(() => initialValues?.dish ?? null)
  const [title, setTitle] = useState(() => initialValues?.title ?? '')
  const [content, setContent] = useState(() => initialValues?.content ?? '')
  const [ingredients, setIngredients] = useState(() => buildInitialIngredients(initialValues?.ingredients))
  const [steps, setSteps] = useState(() => buildInitialSteps(initialValues?.steps))

  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [draftNotice, setDraftNotice] = useState('')
  const [busyAction, setBusyAction] = useState(null) // null | 'submit' | 'draft'
  const [reloginAction, setReloginAction] = useState(null) // null | 'submit' | 'draft'

  const form = { dishId: dish?.id ?? null, title, content, ingredients, steps }
  const currentSnapshot = serializeForm(form)
  const [savedSnapshot, setSavedSnapshot] = useState(() => currentSnapshot)
  const dirty = currentSnapshot !== savedSnapshot

  // Cảnh báo khi rời trang mà còn dữ liệu chưa gửi/lưu (đổi route trong ứng dụng và đóng/tải lại tab).
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && !submittedRef.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm(leaveConfirmMessage)) blocker.proceed()
    else blocker.reset()
  }, [blocker, leaveConfirmMessage])
  useEffect(() => {
    if (!dirty) return
    const handler = (event) => { if (!submittedRef.current) event.preventDefault() }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])
  useEffect(() => () => submitControllerRef.current?.abort(), [])

  const clearError = (...keys) => setErrors((prev) => {
    if (!keys.some((k) => k in prev)) return prev
    const next = { ...prev }
    for (const k of keys) delete next[k]
    return next
  })

  function focusFirstError(errs) {
    const el = formRef.current?.querySelector('[aria-invalid="true"]')
    if (el) el.focus()
    else if (Object.keys(errs).length) formRef.current?.querySelector('[data-form-error]')?.focus()
  }

  async function submit() {
    if (busyAction) return
    setFormError('')
    setDraftNotice('')
    const clientErrors = validatePostForm(form)
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors)
      setFormError(t.formInvalid)
      // Đợi giao diện gắn aria-invalid rồi mới focus.
      setTimeout(() => focusFirstError(clientErrors), 0)
      return
    }
    setErrors({})
    setBusyAction('submit')
    const controller = new AbortController()
    submitControllerRef.current = controller
    try {
      const result = await onSubmit(toPostInput(form), { signal: controller.signal, dirty })
      if (controller.signal.aborted) return
      submittedRef.current = true
      if (result?.navigateTo) {
        navigate(result.navigateTo, { state: result.navigateState, replace: result.replace })
      }
    } catch (err) {
      if (controller.signal.aborted) return
      if (err.status === 401) {
        setReloginAction('submit')
      } else if (err.status === 400) {
        const fields = err.fields ?? {}
        setErrors(fields)
        setFormError(Object.keys(fields).length ? t.formInvalid : err.message)
        setTimeout(() => focusFirstError(fields), 0)
      } else {
        // 5xx, mất mạng, 403, 404, 409, 413...: giữ nguyên toàn bộ dữ liệu.
        setFormError(describePostMutationError(err, submitFailedMessage))
      }
    } finally {
      if (!controller.signal.aborted) setBusyAction(null)
    }
  }

  async function saveDraft() {
    if (!onSaveDraft || busyAction) return
    setFormError('')
    setDraftNotice('')
    if (!hasAnyDraftContent(form)) {
      setFormError(t.draftEmpty)
      return
    }
    const clientErrors = validateDraftForm(form)
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors)
      setFormError(t.formInvalid)
      setTimeout(() => focusFirstError(clientErrors), 0)
      return
    }
    setErrors({})
    setBusyAction('draft')
    const controller = new AbortController()
    submitControllerRef.current = controller
    try {
      const result = await onSaveDraft(toDraftInput(form), { signal: controller.signal })
      if (controller.signal.aborted) return
      setSavedSnapshot(currentSnapshot)
      setDraftNotice(result?.notice || t.draftSaved)
    } catch (err) {
      if (controller.signal.aborted) return
      if (err.status === 401) {
        setReloginAction('draft')
      } else if (err.status === 400) {
        const fields = err.fields ?? {}
        setErrors(fields)
        setFormError(Object.keys(fields).length ? t.formInvalid : err.message)
        setTimeout(() => focusFirstError(fields), 0)
      } else {
        setFormError(describeDraftError(err, t.draftSaveFailed, { existingDraft: hasExistingDraft }))
      }
    } finally {
      if (!controller.signal.aborted) setBusyAction(null)
    }
  }

  const update = (setter, key, patch) => setter((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const submitting = busyAction === 'submit'
  const savingDraft = busyAction === 'draft'
  const busy = busyAction !== null

  return (
    <>
      <form ref={formRef} noValidate onSubmit={(e) => { e.preventDefault(); submit() }} className="space-y-8">
        {dishLocked ? (
          <div>
            <label htmlFor={dishLockedId} className="mb-1 block text-sm font-semibold">{t.dishSelect}</label>
            <input
              id={dishLockedId}
              type="text"
              readOnly
              disabled
              value={dish?.name ?? ''}
              aria-describedby={`${dishLockedId}-hint`}
              className="min-h-14 w-full rounded-control border border-border bg-surface px-4 text-base text-ink-muted"
            />
            <p id={`${dishLockedId}-hint`} className="mt-1 text-sm text-ink-muted">{vi.editPost.dishLockedHint}</p>
            {errors.dish_id && <p role="alert" className="mt-1 text-sm text-danger-fg">{errors.dish_id}</p>}
          </div>
        ) : (
          <DishPicker value={dish} onChange={(d) => { setDish(d); clearError('dish_id') }} error={errors.dish_id} />
        )}

        <TextField
          label={t.postTitle}
          value={title}
          maxLength={150}
          onChange={(e) => { setTitle(e.target.value); clearError('title') }}
          error={errors.title}
        />
        <TextArea
          label={t.postContent}
          hint={t.postContentHint}
          value={content}
          rows={4}
          onChange={(e) => { setContent(e.target.value); clearError('content') }}
          error={errors.content}
        />

        <fieldset
          aria-describedby={errors.ingredients ? `${ingredientsHintId} ${ingredientsErrorId}` : ingredientsHintId}
          className="space-y-4"
        >
          <legend className="font-serif text-2xl font-semibold">{t.ingredients}</legend>
          <p id={ingredientsHintId} className="text-sm">{t.primaryIngredientHint}</p>
          {errors.ingredients && (
            <p id={ingredientsErrorId} role="alert" data-form-error tabIndex={-1} className="text-sm text-danger-fg">
              {errors.ingredients}
            </p>
          )}
          {ingredients.map((row, i) => {
            const n = i + 1
            return (
              <div key={row.key} className="space-y-3 rounded-card border border-border bg-white p-4">
                <TextField
                  label={t.ingredientName(n)}
                  value={row.name}
                  onChange={(e) => {
                    update(setIngredients, row.key, { name: e.target.value, ingredientId: null })
                    clearError(`ingredients[${i}].name`)
                  }}
                  error={errors[`ingredients[${i}].name`]}
                />
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    label={t.ingredientQuantity(n)}
                    inputMode="decimal"
                    value={row.toTaste ? '' : row.quantity}
                    disabled={row.toTaste}
                    onChange={(e) => { update(setIngredients, row.key, { quantity: e.target.value }); clearError(`ingredients[${i}].quantity`) }}
                    error={errors[`ingredients[${i}].quantity`]}
                  />
                  <TextField
                    label={t.ingredientUnit(n)}
                    value={row.unit}
                    onChange={(e) => { update(setIngredients, row.key, { unit: e.target.value }); clearError(`ingredients[${i}].unit`) }}
                    error={errors[`ingredients[${i}].unit`]}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5"
                      aria-label={t.toTasteFor(n)}
                      checked={row.toTaste}
                      onChange={(e) => { update(setIngredients, row.key, { toTaste: e.target.checked }); clearError(`ingredients[${i}].quantity`) }}
                    />
                    <span aria-hidden="true">{t.toTaste}</span>
                  </label>
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5"
                      aria-label={t.primaryIngredientFor(n)}
                      checked={row.role === 'PRIMARY'}
                      onChange={(e) => {
                        update(setIngredients, row.key, { role: e.target.checked ? 'PRIMARY' : 'SECONDARY' })
                        clearError('ingredients')
                      }}
                    />
                    <span>{t.primaryIngredient}</span>
                  </label>
                  <Button
                    variant="secondary"
                    aria-label={t.removeIngredient(n)}
                    disabled={ingredients.length <= 1}
                    onClick={() => { setIngredients((rows) => rows.filter((r) => r.key !== row.key)); setErrors({}) }}
                  >
                    <Trash2 aria-hidden="true" size={18} strokeWidth={1.5} />
                  </Button>
                </div>
              </div>
            )
          })}
          <Button variant="secondary" disabled={ingredients.length >= MAX_ROWS} onClick={() => { setIngredients((rows) => [...rows, newIngredient()]); clearError('ingredients') }}>
            <Plus aria-hidden="true" size={18} strokeWidth={1.5} />
            {t.addIngredient}
          </Button>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="font-serif text-2xl font-semibold">{t.steps}</legend>
          {errors.steps && <p role="alert" data-form-error tabIndex={-1} className="text-sm text-danger-fg">{errors.steps}</p>}
          {steps.map((row, i) => {
            const n = i + 1
            return (
              <div key={row.key} className="flex items-start gap-3">
                <TextArea
                  className="min-w-0 flex-1"
                  label={t.stepContent(n)}
                  value={row.content}
                  onChange={(e) => { update(setSteps, row.key, { content: e.target.value }); clearError(`steps[${i}].content`) }}
                  error={errors[`steps[${i}].content`]}
                />
                <Button
                  variant="secondary"
                  className="mt-6"
                  aria-label={t.removeStep(n)}
                  disabled={steps.length <= 1}
                  onClick={() => { setSteps((rows) => rows.filter((r) => r.key !== row.key)); setErrors({}) }}
                >
                  <Trash2 aria-hidden="true" size={18} strokeWidth={1.5} />
                </Button>
              </div>
            )
          })}
          <Button variant="secondary" disabled={steps.length >= MAX_ROWS} onClick={() => { setSteps((rows) => [...rows, newStep()]); clearError('steps') }}>
            <Plus aria-hidden="true" size={18} strokeWidth={1.5} />
            {t.addStep}
          </Button>
        </fieldset>

        {draftNotice && (
          <Alert tone="success">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{draftNotice}</span>
              <Link to="/me/drafts" className="font-semibold underline">{t.viewDrafts}</Link>
            </div>
          </Alert>
        )}
        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy} className="w-full sm:w-auto">
            {submitting ? submittingLabel : submitLabel}
          </Button>
          {onSaveDraft && (
            <Button variant="secondary" disabled={busy} onClick={saveDraft} className="w-full sm:w-auto">
              <Save aria-hidden="true" size={18} strokeWidth={1.5} />
              {savingDraft ? t.savingDraft : t.saveDraft}
            </Button>
          )}
          {cancelTo && (
            <Button to={cancelTo} variant="secondary" className="w-full sm:w-auto">
              {cancelLabel}
            </Button>
          )}
        </div>
      </form>
      {reloginAction && (
        <ReloginDialog
          title={reloginAction === 'draft' ? vi.relogin.draftTitle : reloginTitle}
          submitLabel={reloginAction === 'draft' ? vi.relogin.draftSubmit : reloginSubmitLabel}
          onCancel={() => setReloginAction(null)}
          onSuccess={() => {
            const action = reloginAction
            setReloginAction(null)
            if (action === 'draft') saveDraft()
            else submit()
          }}
        />
      )}
    </>
  )
}
