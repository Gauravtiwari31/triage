import type { Request, Response } from 'express';
import { currentUser } from '../../middleware/auth.js';
import { inputOf } from '../../middleware/validate.js';
import {
  createServiceSchemas,
  listServicesSchemas,
  serviceIdSchemas,
  updateServiceSchemas,
} from './services.schemas.js';
import {
  createService,
  deleteService,
  getService,
  listServices,
  updateService,
  type ServiceUsageCheck,
} from './services.service.js';

export function createServicesController(isServiceInUse: ServiceUsageCheck) {
  return {
    async list(_req: Request, res: Response): Promise<void> {
      const { query } = inputOf(res, listServicesSchemas);
      res.json({ data: await listServices(query) });
    },

    async create(_req: Request, res: Response): Promise<void> {
      const { body } = inputOf(res, createServiceSchemas);
      res.status(201).json({ data: await createService(body, currentUser(res).id) });
    },

    async get(_req: Request, res: Response): Promise<void> {
      const { params } = inputOf(res, serviceIdSchemas);
      res.json({ data: await getService(params.id) });
    },

    async update(_req: Request, res: Response): Promise<void> {
      const { params, body } = inputOf(res, updateServiceSchemas);
      res.json({ data: await updateService(params.id, body) });
    },

    async remove(_req: Request, res: Response): Promise<void> {
      const { params } = inputOf(res, serviceIdSchemas);
      await deleteService(params.id, isServiceInUse);
      res.status(204).end();
    },
  };
}
