import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { PenSquare } from 'lucide-react'
import { posts as postsApi } from '../../lib/api'
import { PAGE_SIZE } from '../../lib/config'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Spinner } from '../../components/ui/Spinner'
import { TextField } from '../../components/ui/TextField'
import { PostCard } from '../posts/PostCard'
import { useAuth } from '../auth/useAuth'
import { vi } from '../../i18n/vi'

const copy = vi.community
const tabs = [
  { type: 'RECIPE', label: copy.recipesTab },
  { type: 'REVIEW', label: copy.reviewsTab },
]
const cleanKeyword = (value) => value.normalize('NFC').trim().replace(/\s+/g, ' ')
const invalidKeyword = (value) => value && ([...value].length < 2 || value.length > 150)

function PostSearchForm({ keyword, onSearch }) {
  const [value, setValue] = useState(keyword)
  const [error, setError] = useState(invalidKeyword(keyword) ? copy.searchLength : '')

  function submit(event) {
    event.preventDefault()
    const trimmed = cleanKeyword(value)
    if (invalidKeyword(trimmed)) {
      setError(copy.searchLength)
      return
    }
    setValue(trimmed)
    setError('')
    onSearch(trimmed)
  }

  return (
    <form role="search" aria-label={copy.searchLabel} onSubmit={submit} className="mb-6 flex flex-wrap items-start gap-2">
      <TextField
        className="min-w-48 flex-1"
        label={copy.searchLabel}
        type="search"
        name="q"
        value={value}
        error={error}
        onChange={(event) => {
          setValue(event.target.value)
          setError('')
        }}
      />
      <div className="flex gap-2 sm:mt-6">
        <Button type="submit" className="min-h-14">{copy.searchSubmit}</Button>
        {(value || keyword) && (
          <Button variant="secondary" className="min-h-14" onClick={() => {
            setValue('')
            setError('')
            onSearch('')
          }}>{copy.searchClear}</Button>
        )}
      </div>
    </form>
  )
}

function CommunityResults({ type, keyword, isAuthenticated, communitySearch }) {
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState('')
  const [reload, setReload] = useState(0)
  const moreController = useRef(null)
  const busy = useRef(false)

  const requestPage = useCallback((pageNumber, signal) => {
    const options = { page: pageNumber, limit: PAGE_SIZE, type, signal }
    return keyword ? postsApi.search({ ...options, q: keyword }) : postsApi.list(options)
  }, [type, keyword])

  useEffect(() => {
    const controller = new AbortController()
    requestPage(1, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setItems(result.data)
        setHasMore(result.meta.limit < result.meta.total)
        setPage(1)
        setStatus('ready')
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setError(err.message || vi.errors.generic)
        setStatus('error')
      })
    return () => {
      controller.abort()
      moreController.current?.abort()
      busy.current = false
    }
  }, [requestPage, reload])

  const retry = () => {
    setStatus('loading')
    setError('')
    setMoreError('')
    setLoadingMore(false)
    setReload((n) => n + 1)
  }

  const loadMore = useCallback(() => {
    if (busy.current) return
    busy.current = true
    setLoadingMore(true)
    setMoreError('')
    const controller = new AbortController()
    moreController.current = controller
    const next = page + 1
    requestPage(next, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        // Loại trùng id phòng khi có bài mới làm lệch các trang.
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.id))
          return [...prev, ...result.data.filter((p) => !seen.has(p.id))]
        })
        setHasMore(next * result.meta.limit < result.meta.total)
        setPage(next)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setMoreError(err.message || vi.community.loadMoreFailed)
      })
      .finally(() => {
        if (controller.signal.aborted) return
        busy.current = false
        setLoadingMore(false)
      })
  }, [page, requestPage])

  if (status === 'loading') return <Spinner label={copy.loading} />
  if (status === 'error') {
    return (
      <div className="space-y-3">
        <Alert tone="error">{error}</Alert>
        <Button variant="secondary" onClick={retry}>{copy.retry}</Button>
      </div>
    )
  }
  if (!items.length) {
    if (keyword) return <EmptyState title={copy.searchEmptyTitle}>{copy.searchEmptyBody(keyword)}</EmptyState>
    return (
      <EmptyState
        title={copy.emptyTitle}
        action={isAuthenticated ? <Button to="/posts/new">{copy.firstPost}</Button> : undefined}
      >
        {isAuthenticated ? copy.emptyMember : copy.emptyGuest}
      </EmptyState>
    )
  }
  return (
    <>
      <ul aria-label={keyword ? copy.searchResultsLabel : copy.feedLabel} className="mx-auto flex max-w-2xl flex-col gap-5">
        {items.map((post) => <PostCard key={post.id} post={post} communitySearch={communitySearch} />)}
      </ul>
      <div className="mt-6 space-y-3">
        {moreError && <Alert tone="error">{moreError}</Alert>}
        {loadingMore && <Spinner label={copy.loadingMore} />}
        {hasMore && !loadingMore && (
          <div className="flex justify-center">
            <Button variant="secondary" onClick={loadMore}>{moreError ? copy.retry : copy.loadMore}</Button>
          </div>
        )}
      </div>
    </>
  )
}

