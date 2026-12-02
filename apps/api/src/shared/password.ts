import { hash, verify } from '@node-rs/argon2';

// Parametros Argon2id (algorithm = 2) calibrados conforme minimo OWASP para baixo consumo de RAM (19 MiB)
const ARGON2_OPTIONS = {
  algorithm: 2,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

let cachedDummyHash: string | null = null;

export async function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, plainPassword: string): Promise<boolean> {
  try {
    return await verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}

/**
 * Executa verificacao contra hash ficticio quando o email nao existe,
 * mitigando enumeracao de contas por tempo de resposta.
 */
export async function verifyDummyPassword(plainPassword: string): Promise<void> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashPassword('NexusDummyPassword2026!');
  }
  await verifyPassword(cachedDummyHash, plainPassword);
}
