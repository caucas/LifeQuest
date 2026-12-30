import { describe, expect, it } from 'vitest';
import {
  groupUpcomingTasksByDate,
  selectAllTasksView,
} from './allTasksView';
import type { Task } from './task';

function makeTask(overrides: Partial<Task> & { id: string }): Task {
  return {
    title: `Задача ${overrides.id}`,
    kind: 'one_off',
    dueDate: null,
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

describe('selectAllTasksView', () => {
  const TODAY = '2026-12-30';

  it('распределяет задачи по 5 секциям и исключает архивные one_off и активные задачи на сегодня/в прошлом', () => {
    const tasks: Task[] = [
      makeTask({ id: 'no-date-active', dueDate: null }),
      makeTask({ id: 'no-date-archived', dueDate: null, isArchived: true }),
      makeTask({
        id: 'no-date-done',
        dueDate: null,
        isCompleted: true,
        completedAt: '2026-12-30T09:00:00.000Z',
      }),
      makeTask({ id: 'overdue-active', dueDate: '2026-12-28' }),
      makeTask({
        id: 'overdue-done',
        dueDate: '2026-12-28',
        isCompleted: true,
        completedAt: '2026-12-29T10:00:00.000Z',
      }),
      makeTask({ id: 'today-active', dueDate: TODAY }),
      makeTask({
        id: 'today-done',
        dueDate: TODAY,
        isCompleted: true,
        completedAt: '2026-12-30T11:00:00.000Z',
      }),
      makeTask({ id: 'future-active', dueDate: '2026-12-31' }),
      makeTask({
        id: 'future-archived',
        dueDate: '2026-12-31',
        isArchived: true,
      }),
      makeTask({
        id: 'future-done',
        dueDate: '2026-12-31',
        isCompleted: true,
        completedAt: '2026-12-30T12:00:00.000Z',
      }),
      makeTask({
        id: 'done-archived',
        dueDate: TODAY,
        isCompleted: true,
        completedAt: '2026-12-30T13:00:00.000Z',
        isArchived: true,
      }),
      makeTask({ id: 'daily-active', kind: 'daily', dueDate: null }),
      makeTask({
        id: 'daily-archived',
        kind: 'daily',
        dueDate: null,
        isArchived: true,
      }),
    ];

    const frozen = Object.freeze([...tasks]);
    const view = selectAllTasksView(frozen, TODAY);

    expect(view.withoutDate.map((t) => t.id)).toEqual(['no-date-active']);
    expect(view.upcoming.map((t) => t.id)).toEqual(['future-active']);
    expect(view.completed.map((t) => t.id)).toEqual([
      'future-done',
      'today-done',
      'no-date-done',
      'overdue-done',
    ]);
    expect(view.activeDaily.map((t) => t.id)).toEqual(['daily-active']);
    expect(view.archivedDaily.map((t) => t.id)).toEqual(['daily-archived']);
  });

  it('сортирует withoutDate по startTime (со временем раньше без времени), приоритету, createdAt и id', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'notime-low',
        priority: 'low',
        createdAt: '2026-12-30T05:00:00.000Z',
      }),
      makeTask({
        id: 'notime-high-b',
        priority: 'high',
        createdAt: '2026-12-30T07:00:00.000Z',
      }),
      makeTask({
        id: 'notime-high-a',
        priority: 'high',
        createdAt: '2026-12-30T07:00:00.000Z',
      }),
      makeTask({
        id: 'time-1100-high',
        startTime: '11:00',
        priority: 'high',
      }),
      makeTask({
        id: 'time-0900-low',
        startTime: '09:00',
        priority: 'low',
      }),
      makeTask({
        id: 'time-0900-high',
        startTime: '09:00',
        priority: 'high',
      }),
    ];

    const view = selectAllTasksView(tasks, TODAY);

    expect(view.withoutDate.map((t) => t.id)).toEqual([
      'time-0900-high',
      'time-0900-low',
      'time-1100-high',
      'notime-high-a',
      'notime-high-b',
      'notime-low',
    ]);
  });

  it('сортирует upcoming по dueDate, затем по startTime, приоритету и createdAt', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'jan02-0900',
        dueDate: '2027-01-02',
        startTime: '09:00',
        priority: 'high',
      }),
      makeTask({
        id: 'dec31-notime-medium-late',
        dueDate: '2026-12-31',
        priority: 'medium',
        createdAt: '2026-12-30T10:00:00.000Z',
      }),
      makeTask({
        id: 'dec31-notime-high',
        dueDate: '2026-12-31',
        priority: 'high',
        createdAt: '2026-12-30T11:00:00.000Z',
      }),
      makeTask({
        id: 'dec31-notime-medium-early',
        dueDate: '2026-12-31',
        priority: 'medium',
        createdAt: '2026-12-30T08:00:00.000Z',
      }),
      makeTask({
        id: 'dec31-1000-low',
        dueDate: '2026-12-31',
        startTime: '10:00',
        priority: 'low',
      }),
      makeTask({
        id: 'dec31-0830-medium',
        dueDate: '2026-12-31',
        startTime: '08:30',
        priority: 'medium',
      }),
      makeTask({
        id: 'jan02-notime',
        dueDate: '2027-01-02',
        priority: 'high',
      }),
    ];

    const view = selectAllTasksView(tasks, TODAY);

    expect(view.upcoming.map((t) => t.id)).toEqual([
      'dec31-0830-medium',
      'dec31-1000-low',
      'dec31-notime-high',
      'dec31-notime-medium-early',
      'dec31-notime-medium-late',
      'jan02-0900',
      'jan02-notime',
    ]);
  });

  it('сортирует completed от недавно выполненных к старым по completedAt с fallback на updatedAt', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'oldest-completed-at',
        isCompleted: true,
        completedAt: '2026-12-28T10:00:00.000Z',
        updatedAt: '2026-12-30T15:00:00.000Z',
      }),
      makeTask({
        id: 'fallback-updated-middle',
        isCompleted: true,
        completedAt: null,
        updatedAt: '2026-12-29T18:00:00.000Z',
      }),
      makeTask({
        id: 'newest-completed-at',
        isCompleted: true,
        completedAt: '2026-12-30T14:00:00.000Z',
        updatedAt: '2026-12-30T14:00:00.000Z',
      }),
      makeTask({
        id: 'fallback-updated-newest',
        isCompleted: true,
        completedAt: null,
        updatedAt: '2026-12-30T16:00:00.000Z',
      }),
      makeTask({
        id: 'tie-b',
        isCompleted: true,
        completedAt: '2026-12-29T12:00:00.000Z',
        updatedAt: '2026-12-29T12:00:00.000Z',
        createdAt: '2026-12-29T08:00:00.000Z',
      }),
      makeTask({
        id: 'tie-a',
        isCompleted: true,
        completedAt: '2026-12-29T12:00:00.000Z',
        updatedAt: '2026-12-29T12:00:00.000Z',
        createdAt: '2026-12-29T08:00:00.000Z',
      }),
    ];

    const view = selectAllTasksView(tasks, TODAY);

    expect(view.completed.map((t) => t.id)).toEqual([
      'fallback-updated-newest',
      'newest-completed-at',
      'fallback-updated-middle',
      'tie-a',
      'tie-b',
      'oldest-completed-at',
    ]);
  });

  it('сортирует activeDaily и archivedDaily по startTime, приоритету и createdAt', () => {
    const tasks: Task[] = [
      makeTask({
        id: 'daily-notime-low',
        kind: 'daily',
        priority: 'low',
        createdAt: '2026-12-20T08:00:00.000Z',
      }),
      makeTask({
        id: 'daily-notime-high',
        kind: 'daily',
        priority: 'high',
        createdAt: '2026-12-25T08:00:00.000Z',
      }),
      makeTask({
        id: 'daily-0730-medium',
        kind: 'daily',
        startTime: '07:30',
        priority: 'medium',
        createdAt: '2026-12-22T08:00:00.000Z',
      }),
      makeTask({
        id: 'daily-0730-high',
        kind: 'daily',
        startTime: '07:30',
        priority: 'high',
        createdAt: '2026-12-23T08:00:00.000Z',
      }),
      makeTask({
        id: 'arch-notime',
        kind: 'daily',
        isArchived: true,
        priority: 'high',
      }),
      makeTask({
        id: 'arch-0800',
        kind: 'daily',
        isArchived: true,
        startTime: '08:00',
        priority: 'low',
      }),
    ];

    const view = selectAllTasksView(tasks, TODAY);

    expect(view.activeDaily.map((t) => t.id)).toEqual([
      'daily-0730-high',
      'daily-0730-medium',
      'daily-notime-high',
      'daily-notime-low',
    ]);
    expect(view.archivedDaily.map((t) => t.id)).toEqual([
      'arch-0800',
      'arch-notime',
    ]);
  });
});

describe('groupUpcomingTasksByDate', () => {
  it('группирует предстоящие задачи по dueDate с сохранением порядка дат и задач внутри дня', () => {
    const upcoming: Task[] = [
      makeTask({ id: 'u1', dueDate: '2026-12-31', startTime: '09:00' }),
      makeTask({ id: 'u2', dueDate: '2026-12-31' }),
      makeTask({ id: 'u3', dueDate: '2027-01-03' }),
    ];

    const groups = groupUpcomingTasksByDate(upcoming);

    expect(groups).toEqual([
      { dueDate: '2026-12-31', tasks: [upcoming[0], upcoming[1]] },
      { dueDate: '2027-01-03', tasks: [upcoming[2]] },
    ]);
  });
});
