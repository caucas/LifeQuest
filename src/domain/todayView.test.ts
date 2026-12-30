import { describe, expect, it } from 'vitest';
import type { Task } from './task';
import {
  formatTaskTimeInterval,
  selectDailyTasksForDate,
  selectDayOneOffTasks,
  selectTodayOneOffTasks,
} from './todayView';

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

describe('selectDayOneOffTasks', () => {
  const TODAY = '2026-12-30';

  it('возвращает просроченные только когда selectedDate === today и скрывает их на других днях', () => {
    const tasks: Task[] = [
      makeTask({ id: 'overdue-28', dueDate: '2026-12-28' }),
      makeTask({ id: 'yesterday-open', dueDate: '2026-12-29' }),
      makeTask({
        id: 'yesterday-done',
        dueDate: '2026-12-29',
        isCompleted: true,
      }),
      makeTask({ id: 'today-open', dueDate: TODAY }),
      makeTask({ id: 'tomorrow-open', dueDate: '2026-12-31' }),
    ];

    const todayView = selectDayOneOffTasks(tasks, TODAY, TODAY);
    expect(todayView.overdue.map((t) => t.id)).toEqual([
      'overdue-28',
      'yesterday-open',
    ]);
    expect(todayView.dayAll.map((t) => t.id)).toEqual(['today-open']);

    const yesterdayView = selectDayOneOffTasks(tasks, '2026-12-29', TODAY);
    expect(yesterdayView.overdue).toEqual([]);
    expect(yesterdayView.dayActive.map((t) => t.id)).toEqual(['yesterday-open']);
    expect(yesterdayView.dayCompleted.map((t) => t.id)).toEqual([
      'yesterday-done',
    ]);

    const tomorrowView = selectDayOneOffTasks(tasks, '2026-12-31', TODAY);
    expect(tomorrowView.overdue).toEqual([]);
    expect(tomorrowView.dayActive.map((t) => t.id)).toEqual(['tomorrow-open']);
    expect(tomorrowView.dayCompleted).toEqual([]);
  });
});

describe('selectDailyTasksForDate', () => {
  it('отбирает только неархивные daily-задачи, разделяет активные/выполненные и сортирует по времени, приоритету и createdAt', () => {
    const tasks: Task[] = [
      makeTask({ id: 'one-off', kind: 'one_off', dueDate: '2026-12-30' }),
      makeTask({
        id: 'daily-archived',
        kind: 'daily',
        dueDate: null,
        isArchived: true,
      }),
      makeTask({
        id: 'daily-done-1000',
        kind: 'daily',
        dueDate: null,
        startTime: '10:00',
        priority: 'low',
        createdAt: '2026-12-30T08:00:00.000Z',
      }),
      makeTask({
        id: 'daily-done-0700',
        kind: 'daily',
        dueDate: null,
        startTime: '07:00',
        priority: 'medium',
        createdAt: '2026-12-30T09:00:00.000Z',
      }),
      makeTask({
        id: 'daily-notime-low',
        kind: 'daily',
        dueDate: null,
        priority: 'low',
        createdAt: '2026-12-30T06:00:00.000Z',
      }),
      makeTask({
        id: 'daily-notime-high-late',
        kind: 'daily',
        dueDate: null,
        priority: 'high',
        createdAt: '2026-12-30T09:00:00.000Z',
      }),
      makeTask({
        id: 'daily-notime-high-early',
        kind: 'daily',
        dueDate: null,
        priority: 'high',
        createdAt: '2026-12-30T07:00:00.000Z',
      }),
      makeTask({
        id: 'daily-0830-medium',
        kind: 'daily',
        dueDate: null,
        startTime: '08:30',
        priority: 'medium',
        createdAt: '2026-12-30T08:00:00.000Z',
      }),
      makeTask({
        id: 'daily-0830-high',
        kind: 'daily',
        dueDate: null,
        startTime: '08:30',
        priority: 'high',
        createdAt: '2026-12-30T09:00:00.000Z',
      }),
    ];

    const completedIds = new Set(['daily-done-1000', 'daily-done-0700']);
    const result = selectDailyTasksForDate(tasks, completedIds);

    expect(result.active.map((t) => t.id)).toEqual([
      'daily-0830-high',
      'daily-0830-medium',
      'daily-notime-high-early',
      'daily-notime-high-late',
      'daily-notime-low',
    ]);
    expect(result.completed.map((t) => t.id)).toEqual([
      'daily-done-0700',
      'daily-done-1000',
    ]);
    expect(result.all.map((t) => t.id)).toEqual([
      'daily-0830-high',
      'daily-0830-medium',
      'daily-notime-high-early',
      'daily-notime-high-late',
      'daily-notime-low',
      'daily-done-0700',
      'daily-done-1000',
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
