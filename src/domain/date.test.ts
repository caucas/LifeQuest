import { describe, expect, it, vi } from 'vitest';
import { toLocalDateString } from './date';

describe('toLocalDateString', () => {
  it('форматирует дату в YYYY-MM-DD с ведущими нулями', () => {
    expect(toLocalDateString(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05');
  });

  it('использует локальную дату поздним вечером (без сдвига в UTC)', () => {
    expect(toLocalDateString(new Date(2026, 11, 31, 23, 59, 59))).toBe(
      '2026-12-31',
    );
  });

  it('использует локальную дату сразу после полуночи', () => {
    expect(toLocalDateString(new Date(2027, 0, 1, 0, 0, 0))).toBe('2027-01-01');
  });

  it('корректно обрабатывает 29 февраля високосного года', () => {
    expect(toLocalDateString(new Date(2028, 1, 29, 8, 30))).toBe('2028-02-29');
  });

  it('по умолчанию возвращает текущую локальную дату', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 29, 23, 30));
      expect(toLocalDateString()).toBe('2026-12-29');
    } finally {
      vi.useRealTimers();
    }
  });
});
