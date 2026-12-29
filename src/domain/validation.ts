import {
  DEFAULT_TASK_PRIORITY,
  TASK_KINDS,
  TASK_PRIORITIES,
  type TaskKind,
  type TaskPriority,
} from './task';

export const TITLE_MAX_LENGTH = 200;

export type ValidationField =
  | 'title'
  | 'kind'
  | 'priority'
  | 'dueDate'
  | 'startTime'
  | 'endTime'
  | 'date';

export type ValidationErrorCode =
  | 'TITLE_EMPTY'
  | 'TITLE_TOO_LONG'
  | 'INVALID_KIND'
  | 'INVALID_PRIORITY'
  | 'INVALID_DATE'
  | 'INVALID_TIME'
  | 'END_TIME_WITHOUT_START_TIME'
  | 'END_TIME_NOT_AFTER_START_TIME';

export interface ValidationIssue {
  field: ValidationField;
  code: ValidationErrorCode;
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; issues: ValidationIssue[] };

export class TaskValidationError extends Error {
  readonly issues: readonly ValidationIssue[];

  constructor(issues: readonly ValidationIssue[]) {
    super(issues.map((issue) => issue.message).join(' '));
    this.name = 'TaskValidationError';
    this.issues = issues;
  }
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Проверяет формат `YYYY-MM-DD` и существование даты в календаре. */
export function isValidDateString(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) {
    return false;
  }
  return day >= 1 && day <= daysInMonth(year, month);
}

/** Проверяет формат `HH:mm` в 24-часовом формате (`00:00`–`23:59`). */
export function isValidTimeString(value: string): boolean {
  return TIME_PATTERN.test(value);
}

/** Обрезает крайние пробелы в названии. */
export function normalizeTitle(title: string): string {
  return title.trim();
}

/** Длина в символах (кодовых точках), чтобы эмодзи считались за один символ. */
function characterLength(value: string): number {
  return Array.from(value).length;
}

export function validateTitle(title: string): ValidationResult<string> {
  const normalized = normalizeTitle(title);
  if (normalized.length === 0) {
    return {
      ok: false,
      issues: [
        {
          field: 'title',
          code: 'TITLE_EMPTY',
          message: 'Название не может быть пустым.',
        },
      ],
    };
  }
  if (characterLength(normalized) > TITLE_MAX_LENGTH) {
    return {
      ok: false,
      issues: [
        {
          field: 'title',
          code: 'TITLE_TOO_LONG',
          message: `Название не может быть длиннее ${TITLE_MAX_LENGTH} символов.`,
        },
      ],
    };
  }
  return { ok: true, value: normalized };
}

/** Пустую строку и `undefined` трактуем как отсутствие значения. */
function emptyToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return value;
}

export interface TaskFieldsInput {
  title: string;
  kind: TaskKind;
  dueDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  priority?: TaskPriority;
}

export interface NormalizedTaskFields {
  title: string;
  kind: TaskKind;
  dueDate: string | null;
  startTime: string | null;
  endTime: string | null;
  priority: TaskPriority;
}

/**
 * Проверяет и нормализует поля задачи по правилам `docs/03-data-model.md`:
 * 1. `title` после `.trim()` не пустой (и не длиннее 200 символов).
 * 2. `endTime` требует `startTime`.
 * 3. `endTime` строго позже `startTime` (в пределах одних суток).
 * 4. Для `daily` поле `dueDate` всегда `null`.
 */
export function validateTaskFields(
  input: TaskFieldsInput,
): ValidationResult<NormalizedTaskFields> {
  const issues: ValidationIssue[] = [];

  const titleResult = validateTitle(input.title);
  if (!titleResult.ok) {
    issues.push(...titleResult.issues);
  }

  if (!TASK_KINDS.includes(input.kind)) {
    issues.push({
      field: 'kind',
      code: 'INVALID_KIND',
      message: 'Неизвестный тип задачи.',
    });
  }

  const priority = input.priority ?? DEFAULT_TASK_PRIORITY;
  if (!TASK_PRIORITIES.includes(priority)) {
    issues.push({
      field: 'priority',
      code: 'INVALID_PRIORITY',
      message: 'Неизвестный приоритет.',
    });
  }

  const dueDate = input.kind === 'daily' ? null : emptyToNull(input.dueDate);
  if (dueDate !== null && !isValidDateString(dueDate)) {
    issues.push({
      field: 'dueDate',
      code: 'INVALID_DATE',
      message: 'Дата должна быть в формате ГГГГ-ММ-ДД.',
    });
  }

  const startTime = emptyToNull(input.startTime);
  const endTime = emptyToNull(input.endTime);
  const startTimeValid = startTime === null || isValidTimeString(startTime);
  const endTimeValid = endTime === null || isValidTimeString(endTime);

  if (!startTimeValid) {
    issues.push({
      field: 'startTime',
      code: 'INVALID_TIME',
      message: 'Время начала должно быть в формате ЧЧ:мм.',
    });
  }
  if (!endTimeValid) {
    issues.push({
      field: 'endTime',
      code: 'INVALID_TIME',
      message: 'Время окончания должно быть в формате ЧЧ:мм.',
    });
  }

  if (endTime !== null && startTime === null) {
    issues.push({
      field: 'endTime',
      code: 'END_TIME_WITHOUT_START_TIME',
      message: 'Нельзя указать время окончания без времени начала.',
    });
  } else if (
    startTime !== null &&
    endTime !== null &&
    startTimeValid &&
    endTimeValid &&
    // Формат HH:mm с ведущими нулями позволяет сравнивать строки лексикографически.
    endTime <= startTime
  ) {
    issues.push({
      field: 'endTime',
      code: 'END_TIME_NOT_AFTER_START_TIME',
      message: 'Время окончания должно быть позже времени начала.',
    });
  }

  if (issues.length > 0 || !titleResult.ok) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    value: {
      title: titleResult.value,
      kind: input.kind,
      dueDate,
      startTime,
      endTime,
      priority,
    },
  };
}

/** То же, что `validateTaskFields`, но бросает `TaskValidationError`. */
export function assertValidTaskFields(
  input: TaskFieldsInput,
): NormalizedTaskFields {
  const result = validateTaskFields(input);
  if (!result.ok) {
    throw new TaskValidationError(result.issues);
  }
  return result.value;
}

/** Бросает `TaskValidationError`, если дата не в формате `YYYY-MM-DD`. */
export function assertValidDateString(
  value: string,
  field: ValidationField = 'date',
): void {
  if (!isValidDateString(value)) {
    throw new TaskValidationError([
      {
        field,
        code: 'INVALID_DATE',
        message: 'Дата должна быть в формате ГГГГ-ММ-ДД.',
      },
    ]);
  }
}
