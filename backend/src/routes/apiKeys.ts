import { Router } from 'express';
import { z } from 'zod';
import { apiKeyService } from '../services/apiKeyService';
import { buildAssistantApiDoc } from '../docs/assistantApiDoc';

export const apiKeyRouter = Router();

const createSchema = z.object({ name: z.string().trim().min(1).max(60) });

apiKeyRouter.get('/docs', (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.type('text/markdown; charset=utf-8');
  if (req.query.download === '1') {
    res.setHeader('Content-Disposition', 'attachment; filename="langlearn-api.md"');
  }
  res.send(buildAssistantApiDoc(baseUrl));
});

apiKeyRouter.get('/', async (req, res, next) => {
  try {
    res.json(await apiKeyService.listKeys(req.user!.id));
  } catch (err) {
    next(err);
  }
});

apiKeyRouter.post('/', async (req, res, next) => {
  try {
    const { name } = createSchema.parse(req.body);
    res.status(201).json(await apiKeyService.createKey(req.user!.id, name));
  } catch (err) {
    next(err);
  }
});

apiKeyRouter.delete('/:id', async (req, res, next) => {
  try {
    const ok = await apiKeyService.revokeKey(req.user!.id, req.params.id);
    if (!ok) return res.status(404).json({ error: 'Not found' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
