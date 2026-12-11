import { MAX_DIETARY_NOTES_LENGTH, MAX_DISPLAY_NAME_LENGTH } from '../../lib/config'
import { vi } from '../../i18n/vi'

const t = vi.profile.validation
const length = (value) => [...value].length // đếm theo ký tự như backend, không theo UTF-16

export function isHttpUrl(value) {
  try {
    const url = new URL(value)
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname)
  } catch {
    return false
  }
}

// Kiểm tra giống backend/src/schemas/profile.schema.js. Trả { displayName?, avatarUrl?, dietaryNotes? }; rỗng là hợp lệ.
export function validateProfile({ displayName = '', avatarUrl = '', dietaryNotes = '' }) {
  const errors = {}
  const name = displayName.trim()
  if (!name) errors.displayName = t.nameRequired
  else if (length(name) > MAX_DISPLAY_NAME_LENGTH) errors.displayName = t.nameTooLong(MAX_DISPLAY_NAME_LENGTH)
  const avatar = avatarUrl.trim()
  if (avatar && !isHttpUrl(avatar)) errors.avatarUrl = t.avatarInvalid
  if (length(dietaryNotes.trim()) > MAX_DIETARY_NOTES_LENGTH) errors.dietaryNotes = t.notesTooLong(MAX_DIETARY_NOTES_LENGTH)
  return errors
}

// Tên trường của API → tên trường của form.
export const PROFILE_FIELD_BY_API = { display_name: 'displayName', avatar_url: 'avatarUrl', dietary_notes: 'dietaryNotes' }
