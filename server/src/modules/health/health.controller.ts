import type { Request, Response } from 'express';
import { isDatabaseUp } from '../../db/mongoose.js';
import { AppError } from '../../lib/errors.js';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  if (!(await isDatabaseUp())) {
    throw new AppError(503, 'DB_UNAVAILABLE', 'The database is unavailable.');
  }
  res.set('Cache-Control', 'no-store').json({ status: 'ok', db: 'up' });
}
