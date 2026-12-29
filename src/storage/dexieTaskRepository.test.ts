import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateTaskInput, Task } from '../domain/task';
import { TaskValidationError } from '../domain/validation';
import { LifeQuestDB } from './db';
import { DexieTaskRepository } from './dexieTaskRepository';
import { TaskKindMismatchError, TaskNotFoundError } from './taskRepository';

const START_TIME = Date.UTC(2026, 11, 29, 9, 0, 0);

let db: LifeQuestDB;
let repo: DexieTaskRepository;
let currentTime: number;
let idCounter: number;

function advance(ms = 1000): string {
  currentTime += ms;
  return new Date(currentTime).toISOString();
}

function nowIso(): string {
  return new Date(currentTime).toISOString();
}

function createOneOff(overrides: Partial<CreateTaskInput> = {}): Promise<Task> {
  return repo.createTask({ title: 'Разовая', kind: 'one_off', ...overrides });
}

function createDaily(overrides: Partial<CreateTaskInput> = {}): Promise<Task> {
  return repo.createTask({ title: 'Ежедневная', kind: 'daily', ...overrides });
}

beforeEach(() => {
  // Отдельная in-memory IndexedDB на каждый тест: полная изоляция без глобальных патчей.
  db = new LifeQuestDB('lifequest-test', {
    indexedDB: new IDBFactory(),
    IDBKeyRange,
  });
  currentTime = START_TIME;
  idCounter = 0;
  repo = new DexieTaskRepository(db, {
    now: () => new Date(currentTime),
    generateId: () => `task-${++idCounter}`,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  db.close();
});

describe('DexieTaskRepository', () => {
  describe('createTask', () => {
    it('создаёт разовую задачу со всеми полями и значениями по умолчанию', async () => {
      const task = await createOneOff({
        title: '  Позвонить врачу  ',
        dueDate: '2026-12-30',
        startTime: '09:00',
        endTime: '09:30',
      });

      expect(task).toEqual<Task>({
        id: 'task-1',
        title: 'Позвонить врачу',
        kind: 'one_off',
        dueDate: '2026-12-30',
        startTime: '09:00',
        endTime: '09:30',
        priority: 'medium',
        isCompleted: false,
        completedAt: null,
        isArchived: false,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      expect(await db.tasks.get('task-1')).toEqual(task);
    });

    it('сохраняет dueDate = null для daily, даже если дата передана', async () => {
      const task = await createDaily({ dueDate: '2026-12-30', priority: 'high' });

      expect(task.kind).toBe('daily');
      expect(task.dueDate).toBeNull();
      expect(task.priority).toBe('high');
      expect(task.isCompleted).toBe(false);
      expect((await db.tasks.get(task.id))?.dueDate).toBeNull();
    });

    it('трактует пустые строки как null', async () => {
      const task = await createOneOff({ dueDate: '', startTime: '', endTime: '' });

      expect(task.dueDate).toBeNull();
      expect(task.startTime).toBeNull();
      expect(task.endTime).toBeNull();
    });

    it.each<[string, Partial<CreateTaskInput>]>([
      ['пустое название', { title: '   ' }],
      ['слишком длинное название', { title: 'x'.repeat(201) }],
      ['endTime без startTime', { endTime: '10:00' }],
      ['endTime === startTime', { startTime: '10:00', endTime: '10:00' }],
      ['endTime < startTime', { startTime: '10:00', endTime: '09:00' }],
      ['некорректная дата', { dueDate: '2026-02-30' }],
      ['некорректное время', { startTime: '24:00' }],
    ])('отклоняет %s и ничего не сохраняет', async (_name, overrides) => {
      await expect(createOneOff(overrides)).rejects.toBeInstanceOf(
        TaskValidationError,
      );
      expect(await db.tasks.count()).toBe(0);
    });

    it('по умолчанию генерирует UUID', async () => {
      const defaultRepo = new DexieTaskRepository(db);
      const task = await defaultRepo.createTask({ title: 'A', kind: 'one_off' });

      expect(task.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });

    it('генерирует UUID v4 через crypto.getRandomValues, если crypto.randomUUID недоступен', async () => {
      const realCrypto = globalThis.crypto;
      vi.stubGlobal('crypto', {
        getRandomValues: realCrypto.getRandomValues.bind(realCrypto),
      });

      const defaultRepo = new DexieTaskRepository(db);
      const first = await defaultRepo.createTask({ title: 'A', kind: 'one_off' });
      const second = await defaultRepo.createTask({ title: 'B', kind: 'one_off' });

      expect(first.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(second.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(first.id).not.toBe(second.id);
    });
  });

  describe('listTasks', () => {
    it('возвращает пустой список для новой базы', async () => {
      expect(await repo.listTasks()).toEqual([]);
    });

    it('возвращает все задачи, включая архивные, по возрастанию createdAt', async () => {
      const first = await createOneOff({ title: 'Первая' });
      advance();
      const second = await createDaily({ title: 'Вторая' });
      advance();
      const third = await createOneOff({ title: 'Третья' });
      advance();
      await repo.updateTask(second.id, { isArchived: true });

      const tasks = await repo.listTasks();

      expect(tasks.map((task) => task.id)).toEqual([
        first.id,
        second.id,
        third.id,
      ]);
      expect(tasks[1]?.isArchived).toBe(true);
    });
  });

  describe('updateTask', () => {
    it('обновляет поля, сохраняет createdAt и обновляет updatedAt', async () => {
      const created = await createOneOff({ dueDate: '2026-12-29' });
      const updatedAt = advance(60_000);

      const updated = await repo.updateTask(created.id, {
        title: '  Новое название ',
        priority: 'low',
        dueDate: '2026-12-31',
      });

      expect(updated).toEqual<Task>({
        ...created,
        title: 'Новое название',
        priority: 'low',
        dueDate: '2026-12-31',
        updatedAt,
      });
      expect(await db.tasks.get(created.id)).toEqual(updated);
    });

    it('не трогает поля, не указанные в патче', async () => {
      const created = await createOneOff({
        dueDate: '2026-12-29',
        startTime: '08:00',
        endTime: '09:00',
        priority: 'high',
      });

      const updated = await repo.updateTask(created.id, { title: 'Другое' });

      expect(updated.dueDate).toBe('2026-12-29');
      expect(updated.startTime).toBe('08:00');
      expect(updated.endTime).toBe('09:00');
      expect(updated.priority).toBe('high');
    });

    it('позволяет очистить дату и время через null и пустую строку', async () => {
      const created = await createOneOff({
        dueDate: '2026-12-29',
        startTime: '08:00',
        endTime: '09:00',
      });

      const updated = await repo.updateTask(created.id, {
        dueDate: null,
        startTime: '',
        endTime: null,
      });

      expect(updated.dueDate).toBeNull();
      expect(updated.startTime).toBeNull();
      expect(updated.endTime).toBeNull();
    });

    it('архивирует и разархивирует задачу', async () => {
      const created = await createOneOff();

      expect((await repo.updateTask(created.id, { isArchived: true })).isArchived).toBe(
        true,
      );
      expect(
        (await repo.updateTask(created.id, { isArchived: false })).isArchived,
      ).toBe(false);
    });

    it('при редактировании выполненной one_off без смены типа сохраняет isCompleted и completedAt', async () => {
      const created = await createOneOff({ dueDate: '2026-12-29' });
      const completedAt = advance();
      await repo.toggleOneOffTask(created.id);
      const updatedAt = advance(60_000);

      const updated = await repo.updateTask(created.id, {
        title: 'Обновлённое название',
        priority: 'high',
      });

      expect(updated.isCompleted).toBe(true);
      expect(updated.completedAt).toBe(completedAt);
      expect(updated.updatedAt).toBe(updatedAt);
      expect(updated.title).toBe('Обновлённое название');
      expect(updated.priority).toBe('high');
      expect(await db.tasks.get(created.id)).toEqual(updated);
    });

    describe('обновление только endTime при сохранённом startTime', () => {
      it('принимает endTime позже сохранённого startTime', async () => {
        const created = await createOneOff({ startTime: '09:00' });

        const updated = await repo.updateTask(created.id, { endTime: '10:30' });

        expect(updated.startTime).toBe('09:00');
        expect(updated.endTime).toBe('10:30');
        expect((await db.tasks.get(created.id))?.endTime).toBe('10:30');
      });

      it('принимает граничный endTime 23:59 при startTime 00:00', async () => {
        const created = await createOneOff({ startTime: '00:00' });

        const updated = await repo.updateTask(created.id, { endTime: '23:59' });

        expect(updated.endTime).toBe('23:59');
      });

      it('отклоняет endTime, равный сохранённому startTime', async () => {
        const created = await createOneOff({ startTime: '09:00' });

        await expect(
          repo.updateTask(created.id, { endTime: '09:00' }),
        ).rejects.toBeInstanceOf(TaskValidationError);
        expect(await db.tasks.get(created.id)).toEqual(created);
      });

      it('отклоняет endTime раньше сохранённого startTime', async () => {
        const created = await createOneOff({ startTime: '09:00' });

        await expect(
          repo.updateTask(created.id, { endTime: '08:59' }),
        ).rejects.toBeInstanceOf(TaskValidationError);
        expect(await db.tasks.get(created.id)).toEqual(created);
      });

      it('отклоняет endTime, если startTime не сохранён', async () => {
        const created = await createOneOff();

        await expect(
          repo.updateTask(created.id, { endTime: '10:00' }),
        ).rejects.toBeInstanceOf(TaskValidationError);
      });

      it('очищает только endTime через null и пустую строку, сохраняя startTime', async () => {
        const first = await createOneOff({
          startTime: '09:00',
          endTime: '10:00',
        });
        const clearedWithNull = await repo.updateTask(first.id, {
          endTime: null,
        });
        expect(clearedWithNull.startTime).toBe('09:00');
        expect(clearedWithNull.endTime).toBeNull();
        expect(await db.tasks.get(first.id)).toEqual(clearedWithNull);

        const second = await createOneOff({
          startTime: '11:00',
          endTime: '12:00',
        });
        const clearedWithEmpty = await repo.updateTask(second.id, {
          endTime: '',
        });
        expect(clearedWithEmpty.startTime).toBe('11:00');
        expect(clearedWithEmpty.endTime).toBeNull();
        expect(await db.tasks.get(second.id)).toEqual(clearedWithEmpty);
      });
    });

    describe('обновление только startTime при сохранённом endTime', () => {
      it('отклоняет сдвиг startTime на значение >= сохранённого endTime', async () => {
        const created = await createOneOff({
          startTime: '09:00',
          endTime: '10:00',
        });

        await expect(
          repo.updateTask(created.id, { startTime: '10:00' }),
        ).rejects.toBeInstanceOf(TaskValidationError);
        await expect(
          repo.updateTask(created.id, { startTime: '10:30' }),
        ).rejects.toBeInstanceOf(TaskValidationError);
        expect(await db.tasks.get(created.id)).toEqual(created);
      });

      it('отклоняет удаление startTime через null и пустую строку при сохранённом endTime', async () => {
        const created = await createOneOff({
          startTime: '09:00',
          endTime: '10:00',
        });

        await expect(
          repo.updateTask(created.id, { startTime: null }),
        ).rejects.toBeInstanceOf(TaskValidationError);
        await expect(
          repo.updateTask(created.id, { startTime: '' }),
        ).rejects.toBeInstanceOf(TaskValidationError);
        expect(await db.tasks.get(created.id)).toEqual(created);
      });
    });

    it('отклоняет пустое название и не меняет запись', async () => {
      const created = await createOneOff();

      await expect(
        repo.updateTask(created.id, { title: '  ' }),
      ).rejects.toBeInstanceOf(TaskValidationError);
      expect(await db.tasks.get(created.id)).toEqual(created);
    });

    it('бросает TaskNotFoundError для несуществующей задачи', async () => {
      await expect(
        repo.updateTask('missing', { title: 'X' }),
      ).rejects.toBeInstanceOf(TaskNotFoundError);
    });

    describe('смена типа', () => {
      it('one_off → daily: сбрасывает dueDate, isCompleted и completedAt', async () => {
        const created = await createOneOff({
          dueDate: '2026-12-29',
          startTime: '07:00',
          endTime: '07:30',
        });
        advance();
        await repo.toggleOneOffTask(created.id);
        advance();

        const updated = await repo.updateTask(created.id, { kind: 'daily' });

        expect(updated.kind).toBe('daily');
        expect(updated.dueDate).toBeNull();
        expect(updated.isCompleted).toBe(false);
        expect(updated.completedAt).toBeNull();
        expect(updated.startTime).toBe('07:00');
        expect(updated.endTime).toBe('07:30');
        expect(await db.tasks.get(created.id)).toEqual(updated);
      });

      it('one_off → daily: игнорирует dueDate из того же патча', async () => {
        const created = await createOneOff();

        const updated = await repo.updateTask(created.id, {
          kind: 'daily',
          dueDate: '2026-12-31',
        });

        expect(updated.dueDate).toBeNull();
      });

      it('daily → one_off: удаляет только отметки этой задачи', async () => {
        const daily = await createDaily();
        const otherDaily = await createDaily({ title: 'Другая' });
        await repo.toggleDailyCompletion(daily.id, '2026-12-28');
        await repo.toggleDailyCompletion(daily.id, '2026-12-29');
        await repo.toggleDailyCompletion(otherDaily.id, '2026-12-29');

        const updated = await repo.updateTask(daily.id, {
          kind: 'one_off',
          dueDate: '2026-12-31',
        });

        expect(updated.kind).toBe('one_off');
        expect(updated.dueDate).toBe('2026-12-31');
        expect(updated.isCompleted).toBe(false);
        expect(updated.completedAt).toBeNull();
        expect(await db.dailyCompletions.where('taskId').equals(daily.id).count()).toBe(0);
        expect(
          (await db.dailyCompletions.toArray()).map((completion) => completion.id),
        ).toEqual([`${otherDaily.id}_2026-12-29`]);
      });

      it('daily → one_off: откатывает транзакцию при ошибке валидации', async () => {
        const daily = await createDaily();
        await repo.toggleDailyCompletion(daily.id, '2026-12-29');

        await expect(
          repo.updateTask(daily.id, { kind: 'one_off', dueDate: 'не дата' }),
        ).rejects.toBeInstanceOf(TaskValidationError);

        expect((await db.tasks.get(daily.id))?.kind).toBe('daily');
        expect(await db.dailyCompletions.count()).toBe(1);
      });

      it('daily → daily без смены типа не трогает отметки', async () => {
        const daily = await createDaily();
        await repo.toggleDailyCompletion(daily.id, '2026-12-29');

        await repo.updateTask(daily.id, { title: 'Переименована' });

        expect(await db.dailyCompletions.count()).toBe(1);
      });
    });
  });

  describe('deleteTask', () => {
    it('удаляет разовую задачу', async () => {
      const keep = await createOneOff({ title: 'Оставить' });
      const remove = await createOneOff({ title: 'Удалить' });

      await repo.deleteTask(remove.id);

      expect(await repo.listTasks()).toEqual([keep]);
    });

    it('удаляет ежедневную задачу вместе со всеми её DailyCompletion', async () => {
      const daily = await createDaily();
      const otherDaily = await createDaily({ title: 'Другая' });
      await repo.toggleDailyCompletion(daily.id, '2026-12-28');
      await repo.toggleDailyCompletion(daily.id, '2026-12-29');
      await repo.toggleDailyCompletion(otherDaily.id, '2026-12-29');

      await repo.deleteTask(daily.id);

      expect(await db.tasks.get(daily.id)).toBeUndefined();
      expect(await repo.listDailyCompletionsByDate('2026-12-28')).toEqual([]);
      expect(
        (await repo.listDailyCompletionsByDate('2026-12-29')).map(
          (completion) => completion.taskId,
        ),
      ).toEqual([otherDaily.id]);
    });

    it('игнорирует несуществующий id', async () => {
      const task = await createOneOff();

      await expect(repo.deleteTask('missing')).resolves.toBeUndefined();
      expect(await repo.listTasks()).toEqual([task]);
    });
  });

  describe('toggleOneOffTask', () => {
    it('отмечает выполнение и снимает отметку', async () => {
      const created = await createOneOff();
      const completedAt = advance();

      const done = await repo.toggleOneOffTask(created.id);

      expect(done.isCompleted).toBe(true);
      expect(done.completedAt).toBe(completedAt);
      expect(done.updatedAt).toBe(completedAt);
      expect(await db.tasks.get(created.id)).toEqual(done);

      const reopenedAt = advance();
      const reopened = await repo.toggleOneOffTask(created.id);

      expect(reopened.isCompleted).toBe(false);
      expect(reopened.completedAt).toBeNull();
      expect(reopened.updatedAt).toBe(reopenedAt);
      expect(await db.tasks.get(created.id)).toEqual(reopened);
    });

    it('сериализует конкурентные вызовы toggleOneOffTask на одной задаче', async () => {
      const created = await createOneOff();

      const results = await Promise.all([
        repo.toggleOneOffTask(created.id),
        repo.toggleOneOffTask(created.id),
        repo.toggleOneOffTask(created.id),
      ]);

      expect(results.map((task) => task.isCompleted)).toEqual([
        true,
        false,
        true,
      ]);
      const stored = await db.tasks.get(created.id);
      expect(stored?.isCompleted).toBe(true);
      expect(stored?.completedAt).not.toBeNull();
    });

    it('бросает TaskKindMismatchError для daily и не меняет задачу', async () => {
      const daily = await createDaily();

      const error: unknown = await repo
        .toggleOneOffTask(daily.id)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(TaskKindMismatchError);
      if (error instanceof TaskKindMismatchError) {
        expect(error.taskId).toBe(daily.id);
        expect(error.expectedKind).toBe('one_off');
        expect(error.actualKind).toBe('daily');
      }
      expect(await db.tasks.get(daily.id)).toEqual(daily);
    });

    it('бросает TaskNotFoundError для несуществующей задачи', async () => {
      await expect(repo.toggleOneOffTask('missing')).rejects.toBeInstanceOf(
        TaskNotFoundError,
      );
    });
  });

  describe('toggleDailyCompletion и listDailyCompletionsByDate', () => {
    it('отмечает и снимает отметку на дату', async () => {
      const daily = await createDaily();
      const completedAt = advance();

      expect(await repo.toggleDailyCompletion(daily.id, '2026-12-29')).toBe(true);
      expect(await repo.listDailyCompletionsByDate('2026-12-29')).toEqual([
        {
          id: `${daily.id}_2026-12-29`,
          taskId: daily.id,
          date: '2026-12-29',
          completedAt,
        },
      ]);

      expect(await repo.toggleDailyCompletion(daily.id, '2026-12-29')).toBe(false);
      expect(await repo.listDailyCompletionsByDate('2026-12-29')).toEqual([]);
    });

    it('хранит отметки по разным датам независимо', async () => {
      const daily = await createDaily();

      expect(await repo.toggleDailyCompletion(daily.id, '2026-12-28')).toBe(true);
      expect(await repo.toggleDailyCompletion(daily.id, '2026-12-29')).toBe(true);
      expect(await repo.toggleDailyCompletion(daily.id, '2026-12-28')).toBe(false);

      expect(await repo.listDailyCompletionsByDate('2026-12-28')).toEqual([]);
      expect(
        (await repo.listDailyCompletionsByDate('2026-12-29')).map(
          (completion) => completion.id,
        ),
      ).toEqual([`${daily.id}_2026-12-29`]);
      expect(await repo.listDailyCompletionsByDate('2026-12-30')).toEqual([]);
    });

    it('хранит отметки разных задач на одну дату независимо', async () => {
      const first = await createDaily({ title: 'Первая' });
      const second = await createDaily({ title: 'Вторая' });

      await repo.toggleDailyCompletion(first.id, '2026-12-29');
      await repo.toggleDailyCompletion(second.id, '2026-12-29');
      await repo.toggleDailyCompletion(first.id, '2026-12-29');

      expect(
        (await repo.listDailyCompletionsByDate('2026-12-29')).map(
          (completion) => completion.taskId,
        ),
      ).toEqual([second.id]);
    });

    it('не изменяет саму daily-задачу', async () => {
      const daily = await createDaily();

      await repo.toggleDailyCompletion(daily.id, '2026-12-29');

      expect(await db.tasks.get(daily.id)).toEqual(daily);
    });

    it('сериализует быстрые повторные клики (транзакции без гонок)', async () => {
      const daily = await createDaily();

      const results = await Promise.all([
        repo.toggleDailyCompletion(daily.id, '2026-12-29'),
        repo.toggleDailyCompletion(daily.id, '2026-12-29'),
        repo.toggleDailyCompletion(daily.id, '2026-12-29'),
      ]);

      expect(results).toEqual([true, false, true]);
      expect(await db.dailyCompletions.count()).toBe(1);
    });

    it('бросает TaskKindMismatchError для one_off и ничего не пишет', async () => {
      const oneOff = await createOneOff();

      const error: unknown = await repo
        .toggleDailyCompletion(oneOff.id, '2026-12-29')
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(TaskKindMismatchError);
      if (error instanceof TaskKindMismatchError) {
        expect(error.expectedKind).toBe('daily');
        expect(error.actualKind).toBe('one_off');
      }
      expect(await db.dailyCompletions.count()).toBe(0);
    });

    it('бросает TaskNotFoundError для несуществующей задачи', async () => {
      await expect(
        repo.toggleDailyCompletion('missing', '2026-12-29'),
      ).rejects.toBeInstanceOf(TaskNotFoundError);
      expect(await db.dailyCompletions.count()).toBe(0);
    });

    it.each(['2026-12-32', '29.12.2026', ''])(
      'бросает TaskValidationError для некорректной даты %j',
      async (date) => {
        const daily = await createDaily();

        await expect(
          repo.toggleDailyCompletion(daily.id, date),
        ).rejects.toBeInstanceOf(TaskValidationError);
        await expect(
          repo.listDailyCompletionsByDate(date),
        ).rejects.toBeInstanceOf(TaskValidationError);
        expect(await db.dailyCompletions.count()).toBe(0);
      },
    );
  });
});
