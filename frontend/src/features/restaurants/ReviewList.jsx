import { useCallback, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { vi } from '../../i18n/vi'
import { PAGE_SIZE } from '../../lib/config'
import { CatalogError } from '../dishes/CatalogUI'
import { useCatalogResource } from '../dishes/useCatalogResource'
import { PostCard } from '../posts/PostCard'

export default function ReviewList({ loadPage, emptyMessage, communitySearch }) {
  const [{ page, previous }, setPagination] = useState({ page: 1, previous: [] })
  const load = useCallback((signal) => loadPage({ page, limit: PAGE_SIZE, signal }), [loadPage, page])
  const { data, loading, error, retry } = useCatalogResource(load)

  // Bài mới có thể đẩy một đánh giá từ trang trước sang trang tiếp theo.
  const byId = new Map(previous.map((review) => [review.id, review]))
  for (const review of data?.data ?? []) byId.set(review.id, review)
  const items = [...byId.values()]
  const hasMore = data && page * data.meta.limit < data.meta.total

  return <>
    {items.length > 0 && <ul className="space-y-4">
      {items.map((review) => <PostCard key={review.id} post={review} communitySearch={communitySearch} />)}
    </ul>}
    {loading && <Spinner label={page === 1 ? 'Đang tải đánh giá…' : vi.community.loadingMore} />}
    {error && <CatalogError message={page === 1 ? 'Không tải được đánh giá.' : vi.community.loadMoreFailed} retry={retry} />}
    {data && !items.length && <p>{emptyMessage}</p>}
    {hasMore && <Button variant="secondary" onClick={() => setPagination({ page: page + 1, previous: items })}>
      {vi.community.loadMore}
    </Button>}
  </>
}
