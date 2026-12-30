import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatRelativeDayLabel,
  formatShortRussianDate,
  formatTodayHeading,
  parseLocalDateString,
  shiftLocalDate,
  toLocalDateString,
} from './date';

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

describe('parseLocalDateString', () => {
  it('разбирает YYYY-MM-DD как локальную дату без сдвига часового пояса', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    const parsed = parseLocalDateString('2026-12-30');
    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(11);
    expect(parsed?.getDate()).toBe(30);
  });

  it('возвращает null для некорректной строки даты', () => {
    expect(parseLocalDateString('2026-02-30')).toBeNull();
    expect(parseLocalDateString('30.12.2026')).toBeNull();
    expect(parseLocalDateString('')).toBeNull();
  });
});

describe('formatTodayHeading', () => {
  it('форматирует дату на русском с днём недели и месяцем в родительном падеже', () => {
    expect(formatTodayHeading('2026-12-30')).toBe('Среда, 30 декабря');
    expect(formatTodayHeading('2026-03-08')).toBe('Воскресенье, 8 марта');
  });

  it('не сдвигает день недели в отрицательных и положительных часовых поясах', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    expect(formatTodayHeading('2026-12-30')).toBe('Среда, 30 декабря');

    vi.stubEnv('TZ', 'Asia/Tokyo');
    expect(formatTodayHeading('2026-12-30')).toBe('Среда, 30 декабря');
  });

  it('возвращает исходную строку при невалидной дате', () => {
    expect(formatTodayHeading('invalid')).toBe('invalid');
  });
});

describe('formatShortRussianDate', () => {
  it('опускает год, если он совпадает с опорной датой или опорная дата не задана', () => {
    expect(formatShortRussianDate('2026-12-28', '2026-12-30')).toBe(
      '28 декабря',
    );
    expect(formatShortRussianDate('2026-01-05')).toBe('5 января');
  });

  it('добавляет год, если он отличается от опорной даты', () => {
    expect(formatShortRussianDate('2025-12-28', '2026-01-02')).toBe(
      '28 декабря 2025',
    );
    expect(formatShortRussianDate('2027-01-02', '2026-12-30')).toBe(
      '2 января 2027',
    );
  });
});

describe('shiftLocalDate', () => {
  it('сдвигает дату на положительное, отрицательное и нулевое число дней', () => {
    expect(shiftLocalDate('2026-12-30', 0)).toBe('2026-12-30');
    expect(shiftLocalDate('2026-12-30', -1)).toBe('2026-12-29');
    expect(shiftLocalDate('2026-12-30', 1)).toBe('2026-12-31');
    expect(shiftLocalDate('2026-12-30', 7)).toBe('2027-01-06');
    expect(shiftLocalDate('2026-01-03', -5)).toBe('2025-12-29');
  });

  it('корректно пересекает границы месяцев, лет и високосного февраля', () => {
    expect(shiftLocalDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftLocalDate('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftLocalDate('2028-02-28', 1)).toBe('2028-02-29');
    expect(shiftLocalDate('2028-03-01', -1)).toBe('2028-02-29');
    expect(shiftLocalDate('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('не теряет и не дублирует день при переходе на летнее/зимнее время (DST)', () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');
    expect(shiftLocalDate('2026-03-08', 1)).toBe('2026-03-09');
    expect(shiftLocalDate('2026-03-09', -1)).toBe('2026-03-08');
    expect(shiftLocalDate('2026-11-01', 1)).toBe('2026-11-02');
    expect(shiftLocalDate('2026-11-02', -1)).toBe('2026-11-01');
  });

  it('возвращает исходную строку для невалидной даты или нецелого смещения', () => {
    expect(shiftLocalDate('2026-02-30', 1)).toBe('2026-02-30');
    expect(shiftLocalDate('invalid', -1)).toBe('invalid');
    expect(shiftLocalDate('2026-12-30', 1.5)).toBe('2026-12-30');
    expect(shiftLocalDate('2026-12-30', Number.NaN)).toBe('2026-12-30');
  });
});

describe('formatRelativeDayLabel', () => {
  it('возвращает «Вчера», «Сегодня», «Завтра» относительно today (включая границу года)', () => {
    expect(formatRelativeDayLabel('2026-12-29', '2026-12-30')).toBe('Вчера');
    expect(formatRelativeDayLabel('2026-12-30', '2026-12-30')).toBe('Сегодня');
    expect(formatRelativeDayLabel('2026-12-31', '2026-12-30')).toBe('Завтра');
    expect(formatRelativeDayLabel('2027-01-01', '2026-12-31')).toBe('Завтра');
    expect(formatRelativeDayLabel('2026-12-31', '2027-01-01')).toBe('Вчера');
  });

  it('возвращает короткую русскую дату (с годом при отличии) для остальных дней', () => {
    expect(formatRelativeDayLabel('2026-12-28', '2026-12-30')).toBe(
      '28 декабря',
    );
    expect(formatRelativeDayLabel('2027-01-02', '2026-12-30')).toBe(
      '2 января 2027',
    );
    expect(formatRelativeDayLabel('2025-12-25', '2026-12-30')).toBe(
      '25 декабря 2025',
    );
  });

  it('возвращает исходную строку при невалидной дате', () => {
    expect(formatRelativeDayLabel('invalid', '2026-12-30')).toBe('invalid');
  });
});
