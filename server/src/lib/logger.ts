import { pino, type LevelWithSilent, type Logger } from 'pino';

export type LogLevel = LevelWithSilent;

export function createLogger(level: LogLevel, { pretty = false } = {}): Logger {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.cookie',
        'req.headers.authorization',
        'res.headers["set-cookie"]',
        '*.password',
        '*.passwordHash',
      ],
      censor: '[redacted]',
    },
    // pino-pretty is a devDependency: only ask for it in development.
    ...(pretty && {
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:HH:MM:ss' },
      },
    }),
  });
}
