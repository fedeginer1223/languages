import { Router, Request, Response, NextFunction } from 'express';
import {
  ExtError,
  wordsBody,
  structuresBody,
  listLanguages,
  listTopics,
  addWords,
  searchWords,
  addStructures,
} from '../services/extService';

export const extRouter = Router();

const wrap =
  (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    fn(req, res).catch((err) => {
      if (err instanceof ExtError) {
        return res.status(err.status).json({ error: err.code });
      }
      next(err);
    });

const str = (v: unknown) => (typeof v === 'string' ? v : '');

extRouter.get('/languages', wrap(async (req, res) => res.json(await listLanguages(req.user!.id))));

extRouter.get('/topics', wrap(async (req, res) => res.json(await listTopics(req.user!.id, str(req.query.language)))));

extRouter.post(
  '/words',
  wrap(async (req, res) => {
    const result = await addWords(req.user!.id, wordsBody.parse(req.body));
    res.locals.extCreated = result.created;
    res.json(result);
  })
);

extRouter.get(
  '/words/search',
  wrap(async (req, res) => res.json(await searchWords(req.user!.id, str(req.query.language), str(req.query.q))))
);

extRouter.post(
  '/structures',
  wrap(async (req, res) => {
    const result = await addStructures(req.user!.id, structuresBody.parse(req.body));
    res.locals.extCreated = result.created;
    res.json(result);
  })
);
