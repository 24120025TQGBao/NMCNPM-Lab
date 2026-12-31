// Dựng cây bình luận từ danh sách phẳng có parentId (contract 8.5), hiển thị thụt tối đa 3 cấp.
// Quy tắc (api.md 8.5): từ cấp 3 trở đi, trả lời gắn vào bình luận cấp 3 của nhánh và hiển thị cùng mức thụt lề với nó,
// nên mọi hậu duệ của một bình luận cấp 3 được trải phẳng ngay sau nó (cũ trước).
// Bình luận có cha bị ẩn hoặc không có trong danh sách được xem là bình luận gốc. Vòng lặp cha-con (dữ liệu hỏng) cũng không làm mất bình luận.
export const MAX_COMMENT_DEPTH = 3

const compare = (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || Number(a.id) - Number(b.id)

// Trả mảng nút gốc. Mỗi nút: { comment, depth (1..3), replyToId, replies: [nút] }.
// replyToId là parent_id cần gửi khi người dùng bấm "Trả lời" ở nút đó (với cấp 3 là chính bình luận cấp 3 của nhánh).
export function buildCommentThread(comments) {
  const byId = new Map(comments.map((c) => [c.id, c]))
  const children = new Map()
  const roots = []
  for (const c of comments) {
    if (c.parentId === null || c.parentId === c.id || !byId.has(c.parentId)) roots.push(c)
    else {
      if (!children.has(c.parentId)) children.set(c.parentId, [])
      children.get(c.parentId).push(c)
    }
  }
  const placed = new Set()

  const descendants = (c) => {
    const out = []
    const stack = [...(children.get(c.id) ?? [])]
    while (stack.length) {
      const next = stack.pop()
      if (placed.has(next.id)) continue
      placed.add(next.id)
      out.push(next)
      stack.push(...(children.get(next.id) ?? []))
    }
    return out.sort(compare)
  }

  const make = (c, depth) => {
    placed.add(c.id)
    if (depth >= MAX_COMMENT_DEPTH) {
      const head = { comment: c, depth, replyToId: c.id, replies: [] }
      const flat = descendants(c).map((d) => ({ comment: d, depth, replyToId: c.id, replies: [] }))
      return [head, ...flat]
    }
    const replies = (children.get(c.id) ?? []).sort(compare).filter((child) => !placed.has(child.id)).flatMap((child) => make(child, depth + 1))
    return [{ comment: c, depth, replyToId: c.id, replies }]
  }

  const result = roots.sort(compare).flatMap((c) => make(c, 1))
  // Bình luận còn sót (nằm trong vòng lặp cha-con) hiển thị như bình luận gốc.
  for (const c of [...comments].sort(compare)) if (!placed.has(c.id)) result.push(...make(c, 1))
  return result
}
