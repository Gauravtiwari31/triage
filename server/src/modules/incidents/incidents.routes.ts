import { Router, type RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { incidentsController } from './incidents.controller.js';
import { createIncidentSchemas, incidentIdSchemas } from './incidents.schemas.js';

interface IncidentsRouterOptions {
  requireAuth: RequestHandler;
}

/** Every incident route needs a signed-in user. */
export function createIncidentsRouter({ requireAuth }: IncidentsRouterOptions): Router {
  const router = Router();

  router.use(requireAuth);
  router.post('/', validate(createIncidentSchemas), incidentsController.create);
  router.get('/:id', validate(incidentIdSchemas), incidentsController.get);

  return router;
}
