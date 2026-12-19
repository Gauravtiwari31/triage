import type { Request, Response } from 'express';
import { pageMeta } from '../../lib/pagination.js';
import { currentUser } from '../../middleware/auth.js';
import { inputOf } from '../../middleware/validate.js';
import {
  addNoteSchemas,
  createIncidentSchemas,
  incidentIdSchemas,
  listIncidentsSchemas,
  transitionIncidentSchemas,
  updateIncidentSchemas,
} from './incidents.schemas.js';
import {
  acknowledgeIncident,
  addNote,
  createIncident,
  deleteIncident,
  getIncident,
  listIncidents,
  transitionIncident,
  updateIncident,
} from './incidents.service.js';

export const incidentsController = {
  async list(_req: Request, res: Response): Promise<void> {
    const { query } = inputOf(res, listIncidentsSchemas);
    const { incidents, total } = await listIncidents(query);
    res.json({ data: incidents, meta: pageMeta(query, total) });
  },

  async create(_req: Request, res: Response): Promise<void> {
    const { body } = inputOf(res, createIncidentSchemas);
    res.status(201).json({ data: await createIncident(body, currentUser(res)) });
  },

  async get(_req: Request, res: Response): Promise<void> {
    const { params } = inputOf(res, incidentIdSchemas);
    res.json({ data: await getIncident(params.id) });
  },

  async update(_req: Request, res: Response): Promise<void> {
    const { params, body } = inputOf(res, updateIncidentSchemas);
    res.json({ data: await updateIncident(params.id, body, currentUser(res)) });
  },

  async remove(_req: Request, res: Response): Promise<void> {
    const { params } = inputOf(res, incidentIdSchemas);
    await deleteIncident(params.id);
    res.status(204).end();
  },

  async acknowledge(_req: Request, res: Response): Promise<void> {
    const { params } = inputOf(res, incidentIdSchemas);
    res.json({ data: await acknowledgeIncident(params.id, currentUser(res)) });
  },

  async transition(_req: Request, res: Response): Promise<void> {
    const { params, body } = inputOf(res, transitionIncidentSchemas);
    res.json({ data: await transitionIncident(params.id, body, currentUser(res)) });
  },

  async addNote(_req: Request, res: Response): Promise<void> {
    const { params, body } = inputOf(res, addNoteSchemas);
    res.status(201).json({ data: await addNote(params.id, body.message, currentUser(res)) });
  },
};
