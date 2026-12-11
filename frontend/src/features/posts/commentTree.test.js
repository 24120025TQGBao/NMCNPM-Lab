import { describe, expect, it } from 'vitest'
import { buildCommentThread, MAX_COMMENT_DEPTH } from './commentTree'

let n = 0
const c = (id, parentId = null, createdAt) => ({ id, parentId, createdAt: createdAt ?? `2026-12-07T01:${String(++n).padStart(2, '0')}:00Z`, content: `c${id}`, author: null })
const outline = (nodes) => nodes.map((x) => ({ id: x.comment.id, depth: x.depth, reply: x.replyToId, kids: outline(x.replies) }))

describe('buildCommentThread', () => {
  it('puts root comments first-come first and nests replies', () => {
    const tree = buildCommentThread([c(1), c(2), c(3, 1), c(4, 3)])
    expect(outline(tree)).toEqual([
      { id: 1, depth: 1, reply: 1, kids: [{ id: 3, depth: 2, reply: 3, kids: [{ id: 4, depth: 3, reply: 4, kids: [] }] }] },
      { id: 2, depth: 1, reply: 2, kids: [] },
    ])
  })

  it('shows a 4-level chain with level 4 at the same indent as level 3, attached to the level-3 comment', () => {
    const tree = buildCommentThread([c(1), c(2, 1), c(3, 2), c(4, 3), c(5, 4)])
    const level2 = tree[0].replies[0]
    expect(MAX_COMMENT_DEPTH).toBe(3)
    expect(outline(level2.replies)).toEqual([
      { id: 3, depth: 3, reply: 3, kids: [] },
      { id: 4, depth: 3, reply: 3, kids: [] }, // cấp 4 hiển thị như cấp 3, trả lời gắn vào cấp 3 (id 3)
      { id: 5, depth: 3, reply: 3, kids: [] },
    ])
    // Không nút nào sâu hơn 3.
    const maxDepth = (nodes) => Math.max(0, ...nodes.map((x) => Math.max(x.depth, maxDepth(x.replies))))
    expect(maxDepth(tree)).toBe(3)
  })

  it('keeps flattened descendants of a level-3 comment in time order, after it and before the next level-3 sibling', () => {
    const tree = buildCommentThread([
      c(1, null, '2026-12-07T01:00:00Z'), c(2, 1, '2026-12-07T01:01:00Z'),
      c(3, 2, '2026-12-07T01:02:00Z'), c(6, 2, '2026-12-07T01:09:00Z'),
      c(5, 3, '2026-12-07T01:05:00Z'), c(4, 3, '2026-12-07T01:03:00Z'), c(7, 4, '2026-12-07T01:04:00Z'),
    ])
    expect(tree[0].replies[0].replies.map((x) => x.comment.id)).toEqual([3, 4, 7, 5, 6])
  })

  it('treats a comment whose parent is hidden (absent from the list) as a root', () => {
    const tree = buildCommentThread([c(2, 99), c(3, 2)])
    expect(outline(tree)).toEqual([{ id: 2, depth: 1, reply: 2, kids: [{ id: 3, depth: 2, reply: 3, kids: [] }] }])
  })

  it('does not lose or loop on a parent cycle or a self-parent', () => {
    const tree = buildCommentThread([c(1, 2), c(2, 1), c(3, 3)])
    const ids = []
    const walk = (nodes) => nodes.forEach((x) => { ids.push(x.comment.id); walk(x.replies) })
    walk(tree)
    expect(ids.sort()).toEqual([1, 2, 3])
  })

  it('handles an empty list', () => {
    expect(buildCommentThread([])).toEqual([])
  })
})
