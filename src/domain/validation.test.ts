import { describe, expect, it } from 'vitest';
import {
  TITLE_MAX_LENGTH,
  TaskValidationError,
  assertValidDateString,
  assertValidTaskFields,
  isValidDateString,
  isValidTimeString,
  validateTaskFields,
  validateTitle,
  type TaskFieldsInput,
  type ValidationErrorCode,
} from './validation';

function issueCodes(input: TaskFieldsInput): ValidationErrorCode[] {
  const result = validateTaskFields(input);
  return result.ok ? [] : result.issues.map((issue) => issue.code);
}

describe('isValidTimeString', () => {
  it.each(['00:00', '23:59', '09:05', '12:30', '19:00', '20:00'])(
    'принимает %s',
    (value) => {
      expect(isValidTimeString(value)).toBe(true);
    },
  );

  it.each([
    '24:00',
    '23:60',
    '9:00',
    '09:5',
    '0900',
    '09-00',
    '09:00:00',
    ' 09:00',
    '09:00 ',
    '',
    'ab:cd',
    '-1:00',
  ])('отклоняет %j', (value) => {
    expect(isValidTimeString(value)).toBe(false);
  });
});

describe('isValidDateString', () => {
  it.each(['2026-12-29', '2026-01-01', '2026-12-31', '2028-02-29', '2000-02-29'])(
    'принимает %s',
    (value) => {
      expect(isValidDateString(value)).toBe(true);
    },
  );

  it.each([
    '2026-02-29',
    '1900-02-29',
    '2026-02-30',
    '2026-04-31',
    '2026-13-01',
    '2026-00-10',
    '2026-01-00',
    '2026-01-32',
    '2026-1-01',
    '26-01-01',
    '2026/01/01',
    '2026-01-01T00:00',
    '',
    ' 2026-01-01',
  ])('отклоняет %j', (value) => {
    expect(isValidDateString(value)).toBe(false);
  });
});

describe('validateTitle', () => {
  it('обрезает крайние пробелы', () => {
    expect(validateTitle('  Купить хлеб  ')).toEqual({
      ok: true,
      value: 'Купить хлеб',
    });
  });

  it.each(['', '   ', '\t\n '])('отклоняет пустое название %j', (value) => {
    const result = validateTitle(value);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]?.code).toBe('TITLE_EMPTY');
    }
  });

  it('принимает название из 1 символа', () => {
    expect(validateTitle('a')).toEqual({ ok: true, value: 'a' });
  });

  it(`принимает название ровно из ${TITLE_MAX_LENGTH} символов`, () => {
    const title = 'я'.repeat(TITLE_MAX_LENGTH);
    expect(validateTitle(title)).toEqual({ ok: true, value: title });
  });

  it(`отклоняет название из ${TITLE_MAX_LENGTH + 1} символа`, () => {
    const result = validateTitle('я'.repeat(TITLE_MAX_LENGTH + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues[0]?.code).toBe('TITLE_TOO_LONG');
    }
  });

  it('проверяет длину после обрезки пробелов', () => {
    const title = `   ${'a'.repeat(TITLE_MAX_LENGTH)}   `;
    expect(validateTitle(title).ok).toBe(true);
  });

  it('считает эмодзи одним символом', () => {
    expect(validateTitle('🔥'.repeat(TITLE_MAX_LENGTH)).ok).toBe(true);
    expect(validateTitle('🔥'.repeat(TITLE_MAX_LENGTH + 1)).ok).toBe(false);
  });
});

