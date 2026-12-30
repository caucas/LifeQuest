import { useEffect, useState } from 'react';
import { toLocalDateString } from '../domain/date';

const MIDNIGHT_BUFFER_MS = 50;

/**
 * Вычисляет миллисекунды до ближайшей локальной полуночи с небольшим запасом,
 * чтобы таймер не сработал на несколько миллисекунд раньше смены суток.
 */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0,
  );
  const diff = nextMidnight.getTime() - now.getTime();
  return Math.max(MIDNIGHT_BUFFER_MS, diff + MIDNIGHT_BUFFER_MS);
}

/**
 * Возвращает текущую локальную дату (`YYYY-MM-DD`) и автоматически обновляет её
 * при смене суток (по таймеру в ближайшую локальную полночь, при возврате вкладки
 * в видимость и при фокусе окна).
 *
 * Если передан `overrideToday`, возвращает его без подписок и таймеров.
 */
export function useCurrentLocalDate(overrideToday?: string): string {
  const [currentDate, setCurrentDate] = useState(() => toLocalDateString());

  useEffect(() => {
    if (overrideToday !== undefined) {
      return;
    }

    let timerId: number | undefined;

    const syncDate = () => {
      const next = toLocalDateString();
      setCurrentDate((prev) => (prev === next ? prev : next));
    };

    const scheduleMidnightTick = () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
      timerId = window.setTimeout(() => {
        syncDate();
        scheduleMidnightTick();
      }, msUntilNextLocalMidnight());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncDate();
        scheduleMidnightTick();
      }
    };

    const handleFocus = () => {
      syncDate();
      scheduleMidnightTick();
    };

    scheduleMidnightTick();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [overrideToday]);

  return overrideToday ?? currentDate;
}
