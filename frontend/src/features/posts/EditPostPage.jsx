import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { posts as postsApi } from '../../lib/api'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Spinner } from '../../components/ui/Spinner'
import { useAuth } from '../auth/useAuth'
import { RecipePostForm } from './RecipePostForm'
import { vi } from '../../i18n/vi'

const t = vi.editPost
const isUnavailable = (err) => err?.status === 404 || err?.status === 400

// FE22: trang sửa bài công thức (/posts/:id/edit). Dùng lại RecipePostForm; không đổi được dish_id (contract 10.8).
export default function EditPostPage() {
  const { id } = useParams()
  const { status: authStatus, user } = useAuth()
  const viewerKey = authStatus === 'loading' ? null : user?.id ?? 'guest'
  const requestKey = JSON.stringify([id, viewerKey])

  const [state, setState] = useState({ status: 'loading', post: null, error: '', requestKey: null })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (viewerKey === null) return
    const controller = new AbortController()
    postsApi.get(id, { signal: controller.signal })
      .then((post) => {
        if (!controller.signal.aborted) setState({ status: 'ready', post, error: '', requestKey })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setState({
          status: isUnavailable(err) ? 'unavailable' : 'error',
          post: null,
          error: err.message || vi.errors.generic,
          requestKey,
        })
      })
    return () => controller.abort()
  }, [id, viewerKey, requestKey, reload])

  const retry = () => {
    setState({ status: 'loading', post: null, error: '', requestKey })
    setReload((n) => n + 1)
  }

  if (viewerKey === null || state.requestKey !== requestKey || state.status === 'loading') {
    return <Spinner label={t.loading} />
  }
  if (state.status === 'unavailable') {
    return (
      <EmptyState title={vi.post.unavailableTitle} action={<Button to="/community">{vi.post.backToFeed}</Button>}>
        {vi.post.unavailableBody}
      </EmptyState>
    )
  }
  if (state.status === 'error') {
    return (
      <div className="max-w-3xl space-y-3">
        <Alert tone="error">{state.error}</Alert>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={retry}>{vi.post.retry}</Button>
          <Button to="/community" variant="secondary">{vi.post.backToFeed}</Button>
        </div>
      </div>
    )
  }

  const { post } = state
  const isOwner = authStatus === 'member' && Boolean(user?.id) && post.author?.id === user.id
  if (!isOwner) {
    return (
      <EmptyState
        title={t.notOwnerTitle}
        action={<Button to={`/posts/${post.id}`}>{t.backToPost}</Button>}
      >
        {t.notOwnerBody}
      </EmptyState>
    )
  }
  if ((post.type ?? 'RECIPE') !== 'RECIPE') {
    return (
      <EmptyState
        title={t.unsupportedTypeTitle}
        action={<Button to={`/posts/${post.id}`}>{t.backToPost}</Button>}
      >
        {t.unsupportedTypeBody}
      </EmptyState>
    )
  }

  const initialValues = {
    dish: post.dish,
    title: post.title,
    content: post.content.trim() === post.title.trim() ? '' : post.content,
    ingredients: post.ingredients,
    steps: post.steps,
  }

  async function handleUpdate(postInput, { signal }) {
    const updated = await postsApi.update(post.id, postInput, { signal })
    return {
      navigateTo: `/posts/${updated?.id ?? post.id}`,
      navigateState: { updated: true },
      replace: true,
    }
  }

  return (
    <div className="max-w-3xl">
      <Button to={`/posts/${post.id}`} variant="secondary" className="mb-6">
        {t.backToPost}
      </Button>
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <RecipePostForm
        key={`edit-${post.id}-${viewerKey}`}
        initialValues={initialValues}
        dishLocked
        submitLabel={t.submit}
        submittingLabel={t.submitting}
        submitFailedMessage={t.submitFailed}
        leaveConfirmMessage={t.leaveConfirm}
        reloginTitle={vi.relogin.editTitle}
        reloginSubmitLabel={vi.relogin.editSubmit}
        cancelTo={`/posts/${post.id}`}
        cancelLabel={t.cancel}
        onSubmit={handleUpdate}
      />
    </div>
  )
}
