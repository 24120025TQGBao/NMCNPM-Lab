import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookmarkX, Trash2 } from 'lucide-react'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeader } from '../components/ui/PageHeader'
import { Spinner } from '../components/ui/Spinner'
import { CatalogError, DishImage } from '../features/dishes/CatalogUI'
import { useSavedDishes } from '../features/saved-dishes/SavedDishesContext'
import { vi } from '../i18n/vi'

export default function SavedDishesPage() {
  const { items, loading, loaded, error, reload, removeSavedDish, isPending } = useSavedDishes()
  const [actionError, setActionError] = useState('')
  const shouldRefreshOnMountRef = useRef(loaded)

  useEffect(() => {
    if (shouldRefreshOnMountRef.current) {
      shouldRefreshOnMountRef.current = false
      reload()
    }
  }, [reload])

  async function handleRemove(dishId) {
    setActionError('')
    try {
      await removeSavedDish(dishId)
    } catch {
      setActionError(vi.savedDishes.removeFailed)
    }
  }

  return (
    <>
      <PageHeader title={vi.savedDishes.title} subtitle={vi.savedDishes.subtitle} />

      {actionError && (
        <Alert tone="error" className="mb-6">
          {actionError}
        </Alert>
      )}

      {loading && !loaded && !items.length ? (
        <Spinner label={vi.savedDishes.loading} />
      ) : error && !items.length ? (
        <CatalogError message={error} retry={reload} />
      ) : !items.length ? (
        <EmptyState
          title={vi.savedDishes.emptyTitle}
          action={<Button to="/search">{vi.savedDishes.exploreAction}</Button>}
        >
          {vi.savedDishes.emptyBody}
        </EmptyState>
      ) : (
        <section aria-label={vi.savedDishes.title} aria-busy={loading}>
          <p role="status" className="mb-5 text-ink-muted">
            {vi.savedDishes.count(items.length)}
          </p>
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const busy = isPending(item.dishId)
              if (item.unavailable) {
                return (
                  <li
                    key={item.dishId}
                    className="flex h-full flex-col justify-between overflow-hidden rounded-card border border-dashed border-border bg-surface text-ink shadow-card"
                  >
                    <div>
                      <div className="flex aspect-[16/10] items-center justify-center bg-neutral-bg text-ink-muted">
                        <BookmarkX aria-hidden="true" className="size-12" strokeWidth={1.25} />
                      </div>
                      <div className="space-y-2 p-5">
                        <h2 className="text-2xl font-semibold text-ink-muted">
                          {vi.savedDishes.unavailableTitle}
                        </h2>
                        <p className="text-sm text-ink-muted">{vi.savedDishes.unavailableBody}</p>
                      </div>
                    </div>
                    <div className="border-t border-border/60 px-5 py-3">
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => handleRemove(item.dishId)}
                        className="w-full"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                        {busy ? vi.savedDishes.removing : vi.savedDishes.remove}
                      </Button>
                    </div>
                  </li>
                )
              }

              return (
                <li
                  key={item.dishId}
                  className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white text-ink shadow-card transition-shadow hover:shadow-md"
                >
                  <Link
                    to={`/dishes/${item.dishId}`}
                    state={{ searchReturnTo: '/saved' }}
                    className="block flex-1 text-ink no-underline"
                  >
                    <DishImage
                      dish={{ name: item.name || 'Món ăn', imageUrl: item.imageUrl }}
                      className="aspect-[16/10]"
                    />
                    <div className="space-y-2 p-5">
                      <h2 className="break-words text-2xl font-semibold text-jungle-green">
                        {item.name}
                      </h2>
                      <span className="inline-block pt-1 font-semibold text-jungle-green">
                        {vi.savedDishes.viewDish}
                      </span>
                    </div>
                  </Link>
                  <div className="border-t border-border/60 px-5 py-3">
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => handleRemove(item.dishId)}
                      className="w-full"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      {busy ? vi.savedDishes.removing : vi.savedDishes.remove}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}
