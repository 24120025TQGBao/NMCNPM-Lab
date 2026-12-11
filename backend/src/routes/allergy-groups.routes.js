import { Router } from 'express';
import { getAnonClient } from '../lib/supabase.js';
import { AppError } from '../utils/AppError.js';

export function createAllergyGroupsRouter(client) {
  const router = Router();

  router.get('/', async (_req, res) => {
    const { data, error } = await (client ?? getAnonClient())
      .from('nhom_di_ung')
      .select('ma_nhom, slug, ten_nhom')
      .order('ma_nhom', { ascending: true });

    if (error || !Array.isArray(data)) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi hệ thống');
    }

    res.json({ data: data.map(group => ({
      id: Number(group.ma_nhom),
      slug: group.slug,
      name: group.ten_nhom
    })) });
  });

  return router;
}