export default function CommunityPage() {
  const { isAuthenticated } = useAuth()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const type = params.get('type') === 'REVIEW' ? 'REVIEW' : 'RECIPE'
  const keyword = cleanKeyword(params.get('q') ?? '')

  function updateSearch(nextType, nextKeyword) {
    if (nextType === type && nextKeyword === keyword) return
    const nextParams = new URLSearchParams(params)
    if (nextType === 'REVIEW') nextParams.set('type', nextType)
    else nextParams.delete('type')
    if (nextKeyword) nextParams.set('q', nextKeyword)
    else nextParams.delete('q')
    // Cập nhật tab trước khi người dùng gửi tìm kiếm ngay sau cú nhấp.
    setParams(nextParams, { flushSync: true })
  }

  const action = isAuthenticated ? (
    <Button to="/posts/new">
      <PenSquare aria-hidden="true" size={18} strokeWidth={1.5} />
      {copy.newPost}
    </Button>
  ) : (
    <Button to={`/login?redirectTo=${encodeURIComponent(location.pathname + location.search)}`} variant="secondary">
      {copy.loginToPost}
    </Button>
  )

  return (
    <>
      <PageHeader title={copy.title} subtitle={copy.subtitle} />
      <div className="mx-auto max-w-2xl">
        <PostSearchForm key={keyword} keyword={keyword} onSearch={(value) => updateSearch(type, value)} />
        <div role="tablist" aria-label={copy.tabsLabel} className="mb-6 flex border-b border-border">
          {tabs.map(({ type: tab, label }) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`community-tab-${tab}`}
              aria-controls="community-results"
              aria-selected={type === tab}
              onClick={() => updateSearch(tab, keyword)}
              className={`min-h-12 border-b-2 px-5 font-semibold ${type === tab ? 'border-lemon-gold text-jungle-green' : 'border-transparent text-ink-muted'}`}
            >{label}</button>
          ))}
        </div>
        <div id="community-results" role="tabpanel" aria-labelledby={`community-tab-${type}`}>
          {type === 'RECIPE' && !keyword && <div className="mb-6">{action}</div>}
          {type === 'REVIEW' && !keyword && <EmptyState title={copy.reviewsTitle}>{copy.reviewsSearchHint}</EmptyState>}
          {(type === 'RECIPE' || keyword) && !invalidKeyword(keyword) && (
            <CommunityResults
              key={JSON.stringify([type, keyword])}
              type={type}
              keyword={keyword}
              isAuthenticated={isAuthenticated}
              communitySearch={location.search}
            />
          )}
        </div>
      </div>
    </>
  )
}
