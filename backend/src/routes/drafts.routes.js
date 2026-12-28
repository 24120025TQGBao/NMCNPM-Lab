import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { draftIdParamSchema } from '../schemas/drafts.schema.js';
import * as drafts from '../services/drafts.service.js';

export const draftsRouter = Router();

// Nháp là dữ liệu riêng của tác giả, không cho cache chung.
const privateOnly = (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
};

draftsRouter.use(requireAuth, privateOnly);

draftsRouter.post('/', async (req, res) => {
  res.status(201).json({ data: await drafts.createDraft(req.auth, req.body) });
});

draftsRouter.get('/:id', async (req, res) => {
  const { id } = draftIdParamSchema.parse(req.params);
  res.json({ data: await drafts.getDraft(req.auth, id) });
});

draftsRouter.put('/:id', async (req, res) => {
  const { id } = draftIdParamSchema.parse(req.params);
  res.json({ data: await drafts.updateDraft(req.auth, id, req.body) });
});

draftsRouter.delete('/:id', async (req, res) => {
  const { id } = draftIdParamSchema.parse(req.params);
  await drafts.deleteDraft(req.auth, id);
  res.status(204).end();
});

draftsRouter.post('/:id/publish', async (req, res) => {
  const { id } = draftIdParamSchema.parse(req.params);
  res.status(201).json({ data: await drafts.publishDraft(req.auth, id) });
});
