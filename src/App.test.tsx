import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { Task } from './domain/task';
import { TaskValidationError } from './domain/validation';
import { LifeQuestDB } from './storage/db';
import { DexieTaskRepository } from './storage/dexieTaskRepository';
import {
  TaskKindMismatchError,
  TaskNotFoundError,
  type TaskRepository,
} from './storage/taskRepository';
import { TaskFormSheet } from './ui/TaskFormSheet';

const TODAY = '2026-12-30';
const BASE_TIMESTAMP = Date.UTC(2026, 11, 30, 8, 0, 0);

let db: LifeQuestDB;
let repo: DexieTaskRepository;
let currentTime: number;
let idCounter: number;

function nextNow(): Date {
  currentTime += 1000;
  return new Date(currentTime);
}

beforeEach(() => {
  db = new LifeQuestDB('lifequest-app-test', {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  currentTime = BASE_TIMESTAMP;
  idCounter = 0;
  repo = new DexieTaskRepository(db, {
    now: nextNow,
    generateId: () => `task-${++idCounter}`,
  });
});

afterEach(() => {
  db.close();
});

function createStubRepository(
  overrides: Partial<TaskRepository> = {},
): TaskRepository {
  return {
    listTasks: vi.fn(async () => []),
    createTask: vi.fn(async () => {
      throw new Error('createTask not stubbed');
    }),
    updateTask: vi.fn(async () => {
      throw new Error('updateTask not stubbed');
    }),
    deleteTask: vi.fn(async () => undefined),
    toggleOneOffTask: vi.fn(async () => {
      throw new Error('toggleOneOffTask not stubbed');
    }),
    listDailyCompletionsByDate: vi.fn(async () => []),
    toggleDailyCompletion: vi.fn(async () => false),
    ...overrides,
  };
}

describe('App — экран «Сегодня» (Этап 2)', () => {
  it('отображает локальную дату в заголовке и пустое состояние без блока просроченных', async () => {
    render(<App repository={repo} today={TODAY} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Среда, 30 декабря' }),
    ).toBeInTheDocument();

    expect(await screen.findByText('На сегодня задач нет')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Просроченные' }),
    ).not.toBeInTheDocument();
  });

  it('создаёт разовую задачу с интервалом времени и приоритетом через bottom sheet', async () => {
    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));

    const dialog = screen.getByRole('dialog', { name: 'Новая задача' });
    expect(within(dialog).getByLabelText('Дата')).toHaveValue(TODAY);

    fireEvent.change(within(dialog).getByLabelText('Название'), {
      target: { value: '  Утренний созвон  ' },
    });
    fireEvent.change(within(dialog).getByLabelText('Время начала'), {
      target: { value: '09:00' },
    });
    fireEvent.change(within(dialog).getByLabelText('Время окончания'), {
      target: { value: '10:30' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Высокий' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Утренний созвон')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('09:00–10:30')).toBeInTheDocument();
    expect(screen.getByText('Высокий')).toBeInTheDocument();
    expect(
      screen.queryByText('На сегодня задач нет'),
    ).not.toBeInTheDocument();
  });

  it('показывает уведомление при сохранении задачи без даты и на будущую дату, но не для видимых просроченных', async () => {
    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    // 1. Задача без даты
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialog1 = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialog1).getByLabelText('Название'), {
      target: { value: 'Разобрать заметки' },
    });
    fireEvent.click(
      within(dialog1).getByRole('button', { name: 'Очистить дату' }),
    );
    expect(within(dialog1).getByLabelText('Дата')).toHaveValue('');
    fireEvent.click(within(dialog1).getByRole('button', { name: 'Сохранить' }));

    expect(
      await screen.findByText('Задача сохранена без даты'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Разобрать заметки')).not.toBeInTheDocument();

    // 2. Задача на будущую дату
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialog2 = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialog2).getByLabelText('Название'), {
      target: { value: 'Купить подарки' },
    });
    fireEvent.change(within(dialog2).getByLabelText('Дата'), {
      target: { value: '2026-12-31' },
    });
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Сохранить' }));

    expect(
      await screen.findByText('Задача сохранена на 31 декабря'),
    ).toBeInTheDocument();

    // 3. Создание просроченной задачи (видна в блоке «Просроченные» — уведомления нет)
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialog3 = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialog3).getByLabelText('Название'), {
      target: { value: 'Оплатить счёт' },
    });
    fireEvent.change(within(dialog3).getByLabelText('Дата'), {
      target: { value: '2026-12-28' },
    });
    fireEvent.click(within(dialog3).getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Оплатить счёт')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // 4. Переименование просроченной задачи без смены даты — уведомление не появляется
    fireEvent.click(screen.getByText('Оплатить счёт'));
    const editOverdue = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.change(within(editOverdue).getByLabelText('Название'), {
      target: { value: 'Оплатить счёт срочно' },
    });
    fireEvent.click(
      within(editOverdue).getByRole('button', { name: 'Сохранить' }),
    );

    expect(
      await screen.findByText('Оплатить счёт срочно'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // 5. Перенос просроченной задачи на будущую дату — задача уходит с экрана, уведомление появляется
    fireEvent.click(screen.getByText('Оплатить счёт срочно'));
    const moveOverdue = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.change(within(moveOverdue).getByLabelText('Дата'), {
      target: { value: '2027-01-02' },
    });
    fireEvent.click(
      within(moveOverdue).getByRole('button', { name: 'Сохранить' }),
    );

    expect(
      await screen.findByText('Задача сохранена на 2 января 2027'),
    ).toBeInTheDocument();
    expect(await repo.listTasks()).toHaveLength(3);
  });

  it('показывает ошибки TaskValidationError у полей формы, сбрасывает их при правке и позволяет очистить время', async () => {
    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialog = screen.getByRole('dialog', { name: 'Новая задача' });

    // Пустое название + время окончания без времени начала
    fireEvent.change(within(dialog).getByLabelText('Время окончания'), {
      target: { value: '10:00' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

    expect(
      await within(dialog).findByText('Название не может быть пустым.'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Нельзя указать время окончания без времени начала.',
      ),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Название')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(within(dialog).getByLabelText('Время окончания')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    // Правка названия сразу сбрасывает ошибку названия
    fireEvent.change(within(dialog).getByLabelText('Название'), {
      target: { value: 'Проверить почту' },
    });
    expect(
      within(dialog).queryByText('Название не может быть пустым.'),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Название')).toHaveAttribute(
      'aria-invalid',
      'false',
    );

    // Изменение времени начала сразу сбрасывает ошибку времени окончания
    fireEvent.change(within(dialog).getByLabelText('Время начала'), {
      target: { value: '11:00' },
    });
    expect(
      within(dialog).queryByText(
        'Нельзя указать время окончания без времени начала.',
      ),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Время окончания')).toHaveAttribute(
      'aria-invalid',
      'false',
    );

    // Время окончания раньше времени начала
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

    expect(
      await within(dialog).findByText(
        'Время окончания должно быть позже времени начала (в пределах одного дня).',
      ),
    ).toBeInTheDocument();

    // Очищаем время окончания и сохраняем задачу только со временем начала
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Очистить время окончания' }),
    );
    expect(within(dialog).getByLabelText('Время окончания')).toHaveValue('');
    expect(
      within(dialog).queryByText(
        'Время окончания должно быть позже времени начала (в пределах одного дня).',
      ),
    ).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Проверить почту')).toBeInTheDocument();
    expect(screen.getByText('11:00')).toBeInTheDocument();
  });

  it('переключает выполнение задачи и переносит её в блок выполненных внизу', async () => {
    await repo.createTask({
      title: 'Сделать зарядку',
      kind: 'one_off',
      dueDate: TODAY,
      startTime: '08:00',
      priority: 'medium',
    });
    await repo.createTask({
      title: 'Прочитать главу',
      kind: 'one_off',
      dueDate: TODAY,
      priority: 'low',
    });

    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('Сделать зарядку');

    const checkbox = screen.getByRole('checkbox', {
      name: 'Отметить задачу «Сделать зарядку» выполненной',
    });
    fireEvent.click(checkbox);

    const completedList = await screen.findByRole('list', {
      name: 'Выполненные задачи на сегодня',
    });
    expect(within(completedList).getByText('Сделать зарядку')).toBeInTheDocument();
    expect(screen.getByText('Выполнено 1 из 2')).toBeInTheDocument();

    // Снимаем отметку обратно
    const uncheck = screen.getByRole('checkbox', {
      name: 'Снять отметку с задачи «Сделать зарядку»',
    });
    fireEvent.click(uncheck);

    const activeList = screen.getByRole('list', {
      name: 'Активные задачи на сегодня',
    });
    expect(
      await within(activeList).findByText('Сделать зарядку'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('list', { name: 'Выполненные задачи на сегодня' }),
    ).not.toBeInTheDocument();
  });

  it('редактирует задачу и удаляет её только после подтверждения', async () => {
    await repo.createTask({
      title: 'Старое название',
      kind: 'one_off',
      dueDate: TODAY,
      startTime: '12:00',
      endTime: '13:00',
      priority: 'low',
    });

    render(<App repository={repo} today={TODAY} />);
    fireEvent.click(await screen.findByText('Старое название'));

    const editDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.change(within(editDialog).getByLabelText('Название'), {
      target: { value: 'Обновлённое название' },
    });
    fireEvent.click(
      within(editDialog).getByRole('button', { name: 'Очистить время начала' }),
    );
    fireEvent.click(
      within(editDialog).getByRole('button', {
        name: 'Очистить время окончания',
      }),
    );
    fireEvent.click(
      within(editDialog).getByRole('button', { name: 'Высокий' }),
    );
    fireEvent.click(
      within(editDialog).getByRole('button', { name: 'Сохранить' }),
    );

    expect(await screen.findByText('Обновлённое название')).toBeInTheDocument();
    expect(screen.queryByText('12:00–13:00')).not.toBeInTheDocument();
    expect(screen.getByText('Высокий')).toBeInTheDocument();

    // Открываем снова и проверяем отмену + подтверждение удаления
    fireEvent.click(screen.getByText('Обновлённое название'));
    const deleteDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Удалить' }),
    );
    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Отмена' }),
    );
    expect(
      within(deleteDialog).getByRole('button', { name: 'Удалить' }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Удалить' }),
    );
    fireEvent.click(
      within(deleteDialog).getByRole('button', { name: 'Подтвердить удаление' }),
    );

    expect(await screen.findByText('На сегодня задач нет')).toBeInTheDocument();
    expect(await repo.listTasks()).toHaveLength(0);
  });

  it('показывает просроченные с датой, ежедневные в отдельном блоке сверху и детерминированно сортирует списки', async () => {
    await repo.createTask({
      title: 'Ежедневная привычка',
      kind: 'daily',
      priority: 'high',
    });
    const archivedDaily = await repo.createTask({
      title: 'Архивная привычка',
      kind: 'daily',
      priority: 'medium',
    });
    await repo.updateTask(archivedDaily.id, { isArchived: true });
    await repo.createTask({
      title: 'Просрочена вчера без времени',
      kind: 'one_off',
      dueDate: '2026-12-29',
      priority: 'high',
    });
    await repo.createTask({
      title: 'Просрочена позавчера со временем',
      kind: 'one_off',
      dueDate: '2026-12-28',
      startTime: '14:00',
      priority: 'low',
    });
    await repo.createTask({
      title: 'Сегодня без времени низкий',
      kind: 'one_off',
      dueDate: TODAY,
      priority: 'low',
    });
    await repo.createTask({
      title: 'Сегодня без времени высокий',
      kind: 'one_off',
      dueDate: TODAY,
      priority: 'high',
    });
    await repo.createTask({
      title: 'Сегодня в 15:00',
      kind: 'one_off',
      dueDate: TODAY,
      startTime: '15:00',
      endTime: '16:00',
      priority: 'medium',
    });
    await repo.createTask({
      title: 'Сегодня в 09:00',
      kind: 'one_off',
      dueDate: TODAY,
      startTime: '09:00',
      priority: 'low',
    });

    render(<App repository={repo} today={TODAY} />);

    const dailySection = (
      await screen.findByRole('heading', { name: 'Ежедневные' })
    ).closest('section');
    const overdueSection = screen
      .getByRole('heading', { name: 'Просроченные' })
      .closest('section');
    const tasksSection = screen
      .getByRole('heading', { name: 'Задачи на сегодня' })
      .closest('section');
    expect(dailySection).not.toBeNull();
    expect(overdueSection).not.toBeNull();
    expect(tasksSection).not.toBeNull();

    // Раздел «Ежедневные» расположен выше раздела «Задачи».
    expect(
      (dailySection as HTMLElement).compareDocumentPosition(
        tasksSection as HTMLElement,
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(
      within(dailySection as HTMLElement).getByText('Ежедневная привычка'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Архивная привычка')).not.toBeInTheDocument();

    const overdueItems = within(overdueSection as HTMLElement)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(overdueItems[0]).toContain('Просрочена позавчера со временем');
    expect(overdueItems[0]).toContain('28 декабря');
    expect(overdueItems[1]).toContain('Просрочена вчера без времени');
    expect(overdueItems[1]).toContain('29 декабря');

    const todayActiveList = screen.getByRole('list', {
      name: 'Активные задачи на сегодня',
    });
    const todayItems = within(todayActiveList)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(todayItems[0]).toContain('Сегодня в 09:00');
    expect(todayItems[1]).toContain('Сегодня в 15:00');
    expect(todayItems[2]).toContain('Сегодня без времени высокий');
    expect(todayItems[3]).toContain('Сегодня без времени низкий');
    expect(
      within(tasksSection as HTMLElement).queryByText('Ежедневная привычка'),
    ).not.toBeInTheDocument();

    // Выполнение последней просроченной задачи скрывает блок «Просроченные»
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Просрочена позавчера со временем» выполненной',
      }),
    );
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Просрочена вчера без времени» выполненной',
      }),
    );
    expect(
      await screen.findByText('Сегодня в 09:00'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Просроченные' }),
      ).not.toBeInTheDocument();
    });
  });

  it('блокирует кнопки сохранения и удаления во время асинхронной операции и предотвращает дубли', async () => {
    let resolveCreate: ((task: Task) => void) | undefined;
    const createTask = vi.fn(
      () =>
        new Promise<Task>((resolve) => {
          resolveCreate = resolve;
        }),
    );
    let resolveDelete: (() => void) | undefined;
    const deleteTask = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );

    const stubRepo = createStubRepository({ createTask, deleteTask });
    render(<App repository={stubRepo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialog = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialog).getByLabelText('Название'), {
      target: { value: 'Не дублировать' },
    });

    const saveButton = within(dialog).getByRole('button', {
      name: 'Сохранить',
    });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);

    expect(createTask).toHaveBeenCalledTimes(1);
    expect(
      within(dialog).getByRole('button', { name: 'Сохранение…' }),
    ).toBeDisabled();

    // Во время сохранения панель нельзя закрыть ни по Escape, ни кликом по фону
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(dialog.parentElement).not.toBeNull();
    fireEvent.mouseDown(dialog.parentElement as HTMLElement);
    expect(
      screen.getByRole('dialog', { name: 'Новая задача' }),
    ).toBeInTheDocument();

    resolveCreate?.({
      id: 'created-1',
      title: 'Не дублировать',
      kind: 'one_off',
      dueDate: TODAY,
      startTime: null,
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    });

    fireEvent.click(await screen.findByText('Не дублировать'));
    const editDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(
      within(editDialog).getByRole('button', { name: 'Удалить' }),
    );
    const confirmDelete = within(editDialog).getByRole('button', {
      name: 'Подтвердить удаление',
    });
    fireEvent.click(confirmDelete);
    fireEvent.click(confirmDelete);

    expect(deleteTask).toHaveBeenCalledTimes(1);
    expect(
      within(editDialog).getByRole('button', { name: 'Удаление…' }),
    ).toBeDisabled();
    expect(
      within(editDialog).getByRole('button', { name: 'Сохранить' }),
    ).toBeDisabled();

    resolveDelete?.();

    expect(await screen.findByText('На сегодня задач нет')).toBeInTheDocument();
  });

  it('закрывает форму, обновляет список и показывает сообщение на главном экране при TaskNotFoundError на сохранении', async () => {
    const rawSecretId = '550e8400-e29b-41d4-a716-446655440001';
    const existingTask: Task = {
      id: rawSecretId,
      title: 'Уже удалённая задача',
      kind: 'one_off',
      dueDate: TODAY,
      startTime: null,
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    };

    const listTasks = vi
      .fn<TaskRepository['listTasks']>()
      .mockResolvedValueOnce([existingTask])
      .mockResolvedValueOnce([]);
    const updateTask = vi
      .fn<TaskRepository['updateTask']>()
      .mockRejectedValueOnce(new TaskNotFoundError(rawSecretId));

    const stubRepo = createStubRepository({ listTasks, updateTask });
    render(<App repository={stubRepo} today={TODAY} />);

    fireEvent.click(await screen.findByText('Уже удалённая задача'));
    const editDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.change(within(editDialog).getByLabelText('Название'), {
      target: { value: 'Новое название' },
    });
    fireEvent.click(
      within(editDialog).getByRole('button', { name: 'Сохранить' }),
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Задача больше не существует. Список обновлён.',
    );
    expect(alert.textContent).not.toContain(rawSecretId);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('На сегодня задач нет')).toBeInTheDocument();
    expect(listTasks).toHaveBeenCalledTimes(2);
  });

  it('выводит ошибку TaskValidationError для поля без отдельного слота в общий блок ошибок формы', async () => {
    const createTask = vi
      .fn<TaskRepository['createTask']>()
      .mockRejectedValueOnce(
        new TaskValidationError([
          {
            field: 'date',
            code: 'INVALID_DATE',
            message: 'Укажите корректную дату.',
          },
        ]),
      );

    const stubRepo = createStubRepository({ createTask });
    render(<App repository={stubRepo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialog = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialog).getByLabelText('Название'), {
      target: { value: 'Задача' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

    const formAlert = await within(dialog).findByRole('alert');
    expect(formAlert).toHaveTextContent('Укажите корректную дату.');
  });

  it('отображает понятные русские сообщения при системных ошибках без сырого error.message и UUID', async () => {
    const rawSecretId = '550e8400-e29b-41d4-a716-446655440000';
    const existingTask: Task = {
      id: rawSecretId,
      title: 'Проблемная задача',
      kind: 'one_off',
      dueDate: TODAY,
      startTime: null,
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    };

    const listTasks = vi
      .fn<TaskRepository['listTasks']>()
      .mockRejectedValueOnce(new Error('Dexie OpenFailedError raw'))
      .mockResolvedValue([existingTask]);

    const stubRepo = createStubRepository({
      listTasks,
      toggleOneOffTask: vi
        .fn()
        .mockRejectedValueOnce(new TaskNotFoundError(rawSecretId))
        .mockRejectedValueOnce(
          new TaskKindMismatchError(rawSecretId, 'one_off', 'daily'),
        )
        .mockRejectedValueOnce(new Error('IndexedDB QuotaExceededError raw')),
    });

    render(<App repository={stubRepo} today={TODAY} />);
    const loadAlert = await screen.findByRole('alert');
    expect(loadAlert).toHaveTextContent(
      'Не удалось загрузить задачи. Попробуйте обновить экран.',
    );
    expect(loadAlert.textContent).not.toContain('OpenFailedError');

    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    await screen.findByText('Проблемная задача');

    const checkbox = screen.getByRole('checkbox', {
      name: 'Отметить задачу «Проблемная задача» выполненной',
    });

    fireEvent.click(checkbox);
    const alert1 = await screen.findByRole('alert');
    expect(alert1).toHaveTextContent(
      'Задача больше не существует. Список обновлён.',
    );
    expect(alert1.textContent).not.toContain(rawSecretId);

    fireEvent.click(checkbox);
    const alert2 = await screen.findByRole('alert');
    expect(alert2).toHaveTextContent(
      'Это действие недоступно для выбранного типа задачи.',
    );
    expect(alert2.textContent).not.toContain('one_off');

    fireEvent.click(checkbox);
    const alert3 = await screen.findByRole('alert');
    expect(alert3).toHaveTextContent(
      'Не удалось обновить статус задачи. Попробуйте ещё раз.',
    );
    expect(alert3.textContent).not.toContain('QuotaExceededError');
  });
});

describe('App — ежедневные задачи и переключение дней (Этап 3B)', () => {
  it('создаёт ежедневную задачу, отмечает её на «Сегодня», оставляет чистой на «Завтра» и сохраняет при возврате', async () => {
    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    // Создаём daily-задачу через форму: поле даты скрывается
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialog = screen.getByRole('dialog', { name: 'Новая задача' });
    expect(within(dialog).getByLabelText('Дата')).toHaveValue(TODAY);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Ежедневная' }));
    expect(within(dialog).queryByLabelText('Дата')).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Название'), {
      target: { value: 'Утренняя зарядка' },
    });
    fireEvent.change(within(dialog).getByLabelText('Время начала'), {
      target: { value: '07:30' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Высокий' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Утренняя зарядка')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Ежедневные' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const storedTasks = await repo.listTasks();
    expect(storedTasks).toHaveLength(1);
    expect(storedTasks[0]?.kind).toBe('daily');
    expect(storedTasks[0]?.dueDate).toBeNull();

    // Отмечаем на «Сегодня» — задача переносится в блок выполненных ежедневных
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Утренняя зарядка» выполненной',
      }),
    );

    const completedDailyList = await screen.findByRole('list', {
      name: 'Выполненные ежедневные задачи',
    });
    expect(
      within(completedDailyList).getByText('Утренняя зарядка'),
    ).toBeInTheDocument();
    expect(screen.getByText('Выполнено 1 из 1')).toBeInTheDocument();

    // Переходим на «Завтра» — чекбокс чистый
    fireEvent.click(screen.getByRole('button', { name: 'Завтра' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Четверг, 31 декабря' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Задачи на 31 декабря' }),
    ).toBeInTheDocument();

    const activeTomorrowDaily = await screen.findByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    expect(
      within(activeTomorrowDaily).getByRole('checkbox', {
        name: 'Отметить задачу «Утренняя зарядка» выполненной',
      }),
    ).toHaveAttribute('aria-checked', 'false');
    expect(await screen.findByText('Выполнено 0 из 1')).toBeInTheDocument();

    // Возвращаемся на «Сегодня» — отметка сохранилась
    fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }));
    const restoredCompleted = await screen.findByRole('list', {
      name: 'Выполненные ежедневные задачи',
    });
    expect(
      within(restoredCompleted).getByRole('checkbox', {
        name: 'Снять отметку с задачи «Утренняя зарядка»',
      }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  it('скрывает «Просроченные» вне «Сегодня», переключает дни кнопками/стрелками/date-picker и подставляет selectedDate в форму', async () => {
    await repo.createTask({
      title: 'Старый долг',
      kind: 'one_off',
      dueDate: '2026-12-28',
    });
    await repo.createTask({
      title: 'Задача на вчера',
      kind: 'one_off',
      dueDate: '2026-12-29',
    });
    await repo.createTask({
      title: 'Задача на сегодня',
      kind: 'one_off',
      dueDate: TODAY,
    });
    await repo.createTask({
      title: 'Задача на завтра',
      kind: 'one_off',
      dueDate: '2026-12-31',
    });

    render(<App repository={repo} today={TODAY} />);
    expect(
      await screen.findByRole('heading', { name: 'Просроченные' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Старый долг')).toBeInTheDocument();

    // Вчера — просроченные скрыты, видна только задача за 29 декабря
    fireEvent.click(screen.getByRole('button', { name: 'Вчера' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Вторник, 29 декабря' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Задачи на 29 декабря' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Просроченные' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Задача на вчера')).toBeInTheDocument();
    expect(screen.queryByText('Старый долг')).not.toBeInTheDocument();

    // Стрелка «Следующий день» возвращает на «Сегодня» — просроченные снова видны
    fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Среда, 30 декабря' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Просроченные' }),
    ).toBeInTheDocument();

    // Стрелка «Следующий день» -> Завтра, создаём разовую задачу: дата по умолчанию = 2026-12-31
    fireEvent.click(screen.getByRole('button', { name: 'Следующий день' }));
    expect(screen.getByText('Задача на завтра')).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Просроченные' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const createTomorrowDialog = screen.getByRole('dialog', {
      name: 'Новая задача',
    });
    expect(within(createTomorrowDialog).getByLabelText('Дата')).toHaveValue(
      '2026-12-31',
    );
    fireEvent.change(within(createTomorrowDialog).getByLabelText('Название'), {
      target: { value: 'Подготовить салат' },
    });
    fireEvent.click(
      within(createTomorrowDialog).getByRole('button', { name: 'Сохранить' }),
    );

    expect(await screen.findByText('Подготовить салат')).toBeInTheDocument();
    // Задача попала на выбранный день — уведомления об уходе с экрана нет
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // Создаём на «Сегодня», пока смотрим «Завтра» -> уведомление об уходе с выбранного дня появляется
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const createForTodayWhileOnTomorrow = screen.getByRole('dialog', {
      name: 'Новая задача',
    });
    fireEvent.change(
      within(createForTodayWhileOnTomorrow).getByLabelText('Название'),
      { target: { value: 'Срочно сегодня' } },
    );
    fireEvent.click(
      within(createForTodayWhileOnTomorrow).getByRole('button', {
        name: 'Сегодня',
      }),
    );
    fireEvent.click(
      within(createForTodayWhileOnTomorrow).getByRole('button', {
        name: 'Сохранить',
      }),
    );
    expect(
      await screen.findByText('Задача сохранена на 30 декабря'),
    ).toBeInTheDocument();

    // Выбор произвольной даты через <input type="date"> и игнорирование очистки на пустую строку
    const dateInput = screen.getByLabelText('Выбрать дату');
    fireEvent.change(dateInput, { target: { value: '2027-01-05' } });
    expect(
      screen.getByRole('heading', { level: 1, name: 'Вторник, 5 января' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('На 5 января 2027 задач нет'),
    ).toBeInTheDocument();

    fireEvent.change(dateInput, { target: { value: '' } });
    expect(dateInput).toHaveValue('2027-01-05');
  });

  it('архивирует daily-задачу, предупреждает при переводе daily → one_off и очищает историю отметок', async () => {
    const habit1 = await repo.createTask({
      title: 'Читать 20 минут',
      kind: 'daily',
      priority: 'medium',
    });
    const habit2 = await repo.createTask({
      title: 'Медитация',
      kind: 'daily',
      priority: 'low',
    });
    await repo.toggleDailyCompletion(habit1.id, TODAY);
    await repo.toggleDailyCompletion(habit1.id, '2026-12-29');

    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('Читать 20 минут');

    // 1. Архивируем «Медитация» через кнопку «В архив»
    fireEvent.click(screen.getByText('Медитация'));
    const archiveDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(
      within(archiveDialog).getByRole('button', { name: 'В архив' }),
    );

    expect(
      await screen.findByText('Ежедневная задача перенесена в архив'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Медитация')).not.toBeInTheDocument();
    const afterArchive = (await repo.listTasks()).find((t) => t.id === habit2.id);
    expect(afterArchive?.isArchived).toBe(true);

    // 2. Редактируем «Читать 20 минут» и переводим daily -> one_off
    fireEvent.click(screen.getByText('Читать 20 минут'));
    const convertDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    expect(
      within(convertDialog).getByRole('button', { name: 'В архив' }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(convertDialog).getByRole('button', { name: 'Разовая' }),
    );

    // Кнопка «В архив» скрывается при выборе «Разовая», дата подставляется = selectedDate, показывается подсказка
    expect(
      within(convertDialog).queryByRole('button', { name: 'В архив' }),
    ).not.toBeInTheDocument();
    expect(within(convertDialog).getByLabelText('Дата')).toHaveValue(TODAY);
    expect(
      within(convertDialog).getByText(
        'При переводе в разовую история ежедневных отметок будет очищена.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      within(convertDialog).getByRole('button', { name: 'Сохранить' }),
    );

    // Задача перешла в «Задачи на сегодня», а история DailyCompletion очищена
    const todayTasksList = await screen.findByRole('list', {
      name: 'Активные задачи на сегодня',
    });
    expect(
      within(todayTasksList).getByText('Читать 20 минут'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Ежедневные' }),
    ).not.toBeInTheDocument();
    expect(await repo.listDailyCompletionsByDate(TODAY)).toHaveLength(0);
    expect(await repo.listDailyCompletionsByDate('2026-12-29')).toHaveLength(0);
  });

  it('автоматически переходит на новый today после полуночи только если пользователь был на прежнем today', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 30, 23, 59, 50, 0));

      const stubRepo = createStubRepository();
      const { unmount } = render(<App repository={stubRepo} />);

      expect(
        screen.getByRole('heading', { level: 1, name: 'Среда, 30 декабря' }),
      ).toBeInTheDocument();

      // Уходим на «Завтра», затем возвращаемся стрелкой «Предыдущий день» на «Сегодня» — customSelectedDate сбрасывается в null
      fireEvent.click(screen.getByRole('button', { name: 'Завтра' }));
      expect(
        screen.getByRole('heading', { level: 1, name: 'Четверг, 31 декабря' }),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Предыдущий день' }));
      expect(
        screen.getByRole('heading', { level: 1, name: 'Среда, 30 декабря' }),
      ).toBeInTheDocument();

      // Проходим через полночь -> автоматически переходит на 31 декабря
      await act(async () => {
        await vi.advanceTimersByTimeAsync(11_000);
      });
      expect(
        screen.getByRole('heading', { level: 1, name: 'Четверг, 31 декабря' }),
      ).toBeInTheDocument();
      unmount();

      // Второй сценарий: пользователь явно выбрал «Вчера» (29 декабря) — после полуночи остаётся на 29 декабря
      vi.setSystemTime(new Date(2026, 11, 30, 23, 59, 50, 0));
      render(<App repository={stubRepo} />);
      fireEvent.click(screen.getByRole('button', { name: 'Вчера' }));
      expect(
        screen.getByRole('heading', { level: 1, name: 'Вторник, 29 декабря' }),
      ).toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(11_000);
      });
      expect(
        screen.getByRole('heading', { level: 1, name: 'Вторник, 29 декабря' }),
      ).toBeInTheDocument();
      expect(screen.getByText('29 декабря')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('защищён от гонки устаревших ответов listDailyCompletionsByDate и toggleDailyCompletion при переключении дат', async () => {
    const dailyTask: Task = {
      id: 'daily-race',
      title: 'Выпить воду',
      kind: 'daily',
      dueDate: null,
      startTime: '08:00',
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    };

    const pendingByDate = new Map<
      string,
      Array<
        (
          value: Array<{
            id: string;
            taskId: string;
            date: string;
            completedAt: string;
          }>,
        ) => void
      >
    >();

    const listDailyCompletionsByDate = vi.fn(
      (date: string) =>
        new Promise<
          Array<{
            id: string;
            taskId: string;
            date: string;
            completedAt: string;
          }>
        >((resolve) => {
          const queue = pendingByDate.get(date) ?? [];
          queue.push(resolve);
          pendingByDate.set(date, queue);
        }),
    );

    let resolveToggle: ((completed: boolean) => void) | undefined;
    const toggleDailyCompletion = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveToggle = resolve;
        }),
    );

    const stubRepo = createStubRepository({
      listTasks: vi.fn(async () => [dailyTask]),
      listDailyCompletionsByDate,
      toggleDailyCompletion,
    });

    render(<App repository={stubRepo} today={TODAY} />);
    await screen.findByText('Выпить воду');

    // Быстро переключаемся на «Завтра», пока ответ для «Сегодня» ещё не пришёл
    fireEvent.click(screen.getByRole('button', { name: 'Завтра' }));

    // Сначала завершается свежий запрос за 2026-12-31 (пусто)
    pendingByDate.get('2026-12-31')?.shift()?.([]);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: 'Отметить задачу «Выпить воду» выполненной',
        }),
      ).not.toBeDisabled();
    });

    // Затем с опозданием приходит устаревший ответ за 2026-12-30 (выполнено) — не должен перезаписать «Завтра»
    pendingByDate.get(TODAY)?.shift()?.([
      {
        id: `${dailyTask.id}_${TODAY}`,
        taskId: dailyTask.id,
        date: TODAY,
        completedAt: '2026-12-30T08:05:00.000Z',
      },
    ]);

    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: 'Отметить задачу «Выпить воду» выполненной',
        }),
      ).toHaveAttribute('aria-checked', 'false');
    });

    // Защита от двойного клика + переключение даты во время in-flight toggleDailyCompletion
    const checkbox = screen.getByRole('checkbox', {
      name: 'Отметить задачу «Выпить воду» выполненной',
    });
    fireEvent.click(checkbox);
    fireEvent.click(checkbox);
    expect(toggleDailyCompletion).toHaveBeenCalledTimes(1);
    expect(toggleDailyCompletion).toHaveBeenCalledWith(
      dailyTask.id,
      '2026-12-31',
    );

    // Пока toggle за 2026-12-31 в полёте, уходим на «Вчера»
    fireEvent.click(screen.getByRole('button', { name: 'Вчера' }));
    pendingByDate.get('2026-12-29')?.shift()?.([]);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: 'Отметить задачу «Выпить воду» выполненной',
        }),
      ).not.toBeDisabled();
    });

    // Завершается toggle за 2026-12-31 — не должен отметить задачу на 2026-12-29
    resolveToggle?.(true);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: 'Отметить задачу «Выпить воду» выполненной',
        }),
      ).toHaveAttribute('aria-checked', 'false');
    });
  });

  it('показывает понятные русские сообщения при ошибках загрузки и переключения daily-отметок', async () => {
    const rawSecretId = '550e8400-e29b-41d4-a716-446655440099';
    const dailyTask: Task = {
      id: rawSecretId,
      title: 'Английский',
      kind: 'daily',
      dueDate: null,
      startTime: null,
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    };

    const listDailyCompletionsByDate = vi
      .fn<TaskRepository['listDailyCompletionsByDate']>()
      .mockRejectedValueOnce(new Error('IndexedDB raw error'))
      .mockResolvedValue([]);

    const toggleDailyCompletion = vi
      .fn<TaskRepository['toggleDailyCompletion']>()
      .mockRejectedValueOnce(new Error('Transaction aborted raw'));

    const stubRepo = createStubRepository({
      listTasks: vi.fn(async () => [dailyTask]),
      listDailyCompletionsByDate,
      toggleDailyCompletion,
    });

    render(<App repository={stubRepo} today={TODAY} />);
    const completionsAlert = await screen.findByRole('alert');
    expect(completionsAlert).toHaveTextContent(
      'Не удалось загрузить отметки ежедневных задач. Попробуйте повторить.',
    );
    expect(completionsAlert.textContent).not.toContain('IndexedDB raw error');

    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    const checkbox = await screen.findByRole('checkbox', {
      name: 'Отметить задачу «Английский» выполненной',
    });

    fireEvent.click(checkbox);
    const toggleAlert = await screen.findByRole('alert');
    expect(toggleAlert).toHaveTextContent(
      'Не удалось обновить статус ежедневной задачи. Попробуйте ещё раз.',
    );
    expect(toggleAlert.textContent).not.toContain('Transaction aborted');
    expect(toggleAlert.textContent).not.toContain(rawSecretId);
  });

  it('показывает «Вернуть из архива» для архивной daily-задачи в TaskFormSheet и блокирует повторный клик', async () => {
    const archivedDaily: Task = {
      id: 'daily-archived-1',
      title: 'Прогулка',
      kind: 'daily',
      dueDate: null,
      startTime: null,
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: true,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    };

    let resolveRestore: (() => void) | undefined;
    const onToggleArchive = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRestore = resolve;
        }),
    );

    render(
      <TaskFormSheet
        mode="edit"
        today={TODAY}
        defaultDate={TODAY}
        initialTask={archivedDaily}
        onClose={vi.fn()}
        onSubmit={vi.fn(async () => undefined)}
        onDelete={vi.fn(async () => undefined)}
        onToggleArchive={onToggleArchive}
      />,
    );

    const restoreButton = screen.getByRole('button', {
      name: 'Вернуть из архива',
    });
    fireEvent.click(restoreButton);
    fireEvent.click(restoreButton);

    expect(onToggleArchive).toHaveBeenCalledTimes(1);
    expect(onToggleArchive).toHaveBeenCalledWith('daily-archived-1', false);
    expect(
      screen.getByRole('button', { name: 'Восстановление…' }),
    ).toBeDisabled();

    resolveRestore?.();
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Вернуть из архива' }),
      ).not.toBeDisabled();
    });
  });

  it('переводит выполненную one_off в daily и сохраняет чистый чекбокс после цикла daily → one_off → daily в тот же день', async () => {
    const oneOff = await repo.createTask({
      title: 'Вести дневник',
      kind: 'one_off',
      dueDate: TODAY,
      priority: 'medium',
    });
    await repo.toggleOneOffTask(oneOff.id);

    render(<App repository={repo} today={TODAY} />);
    const completedTodayList = await screen.findByRole('list', {
      name: 'Выполненные задачи на сегодня',
    });
    expect(
      within(completedTodayList).getByText('Вести дневник'),
    ).toBeInTheDocument();

    // 1. Переводим выполненную разовую в ежедневную
    fireEvent.click(screen.getByText('Вести дневник'));
    const toDailyDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(
      within(toDailyDialog).getByRole('button', { name: 'Ежедневная' }),
    );
    expect(
      within(toDailyDialog).queryByLabelText('Дата'),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(toDailyDialog).getByRole('button', { name: 'Сохранить' }),
    );

    const activeDailyList = await screen.findByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    expect(
      within(activeDailyList).getByRole('checkbox', {
        name: 'Отметить задачу «Вести дневник» выполненной',
      }),
    ).toHaveAttribute('aria-checked', 'false');

    const storedAfterToDaily = (await repo.listTasks()).find(
      (t) => t.id === oneOff.id,
    );
    expect(storedAfterToDaily?.kind).toBe('daily');
    expect(storedAfterToDaily?.dueDate).toBeNull();
    expect(storedAfterToDaily?.isCompleted).toBe(false);
    expect(storedAfterToDaily?.completedAt).toBeNull();

    // 2. Отмечаем daily выполненной на сегодня
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Вести дневник» выполненной',
      }),
    );
    const completedDailyList = await screen.findByRole('list', {
      name: 'Выполненные ежедневные задачи',
    });
    expect(
      within(completedDailyList).getByRole('checkbox', {
        name: 'Снять отметку с задачи «Вести дневник»',
      }),
    ).toHaveAttribute('aria-checked', 'true');

    // 3. Переводим daily → one_off
    fireEvent.click(screen.getByText('Вести дневник'));
    const toOneOffDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(
      within(toOneOffDialog).getByRole('button', { name: 'Разовая' }),
    );
    fireEvent.click(
      within(toOneOffDialog).getByRole('button', { name: 'Сохранить' }),
    );

    const activeTodayList = await screen.findByRole('list', {
      name: 'Активные задачи на сегодня',
    });
    expect(within(activeTodayList).getByText('Вести дневник')).toBeInTheDocument();
    expect(await repo.listDailyCompletionsByDate(TODAY)).toHaveLength(0);

    // 4. Снова переводим one_off → daily в тот же день — чекбокс остаётся чистым
    fireEvent.click(screen.getByText('Вести дневник'));
    const backToDailyDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(
      within(backToDailyDialog).getByRole('button', { name: 'Ежедневная' }),
    );
    fireEvent.click(
      within(backToDailyDialog).getByRole('button', { name: 'Сохранить' }),
    );

    const cleanDailyList = await screen.findByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    expect(
      within(cleanDailyList).getByRole('checkbox', {
        name: 'Отметить задачу «Вести дневник» выполненной',
      }),
    ).toHaveAttribute('aria-checked', 'false');
    expect(
      screen.queryByRole('list', { name: 'Выполненные ежедневные задачи' }),
    ).not.toBeInTheDocument();
  });

  it('при быстром возврате Сегодня → Завтра → Сегодня до ответа Завтра не использует устаревшее состояние Сегодня и отбрасывает устаревший toggle', async () => {
    const dailyTask: Task = {
      id: 'daily-roundtrip',
      title: 'Растяжка',
      kind: 'daily',
      dueDate: null,
      startTime: '08:00',
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    };

    const pendingByDate = new Map<
      string,
      Array<
        (
          value: Array<{
            id: string;
            taskId: string;
            date: string;
            completedAt: string;
          }>,
        ) => void
      >
    >();

    const listDailyCompletionsByDate = vi.fn(
      (date: string) =>
        new Promise<
          Array<{
            id: string;
            taskId: string;
            date: string;
            completedAt: string;
          }>
        >((resolve) => {
          const queue = pendingByDate.get(date) ?? [];
          queue.push(resolve);
          pendingByDate.set(date, queue);
        }),
    );

    let resolveStaleToggle: ((completed: boolean) => void) | undefined;
    const toggleDailyCompletion = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveStaleToggle = resolve;
        }),
    );

    const stubRepo = createStubRepository({
      listTasks: vi.fn(async () => [dailyTask]),
      listDailyCompletionsByDate,
      toggleDailyCompletion,
    });

    render(<App repository={stubRepo} today={TODAY} />);
    await screen.findByText('Растяжка');

    // Исходная загрузка «Сегодня» (v0) — задача отмечена выполненной
    pendingByDate.get(TODAY)?.shift()?.([
      {
        id: `${dailyTask.id}_${TODAY}`,
        taskId: dailyTask.id,
        date: TODAY,
        completedAt: '2026-12-30T08:05:00.000Z',
      },
    ]);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: 'Снять отметку с задачи «Растяжка»',
        }),
      ).not.toBeDisabled();
    });

    // 1. Быстро переключаемся Сегодня → Завтра → Сегодня до ответа «Завтра» (без летящего toggle)
    fireEvent.click(screen.getByRole('button', { name: 'Завтра' }));
    fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }));

    // Пока новый запрос за «Сегодня» (v2) в полёте, старое состояние «Сегодня» (v0) не считается готовым
    expect(screen.getByText('Обновление отметок…')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Растяжка» выполненной',
      }),
    ).toBeDisabled();

    // Устаревший ответ за «Завтра» (v1) игнорируется
    pendingByDate.get('2026-12-31')?.shift()?.([
      {
        id: `${dailyTask.id}_2026-12-31`,
        taskId: dailyTask.id,
        date: '2026-12-31',
        completedAt: '2026-12-31T08:05:00.000Z',
      },
    ]);
    expect(screen.getByText('Обновление отметок…')).toBeInTheDocument();

    // Свежий ответ за «Сегодня» (v2) возвращает пустой список отметок — чекбокс разблокирован и чист
    pendingByDate.get(TODAY)?.shift()?.([]);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: 'Отметить задачу «Растяжка» выполненной',
        }),
      ).not.toBeDisabled();
    });
    expect(
      screen.queryByText('Обновление отметок…'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Растяжка» выполненной',
      }),
    ).toHaveAttribute('aria-checked', 'false');

    // 2. Запускаем toggle на «Сегодня» (v2), уходим Завтра → Сегодня (v4), и проверяем отбрасывание устаревшего toggle
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Растяжка» выполненной',
      }),
    );
    expect(toggleDailyCompletion).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Завтра' }));
    fireEvent.click(screen.getByRole('button', { name: 'Сегодня' }));
    pendingByDate.get(TODAY)?.shift()?.([]);
    await waitFor(() => {
      expect(
        screen.queryByText('Обновление отметок…'),
      ).not.toBeInTheDocument();
    });

    // Опоздавший результат toggle из v2 (true) отбрасывается из-за несовпадения version
    resolveStaleToggle?.(true);
    await waitFor(() => {
      expect(
        screen.getByRole('checkbox', {
          name: 'Отметить задачу «Растяжка» выполненной',
        }),
      ).not.toBeDisabled();
    });
    expect(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Растяжка» выполненной',
      }),
    ).toHaveAttribute('aria-checked', 'false');
  });

  it('при переводе архивной daily-задачи в one_off снимает isArchived и показывает задачу в списке', async () => {
    const habit = await repo.createTask({
      title: 'Вечерний обзор',
      kind: 'daily',
      priority: 'high',
    });

    render(<App repository={repo} today={TODAY} />);
    fireEvent.click(await screen.findByText('Вечерний обзор'));

    const editDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });

    // Архивируем задачу в хранилище до сохранения конвертации daily → one_off
    await repo.updateTask(habit.id, { isArchived: true });
    expect((await repo.listTasks())[0]?.isArchived).toBe(true);

    fireEvent.click(within(editDialog).getByRole('button', { name: 'Разовая' }));
    fireEvent.click(
      within(editDialog).getByRole('button', { name: 'Сохранить' }),
    );

    const activeTodayList = await screen.findByRole('list', {
      name: 'Активные задачи на сегодня',
    });
    expect(
      within(activeTodayList).getByText('Вечерний обзор'),
    ).toBeInTheDocument();

    const updated = (await repo.listTasks()).find((t) => t.id === habit.id);
    expect(updated?.kind).toBe('one_off');
    expect(updated?.dueDate).toBe(TODAY);
    expect(updated?.isArchived).toBe(false);
  });

  it('сохраняет введённый текст в открытой форме создания при смене суток в полночь', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 30, 23, 59, 50, 0));
      const stubRepo = createStubRepository();
      render(<App repository={stubRepo} />);

      fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
      const dialog = screen.getByRole('dialog', { name: 'Новая задача' });
      const titleInput = within(dialog).getByLabelText('Название');
      fireEvent.change(titleInput, { target: { value: 'Не терять черновик' } });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(11_000);
      });

      expect(
        screen.getByRole('heading', { level: 1, name: 'Четверг, 31 декабря' }),
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Название')).toHaveValue(
        'Не терять черновик',
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('App — нижняя панель вкладок и интеграция «Все задачи» (Этап 3C)', () => {
  it('переключается между вкладками «Сегодня» и «Все задачи», скрывает DaySwitcher и сохраняет выбранный день', async () => {
    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    const tablist = screen.getByRole('tablist', {
      name: 'Разделы приложения',
    });
    const todayTab = within(tablist).getByRole('tab', { name: 'Сегодня' });
    const allTasksTab = within(tablist).getByRole('tab', {
      name: 'Все задачи',
    });

    expect(todayTab).toHaveAttribute('aria-selected', 'true');
    expect(allTasksTab).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByLabelText('Выбрать дату')).toBeInTheDocument();

    // На «Сегодня» переключаемся на «Завтра»
    fireEvent.click(screen.getByRole('button', { name: 'Завтра' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Четверг, 31 декабря' }),
    ).toBeInTheDocument();

    // Переходим на вкладку «Все задачи»
    fireEvent.click(allTasksTab);
    expect(todayTab).toHaveAttribute('aria-selected', 'false');
    expect(allTasksTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Все задачи' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Выбрать дату')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Здесь пока нет задач' }),
    ).toBeInTheDocument();

    // Открытие формы создания на «Все задачи» подставляет activeToday, а не «Завтра»
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const createDialog = screen.getByRole('dialog', { name: 'Новая задача' });
    expect(within(createDialog).getByLabelText('Дата')).toHaveValue(TODAY);
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Закрыть' }));

    // Переключаемся обратно на «Сегодня» с клавиатуры (ArrowLeft) — выбранный день сохранён
    fireEvent.keyDown(tablist, { key: 'ArrowLeft' });
    expect(todayTab).toHaveAttribute('aria-selected', 'true');
    expect(allTasksTab).toHaveAttribute('aria-selected', 'false');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Четверг, 31 декабря' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Выбрать дату')).toHaveValue('2026-12-31');
  });

  it('выполняет полный цикл на «Все задачи»: без даты, предстоящие, отметка, архивация/возврат daily и перевод архивной daily в разовую', async () => {
    await repo.createTask({
      title: 'Разобрать черновики',
      kind: 'one_off',
      dueDate: null,
      priority: 'low',
    });
    await repo.createTask({
      title: 'Собрать чемодан',
      kind: 'one_off',
      dueDate: '2026-12-31',
      startTime: '18:00',
      endTime: '19:00',
      priority: 'high',
    });
    const habit = await repo.createTask({
      title: 'Пить воду',
      kind: 'daily',
      startTime: '08:00',
      priority: 'medium',
    });
    const habitToConvert = await repo.createTask({
      title: 'Старая привычка',
      kind: 'daily',
      priority: 'high',
    });
    await repo.toggleDailyCompletion(habitToConvert.id, TODAY);
    await repo.updateTask(habitToConvert.id, { isArchived: true });

    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('Пить воду');
    expect(screen.queryByText('Старая привычка')).not.toBeInTheDocument();

    // Переходим во «Все задачи»
    fireEvent.click(screen.getByRole('tab', { name: 'Все задачи' }));

    // 1. Видим задачи без даты и предстоящие
    const withoutDateList = screen.getByRole('list', {
      name: 'Задачи без даты',
    });
    expect(
      within(withoutDateList).getByText('Разобрать черновики'),
    ).toBeInTheDocument();

    const upcomingList = screen.getByRole('list', {
      name: 'Предстоящие на 31 декабря',
    });
    expect(
      within(upcomingList).getByText('Собрать чемодан'),
    ).toBeInTheDocument();
    expect(within(upcomingList).getByText('18:00–19:00')).toBeInTheDocument();

    // 2. Отмечаем выполнение задачи без даты — она переходит в свёрнутый блок «Выполненные»
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: 'Отметить задачу «Разобрать черновики» выполненной',
      }),
    );

    const completedToggle = await screen.findByRole('button', {
      name: /выполненные/i,
    });
    expect(completedToggle).toHaveAttribute('aria-expanded', 'false');
    expect(completedToggle).toHaveTextContent('1');
    expect(screen.queryByText('Разобрать черновики')).not.toBeInTheDocument();

    fireEvent.click(completedToggle);
    const completedList = screen.getByRole('list', {
      name: 'Выполненные задачи',
    });
    expect(
      within(completedList).getByText('Разобрать черновики'),
    ).toBeInTheDocument();

    // Снимаем отметку обратно — задача возвращается в «Без даты»
    fireEvent.click(
      within(completedList).getByRole('checkbox', {
        name: 'Снять отметку с задачи «Разобрать черновики»',
      }),
    );
    expect(
      await within(
        await screen.findByRole('list', { name: 'Задачи без даты' }),
      ).findByText('Разобрать черновики'),
    ).toBeInTheDocument();

    // 3. Архивируем активную daily-задачу прямо из «Все задачи»
    const activeDailyList = screen.getByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    fireEvent.click(
      within(activeDailyList).getByRole('button', { name: 'В архив' }),
    );
    expect(
      await screen.findByText('Ежедневная задача перенесена в архив'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Активных ежедневных задач нет.'),
    ).toBeInTheDocument();

    // Проверяем, что на «Сегодня» архивная daily исчезла
    fireEvent.click(screen.getByRole('tab', { name: 'Сегодня' }));
    expect(screen.queryByText('Пить воду')).not.toBeInTheDocument();

    // Возвращаемся во «Все задачи», раскрываем «Архив ежедневных» и возвращаем «Пить воду»
    fireEvent.click(screen.getByRole('tab', { name: 'Все задачи' }));
    const archiveToggle = screen.getByRole('button', {
      name: /архив ежедневных/i,
    });
    expect(archiveToggle).toHaveTextContent('2');
    fireEvent.click(archiveToggle);

    const archivedList = screen.getByRole('list', {
      name: 'Архив ежедневных задач',
    });
    const drinkWaterItem = within(archivedList)
      .getByText('Пить воду')
      .closest('li');
    expect(drinkWaterItem).not.toBeNull();
    fireEvent.click(
      within(drinkWaterItem as HTMLElement).getByRole('button', {
        name: 'Вернуть',
      }),
    );
    expect(
      await screen.findByText('Ежедневная задача возвращена из архива'),
    ).toBeInTheDocument();

    const restoredActiveDaily = screen.getByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    expect(
      within(restoredActiveDaily).getByText('Пить воду'),
    ).toBeInTheDocument();
    expect((await repo.listTasks()).find((t) => t.id === habit.id)?.isArchived).toBe(
      false,
    );

    // 4. Открываем архивную daily «Старая привычка» на редактирование и переводим её в разовую
    const updatedArchivedList = screen.getByRole('list', {
      name: 'Архив ежедневных задач',
    });
    fireEvent.click(within(updatedArchivedList).getByText('Старая привычка'));

    const editDialog = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Разовая' }));
    expect(within(editDialog).getByLabelText('Дата')).toHaveValue(TODAY);
    fireEvent.click(
      within(editDialog).getByRole('button', { name: 'Сохранить' }),
    );

    // isArchived сброшен, история ежедневных отметок очищена, показано уведомление о переносе на сегодня
    expect(
      await screen.findByText('Задача сохранена на сегодня'),
    ).toBeInTheDocument();
    const convertedStored = (await repo.listTasks()).find(
      (t) => t.id === habitToConvert.id,
    );
    expect(convertedStored?.kind).toBe('one_off');
    expect(convertedStored?.dueDate).toBe(TODAY);
    expect(convertedStored?.isArchived).toBe(false);
    expect(await repo.listDailyCompletionsByDate(TODAY)).toHaveLength(0);

    // Переключаемся на «Сегодня» — и возвращённая daily, и переведённая разовая видны
    fireEvent.click(screen.getByRole('tab', { name: 'Сегодня' }));
    expect(
      within(
        screen.getByRole('list', { name: 'Активные ежедневные задачи' }),
      ).getByText('Пить воду'),
    ).toBeInTheDocument();
    expect(
      within(
        screen.getByRole('list', { name: 'Активные задачи на сегодня' }),
      ).getByText('Старая привычка'),
    ).toBeInTheDocument();
  });

  it('адаптирует уведомления после сохранения задачи на вкладке «Все задачи»', async () => {
    render(<App repository={repo} today={TODAY} />);
    await screen.findByText('На сегодня задач нет');

    fireEvent.click(screen.getByRole('tab', { name: 'Все задачи' }));

    // 1. Создание задачи без даты — сразу видна на экране, уведомление не нужно
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialogNoDate = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialogNoDate).getByLabelText('Название'), {
      target: { value: 'Идея без даты' },
    });
    fireEvent.click(
      within(dialogNoDate).getByRole('button', { name: 'Очистить дату' }),
    );
    fireEvent.click(
      within(dialogNoDate).getByRole('button', { name: 'Сохранить' }),
    );

    expect(await screen.findByText('Идея без даты')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // 2. Создание задачи на будущий день — сразу видна в «Предстоящие», уведомление не нужно
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialogFuture = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialogFuture).getByLabelText('Название'), {
      target: { value: 'План на январь' },
    });
    fireEvent.change(within(dialogFuture).getByLabelText('Дата'), {
      target: { value: '2027-01-03' },
    });
    fireEvent.click(
      within(dialogFuture).getByRole('button', { name: 'Сохранить' }),
    );

    expect(await screen.findByText('План на январь')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    // 3. Создание активной разовой задачи на today — короткое уведомление
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialogToday = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialogToday).getByLabelText('Название'), {
      target: { value: 'Дело на сегодня' },
    });
    fireEvent.click(
      within(dialogToday).getByRole('button', { name: 'Сохранить' }),
    );

    expect(
      await screen.findByText('Задача добавлена на сегодня'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Дело на сегодня')).not.toBeInTheDocument();

    // 4. Создание активной разовой задачи на прошлую дату — короткое уведомление с датой
    fireEvent.click(screen.getByRole('button', { name: 'Добавить задачу' }));
    const dialogPast = screen.getByRole('dialog', { name: 'Новая задача' });
    fireEvent.change(within(dialogPast).getByLabelText('Название'), {
      target: { value: 'Забытый счёт' },
    });
    fireEvent.change(within(dialogPast).getByLabelText('Дата'), {
      target: { value: '2026-12-28' },
    });
    fireEvent.click(
      within(dialogPast).getByRole('button', { name: 'Сохранить' }),
    );

    expect(
      await screen.findByText('Задача добавлена на 28 декабря'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Забытый счёт')).not.toBeInTheDocument();

    // 5. Редактирование задачи без даты с переносом на today и на прошлую дату показывает уведомление
    fireEvent.click(screen.getByText('Идея без даты'));
    const editToToday = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.click(within(editToToday).getByRole('button', { name: 'Сегодня' }));
    fireEvent.click(
      within(editToToday).getByRole('button', { name: 'Сохранить' }),
    );
    expect(
      await screen.findByText('Задача сохранена на сегодня'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('План на январь'));
    const editToPast = screen.getByRole('dialog', {
      name: 'Редактирование задачи',
    });
    fireEvent.change(within(editToPast).getByLabelText('Дата'), {
      target: { value: '2026-12-27' },
    });
    fireEvent.click(
      within(editToPast).getByRole('button', { name: 'Сохранить' }),
    );
    expect(
      await screen.findByText('Задача сохранена на 27 декабря'),
    ).toBeInTheDocument();

    // 6. На вкладке «Сегодня» созданные и перенесённые задачи на месте (просроченные + на сегодня)
    fireEvent.click(screen.getByRole('tab', { name: 'Сегодня' }));
    expect(screen.getByText('Дело на сегодня')).toBeInTheDocument();
    expect(screen.getByText('Идея без даты')).toBeInTheDocument();
    expect(screen.getByText('Забытый счёт')).toBeInTheDocument();
    expect(screen.getByText('План на январь')).toBeInTheDocument();
  });

  it('защищает архивацию daily в «Все задачи» через busyTaskIds и форматирует ошибки без UUID/сырого текста', async () => {
    const rawSecretId = '550e8400-e29b-41d4-a716-446655440333';
    const dailyTask: Task = {
      id: rawSecretId,
      title: 'Йога утром',
      kind: 'daily',
      dueDate: null,
      startTime: '07:00',
      endTime: null,
      priority: 'medium',
      isCompleted: false,
      completedAt: null,
      isArchived: false,
      createdAt: '2026-12-30T08:00:00.000Z',
      updatedAt: '2026-12-30T08:00:00.000Z',
    };

    let resolveArchive: ((task: Task) => void) | undefined;
    const updateTask = vi
      .fn<TaskRepository['updateTask']>()
      .mockImplementationOnce(
        () =>
          new Promise<Task>((resolve) => {
            resolveArchive = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error('Dexie ConstraintError raw'))
      .mockRejectedValueOnce(new TaskNotFoundError(rawSecretId));

    const listTasks = vi
      .fn<TaskRepository['listTasks']>()
      .mockResolvedValueOnce([dailyTask])
      .mockResolvedValueOnce([]);

    const stubRepo = createStubRepository({ listTasks, updateTask });
    render(<App repository={stubRepo} today={TODAY} />);
    await screen.findByText('Йога утром');

    fireEvent.click(screen.getByRole('tab', { name: 'Все задачи' }));

    const activeDailyList = screen.getByRole('list', {
      name: 'Активные ежедневные задачи',
    });
    const archiveButton = within(activeDailyList).getByRole('button', {
      name: 'В архив',
    });
    const editButton = within(activeDailyList).getByRole('button', {
      name: /Йога утром/,
    });

    // Двойной клик во время запроса не дублирует updateTask, обе кнопки заблокированы
    fireEvent.click(archiveButton);
    fireEvent.click(archiveButton);
    expect(updateTask).toHaveBeenCalledTimes(1);
    expect(archiveButton).toBeDisabled();
    expect(editButton).toBeDisabled();

    resolveArchive?.({ ...dailyTask, isArchived: true });
    expect(
      await screen.findByText('Ежедневная задача перенесена в архив'),
    ).toBeInTheDocument();

    // Раскрываем архив и проверяем форматирование неизвестной ошибки при возврате
    fireEvent.click(screen.getByRole('button', { name: /архив ежедневных/i }));
    const archivedList = screen.getByRole('list', {
      name: 'Архив ежедневных задач',
    });
    const restoreButton = within(archivedList).getByRole('button', {
      name: 'Вернуть',
    });
    fireEvent.click(restoreButton);

    const genericAlert = await screen.findByRole('alert');
    expect(genericAlert).toHaveTextContent(
      'Не удалось вернуть задачу из архива. Попробуйте ещё раз.',
    );
    expect(genericAlert.textContent).not.toContain('ConstraintError');
    expect(genericAlert.textContent).not.toContain(rawSecretId);

    // Повторное нажатие получает TaskNotFoundError — UUID не утекает, список обновляется
    fireEvent.click(restoreButton);
    const notFoundAlert = await screen.findByRole('alert');
    expect(notFoundAlert).toHaveTextContent(
      'Задача больше не существует. Список обновлён.',
    );
    expect(notFoundAlert.textContent).not.toContain(rawSecretId);
    expect(
      await screen.findByRole('heading', { name: 'Здесь пока нет задач' }),
    ).toBeInTheDocument();
    expect(listTasks).toHaveBeenCalledTimes(2);
  });
});

