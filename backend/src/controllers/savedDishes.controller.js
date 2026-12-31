import * as savedDishesService from '../services/savedDishes.service.js';
import { savedDishIdParamSchema } from '../schemas/savedDishes.schema.js';

export async function listSavedDishesHandler(req, res, next) {
  try {
    const items = await savedDishesService.listSavedDishes({
      accessToken: req.auth.accessToken
    });
    return res.status(200).json({ data: items });
  } catch (err) {
    return next(err);
  }
}

export async function saveDishHandler(req, res, next) {
  try {
    const { dishId } = savedDishIdParamSchema.parse(req.params);
    const { created, item } = await savedDishesService.saveDish({
      accessToken: req.auth.accessToken,
      userId: req.auth.userId,
      dishId
    });
    return res.status(created ? 201 : 200).json({ data: item });
  } catch (err) {
    return next(err);
  }
}

export async function removeSavedDishHandler(req, res, next) {
  try {
    const { dishId } = savedDishIdParamSchema.parse(req.params);
    await savedDishesService.removeSavedDish({
      accessToken: req.auth.accessToken,
      userId: req.auth.userId,
      dishId
    });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
