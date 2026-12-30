import {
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

  it('показывает просроченные с датой и детерминированно сортирует оба блока, игнорируя daily', async () => {
    await repo.createTask({
      title: 'Ежедневная привычка',
      kind: 'daily',
      priority: 'high',
    });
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

    const overdueSection = (
      await screen.findByRole('heading', { name: 'Просроченные' })
    ).closest('section');
    expect(overdueSection).not.toBeNull();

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

    expect(screen.queryByText('Ежедневная привычка')).not.toBeInTheDocument();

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
    const createTask = vi.fn<TaskRepository['createTask']>().mockRejectedValueOnce(
      new TaskValidationError([
        {
          field: 'kind',
          code: 'INVALID_KIND',
          message: 'Неизвестный тип задачи.',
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
    expect(formAlert).toHaveTextContent('Неизвестный тип задачи.');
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
