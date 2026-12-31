import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FilePen, PenSquare, Send, Trash2 } from 'lucide-react'
import { drafts as draftsApi } from '../../lib/api'
import { PAGE_SIZE } from '../../lib/config'
import { formatDateTime } from '../../lib/format'
import { withRedirect } from '../../lib/redirect'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Spinner } from '../../components/ui/Spinner'
import { useAuth } from '../auth/useAuth'
import { describeDraftError } from './postErrors'
import { vi } from '../../i18n/vi'

const t = vi.drafts

function formatPublishValidationError(err) {
  const details = Object.values(err?.fields ?? {}).filter(Boolean)
  if (!details.length) return t.publishIncomplete
  return `${t.publishIncomplete} (${details.slice(0, 3).join('; ')})`
}

// FE22: trang Bản nháp của tôi (/me/drafts). Chỉ tác giả xem được (RequireAuth + API /api/me/drafts).
export default function DraftsPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { status: authStatus, user } = useAuth()
  const viewerKey = authStatus === 'loading' ? null : user?.id ?? 'member'

  const [state, setState] = useState({ status: 'loading', items: [], page: 1, total: 0, error: '', viewerKey: null })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState('')
  const [notice, setNotice] = useState('')
  const [publishingId, setPublishingId] = useState(null)
  const [cardErrors, setCardErrors] = useState({})
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [reload, setReload] = useState(0)

  const moreController = useRef(null)
  const busyMore = useRef(false)
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  useEffect(() => {
    if (viewerKey === null) return
    const controller = new AbortController()
    draftsApi.list({ page: 1, limit: PAGE_SIZE, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setState({
          status: 'ready',
          items: result.data,
          page: 1,
          total: result.meta.total,
          error: '',
          viewerKey,
        })
        setCardErrors({})
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (err.status === 401) {
          navigate(withRedirect('/login', location.pathname + location.search))
          return
        }
        setState({
          status: 'error',
          items: [],
          page: 1,
          total: 0,
          error: describeDraftError(err, vi.errors.generic, { existingDraft: false }),
          viewerKey,
        })
      })
    return () => {
      controller.abort()
      moreController.current?.abort()
      busyMore.current = false
    }
  }, [viewerKey, reload, navigate, location.pathname, location.search])

  const retry = () => {
    setState({ status: 'loading', items: [], page: 1, total: 0, error: '', viewerKey })
    setMoreError('')
    setLoadingMore(false)
    setReload((n) => n + 1)
  }

  const loadMore = useCallback(() => {
    if (busyMore.current) return
    busyMore.current = true
    setLoadingMore(true)
    setMoreError('')
    const controller = new AbortController()
    moreController.current = controller
    const next = state.page + 1
    draftsApi.list({ page: next, limit: PAGE_SIZE, signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return
        setState((prev) => {
          const seen = new Set(prev.items.map((d) => d.id))
          return {
            ...prev,
            items: [...prev.items, ...result.data.filter((d) => !seen.has(d.id))],
            page: next,
            total: result.meta.total,
          }
        })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setMoreError(describeDraftError(err, t.loadMoreFailed, { existingDraft: false }))
      })
      .finally(() => {
        if (controller.signal.aborted) return
        busyMore.current = false
        setLoadingMore(false)
      })
  }, [state.page])

  function removeFromList(draftId) {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((d) => d.id !== draftId),
      total: Math.max(0, prev.total - 1),
    }))
    setCardErrors((prev) => {
      if (!(draftId in prev)) return prev
      const next = { ...prev }
      delete next[draftId]
      return next
    })
  }

  async function publishDraft(draft) {
    if (publishingId !== null || deleting) return
    setPublishingId(draft.id)
    setNotice('')
    setCardErrors((prev) => {
      const next = { ...prev }
      delete next[draft.id]
      return next
    })
    try {
      const post = await draftsApi.publish(draft.id)
      if (!alive.current) return
      navigate(`/posts/${post.id}`, { state: { posted: true } })
    } catch (err) {
      if (!alive.current) return
      if (err.status === 401) {
        navigate(withRedirect('/login', location.pathname + location.search))
        return
      }
      if (err.status === 404) {
        removeFromList(draft.id)
        setNotice(t.gone)
        return
      }
      const message = err.status === 400
        ? formatPublishValidationError(err)
        : describeDraftError(err, t.publishFailed)
      setCardErrors((prev) => ({ ...prev, [draft.id]: message }))
    } finally {
      if (alive.current) setPublishingId(null)
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget || deleting) return
    const targetId = deleteTarget.id
    setDeleting(true)
    setDeleteError('')
    try {
      await draftsApi.remove(targetId)
      if (!alive.current) return
      removeFromList(targetId)
      setDeleteTarget(null)
      setNotice(t.deleted)
    } catch (err) {
      if (!alive.current) return
      if (err.status === 401) {
        navigate(withRedirect('/login', location.pathname + location.search))
        return
      }
      if (err.status === 404) {
        removeFromList(targetId)
        setDeleteTarget(null)
        setNotice(t.gone)
        return
      }
      setDeleteError(describeDraftError(err, t.deleteFailed))
    } finally {
      if (alive.current) setDeleting(false)
    }
  }

  const loading = viewerKey === null || state.viewerKey !== viewerKey || state.status === 'loading'
  const hasMore = state.items.length < state.total

  return (
    <div className="max-w-3xl">
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="mb-6">
        <Button to="/posts/new">
          <PenSquare aria-hidden="true" size={18} strokeWidth={1.5} />
          {t.newPost}
        </Button>
      </div>

      {notice && <Alert tone="success" className="mb-6">{notice}</Alert>}

      {loading ? (
        <Spinner label={t.loading} />
      ) : state.status === 'error' ? (
        <div className="space-y-3">
          <Alert tone="error">{state.error}</Alert>
          <Button variant="secondary" onClick={retry}>{t.retry}</Button>
        </div>
      ) : state.items.length === 0 ? (
        <EmptyState title={t.emptyTitle} action={<Button to="/posts/new">{t.newPost}</Button>}>
          {t.emptyBody}
        </EmptyState>
      ) : (
        <>
          <ul aria-label={t.listLabel} className="space-y-4">
            {state.items.map((draft) => {
              const data = draft.data ?? {}
              const title = data.title?.trim() || t.untitled
              const excerpt = data.content?.trim() && data.content.trim() !== title ? data.content.trim() : ''
              const when = formatDateTime(draft.updatedAt)
              const dishLabel = data.dishName || (data.dishId ? t.dishFallback(data.dishId) : null)
              const meta = [
                data.ingredients?.length ? vi.post.ingredientCount(data.ingredients.length) : null,
                data.steps?.length ? vi.post.stepCount(data.steps.length) : null,
                when ? t.updatedAt(when) : null,
              ].filter(Boolean)
              const isPublishing = publishingId === draft.id
              const cardBusy = publishingId !== null || deleting
              const cardError = cardErrors[draft.id]

              return (
                <li key={draft.id} className="rounded-card border border-border bg-white p-5 shadow-card">
                  <article className="space-y-3">
                    {dishLabel && <p className="text-sm font-semibold text-jungle-green">{vi.post.dish(dishLabel)}</p>}
                    <h2 className="font-serif text-2xl font-semibold break-words">{title}</h2>
                    {excerpt && <p className="break-words whitespace-pre-line text-ink-muted">{excerpt}</p>}
                    {meta.length > 0 && <p className="text-sm text-ink-muted">{meta.join(' · ')}</p>}
                    {cardError && <Alert tone="error">{cardError}</Alert>}
                    <div className="flex flex-wrap gap-3 pt-1">
                      <Button to={`/posts/new?draft=${draft.id}`} variant="secondary">
                        <FilePen aria-hidden="true" size={18} strokeWidth={1.5} />
                        {t.openEdit}
                      </Button>
                      <Button onClick={() => publishDraft(draft)} disabled={cardBusy}>
                        <Send aria-hidden="true" size={18} strokeWidth={1.5} />
                        {isPublishing ? t.publishing : t.publish}
                      </Button>
                      <Button
                        variant="secondary"
                        disabled={cardBusy}
                        onClick={() => { setDeleteError(''); setDeleteTarget(draft) }}
                      >
                        <Trash2 aria-hidden="true" size={18} strokeWidth={1.5} />
                        {t.delete}
                      </Button>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
          <div className="mt-6 space-y-3">
            {moreError && <Alert tone="error">{moreError}</Alert>}
            {loadingMore && <Spinner label={t.loadingMore} />}
            {hasMore && !loadingMore && (
              <div className="flex justify-center">
                <Button variant="secondary" onClick={loadMore}>
                  {moreError ? t.retry : t.loadMore}
                </Button>
              </div>
            )}
          </div>
        </>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t.deleteDialog.title}
          body={t.deleteDialog.body}
          confirmLabel={t.deleteDialog.confirm}
          busyLabel={t.deleteDialog.deleting}
          cancelLabel={t.deleteDialog.cancel}
          busy={deleting}
          error={deleteError}
          onConfirm={handleDeleteConfirm}
          onCancel={() => { setDeleteTarget(null); setDeleteError('') }}
        />
      )}
    </div>
  )
}
