import { describe, expect, it } from 'vitest';
import {
  formatCentsToBRL,
  nonNegativeCentsSchema,
  parseBRLToCents,
  positiveCentsSchema,
} from './money.js';

describe('money utils', () => {
  it('formata centavos inteiros para BRL corretamente', () => {
    expect(formatCentsToBRL(0).replace(/\u00a0/g, ' ')).toBe('R$ 0,00');
    expect(formatCentsToBRL(120000).replace(/\u00a0/g, ' ')).toBe('R$ 1.200,00');
    expect(formatCentsToBRL(123456).replace(/\u00a0/g, ' ')).toBe('R$ 1.234,56');
  });

  it('converte entradas monetarias PT-BR e numericas para centavos', () => {
    expect(parseBRLToCents('R$ 1.200,00')).toBe(120000);
    expect(parseBRLToCents('1.234,56')).toBe(123456);
    expect(parseBRLToCents('49,90')).toBe(4990);
    expect(parseBRLToCents('1200.50')).toBe(120050);
    expect(parseBRLToCents('0')).toBe(0);
    expect(parseBRLToCents(19.99)).toBe(1999);
  });

  it('rejeita valores negativos e formatos invalidos', () => {
    expect(() => parseBRLToCents(-10)).toThrow(RangeError);
    expect(() => parseBRLToCents('-10,00')).toThrow(RangeError);
    expect(() => parseBRLToCents('abc')).toThrow(RangeError);
    expect(() => parseBRLToCents('')).toThrow(RangeError);
  });

  it('valida schemas Zod de centavos', () => {
    expect(nonNegativeCentsSchema.safeParse(0).success).toBe(true);
    expect(nonNegativeCentsSchema.safeParse(-1).success).toBe(false);
    expect(nonNegativeCentsSchema.safeParse(10.5).success).toBe(false);

    expect(positiveCentsSchema.safeParse(0).success).toBe(false);
    expect(positiveCentsSchema.safeParse(100).success).toBe(true);
  });
});
