
import { getAnonClient } from '../lib/supabase.js';

import { restaurantIdParamSchema } from '../schemas/restaurants.schema.js';

import { restaurantsReadQuerySchema } from '../schemas/restaurants-read.schema.js';

import { createRestaurantsReadService } from '../services/restaurants-read.service.js';

import { AppError } from '../utils/AppError.js';

export function createRestaurantsReadController(client) {

  // Dùng client được inject khi test.
  // Nếu không có thì dùng Supabase anon client.
  const getService = () =>
    createRestaurantsReadService(client ?? getAnonClient());

  return {

    // GET /api/restaurants
    async list(req, res) {
      // Kiểm tra và chuyển đổi query parameters.
      const query = restaurantsReadQuerySchema.parse(
        req.query
      );

      // Gọi service.
      const result = await getService()
        .listRestaurants(query);

      // Trả danh sách và metadata phân trang.
      return res.status(200).json({
        data: result.data,
        meta: {
          page: query.page,
          limit: query.limit,
          total: result.total
        }
      });
    },

    // GET /api/restaurants/:id
    async detail(req, res) {
      // Kiểm tra ID quán.
      const { id } = restaurantIdParamSchema.parse(
        req.params
      );

      // Lấy thông tin chi tiết.
      const data = await getService()
        .getRestaurantById(id);

      // Quán không tồn tại hoặc không ACTIVE.
      if (!data) {
        throw new AppError(
          404,
          'NOT_FOUND',
          'Không tìm thấy quán ăn'
        );
      }

      return res.status(200).json({
        data
      });
    }
  };
}