describe('validateTaskFields', () => {
  const base: TaskFieldsInput = { title: 'Задача', kind: 'one_off' };

  it('нормализует минимальный ввод и подставляет значения по умолчанию', () => {
    expect(validateTaskFields({ title: '  Задача ', kind: 'one_off' })).toEqual({
      ok: true,
      value: {
        title: 'Задача',
        kind: 'one_off',
        dueDate: null,
        startTime: null,
        endTime: null,
        priority: 'medium',
      },
    });
  });

  it('сохраняет корректные дату, время и приоритет', () => {
    const result = validateTaskFields({
      ...base,
      dueDate: '2026-12-29',
      startTime: '09:00',
      endTime: '10:30',
      priority: 'high',
    });
    expect(result).toEqual({
      ok: true,
      value: {
        title: 'Задача',
        kind: 'one_off',
        dueDate: '2026-12-29',
        startTime: '09:00',
        endTime: '10:30',
        priority: 'high',
      },
    });
  });

  it('трактует пустые строки даты и времени как null', () => {
    const result = validateTaskFields({
      ...base,
      dueDate: '',
      startTime: '',
      endTime: '',
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.dueDate).toBeNull();
      expect(result.value.startTime).toBeNull();
      expect(result.value.endTime).toBeNull();
    }
  });

  it('отклоняет пустое название', () => {
    expect(issueCodes({ ...base, title: '   ' })).toEqual(['TITLE_EMPTY']);
  });

  it('отклоняет слишком длинное название', () => {
    expect(
      issueCodes({ ...base, title: 'x'.repeat(TITLE_MAX_LENGTH + 1) }),
    ).toEqual(['TITLE_TOO_LONG']);
  });

  it('отклоняет некорректную дату для one_off', () => {
    expect(issueCodes({ ...base, dueDate: '2026-02-30' })).toEqual([
      'INVALID_DATE',
    ]);
  });

  describe('правило: для daily dueDate всегда null', () => {
    it('обнуляет корректную дату', () => {
      const result = validateTaskFields({
        title: 'Зарядка',
        kind: 'daily',
        dueDate: '2026-12-29',
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.dueDate).toBeNull();
      }
    });

    it('игнорирует даже некорректную дату, так как она не сохраняется', () => {
      const result = validateTaskFields({
        title: 'Зарядка',
        kind: 'daily',
        dueDate: 'не дата',
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.dueDate).toBeNull();
      }
    });

    it('сохраняет время для daily', () => {
      const result = validateTaskFields({
        title: 'Зарядка',
        kind: 'daily',
        startTime: '07:00',
        endTime: '07:15',
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.startTime).toBe('07:00');
        expect(result.value.endTime).toBe('07:15');
      }
    });
  });

  describe('правила времени', () => {
    it('разрешает только startTime', () => {
      expect(issueCodes({ ...base, startTime: '09:00' })).toEqual([]);
    });

    it('отклоняет endTime без startTime', () => {
      expect(issueCodes({ ...base, endTime: '10:00' })).toEqual([
        'END_TIME_WITHOUT_START_TIME',
      ]);
    });

    it('отклоняет endTime без startTime, когда startTime — пустая строка', () => {
      expect(issueCodes({ ...base, startTime: '', endTime: '10:00' })).toEqual([
        'END_TIME_WITHOUT_START_TIME',
      ]);
    });

    it('отклоняет endTime === startTime', () => {
      expect(
        issueCodes({ ...base, startTime: '09:00', endTime: '09:00' }),
      ).toEqual(['END_TIME_NOT_AFTER_START_TIME']);
    });

    it('отклоняет endTime раньше startTime', () => {
      expect(
        issueCodes({ ...base, startTime: '10:00', endTime: '09:59' }),
      ).toEqual(['END_TIME_NOT_AFTER_START_TIME']);
    });

    it('отклоняет интервал через полночь (в пределах одних суток)', () => {
      expect(
        issueCodes({ ...base, startTime: '23:00', endTime: '01:00' }),
      ).toEqual(['END_TIME_NOT_AFTER_START_TIME']);
    });

    it('принимает минимальный интервал в 1 минуту', () => {
      expect(
        issueCodes({ ...base, startTime: '09:00', endTime: '09:01' }),
      ).toEqual([]);
    });

    it('принимает максимальный интервал 00:00–23:59', () => {
      expect(
        issueCodes({ ...base, startTime: '00:00', endTime: '23:59' }),
      ).toEqual([]);
    });

    it('принимает startTime 23:59 без endTime', () => {
      expect(issueCodes({ ...base, startTime: '23:59' })).toEqual([]);
    });

    it('отклоняет 00:00–00:00', () => {
      expect(
        issueCodes({ ...base, startTime: '00:00', endTime: '00:00' }),
      ).toEqual(['END_TIME_NOT_AFTER_START_TIME']);
    });

    it('отклоняет некорректный формат startTime', () => {
      expect(issueCodes({ ...base, startTime: '24:00' })).toEqual([
        'INVALID_TIME',
      ]);
    });

    it('отклоняет некорректный формат endTime и не сравнивает интервал', () => {
      expect(
        issueCodes({ ...base, startTime: '09:00', endTime: '9:30' }),
      ).toEqual(['INVALID_TIME']);
    });
  });

  it('отклоняет неизвестные тип и приоритет', () => {
    const codes = issueCodes({
      title: 'Задача',
      kind: 'weekly' as unknown as TaskFieldsInput['kind'],
      priority: 'urgent' as unknown as TaskFieldsInput['priority'],
    });
    expect(codes).toEqual(['INVALID_KIND', 'INVALID_PRIORITY']);
  });

  it('собирает все ошибки сразу', () => {
    const codes = issueCodes({
      title: '',
      kind: 'one_off',
      dueDate: '2026-13-01',
      endTime: '10:00',
    });
    expect(codes).toEqual([
      'TITLE_EMPTY',
      'INVALID_DATE',
      'END_TIME_WITHOUT_START_TIME',
    ]);
  });

  it('возвращает понятные сообщения на русском', () => {
    const missingStart = validateTaskFields({ ...base, endTime: '10:00' });
    expect(missingStart.ok).toBe(false);
    if (!missingStart.ok) {
      expect(missingStart.issues[0]).toEqual({
        field: 'endTime',
        code: 'END_TIME_WITHOUT_START_TIME',
        message: 'Нельзя указать время окончания без времени начала.',
      });
    }

    const badFormats = validateTaskFields({
      ...base,
      dueDate: '2026-02-30',
      startTime: '25:00',
      endTime: '9:00',
    });
    expect(badFormats.ok).toBe(false);
    if (!badFormats.ok) {
      expect(badFormats.issues).toEqual([
        {
          field: 'dueDate',
          code: 'INVALID_DATE',
          message: 'Укажите корректную дату.',
        },
        {
          field: 'startTime',
          code: 'INVALID_TIME',
          message: 'Укажите корректное время начала.',
        },
        {
          field: 'endTime',
          code: 'INVALID_TIME',
          message: 'Укажите корректное время окончания.',
        },
      ]);
    }

    const invertedRange = validateTaskFields({
      ...base,
      startTime: '18:00',
      endTime: '17:00',
    });
    expect(invertedRange.ok).toBe(false);
    if (!invertedRange.ok) {
      expect(invertedRange.issues[0]).toEqual({
        field: 'endTime',
        code: 'END_TIME_NOT_AFTER_START_TIME',
        message:
          'Время окончания должно быть позже времени начала (в пределах одного дня).',
      });
    }
  });
});

describe('assertValidTaskFields', () => {
  it('возвращает нормализованные поля при валидном вводе', () => {
    expect(assertValidTaskFields({ title: ' A ', kind: 'one_off' }).title).toBe(
      'A',
    );
  });

  it('бросает TaskValidationError с перечнем ошибок', () => {
    try {
      assertValidTaskFields({
        title: ' ',
        kind: 'one_off',
        startTime: '10:00',
        endTime: '10:00',
      });
      expect.unreachable('ожидалась ошибка валидации');
    } catch (error) {
      expect(error).toBeInstanceOf(TaskValidationError);
      if (error instanceof TaskValidationError) {
        expect(error.issues.map((issue) => issue.code)).toEqual([
          'TITLE_EMPTY',
          'END_TIME_NOT_AFTER_START_TIME',
        ]);
        expect(error.name).toBe('TaskValidationError');
      }
    }
  });
});

describe('assertValidDateString', () => {
  it('не бросает для корректной даты', () => {
    expect(() => assertValidDateString('2026-12-29')).not.toThrow();
  });

  it('бросает TaskValidationError для некорректной даты', () => {
    expect(() => assertValidDateString('29.12.2026')).toThrow(
      TaskValidationError,
    );
  });
});
