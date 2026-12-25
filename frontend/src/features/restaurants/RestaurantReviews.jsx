import { useCallback } from 'react'
import { reviews } from '../../lib/api'
import ReviewList from './ReviewList'

export default function RestaurantReviews({ restaurantId }) {
  const loadPage = useCallback((options) => reviews.byRestaurant(restaurantId, options), [restaurantId])
  return <section aria-label="Đánh giá quán" className="space-y-3">
    <h2 className="text-2xl font-semibold">Đánh giá quán</h2>
    <ReviewList key={restaurantId} loadPage={loadPage} emptyMessage="Chưa có đánh giá quán." />
  </section>
}
