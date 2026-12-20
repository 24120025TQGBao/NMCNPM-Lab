import { AppError } from '../utils/AppError.js';

export function createRestaurantsReadService(client) {

  async function callRpc(name, params) {
    const { data, error } = await client.rpc(name, params);

    if (error) {

      if (error.code === '22023') {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Tham số tìm kiếm quán không hợp lệ'
        );
      }

      throw error;
    }

    return data;
  }

  return {

    // GET /api/restaurants
    async listRestaurants(query) {
      const data = await callRpc(
        'search_public_restaurants',
        {
          p_dish_id: query.dish_id ?? null,
          p_q: query.q ?? null,
          p_lat: query.lat ?? null,
          p_lng: query.lng ?? null,
          p_radius_m: query.radius_m ?? null,
          p_price_min: query.price_min ?? null,
          p_price_max: query.price_max ?? null,
          p_page: query.page,
          p_limit: query.limit
        }
      );

      // Kiểm tra cấu trúc kết quả từ RPC.
      if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data) ||
        !Array.isArray(data.data) ||
        !['number', 'string'].includes(typeof data.total)
      ) {
        throw new Error('Invalid restaurant list result');
      }

      const total = Number(data.total);

      if (!Number.isSafeInteger(total) || total < 0) {
        throw new Error('Invalid restaurant total');
      }

      return {
        data: data.data,
        total
      };
    },

    // GET /api/restaurants/:id
    async getRestaurantById(id) {
      const data = await callRpc(
        'get_public_restaurant',
        {
          p_id: id
        }
      );

      // RPC trả null nếu không tìm thấy quán ACTIVE.
      if (data === null) {
        return null;
      }

      // Kiểm tra định dạng chi tiết quán.
      if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data) ||
        !Array.isArray(data.menu)
      ) {
        throw new Error('Invalid restaurant detail result');
      }

      return data;
    }
  };
}
