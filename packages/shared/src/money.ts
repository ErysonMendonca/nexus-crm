import { z } from 'zod';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatCentsToBRL(cents: number): string {
  if (!Number.isFinite(cents)) {
    throw new RangeError('Valor em centavos invalido.');
  }
  return brlFormatter.format(cents / 100);
}

/**
 * Converte entrada monetaria PT-BR ou numerica para centavos inteiros nao negativos.
 * Exemplos aceitos: "R$ 1.200,50", "1200,50", "1200.50", "1200", 1200.5
 */
export function parseBRLToCents(raw: string | number): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) {
      throw new RangeError('Valor monetario nao pode ser negativo ou invalido.');
    }
    return Math.round(raw * 100);
  }

  const trimmed = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!trimmed) {
    throw new RangeError('Valor monetario obrigatorio.');
  }
  if (trimmed.startsWith('-')) {
    throw new RangeError('Valor monetario nao pode ser negativo.');
  }

  let normalized = trimmed;
  if (trimmed.includes(',') && trimmed.includes('.')) {
    // Formato brasileiro "1.234,56"
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else if (trimmed.includes(',')) {
    // Formato "1234,56"
    normalized = trimmed.replace(',', '.');
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new RangeError('Formato monetario invalido.');
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new RangeError('Valor monetario invalido.');
  }

  return Math.round(parsed * 100);
}

export const nonNegativeCentsSchema = z
  .number({ error: 'Informe um valor numerico em centavos.' })
  .int('O valor em centavos deve ser inteiro.')
  .min(0, 'O valor nao pode ser negativo.');

export const positiveCentsSchema = z
  .number({ error: 'Informe um valor numerico em centavos.' })
  .int('O valor em centavos deve ser inteiro.')
  .min(1, 'O valor deve ser maior que zero.');
