import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

describe('env config validation', () => {
  const validSecret = 'a'.repeat(40);

  it('aceita configuracao valida e converte origens CORS em array', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'file:./test.db',
      JWT_ACCESS_SECRET: validSecret,
      CORS_ORIGIN: 'http://localhost:5173, http://127.0.0.1:5173',
      COOKIE_SECURE: 'false',
    });

    expect(env.PORT).toBe(3333);
    expect(env.CORS_ORIGIN).toEqual(['http://localhost:5173', 'http://127.0.0.1:5173']);
    expect(env.COOKIE_SECURE).toBe(false);
  });

  it('rejeita JWT_ACCESS_SECRET curto ou placeholder', () => {
    expect(() =>
      parseEnv({
        DATABASE_URL: 'file:./test.db',
        JWT_ACCESS_SECRET: 'curto',
      }),
    ).toThrow();

    expect(() =>
      parseEnv({
        DATABASE_URL: 'file:./test.db',
        JWT_ACCESS_SECRET: 'CHANGE_ME_GENERATE_A_STRONG_RANDOM_SECRET_32_CHARS',
      }),
    ).toThrow();
  });
});
