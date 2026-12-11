// Hằng số dùng chung. Các giá trị [CHỐT] sẽ được cập nhật khi nhóm quyết định.
export const MIN_PASSWORD_LENGTH = 6 // G6: chờ TV3 (DB06)
export const MAX_DISPLAY_NAME_LENGTH = 80
export const MAX_DIETARY_NOTES_LENGTH = 2000 // khớp backend/src/schemas/profile.schema.js
export const ROLE_ADMIN = 'ADMIN' // G8: đã xác nhận qua CHECK constraint nguoi_dung_vai_tro_check (USER | ADMIN)
export const PAGE_SIZE = 20
// FE17: trả lời bình luận (parent_id). BE19 chưa nhận parent_id nên mặc định tắt ở production
// (trả lời sẽ bị lưu thành bình luận gốc). Bật khi chạy mock ở DEV, hoặc khi đặt VITE_COMMENT_REPLIES=true
// (sau khi backend nhận parent_id).
export const COMMENT_REPLIES_ENABLED =
  (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK === 'true') || import.meta.env.VITE_COMMENT_REPLIES === 'true'
