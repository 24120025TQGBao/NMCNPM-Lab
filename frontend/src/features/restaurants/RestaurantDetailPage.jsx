import { useCallback } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { BaseMap } from '../../components/map/BaseMap'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { useAuth } from '../auth/useAuth'
import { CatalogError } from '../dishes/CatalogUI'
import { useCatalogResource } from '../dishes/useCatalogResource'
import { restaurantsRead } from '../../lib/api'
import RestaurantReviews from './RestaurantReviews'

export default function RestaurantDetailPage() {
  const { status, user } = useAuth()
  const { id } = useParams()
  const [params] = useSearchParams()
  const returnTo = params.get('returnTo')?.startsWith('/restaurants?') ? params.get('returnTo') : '/restaurants'
  const load = useCallback((signal) => restaurantsRead.detail(id, { signal }), [id])
  const { data, loading, error, retry } = useCatalogResource(load)
  const canManageMenu = status === 'member' && user?.id && data?.status === 'ACTIVE' && data.owner?.id === user.id
  return <div className="mx-auto max-w-4xl space-y-5">
    <Button to={returnTo} variant="secondary">Quay lại danh sách quán</Button>
    {loading ? <Spinner label="Đang tải chi tiết quán…" /> : error || !data ? <CatalogError message={error?.status === 404 ? 'Quán không còn khả dụng.' : 'Không tải được chi tiết quán.'} retry={error?.status === 404 ? undefined : retry} /> : <>
      <h1 className="text-3xl font-semibold">{data.name}</h1>
      {data.is_demo && <p>Dữ liệu mẫu</p>}
      <p>{data.address}</p>
      <p>Giờ mở cửa: {data.opening_hours || 'Chưa có thông tin'}</p>
      {data.description && <p>{data.description}</p>}
      {data.location && <BaseMap center={data.location} zoom={15} markers={[data.location]} />}
      <section aria-label="Thực đơn" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold">Thực đơn</h2>
          {canManageMenu && <Button to={`/me/restaurants/${data.id}/menu`} variant="secondary">Quản lý thực đơn</Button>}
        </div>
        {data.menu?.length ? <ul>{data.menu.map((item) => <li key={item.dish.id}>{item.dish.name} · {Number(item.price).toLocaleString('vi-VN')} ₫</li>)}</ul> : <p>Chưa có món trong thực đơn.</p>}
      </section>
      <p>Đánh giá: {data.rating?.count ? `${data.rating.average}/5 · ${data.rating.count} bài` : 'Chưa có đánh giá'}</p>
      <Button to={`/reviews/new?restaurant_id=${data.id}&restaurant_name=${encodeURIComponent(data.name)}`}>Viết đánh giá</Button>
      <RestaurantReviews restaurantId={data.id} />
    </>}
  </div>
}
