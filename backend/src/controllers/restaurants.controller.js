import { getAnonClient } from '../lib/supabase.js';
import {
  menuParamsSchema,
  menuPriceBodySchema,
  myRestaurantsQuerySchema,
  restaurantBodySchema,
  restaurantIdParamSchema,
  reviewsQuerySchema
} from '../schemas/restaurants.schema.js';
import * as restaurants from '../services/restaurants.service.js';

export async function createRestaurant(req, res) {
  const input = restaurantBodySchema.parse(req.body);
  const data = await restaurants.createRestaurant(req.auth, input);
  res.status(201).json({ data });
}

export async function updateRestaurant(req, res) {
  const { id } = restaurantIdParamSchema.parse(req.params);
  const input = restaurantBodySchema.parse(req.body);
  const data = await restaurants.updateRestaurant(req.auth, id, input);
  res.json({ data });
}

export async function deleteRestaurant(req, res) {
  const { id } = restaurantIdParamSchema.parse(req.params);
  await restaurants.deleteRestaurant(req.auth, id);
  res.status(204).end();
}

export async function upsertMenuItem(req, res) {
  const { id, dishId } = menuParamsSchema.parse(req.params);
  const { price } = menuPriceBodySchema.parse(req.body);
  const data = await restaurants.upsertMenuItem(req.auth, id, dishId, price);
  res.json({ data });
}

export async function deleteMenuItem(req, res) {
  const { id, dishId } = menuParamsSchema.parse(req.params);
  await restaurants.deleteMenuItem(req.auth, id, dishId);
  res.status(204).end();
}

export async function listMyRestaurants(req, res) {
  const query = myRestaurantsQuerySchema.parse(req.query);
  res.json(await restaurants.listMyRestaurants(req.auth, query));
}

export function createReviewsHandler(client) {
  return async function listRestaurantReviews(req, res) {
    const { id } = restaurantIdParamSchema.parse(req.params);
    const query = reviewsQuerySchema.parse(req.query);
    res.json(await restaurants.listRestaurantReviews(client ?? getAnonClient(), id, query));
  };
}
