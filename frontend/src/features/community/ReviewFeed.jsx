import { useCallback } from 'react'
import { posts } from '../../lib/api'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { CatalogError } from '../dishes/CatalogUI'
import { useCatalogResource } from '../dishes/useCatalogResource'
import { PostCard } from '../posts/PostCard'

export default function ReviewFeed() {
  const load = useCallback((signal) => posts.list({ type: 'REVIEW', page: 1, limit: 20, signal }), [])
  const { data, loading, error, retry } = useCatalogResource(load)
  return <div className="mx-auto max-w-2xl space-y-4">
    <Button to="/restaurants">Chọn quán để viết đánh giá</Button>
    {loading ? <Spinner label="Đang tải đánh giá…" /> : error ? <CatalogError message="Không tải được đánh giá." retry={retry} /> :
      data?.data?.length ? <ul className="space-y-4">{data.data.map((item) => <PostCard key={item.id} post={item} />)}</ul> : <p>Chưa có đánh giá quán ăn.</p>}
  </div>
}
