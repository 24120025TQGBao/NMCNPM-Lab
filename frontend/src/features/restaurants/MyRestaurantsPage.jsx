import { useCallback, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { CatalogError } from '../dishes/CatalogUI'
import { useCatalogResource } from '../dishes/useCatalogResource'
import { restaurants } from '../../lib/api'

export default function MyRestaurantsPage() {
  const [page, setPage] = useState(1)
  const load = useCallback((signal) => restaurants.mine({ page, limit: 20, signal }), [page])
  const { data, loading, error, retry } = useCatalogResource(load)
  return <div className="mx-auto max-w-3xl space-y-5">
    <h1 className="text-3xl font-semibold">Quán của tôi</h1>
    <Button to="/restaurants/new">Thêm quán</Button>
    {loading ? <Spinner label="Đang tải quán…" /> : error ? <CatalogError message="Không tải được danh sách quán." retry={retry} /> :
      data?.data?.length ? <ul className="space-y-3">{data.data.map((item) => <li key={item.id} className="rounded-card border border-border bg-white p-4">
        <h2 className="text-xl font-semibold">{item.name}</h2><p>{item.address}</p>
        {item.status === 'HIDDEN' ? <p className="text-ink-muted">Quán đang bị ẩn; chưa thể sửa thực đơn.</p> :
          <Button to={`/me/restaurants/${item.id}/menu`} variant="secondary">Quản lý thực đơn</Button>}
      </li>)}</ul> : <p>Bạn chưa có quán nào.</p>}
    {!loading && !error && data?.meta && <div className="flex items-center gap-3">
      <Button variant="secondary" disabled={page === 1} onClick={() => setPage((old) => old - 1)}>Trang trước</Button>
      <span>Trang {page}</span>
      <Button variant="secondary" disabled={page * 20 >= data.meta.total} onClick={() => setPage((old) => old + 1)}>Trang sau</Button>
    </div>}
  </div>
}
