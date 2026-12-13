import type { Request, Response } from 'express';
import { currentUser } from '../../middleware/auth.js';
import { inputOf } from '../../middleware/validate.js';
import type { AuthConfig } from './auth.config.js';
import { loginSchemas, registerSchemas } from './auth.schemas.js';
import { loginUser, registerUser } from './auth.service.js';
import { clearSessionCookie, setSessionCookie, signSessionToken } from './auth.session.js';

export function createAuthController(config: AuthConfig) {
  return {
    async register(_req: Request, res: Response): Promise<void> {
      const { body } = inputOf(res, registerSchemas);
      const user = await registerUser(body, config.bcryptRounds);
      setSessionCookie(res, signSessionToken(user.id, config), config);
      res.status(201).json({ data: user });
    },

    async login(_req: Request, res: Response): Promise<void> {
      const { body } = inputOf(res, loginSchemas);
      const user = await loginUser(body, config.bcryptRounds);
      setSessionCookie(res, signSessionToken(user.id, config), config);
      res.json({ data: user });
    },

    logout(_req: Request, res: Response): void {
      clearSessionCookie(res, config);
      res.status(204).end();
    },

    me(_req: Request, res: Response): void {
      res.json({ data: currentUser(res) });
    },
  };
}
