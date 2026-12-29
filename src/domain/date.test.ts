import { afterEach, describe, expect, it, vi } from 'vitest';
import { toLocalDateString } from './date';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('toLocalDateString', () => {
  it('форматирует дату в YYYY-MM-DD с ведущими нулями', () => {
    expect(toLocalDateString(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05');
  });

  it('использует локальную дату поздним вечером в America/Los_Angeles (без сдвига в UTC)', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');

    // 2027-01-01T07:59:59Z — в Лос-Анджелесе ещё 2026-12-31 23:59:59 (UTC-8).
    expect(toLocalDateString(new Date('2027-01-01T07:59:59Z'))).toBe(
      '2026-12-31',
    );
    expect(toLocalDateString(new Date(2026, 11, 31, 23, 59, 59))).toBe(
      '2026-12-31',
    );
  });

  it('использует локальную дату сразу после полуночи в Europe/Moscow (без сдвига в UTC)', () => {
    vi.stubEnv('TZ', 'Europe/Moscow');

    // 2026-12-31T21:00:00Z — в Москве уже 2027-01-01 00:00:00 (UTC+3).
    expect(toLocalDateString(new Date('2026-12-31T21:00:00Z'))).toBe(
      '2027-01-01',
    );
    expect(toLocalDateString(new Date(2027, 0, 1, 0, 0, 0))).toBe('2027-01-01');
  });

  it('корректно обрабатывает 29 февраля високосного года', () => {
    expect(toLocalDateString(new Date(2028, 1, 29, 8, 30))).toBe('2028-02-29');
  });

  it('по умолчанию возвращает текущую локальную дату', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-30T07:30:00Z'));
      expect(toLocalDateString()).toBe('2026-12-29');
    } finally {
      vi.useRealTimers();
    }
  });
});
