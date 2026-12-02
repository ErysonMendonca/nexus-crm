import type { DashboardPeriodPreset } from '@nexus/shared';
import { Errors } from './http-error.js';

export interface LocalDateParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface ResolvedPeriod {
  preset: DashboardPeriodPreset;
  startDate: string; // YYYY-MM-DD in org timezone
  endDate: string; // YYYY-MM-DD in org timezone
  startUtc: Date;
  endUtc: Date;
  timezone: string;
  totalDays: number;
  elapsedDays: number;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function formatDateOnly(parts: LocalDateParts): string {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function parseDateOnly(input: string): LocalDateParts {
  const isoPrefix = input.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoPrefix);
  if (!match) {
    throw Errors.unprocessable('Data invalida. Use o formato YYYY-MM-DD.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw Errors.unprocessable('Data de calendario invalida.');
  }
  return { year, month, day };
}

export function getLocalDateParts(date: Date, timeZone: string): LocalDateParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  return { year, month, day };
}

function getTimeZoneOffsetMs(utcDate: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(utcDate);
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const day = Number(parts.find((p) => p.type === 'day')?.value);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value);
  const second = Number(parts.find((p) => p.type === 'second')?.value);

  const localAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const truncatedUtcMs = Math.floor(utcDate.getTime() / 1000) * 1000;
  return localAsUtcMs - truncatedUtcMs;
}

export function zonedDateTimeToUtc(
  parts: LocalDateParts,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string,
): Date {
  const guessMs = Date.UTC(parts.year, parts.month - 1, parts.day, hour, minute, second, ms);
  const offset1 = getTimeZoneOffsetMs(new Date(guessMs), timeZone);
  const pass1 = guessMs - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(pass1), timeZone);
  return new Date(guessMs - offset2);
}

export function zonedStartOfDayUtc(dateStr: string, timeZone: string): Date {
  return zonedDateTimeToUtc(parseDateOnly(dateStr), 0, 0, 0, 0, timeZone);
}

export function zonedEndOfDayUtc(dateStr: string, timeZone: string): Date {
  return zonedDateTimeToUtc(parseDateOnly(dateStr), 23, 59, 59, 999, timeZone);
}

export function addDaysToDateOnly(dateStr: string, deltaDays: number): string {
  const p = parseDateOnly(dateStr);
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + deltaDays));
  return formatDateOnly({
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  });
}

export function diffDaysInclusive(startDate: string, endDate: string): number {
  const s = parseDateOnly(startDate);
  const e = parseDateOnly(endDate);
  const sMs = Date.UTC(s.year, s.month - 1, s.day);
  const eMs = Date.UTC(e.year, e.month - 1, e.day);
  return Math.floor((eMs - sMs) / 86_400_000) + 1;
}

export function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function resolvePeriodRange(
  params: {
    preset: DashboardPeriodPreset;
    periodStart?: string;
    periodEnd?: string;
  },
  timeZone: string,
  now = new Date(),
): ResolvedPeriod {
  const today = getLocalDateParts(now, timeZone);
  const todayStr = formatDateOnly(today);

  let startDate: string;
  let endDate: string;
  let preset = params.preset;

  if (params.periodStart && params.periodEnd) {
    preset = 'custom';
    startDate = formatDateOnly(parseDateOnly(params.periodStart));
    endDate = formatDateOnly(parseDateOnly(params.periodEnd));
  } else {
    switch (preset) {
      case '7d':
        startDate = addDaysToDateOnly(todayStr, -6);
        endDate = todayStr;
        break;
      case '30d':
        startDate = addDaysToDateOnly(todayStr, -29);
        endDate = todayStr;
        break;
      case 'previous_month': {
        const prevMonth = today.month === 1 ? 12 : today.month - 1;
        const prevYear = today.month === 1 ? today.year - 1 : today.year;
        startDate = formatDateOnly({ year: prevYear, month: prevMonth, day: 1 });
        endDate = formatDateOnly({
          year: prevYear,
          month: prevMonth,
          day: lastDayOfMonth(prevYear, prevMonth),
        });
        break;
      }
      case 'custom':
        throw Errors.unprocessable(
          'Informe periodStart e periodEnd ao utilizar o filtro personalizado.',
        );
      case 'current_month':
      default:
        startDate = formatDateOnly({ year: today.year, month: today.month, day: 1 });
        endDate = formatDateOnly({
          year: today.year,
          month: today.month,
          day: lastDayOfMonth(today.year, today.month),
        });
        break;
    }
  }

  const totalDays = diffDaysInclusive(startDate, endDate);
  if (totalDays < 1) {
    throw Errors.unprocessable('A data final do periodo deve ser igual ou posterior a inicial.');
  }
  if (totalDays > 366) {
    throw Errors.unprocessable('O intervalo maximo permitido para consulta e de 366 dias.');
  }

  let elapsedDays = 0;
  if (todayStr >= startDate && todayStr <= endDate) {
    elapsedDays = diffDaysInclusive(startDate, todayStr);
  } else if (todayStr > endDate) {
    elapsedDays = totalDays;
  }

  return {
    preset,
    startDate,
    endDate,
    startUtc: zonedStartOfDayUtc(startDate, timeZone),
    endUtc: zonedEndOfDayUtc(endDate, timeZone),
    timezone: timeZone,
    totalDays,
    elapsedDays,
  };
}

export interface TimeBucket {
  bucketKey: string;
  label: string;
}

export function buildTimeBuckets(
  startDate: string,
  endDate: string,
): { granularity: 'day' | 'month'; buckets: TimeBucket[] } {
  const totalDays = diffDaysInclusive(startDate, endDate);

  if (totalDays <= 62) {
    const buckets: TimeBucket[] = [];
    for (let i = 0; i < totalDays; i++) {
      const dateStr = addDaysToDateOnly(startDate, i);
      const p = parseDateOnly(dateStr);
      buckets.push({
        bucketKey: dateStr,
        label: `${pad2(p.day)}/${pad2(p.month)}`,
      });
    }
    return { granularity: 'day', buckets };
  }

  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);
  const buckets: TimeBucket[] = [];
  let y = start.year;
  let m = start.month;
  while (y < end.year || (y === end.year && m <= end.month)) {
    buckets.push({
      bucketKey: `${y}-${pad2(m)}`,
      label: `${pad2(m)}/${y}`,
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return { granularity: 'month', buckets };
}

export function getDateBucketKey(
  date: Date,
  timeZone: string,
  granularity: 'day' | 'month',
): string {
  const parts = getLocalDateParts(date, timeZone);
  if (granularity === 'day') {
    return formatDateOnly(parts);
  }
  return `${parts.year}-${pad2(parts.month)}`;
}
