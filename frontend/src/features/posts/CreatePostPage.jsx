import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { dishes as dishesApi, drafts as draftsApi, posts as postsApi } from '../../lib/api'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Spinner } from '../../components/ui/Spinner'
import { useAuth } from '../auth/useAuth'
import { RecipePostForm } from './RecipePostForm'
import { describeDraftError } from './postErrors'
import { vi } from '../../i18n/vi'

const t = vi.createPost
const isUnavailable = (err) => err?.status === 404 || err?.status === 400

// FE05 + FE22: form đăng bài công thức, hỗ trợ lưu bản nháp và mở lại bản nháp (?draft=<id>) để sửa hoặc đăng.
export default function CreatePostPage() {
  const [searchParams] = useSearchParams()
  const queryDraftId = searchParams.get('draft')
  const { status: authStatus, user } = useAuth()
  const viewerKey = authStatus === 'loading' ? null : user?.id ?? 'member'

  // activeDraftId theo dõi id nháp hiện tại (mở từ ?draft= hoặc vừa tạo qua nút "Lưu nháp").
  const [createdDraftId, setCreatedDraftId] = useState(null)
  const activeDraftId = queryDraftId ?? createdDraftId

  const requestKey = queryDraftId ? JSON.stringify([queryDraftId, viewerKey]) : null
  const [draftState, setDraftState] = useState({ status: 'idle', initialValues: null, error: '', requestKey: null })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!queryDraftId || viewerKey === null) return
    const controller = new AbortController()
    draftsApi.get(queryDraftId, { signal: controller.signal })
      .then(async (draft) => {
        if (controller.signal.aborted) return
        let dish = null
        if (draft.data.dishId) {
          if (draft.data.dishName) {
            dish = { id: draft.data.dishId, name: draft.data.dishName }
          } else if (typeof dishesApi.get === 'function') {
            try {
              const found = await dishesApi.get(draft.data.dishId, { signal: controller.signal })
              dish = found ? { id: found.id, name: found.name } : { id: draft.data.dishId, name: vi.drafts.dishFallback(draft.data.dishId) }
            } catch {
              if (controller.signal.aborted) return
              dish = { id: draft.data.dishId, name: vi.drafts.dishFallback(draft.data.dishId) }
            }
          } else {
            dish = { id: draft.data.dishId, name: vi.drafts.dishFallback(draft.data.dishId) }
          }
        }
        if (controller.signal.aborted) return
        setDraftState({
          status: 'ready',
          initialValues: {
            dish,
            title: draft.data.title,
            content: draft.data.content,
            ingredients: draft.data.ingredients,
            steps: draft.data.steps,
          },
          error: '',
          requestKey,
        })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setDraftState({
          status: isUnavailable(err) ? 'unavailable' : 'error',
          initialValues: null,
          error: describeDraftError(err, vi.errors.generic),
          requestKey,
        })
      })
    return () => controller.abort()
  }, [queryDraftId, viewerKey, requestKey, reload])

  if (queryDraftId) {
    if (viewerKey === null || draftState.requestKey !== requestKey || draftState.status === 'loading') {
      return <Spinner label={vi.drafts.loadingOne} />
    }
    if (draftState.status === 'unavailable') {
      return (
        <EmptyState
          title={vi.drafts.unavailableTitle}
          action={<Button to="/me/drafts">{vi.drafts.backToList}</Button>}
        >
          {vi.drafts.unavailableBody}
        </EmptyState>
      )
    }
    if (draftState.status === 'error') {
      return (
        <div className="max-w-3xl space-y-3">
          <Alert tone="error">{draftState.error}</Alert>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setReload((n) => n + 1)}>{vi.drafts.retry}</Button>
            <Button to="/me/drafts" variant="secondary">{vi.drafts.backToList}</Button>
          </div>
        </div>
      )
    }
  }

  async function handleSubmit(postInput, { signal }) {
    if (activeDraftId) {
      // Lưu nội dung mới nhất vào nháp rồi gọi POST /api/drafts/:id/publish (contract 10.9).
      await draftsApi.update(activeDraftId, postInput, { signal })
      const post = await draftsApi.publish(activeDraftId, { signal })
      return { navigateTo: `/posts/${post.id}`, navigateState: { posted: true } }
    }
    const post = await postsApi.create(postInput, { signal })
    return { navigateTo: `/posts/${post.id}`, navigateState: { posted: true } }
  }

  async function handleSaveDraft(draftInput, { signal }) {
    if (activeDraftId) {
      await draftsApi.update(activeDraftId, draftInput, { signal })
      return { notice: t.draftUpdated }
    }
    const saved = await draftsApi.create(draftInput, { signal })
    setCreatedDraftId(String(saved.id))
    // Không ép đổi query ngay trong lúc đang nhập nếu đang ở chế độ tạo mới để tránh reload lại form;
    // vẫn giữ activeDraftId để các lần nhấn "Lưu nháp" tiếp theo cập nhật đúng nháp đó.
    return { notice: t.draftSaved }
  }

  // Cho phép chuyển sạch từ ?draft= sang bài mới khi searchParams bị xóa.
  const formKey = queryDraftId ? `draft-${queryDraftId}-${requestKey}` : 'new-post'

  return (
    <div className="max-w-3xl">
      {queryDraftId && (
        <Button to="/me/drafts" variant="secondary" className="mb-6">
          {vi.drafts.backToList}
        </Button>
      )}
      <PageHeader
        title={queryDraftId ? vi.drafts.editTitle : t.title}
        subtitle={queryDraftId ? vi.drafts.editSubtitle : t.subtitle}
      />
      <RecipePostForm
        key={formKey}
        initialValues={queryDraftId ? draftState.initialValues : null}
        hasExistingDraft={Boolean(activeDraftId)}
        onSubmit={handleSubmit}
        onSaveDraft={handleSaveDraft}
      />
    </div>
  )
}
