import { AppError } from '../utils/AppError.js';

function notImplemented() {
  throw new AppError(501, 'NOT_IMPLEMENTED', 'Chức năng đang được phát triển');
}

export {
  notImplemented as createRestaurant,
  notImplemented as updateRestaurant,
  notImplemented as deleteRestaurant,
  notImplemented as upsertMenuItem,
  notImplemented as deleteMenuItem,
  notImplemented as listMyRestaurants,
  notImplemented as listRestaurantReviews
};
