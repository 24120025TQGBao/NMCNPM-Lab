import { useCallback } from 'react'
import { reviews } from '../../lib/api'
import { Spinner } from '../../components/ui/Spinner'
import { CatalogError } from '../dishes/CatalogUI'
import { useCatalogResource } from '../dishes/useCatalogResource'
import { PostCard } from '../posts/PostCard'

export default function RestaurantReviews({ restaurantId }) {
  const load = useCallback((signal) => reviews.byRestaurant(restaurantId, { signal }), [restaurantId])
  const { data, loading, error, retry } = useCatalogResource(load)
  return <section aria-label="Đánh giá quán" className="space-y-3">
    <h2 className="text-2xl font-semibold">Đánh giá quán</h2>
    {loading ? <Spinner label="Đang tải đánh giá…" /> : error ? <CatalogError message="Không tải được đánh giá." retry={retry} /> :
      data?.data?.length ? <ul className="space-y-4">{data.data.map((review) => <PostCard key={review.id} post={review} />)}</ul> : <p>Chưa có đánh giá quán.</p>}
  </section>
}
