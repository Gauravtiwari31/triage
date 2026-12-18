import type { Request, Response } from 'express';
import { currentUser } from '../../middleware/auth.js';
import { inputOf } from '../../middleware/validate.js';
import { createIncidentSchemas, incidentIdSchemas } from './incidents.schemas.js';
import { createIncident, getIncident } from './incidents.service.js';

export const incidentsController = {
  async create(_req: Request, res: Response): Promise<void> {
    const { body } = inputOf(res, createIncidentSchemas);
    res.status(201).json({ data: await createIncident(body, currentUser(res)) });
  },

  async get(_req: Request, res: Response): Promise<void> {
    const { params } = inputOf(res, incidentIdSchemas);
    res.json({ data: await getIncident(params.id) });
  },
};
