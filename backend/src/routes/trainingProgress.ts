import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../utils/prisma';
import { ownedParam } from '../middleware/ownership';

export const trainingProgressRouter = Router();

trainingProgressRouter.param('languageId', ownedParam('language'));

const kindSchema = z.enum(['vocab', 'errors', 'verbs', 'structures']);
const MAX_STATE_BYTES = 1024 * 1024;

/** Today's date as YYYY-MM-DD in Europe/Madrid. */
function todayMadrid(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const path = '/languages/:languageId/training-progress/:kind';

trainingProgressRouter.get(path, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const kind = kindSchema.parse(req.params.kind);
    const where = { languageId_kind: { languageId: req.params.languageId, kind } };
    const row = await prisma.trainingProgress.findUnique({ where });
    if (!row) return res.json(null);
    if (row.day !== todayMadrid()) {
      await prisma.trainingProgress.delete({ where }).catch(() => undefined);
      return res.json(null);
    }
    res.json({ state: row.state, updatedAt: row.updatedAt });
  } catch (e) { next(e); }
});

trainingProgressRouter.put(path, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const kind = kindSchema.parse(req.params.kind);
    const state = req.body?.state;
    if (state === undefined || state === null || typeof state !== 'object') {
      return res.status(400).json({ error: 'state is required' });
    }
    if (Buffer.byteLength(JSON.stringify(state)) > MAX_STATE_BYTES) {
      return res.status(413).json({ error: 'state too large' });
    }
    const languageId = req.params.languageId;
    const row = await prisma.trainingProgress.upsert({
      where: { languageId_kind: { languageId, kind } },
      create: { userId: req.user!.id, languageId, kind, day: todayMadrid(), state },
      update: { day: todayMadrid(), state },
    });
    res.json({ updatedAt: row.updatedAt });
  } catch (e) { next(e); }
});

trainingProgressRouter.delete(path, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const kind = kindSchema.parse(req.params.kind);
    await prisma.trainingProgress.deleteMany({ where: { languageId: req.params.languageId, kind } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
