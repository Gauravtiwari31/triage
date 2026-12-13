import { Router, type RequestHandler } from 'express';
import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { createServicesController } from './services.controller.js';
import {
  createServiceSchemas,
  listServicesSchemas,
  serviceIdSchemas,
  updateServiceSchemas,
} from './services.schemas.js';
import type { ServiceUsageCheck } from './services.service.js';

interface ServicesRouterOptions {
  requireAuth: RequestHandler;
  isServiceInUse: ServiceUsageCheck;
}

/** Anyone signed in can read the catalog; only admins change it. */
export function createServicesRouter({
  requireAuth,
  isServiceInUse,
}: ServicesRouterOptions): Router {
  const controller = createServicesController(isServiceInUse);
  const adminOnly = requireRole('admin');
  const router = Router();

  router.use(requireAuth);
  router.get('/', validate(listServicesSchemas), controller.list);
  router.post('/', adminOnly, validate(createServiceSchemas), controller.create);
  router.get('/:id', validate(serviceIdSchemas), controller.get);
  router.patch('/:id', adminOnly, validate(updateServiceSchemas), controller.update);
  router.delete('/:id', adminOnly, validate(serviceIdSchemas), controller.remove);

  return router;
}
