import { useLocation } from 'react-router-dom'
import { posts } from '../../lib/api'
import { Button } from '../../components/ui/Button'
import ReviewList from '../restaurants/ReviewList'

const loadPage = (options) => posts.list({ type: 'REVIEW', ...options })

export default function ReviewFeed() {
  const { search } = useLocation()
  return <div className="mx-auto max-w-2xl space-y-4">
    <Button to="/restaurants">Chọn quán để viết đánh giá</Button>
    <ReviewList communitySearch={search} loadPage={loadPage} emptyMessage="Chưa có đánh giá quán ăn." />
  </div>
}
