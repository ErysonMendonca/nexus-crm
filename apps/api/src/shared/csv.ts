const FORMULA_PREFIX_REGEX = /^[\s]*[=+\-@\t\r]/;

/**
 * Neutraliza ataques de CSV Formula Injection (Excel / LibreOffice)
 * prefixando celulas potencialmente perigosas com apostrofo antes do escape RFC-4180.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }
  let text = String(value).replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  if (FORMULA_PREFIX_REGEX.test(text)) {
    text = `'${text}`;
  }
  const escaped = text.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Gera CSV com BOM UTF-8 (acentuacao correta no Excel PT-BR) e delimitador ponto-e-virgula.
 */
export function buildSafeCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): string {
  const lines: string[] = [];
  lines.push(headers.map((h) => sanitizeCsvCell(h)).join(';'));
  for (const row of rows) {
    lines.push(row.map((cell) => sanitizeCsvCell(cell)).join(';'));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
