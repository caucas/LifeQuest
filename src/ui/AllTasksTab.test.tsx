import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Task } from '../domain/task';
import { AllTasksTab, type AllTasksTabProps } from './AllTasksTab';

const TODAY = '2026-12-30';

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

function renderTab(overrides: Partial<AllTasksTabProps> = {}) {
  const onToggleOneOff = vi.fn();
  const onEditTask = vi.fn();
  const onToggleArchiveDaily = vi.fn();

  const utils = render(
    <AllTasksTab
      tasks={[]}
      today={TODAY}
      busyTaskIds={new Set()}
      onToggleOneOff={onToggleOneOff}
      onEditTask={onEditTask}
      onToggleArchiveDaily={onToggleArchiveDaily}
      {...overrides}
    />,
  );

  return {
    ...utils,
    onToggleOneOff,
    onEditTask,
    onToggleArchiveDaily,
  };
}

describe('AllTasksTab', () => {
  it('показывает пустое состояние, когда задач ни в одной секции нет (включая наличие только активных задач на сегодня)', () => {
    const { rerender } = renderTab({ tasks: [] });

    expect(
      screen.getByRole('heading', { name: 'Здесь пока нет задач' }),
    ).toBeInTheDocument();

    rerender(
      <AllTasksTab
        tasks={[
          makeTask({ id: 'today-only', dueDate: TODAY }),
          makeTask({ id: 'overdue-only', dueDate: '2026-12-28' }),
        ]}
        today={TODAY}
        busyTaskIds={new Set()}
        onToggleOneOff={vi.fn()}
        onEditTask={vi.fn()}
        onToggleArchiveDaily={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('heading', { name: 'Здесь пока нет задач' }),
    ).toBeInTheDocument();
  });

  it('отображает секции «Без даты» и «Предстоящие» с группировкой по русским датам и вызывает onToggleOneOff / onEditTask', () => {
    const noDateTask = makeTask({
      id: 'nodate-1',
      title: 'Разобрать книги',
      dueDate: null,
      priority: 'low',
    });
    const upcomingDec31 = makeTask({
      id: 'up-1',
      title: 'Купить мандарины',
      dueDate: '2026-12-31',
      startTime: '11:00',
      endTime: '12:00',
      priority: 'high',
    });
    const upcomingNextYear = makeTask({
      id: 'up-2',
      title: 'План на квартал',
      dueDate: '2027-01-05',
      priority: 'medium',
    });

    const { onToggleOneOff, onEditTask } = renderTab({
      tasks: [upcomingNextYear, noDateTask, upcomingDec31],
    });

    const withoutDateList = screen.getByRole('list', {
      name: 'Задачи без даты',
    });
    expect(
      within(withoutDateList).getByText('Разобрать книги'),
    ).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { name: 'Предстоящие' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '31 декабря' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: '5 января 2027' }),
    ).toBeInTheDocument();

    const dec31List = screen.getByRole('list', {
      name: 'Предстоящие на 31 декабря',
    });
    expect(
      within(dec31List).getByText('Купить мандарины'),
    ).toBeInTheDocument();
    expect(within(dec31List).getByText('11:00–12:00')).toBeInTheDocument();
    expect(within(dec31List).getByText('Высокий')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Разобрать книги» выполненной',
      }),
    );
    expect(onToggleOneOff).toHaveBeenCalledTimes(1);
    expect(onToggleOneOff).toHaveBeenCalledWith('nodate-1');

    fireEvent.click(screen.getByText('Купить мандарины'));
    expect(onEditTask).toHaveBeenCalledTimes(1);
    expect(onEditTask).toHaveBeenCalledWith(upcomingDec31);
  });

  it('держит блок «Выполненные» свёрнутым по умолчанию со счётчиком и раскрывает список по нажатию', () => {
    const doneOlder = makeTask({
      id: 'done-old',
      title: 'Старая выполненная',
      isCompleted: true,
      completedAt: '2026-12-28T09:00:00.000Z',
    });
    const doneNewer = makeTask({
      id: 'done-new',
      title: 'Свежая выполненная',
      isCompleted: true,
      completedAt: '2026-12-30T15:00:00.000Z',
    });

    const { onToggleOneOff } = renderTab({
      tasks: [doneOlder, doneNewer],
    });

    const toggleButton = screen.getByRole('button', {
      name: /выполненные/i,
    });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(toggleButton).toHaveTextContent('2');
    expect(screen.queryByText('Свежая выполненная')).not.toBeInTheDocument();

    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');

    const completedList = screen.getByRole('list', {
      name: 'Выполненные задачи',
    });
    const items = within(completedList).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Свежая выполненная');
    expect(items[1]).toHaveTextContent('Старая выполненная');

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Снять отметку с задачи «Свежая выполненная»',
      }),
    );
    expect(onToggleOneOff).toHaveBeenCalledWith('done-new');

    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Свежая выполненная')).not.toBeInTheDocument();
  });

  it('управляет ежедневными задачами: показывает время и приоритет, редактирует, архивирует и возвращает из сворачиваемого архива', () => {
    const activeHabit = makeTask({
      id: 'daily-1',
      title: 'Утренняя разминка',
      kind: 'daily',
      startTime: '07:30',
      endTime: '08:00',
      priority: 'high',
    });
    const archivedHabit = makeTask({
      id: 'daily-arch-1',
      title: 'Вечерний дневник',
      kind: 'daily',
      startTime: '22:00',
      priority: 'low',
      isArchived: true,
    });

    const { onEditTask, onToggleArchiveDaily } = renderTab({
      tasks: [activeHabit, archivedHabit],
    });

    const activeList = screen.getByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    expect(
      within(activeList).getByText('Утренняя разминка'),
    ).toBeInTheDocument();
    expect(within(activeList).getByText('07:30–08:00')).toBeInTheDocument();
    expect(within(activeList).getByText('Высокий')).toBeInTheDocument();

    fireEvent.click(within(activeList).getByText('Утренняя разминка'));
    expect(onEditTask).toHaveBeenCalledWith(activeHabit);

    fireEvent.click(
      within(activeList).getByRole('button', { name: 'В архив' }),
    );
    expect(onToggleArchiveDaily).toHaveBeenCalledWith('daily-1', true);

    const archiveToggle = screen.getByRole('button', {
      name: /архив ежедневных/i,
    });
    expect(archiveToggle).toHaveAttribute('aria-expanded', 'false');
    expect(archiveToggle).toHaveTextContent('1');
    expect(screen.queryByText('Вечерний дневник')).not.toBeInTheDocument();

    fireEvent.click(archiveToggle);
    expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');

    const archivedList = screen.getByRole('list', {
      name: 'Архив ежедневных задач',
    });
    expect(
      within(archivedList).getByText('Вечерний дневник'),
    ).toBeInTheDocument();
    expect(within(archivedList).getByText('22:00')).toBeInTheDocument();
    expect(within(archivedList).getByText('Низкий')).toBeInTheDocument();

    fireEvent.click(within(archivedList).getByText('Вечерний дневник'));
    expect(onEditTask).toHaveBeenCalledWith(archivedHabit);

    fireEvent.click(
      within(archivedList).getByRole('button', { name: 'Вернуть' }),
    );
    expect(onToggleArchiveDaily).toHaveBeenCalledWith('daily-arch-1', false);
  });

  it('оставляет секцию «Ежедневные» и доступ к «Архиву ежедневных», если активных ежедневных задач не осталось', () => {
    const onlyArchivedHabit = makeTask({
      id: 'daily-arch-only',
      title: 'Чтение перед сном',
      kind: 'daily',
      isArchived: true,
    });

    const { onToggleArchiveDaily } = renderTab({
      tasks: [onlyArchivedHabit],
    });

    expect(
      screen.getByRole('heading', { name: 'Ежедневные' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Активных ежедневных задач нет.'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /архив ежедневных/i }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Вернуть' }));

    expect(onToggleArchiveDaily).toHaveBeenCalledWith('daily-arch-only', false);
  });

  it('блокирует интерактивные действия для задач из busyTaskIds', () => {
    const busyOneOff = makeTask({
      id: 'busy-oneoff',
      title: 'Занятая разовая',
      dueDate: null,
    });
    const busyDaily = makeTask({
      id: 'busy-daily',
      title: 'Занятая ежедневная',
      kind: 'daily',
    });

    renderTab({
      tasks: [busyOneOff, busyDaily],
      busyTaskIds: new Set(['busy-oneoff', 'busy-daily']),
    });

    expect(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Занятая разовая» выполненной',
      }),
    ).toBeDisabled();

    const activeDailyList = screen.getByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    const dailyButtons = within(activeDailyList).getAllByRole('button');
    for (const button of dailyButtons) {
      expect(button).toBeDisabled();
    }
  });
});
