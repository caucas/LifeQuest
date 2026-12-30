import { describe, expect, it } from 'vitest';
import type { Task } from './task';
import { formatTaskTimeInterval, selectTodayOneOffTasks } from './todayView';

function makeTask(overrides: Partial<Task> & { id: string }): Task {
  return {
    title: `Задача ${overrides.id}`,
    kind: 'one_off',
    dueDate: '2026-12-30',
    startTime: null,
    endTime: null,
    priority: 'medium',
    isCompleted: false,
    completedAt: null,
    isArchived: false,
    createdAt: '2026-12-30T08:00:00.000Z',
    updatedAt: '2026-12-30T08:00:00.000Z',
    ...overrides,
  };
}

describe('selectTodayOneOffTasks', () => {
  const TODAY = '2026-12-30';

  it('исключает daily, архивные, задачи без даты, будущие и выполненные просроченные', () => {
    const tasks: Task[] = [
      makeTask({ id: 'daily', kind: 'daily', dueDate: null }),
      makeTask({ id: 'archived', isArchived: true }),
      makeTask({ id: 'no-date', dueDate: null }),
      makeTask({ id: 'future', dueDate: '2026-12-31' }),
      makeTask({
        id: 'overdue-done',
        dueDate: '2026-12-28',
        isCompleted: true,
        completedAt: '2026-12-29T10:00:00.000Z',
      }),
      makeTask({ id: 'overdue-open', dueDate: '2026-12-28' }),
      makeTask({ id: 'today-open', dueDate: TODAY }),
      makeTask({
        id: 'today-done',
        dueDate: TODAY,
        isCompleted: true,
        completedAt: '2026-12-30T09:00:00.000Z',
      }),
    ];

    const result = selectTodayOneOffTasks(tasks, TODAY);

    expect(result.overdue.map((t) => t.id)).toEqual(['overdue-open']);
    expect(result.todayActive.map((t) => t.id)).toEqual(['today-open']);
    expect(result.todayCompleted.map((t) => t.id)).toEqual(['today-done']);
    expect(result.todayAll.map((t) => t.id)).toEqual([
      'today-open',
      'today-done',
    ]);
  });

  it('детерминированно сортирует «Просроченные»: по dueDate, затем по startTime, приоритету и createdAt', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'd29-notime-low',
        dueDate: '2026-12-29',
        priority: 'low',
        createdAt: '2026-12-29T07:00:00.000Z',
      }),
      makeTask({
        id: 'd28-notime-high',
        dueDate: '2026-12-28',
        priority: 'high',
        createdAt: '2026-12-28T11:00:00.000Z',
      }),
      makeTask({
        id: 'd28-1000-medium-late',
        dueDate: '2026-12-28',
        startTime: '10:00',
        priority: 'medium',
        createdAt: '2026-12-28T09:00:00.000Z',
      }),
      makeTask({
        id: 'd28-1000-high',
        dueDate: '2026-12-28',
        startTime: '10:00',
        priority: 'high',
        createdAt: '2026-12-28T10:00:00.000Z',
      }),
      makeTask({
        id: 'd28-1000-medium-early',
        dueDate: '2026-12-28',
        startTime: '10:00',
        priority: 'medium',
        createdAt: '2026-12-28T08:00:00.000Z',
      }),
      makeTask({
        id: 'd28-0900-low',
        dueDate: '2026-12-28',
        startTime: '09:00',
        priority: 'low',
        createdAt: '2026-12-28T12:00:00.000Z',
      }),
      makeTask({
        id: 'd29-0800-medium',
        dueDate: '2026-12-29',
        startTime: '08:00',
        priority: 'medium',
        createdAt: '2026-12-29T08:00:00.000Z',
      }),
    ];

    const result = selectTodayOneOffTasks(tasks, TODAY);

    expect(result.overdue.map((t) => t.id)).toEqual([
      'd28-0900-low',
      'd28-1000-high',
      'd28-1000-medium-early',
      'd28-1000-medium-late',
      'd28-notime-high',
      'd29-0800-medium',
      'd29-notime-low',
    ]);
  });

  it('детерминированно сортирует «Задачи на сегодня»: активные сверху, со временем по startTime, затем без времени, приоритет и createdAt; выполненные внизу', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'done-0800',
        startTime: '08:00',
        priority: 'high',
        isCompleted: true,
        createdAt: '2026-12-30T06:00:00.000Z',
      }),
      makeTask({
        id: 'active-notime-low',
        priority: 'low',
        createdAt: '2026-12-30T05:00:00.000Z',
      }),
      makeTask({
        id: 'active-notime-high-late',
        priority: 'high',
        createdAt: '2026-12-30T09:00:00.000Z',
      }),
      makeTask({
        id: 'active-notime-high-early',
        priority: 'high',
        createdAt: '2026-12-30T07:00:00.000Z',
      }),
      makeTask({
        id: 'active-1400-high',
        startTime: '14:00',
        priority: 'high',
        createdAt: '2026-12-30T08:00:00.000Z',
      }),
      makeTask({
        id: 'active-0900-low',
        startTime: '09:00',
        priority: 'low',
        createdAt: '2026-12-30T08:30:00.000Z',
      }),
      makeTask({
        id: 'active-0900-high',
        startTime: '09:00',
        priority: 'high',
        createdAt: '2026-12-30T09:30:00.000Z',
      }),
      makeTask({
        id: 'done-notime',
        priority: 'medium',
        isCompleted: true,
        createdAt: '2026-12-30T05:00:00.000Z',
      }),
    ];

    const result = selectTodayOneOffTasks(tasks, TODAY);

    expect(result.todayActive.map((t) => t.id)).toEqual([
      'active-0900-high',
      'active-0900-low',
      'active-1400-high',
      'active-notime-high-early',
      'active-notime-high-late',
      'active-notime-low',
    ]);
    expect(result.todayCompleted.map((t) => t.id)).toEqual([
      'done-0800',
      'done-notime',
    ]);
    expect(result.todayAll.map((t) => t.id)).toEqual([
      'active-0900-high',
      'active-0900-low',
      'active-1400-high',
      'active-notime-high-early',
      'active-notime-high-late',
      'active-notime-low',
      'done-0800',
      'done-notime',
    ]);
  });
});

describe('formatTaskTimeInterval', () => {
  it('форматирует интервал начала и конца через короткое тире', () => {
    expect(formatTaskTimeInterval('09:00', '10:30')).toBe('09:00–10:30');
  });

  it('возвращает только время начала, если конец не указан', () => {
    expect(formatTaskTimeInterval('09:00', null)).toBe('09:00');
  });

  it('возвращает null, если время начала не указано', () => {
    expect(formatTaskTimeInterval(null, null)).toBeNull();
  });
});
