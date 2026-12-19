import { Router } from 'express';
import { getPublicStatus } from './status.controller.js';

/** The only data a visitor can read without signing in. */
export const statusRouter = Router();

statusRouter.get('/status', getPublicStatus);
