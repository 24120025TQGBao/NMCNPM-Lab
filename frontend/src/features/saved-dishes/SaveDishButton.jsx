import { useContext, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bookmark } from 'lucide-react'
import { AuthContext } from '../auth/AuthContext'
import { withRedirect } from '../../lib/redirect'
import { vi } from '../../i18n/vi'
import { useSavedDishes } from './SavedDishesContext'

export function SaveDishButton({ dish, dishId: dishIdProp, size = 'default', className = '', onError }) {
  const auth = useContext(AuthContext)
  const { isSaved, isPending, toggleSavedDish } = useSavedDishes()
  const navigate = useNavigate()
  const location = useLocation()
  const [localError, setLocalError] = useState('')

  const dishId = dishIdProp ?? dish?.id ?? dish?.dishId
  const dishName = dish?.name ?? ''
  const authStatus = auth?.status ?? 'guest'
  const isMember = authStatus === 'member'
  const saved = isMember && isSaved(dishId)
  const pending = isMember && isPending(dishId)

  async function handleClick(event) {
    event.preventDefault()
    event.stopPropagation()
    if (authStatus === 'loading' || pending || dishId == null) return

    setLocalError('')

    if (!isMember) {
      navigate(withRedirect('/login', `${location.pathname}${location.search}`))
      return
    }

    try {
      await toggleSavedDish(dishId, {
        name: dishName,
        imageUrl: dish?.imageUrl ?? null,
      })
    } catch (err) {
      if (err?.status === 401) {
        navigate(withRedirect('/login', `${location.pathname}${location.search}`))
        return
      }
      const message = saved ? vi.savedDishes.removeFailed : vi.savedDishes.saveFailed
      setLocalError(message)
      onError?.(message)
    }
  }

  const isCompact = size === 'compact'
  const label = pending
    ? (saved ? vi.savedDishes.removing : vi.savedDishes.saving)
    : saved
      ? vi.savedDishes.saved
      : isCompact
        ? vi.savedDishes.saveShort
        : vi.savedDishes.save

  const sizeClasses = isCompact ? 'min-h-11 px-3 py-2 text-sm' : 'min-h-11 px-4 py-2.5 text-base'
  const toneClasses = saved
    ? 'border-jungle-green/30 bg-ok-bg text-jungle-green hover:bg-ok-bg/80'
    : 'border-border bg-white text-ink hover:bg-surface'

  return (
    <div className={`inline-flex flex-col items-start gap-1 ${className}`}>
      <button
        type="button"
        onClick={handleClick}
        disabled={authStatus === 'loading' || pending}
        aria-pressed={saved}
        aria-label={saved ? vi.savedDishes.unsaveAria(dishName) : vi.savedDishes.saveAria(dishName)}
        className={`inline-flex items-center justify-center gap-2 rounded-control border font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${sizeClasses} ${toneClasses}`}
      >
        <Bookmark
          aria-hidden="true"
          className={isCompact ? 'size-4' : 'size-5'}
          strokeWidth={1.75}
          fill={saved ? 'currentColor' : 'none'}
        />
        <span>{label}</span>
      </button>
      {localError && (
        <span role="alert" className="text-xs text-danger-fg">
          {localError}
        </span>
      )}
    </div>
  )
}
