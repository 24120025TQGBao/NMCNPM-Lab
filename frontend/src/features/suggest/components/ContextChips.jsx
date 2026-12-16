import { CONTEXT_CHIPS, REGIONS } from '../constants'
import { Check } from 'lucide-react'

export default function ContextChips({
  selectedChips,
  selectedRegion,
  onToggleChip,
  onSelectRegion,
  onClearAll,
  disabled,
}) {
  const hasFilter = selectedChips.length > 0 || Boolean(selectedRegion)

  return (
    <section aria-label="Bộ lọc hoàn cảnh" className="mb-6 space-y-4 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">
          Chọn hoàn cảnh (có thể chọn nhiều):
        </span>
        {hasFilter && (
          <button
            type="button"
            onClick={onClearAll}
            disabled={disabled}
            className="text-xs font-medium text-jungle-green underline hover:text-opacity-80 disabled:opacity-50"
          >
            Xóa chọn
          </button>
        )}
      </div>

      <div role="group" aria-label="Hoàn cảnh" className="flex flex-wrap gap-2">
        {CONTEXT_CHIPS.map((chip) => {
          const isSelected = selectedChips.includes(chip.id)
          return (
            <button
              key={chip.id}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onToggleChip(chip.id)}
              className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-sm font-medium transition-all ${
                isSelected
                  ? 'bg-lemon-gold text-foreground font-semibold shadow-sm'
                  : 'bg-paper text-muted hover:bg-border/60 hover:text-foreground'
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {isSelected && <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />}
              {chip.label}
            </button>
          )
        })}
      </div>

      {/* P1: Vùng miền (Chọn một) */}
      <div role="group" aria-labelledby="region-chips-label" className="space-y-2 border-t border-border pt-3">
        <span id="region-chips-label" className="block text-sm font-medium text-foreground">Vùng miền</span>
        <div className="flex flex-wrap gap-2">
        {REGIONS.map((r) => {
          const isSelected = selectedRegion === r.id
          return (
            <button
              key={r.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectRegion(isSelected ? null : r.id)}
              className={`rounded px-2.5 py-0.5 text-xs transition-colors ${
                isSelected
                  ? 'bg-jungle-green text-white font-medium'
                  : 'bg-paper text-muted hover:bg-border/60'
              } disabled:opacity-50`}
            >
              {r.label}
            </button>
          )
        })}
        </div>
      </div>
    </section>
  )
}
