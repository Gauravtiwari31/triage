import type { Request, Response } from 'express';
import { getStatusPage } from './status.service.js';

export async function getPublicStatus(_req: Request, res: Response): Promise<void> {
  res.json({ data: await getStatusPage() });
}
