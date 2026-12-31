import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import {
  accountIdSchema, accountStatusSchema, createReportSchema, reportIdSchema, reportResolutionSchema, listReportsQuerySchema
} from '../schemas/moderation.schema.js';
import { createReport, resolveReport, setAccountStatus, listReports } from '../services/moderation.service.js';

export const moderationRouter = Router();

moderationRouter.post('/reports', requireAuth, async (req, res) => {
  const input = createReportSchema.parse(req.body);
  const data = await createReport(req.auth, input);
  res.status(201).json({ data });
});

moderationRouter.put('/admin/reports/:id/resolution', requireAuth, requireAdmin, async (req, res) => {
  const { id } = reportIdSchema.parse(req.params);
  const input = reportResolutionSchema.parse(req.body);
  const data = await resolveReport(req.auth, id, input);
  res.status(200).json({ data });
});

moderationRouter.put('/admin/users/:id/status', requireAuth, requireAdmin, async (req, res) => {
  const { id } = accountIdSchema.parse(req.params);
  const input = accountStatusSchema.parse(req.body);
  const data = await setAccountStatus(req.auth, id, input);
  res.status(200).json({ data });
});

moderationRouter.get('/admin/reports', requireAuth, requireAdmin, async (req, res) => {
  const query = listReportsQuerySchema.parse(req.query);
  res.status(200).json(await listReports(req.auth, query));
});
