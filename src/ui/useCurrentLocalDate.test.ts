import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCurrentLocalDate } from './useCurrentLocalDate';

function setDocumentVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: state,
  });
}

describe('useCurrentLocalDate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setDocumentVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    setDocumentVisibility('visible');
    vi.restoreAllMocks();
  });

  it('обновляет дату по таймеру при наступлении локальной полуночи и перепланирует следующие сутки', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 23, 59, 50, 0));

    const { result } = renderHook(() => useCurrentLocalDate());
    expect(result.current).toBe('2026-12-29');

    act(() => {
      vi.advanceTimersByTime(10_100);
    });
    expect(result.current).toBe('2026-12-30');

    act(() => {
      vi.advanceTimersByTime(24 * 60 * 60 * 1000);
    });
    expect(result.current).toBe('2026-12-31');
  });

  it('обновляет дату при возврате вкладки в видимость (visibilitychange)', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 22, 0, 0, 0));

    const { result } = renderHook(() => useCurrentLocalDate());
    expect(result.current).toBe('2026-12-29');

    // Устройство проспало полночь: системные часы уже на следующем дне.
    vi.setSystemTime(new Date(2026, 11, 30, 8, 15, 0, 0));

    setDocumentVisibility('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe('2026-12-29');

    setDocumentVisibility('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe('2026-12-30');
  });

  it('обновляет дату при событии focus окна', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 21, 0, 0, 0));

    const { result } = renderHook(() => useCurrentLocalDate());
    expect(result.current).toBe('2026-12-29');

    vi.setSystemTime(new Date(2026, 11, 30, 7, 30, 0, 0));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current).toBe('2026-12-30');
  });

  it('использует фиксированный overrideToday без подписок и перезаписи', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 23, 59, 55, 0));

    const { result } = renderHook(() => useCurrentLocalDate('2026-12-15'));
    expect(result.current).toBe('2026-12-15');
    expect(vi.getTimerCount()).toBe(0);

    vi.setSystemTime(new Date(2026, 11, 30, 10, 0, 0, 0));
    act(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe('2026-12-15');
  });

  it('очищает таймер и слушатели при размонтировании', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 23, 59, 50, 0));
    const removeDocSpy = vi.spyOn(document, 'removeEventListener');
    const removeWinSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(() => useCurrentLocalDate());
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
    expect(removeDocSpy).toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    );
    expect(removeWinSpy).toHaveBeenCalledWith('focus', expect.any(Function));
  });
});
