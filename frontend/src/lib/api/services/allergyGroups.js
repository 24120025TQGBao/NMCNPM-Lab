import { get } from '../client'
import { mapAllergyGroup, unwrap } from '../mappers'

export const allergyGroups = {
  // GET /api/allergy-groups (công khai) → [{ id, slug, name }].
  // CHƯA CÓ ở backend (xem docs/sprint3-fe-handoff.md): chỉ chạy được bằng mock trong dev.
  async list({ signal } = {}) {
    const rows = unwrap(await get('/allergy-groups', { signal, mockable: true }))
    return (Array.isArray(rows) ? rows : []).map(mapAllergyGroup).filter((group) => group.id !== null && group.name)
  },
}
