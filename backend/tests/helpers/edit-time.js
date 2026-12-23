import { vi } from 'vitest';

// Client giả cho truy vấn bai_dang.sua_luc mà GET /api/posts/:id (RECIPE) đọc thêm
// để trả edited_at: from('bai_dang').select('sua_luc').eq('ma_bai', id).maybeSingle().
export function postEditTime(result = { data: { sua_luc: null }, error: null }) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  return { from: vi.fn(() => ({ select })), editQuery: { select, eq, maybeSingle } };
}
