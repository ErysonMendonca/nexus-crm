export function isPostgresDatabase(databaseUrl?: string): boolean {
  const url = databaseUrl ?? process.env.DATABASE_URL ?? '';
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

export function textContains(value: string): { contains: string } {
  if (isPostgresDatabase()) {
    return { contains: value, mode: 'insensitive' } as { contains: string };
  }
  return { contains: value };
}
