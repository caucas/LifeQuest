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
