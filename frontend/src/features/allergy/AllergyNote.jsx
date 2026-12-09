import { AlertTriangle, Info } from 'lucide-react'
import { vi } from '../../i18n/vi'
import { useAllergyFilter } from './useAllergyFilter'

const t = vi.allergyFilter

// FE14 (PO03 mục 3): ghi chú dị ứng trên thẻ món.
//  - Có nguyên liệu chưa rõ, món chưa đủ dữ liệu, hoặc backend chưa đánh giá: hiện cảnh báo, món vẫn hiển thị.
//  - Chỉ khi khách đã chọn nhóm và backend đã đánh giá không có điểm chưa rõ: nói "Không thấy nguyên liệu bạn đã chọn".
//  - Không bao giờ khẳng định món "an toàn".
export function AllergyNote({ dish }) {
  const { mode } = useAllergyFilter()
  const unknownIds = dish.unknownAllergyIngredientIds ?? []
  const unknownNames = (dish.unknownAllergyIngredients ?? []).map((item) => item.name).filter(Boolean)
  const uncertain = unknownIds.length > 0 || (mode !== 'none' && (!dish.allergyAssessed || dish.isIncomplete))

  if (uncertain) {
    return (
      <p role="note" className="mt-2 flex items-start gap-1.5 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
        <span>{t.unknown}{unknownNames.length > 0 ? `: ${unknownNames.join(', ')}` : ''}</span>
      </p>
    )
  }
  if (mode === 'guest') {
    return (
      <p role="note" className="mt-2 flex items-start gap-1.5 text-xs text-ink-muted">
        <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
        <span>{t.notFound}</span>
      </p>
    )
  }
  return null
}
