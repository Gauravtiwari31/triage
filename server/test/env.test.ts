import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env.js';

describe('loadEnv', () => {
  it('applies defaults when only the required variables are set', () => {
    expect(loadEnv({ MONGODB_URI: 'mongodb://localhost:27017/triage' })).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      MONGODB_URI: 'mongodb://localhost:27017/triage',
      LOG_LEVEL: 'info',
    });
  });

  it('coerces PORT from a string', () => {
    expect(loadEnv({ MONGODB_URI: 'mongodb+srv://u:p@cluster/triage', PORT: '8080' }).PORT).toBe(
      8080,
    );
  });

  it('fails fast and names every invalid variable', () => {
    expect(() => loadEnv({ PORT: 'abc', NODE_ENV: 'staging' })).toThrow(
      /MONGODB_URI: is required[\s\S]*PORT[\s\S]*NODE_ENV|NODE_ENV[\s\S]*PORT[\s\S]*MONGODB_URI/,
    );
  });

  it('rejects a connection string that is not a MongoDB URI', () => {
    expect(() => loadEnv({ MONGODB_URI: 'postgres://localhost/triage' })).toThrow(/MONGODB_URI/);
  });
});
