import type {
  CreateTaskInput,
  DailyCompletion,
  Task,
  TaskKind,
  UpdateTaskPatch,
} from '../domain/task';

/**
 * Контракт слоя хранения задач. UI работает только с этим интерфейсом
 * и не обращается к IndexedDB/Dexie напрямую.
 *
 * Точка расширения на V2: `toggleOneOffTask` и `toggleDailyCompletion` изолированы,
 * чтобы позже добавить синхронизацию и обработчики событий без изменений в UI.
 */
export interface TaskRepository {
  /** Все задачи (включая архивные), упорядоченные по `createdAt`. */
  listTasks(): Promise<Task[]>;
  /** @throws {TaskValidationError} при нарушении правил валидации. */
  createTask(input: CreateTaskInput): Promise<Task>;
  /**
   * @throws {TaskNotFoundError} если задачи нет.
   * @throws {TaskValidationError} если итоговая задача нарушает правила валидации.
   */
  updateTask(id: string, patch: UpdateTaskPatch): Promise<Task>;
  /** Удаляет задачу и связанные `DailyCompletion`. Несуществующий id игнорируется. */
  deleteTask(id: string): Promise<void>;
  /**
   * Переключает выполнение разовой задачи.
   * @throws {TaskNotFoundError} если задачи нет.
   * @throws {TaskKindMismatchError} если задача не `one_off`.
   */
  toggleOneOffTask(id: string): Promise<Task>;
  /** @throws {TaskValidationError} если дата не в формате `YYYY-MM-DD`. */
  listDailyCompletionsByDate(date: string): Promise<DailyCompletion[]>;
  /**
   * Переключает отметку ежедневной задачи на дату.
   * @returns `true`, если задача теперь отмечена выполненной на эту дату.
   * @throws {TaskValidationError} если дата не в формате `YYYY-MM-DD`.
   * @throws {TaskNotFoundError} если задачи нет.
   * @throws {TaskKindMismatchError} если задача не `daily`.
   */
  toggleDailyCompletion(taskId: string, date: string): Promise<boolean>;
}

export class TaskNotFoundError extends Error {
  readonly taskId: string;

  constructor(taskId: string) {
    super(`Задача не найдена: ${taskId}`);
    this.name = 'TaskNotFoundError';
    this.taskId = taskId;
  }
}

export class TaskKindMismatchError extends Error {
  readonly taskId: string;
  readonly expectedKind: TaskKind;
  readonly actualKind: TaskKind;

  constructor(taskId: string, expectedKind: TaskKind, actualKind: TaskKind) {
    super(
      `Операция доступна только для задач типа «${expectedKind}», а задача ${taskId} имеет тип «${actualKind}».`,
    );
    this.name = 'TaskKindMismatchError';
    this.taskId = taskId;
    this.expectedKind = expectedKind;
    this.actualKind = actualKind;
  }
}
