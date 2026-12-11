import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { durationToSeconds } from '../src/lib/duration.js';

const required = {
  MONGODB_URI: 'mongodb://localhost:27017/triage',
  JWT_SECRET: 'a-real-secret-that-is-at-least-32-chars',
};

describe('loadEnv', () => {
  it('applies defaults when only the required variables are set', () => {
    expect(loadEnv(required)).toEqual({
      ...required,
      NODE_ENV: 'development',
      PORT: 4000,
      JWT_TTL: '24h',
      BCRYPT_ROUNDS: 12,
      AUTH_RATE_LIMIT_MAX: 10,
      LOG_LEVEL: 'info',
    });
  });

  it('coerces numbers from strings', () => {
    const env = loadEnv({ ...required, PORT: '8080', BCRYPT_ROUNDS: '4' });

    expect(env.PORT).toBe(8080);
    expect(env.BCRYPT_ROUNDS).toBe(4);
  });

  it('fails fast and names every invalid variable', () => {
    let message = '';
    try {
      loadEnv({ PORT: 'abc', NODE_ENV: 'staging' });
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }

    for (const name of ['MONGODB_URI', 'JWT_SECRET', 'PORT', 'NODE_ENV']) {
      expect(message).toContain(`- ${name}:`);
    }
  });

  it('rejects a connection string that is not a MongoDB URI', () => {
    expect(() => loadEnv({ ...required, MONGODB_URI: 'postgres://localhost/triage' })).toThrow(
      /MONGODB_URI/,
    );
  });

  it('rejects a short JWT secret and the .env.example placeholder', () => {
    expect(() => loadEnv({ ...required, JWT_SECRET: 'too-short' })).toThrow(/JWT_SECRET/);
    expect(() =>
      loadEnv({ ...required, JWT_SECRET: 'replace-with-at-least-32-random-characters' }),
    ).toThrow(/placeholder/);
  });

  it('rejects a JWT_TTL that is not a simple duration', () => {
    expect(() => loadEnv({ ...required, JWT_TTL: '1 day' })).toThrow(/JWT_TTL/);
  });
});

describe('durationToSeconds', () => {
  it.each([
    ['90s', 90],
    ['15m', 900],
    ['24h', 86_400],
    ['7d', 604_800],
  ])('%s → %i seconds', (duration, seconds) => {
    expect(durationToSeconds(duration)).toBe(seconds);
  });

  it.each(['24', 'h', '1.5h', '24H', ''])('rejects %j', (duration) => {
    expect(() => durationToSeconds(duration)).toThrow(/Invalid duration/);
  });
});
