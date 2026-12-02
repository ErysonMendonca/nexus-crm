import { z } from 'zod';

const booleanStringSchema = z
  .union([z.boolean(), z.string()])
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    return val.toLowerCase() === 'true' || val === '1';
  });

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  HOST: z.string().min(1).default('127.0.0.1'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL e obrigatoria.'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET deve ter no minimo 32 caracteres.')
    .refine((val) => !val.includes('CHANGE_ME'), {
      message: 'JWT_ACCESS_SECRET nao pode usar valor placeholder CHANGE_ME.',
    }),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  CORS_ORIGIN: z
    .string()
    .min(1)
    .default('http://localhost:5173,http://127.0.0.1:5173')
    .transform((val) =>
      val
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  COOKIE_SECURE: booleanStringSchema.default(false),
  TRUST_PROXY: booleanStringSchema.default(false),
  DEFAULT_TIMEZONE: z.string().min(1).default('America/Recife'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const isVercel = rawEnv.VERCEL === '1';
  const normalized: Record<string, string | undefined> = { ...rawEnv };

  if (isVercel) {
    if (normalized.COOKIE_SECURE === undefined) {
      normalized.COOKIE_SECURE = 'true';
    }
    if (normalized.TRUST_PROXY === undefined) {
      normalized.TRUST_PROXY = 'true';
    }
  }

  const parsed = envSchema.parse(normalized);

  if (isVercel) {
    const extraOrigins = [
      rawEnv.VERCEL_URL,
      rawEnv.VERCEL_BRANCH_URL,
      rawEnv.VERCEL_PROJECT_PRODUCTION_URL,
    ]
      .filter((host): host is string => Boolean(host && host.trim()))
      .map((host) => (host.startsWith('http') ? host.trim() : `https://${host.trim()}`));

    const merged = Array.from(new Set([...parsed.CORS_ORIGIN, ...extraOrigins]));
    return { ...parsed, CORS_ORIGIN: merged };
  }

  return parsed;
}
