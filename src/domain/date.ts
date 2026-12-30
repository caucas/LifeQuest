import { isValidDateString } from './validation';

const WEEKDAYS_RU = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
] as const;

const MONTHS_GENITIVE_RU = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Возвращает дату в формате `YYYY-MM-DD` по локальному времени устройства.
 * Не использует `toISOString()`, чтобы избежать сдвига даты из-за UTC.
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  return `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Разбирает строку `YYYY-MM-DD` как локальную дату (полночь по времени устройства),
 * чтобы исключить сдвиг дня из-за UTC-парсинга `new Date('YYYY-MM-DD')`.
 */
export function parseLocalDateString(value: string): Date | null {
  if (!isValidDateString(value)) {
    return null;
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(year, month - 1, day, 0, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  return date;
}

/**
 * Форматирует дату `YYYY-MM-DD` для заголовка экрана «Сегодня», например:
 * «Среда, 30 декабря».
 */
export function formatTodayHeading(dateStr: string): string {
  const date = parseLocalDateString(dateStr);
  if (!date) {
    return dateStr;
  }
  const weekday = WEEKDAYS_RU[date.getDay()];
  const month = MONTHS_GENITIVE_RU[date.getMonth()];
  if (!weekday || !month) {
    return dateStr;
  }
  return `${weekday}, ${date.getDate()} ${month}`;
}

/**
 * Форматирует дату `YYYY-MM-DD` в короткий русский вид: «28 декабря»,
 * а если год отличается от `referenceDateStr`, добавляет год: «28 декабря 2025».
 */
export function formatShortRussianDate(
  dateStr: string,
  referenceDateStr?: string,
): string {
  const date = parseLocalDateString(dateStr);
  if (!date) {
    return dateStr;
  }
  const month = MONTHS_GENITIVE_RU[date.getMonth()];
  if (!month) {
    return dateStr;
  }
  const reference = referenceDateStr
    ? parseLocalDateString(referenceDateStr)
    : null;
  const includeYear =
    reference !== null && reference.getFullYear() !== date.getFullYear();
  return includeYear
    ? `${date.getDate()} ${month} ${date.getFullYear()}`
    : `${date.getDate()} ${month}`;
}

/**
 * Сдвигает локальную дату `YYYY-MM-DD` на `offsetDays` календарных дней
 * без смещения из-за UTC и переходов на летнее/зимнее время (DST).
 * При некорректной дате или нецелом смещении возвращает исходную строку.
 */
export function shiftLocalDate(dateStr: string, offsetDays: number): string {
  if (!Number.isInteger(offsetDays)) {
    return dateStr;
  }
  const date = parseLocalDateString(dateStr);
  if (!date) {
    return dateStr;
  }
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return toLocalDateString(date);
}

/**
 * Возвращает подпись даты относительно `today`:
 * «Вчера», «Сегодня», «Завтра» или короткую русскую дату (с годом при отличии от `today`).
 */
export function formatRelativeDayLabel(dateStr: string, today: string): string {
  if (!isValidDateString(dateStr)) {
    return dateStr;
  }
  if (isValidDateString(today)) {
    if (dateStr === today) {
      return 'Сегодня';
    }
    if (dateStr === shiftLocalDate(today, -1)) {
      return 'Вчера';
    }
    if (dateStr === shiftLocalDate(today, 1)) {
      return 'Завтра';
    }
  }
  return formatShortRussianDate(dateStr, today);
}
