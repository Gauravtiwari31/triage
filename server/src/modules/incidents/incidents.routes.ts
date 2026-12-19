import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { incidentsController } from './incidents.controller.js';
import {
  addNoteSchemas,
  createIncidentSchemas,
  incidentIdSchemas,
  listIncidentsSchemas,
  transitionIncidentSchemas,
  updateIncidentSchemas,
} from './incidents.schemas.js';

interface IncidentsRouterOptions {
  requireAuth: RequestHandler;
}

/** Every incident route needs a signed-in user; only admins delete. */
export function createIncidentsRouter({ requireAuth }: IncidentsRouterOptions): Router {
  const router = Router();

  router.use(requireAuth);
  router.get('/', validate(listIncidentsSchemas), incidentsController.list);
  router.post('/', validate(createIncidentSchemas), incidentsController.create);
  router.get('/:id', validate(incidentIdSchemas), incidentsController.get);
  router.patch('/:id', validate(updateIncidentSchemas), incidentsController.update);
  router.delete(
    '/:id',
    requireRole('admin'),
    validate(incidentIdSchemas),
    incidentsController.remove,
  );
  router.post('/:id/acknowledge', validate(incidentIdSchemas), incidentsController.acknowledge);
  router.post(
    '/:id/transitions',
    validate(transitionIncidentSchemas),
    incidentsController.transition,
  );
  router.post('/:id/notes', validate(addNoteSchemas), incidentsController.addNote);

  return router;
}
