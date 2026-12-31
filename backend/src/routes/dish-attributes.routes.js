import { Router } from 'express';
import { getAnonClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';
import { mapDishAttributeRow, sortDishAttributes } from '../utils/dishAttributes.js';

export function createDishAttributesRouter(client) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const { data, error } = await (client ?? getAnonClient())
      .from('thuoc_tinh_mon')
      .select('ma_tt, nhom_tt, gia_tri')
      .order('ma_tt', { ascending: true });

    if (error || !Array.isArray(data)) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống khi tải thuộc tính món ăn');
    }

    const mapped = data.map(mapDishAttributeRow).filter(Boolean);
    res.json({ data: sortDishAttributes(mapped) });
  });

  return router;
}
