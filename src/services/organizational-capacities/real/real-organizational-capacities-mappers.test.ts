import { describe, expect, it } from 'vitest';

import {
  lessonLevelFromTitle,
  nestDaysToSelectedDays,
  nestStructureForCapacityKind,
  parseGeneralProfessorCapacity,
  parseNestProfessorCapacity,
  parseNestSemesterBundle,
  selectedDaysToNestDays,
  sortSemesterBundlesNewestFirst,
  termTitleFromBundle,
  toCapacityCourseFromLesson,
  toWriteDto,
} from './real-organizational-capacities-mappers';

type SortableBundle = Parameters<typeof sortSemesterBundlesNewestFirst>[0][number];

function bundle(
  id: string,
  academicYear: string,
  season: SortableBundle['season']
): SortableBundle {
  return { id, academicYear, season, structure: 'semester' };
}

describe('real organizational capacity mappers', () => {
  it('sorts semester bundles newest first by academic year, then season', () => {
    const sorted = sortSemesterBundlesNewestFirst([
      bundle('a', '1404-1405', 'two'),
      bundle('b', '۱۴۰۵-۱۴۰۶', 'one'),
      bundle('c', '1404-1405', 'summer'),
      bundle('d', '1405-1406', 'two'),
      bundle('e', '1404-1405', 'one'),
    ]);
    expect(sorted.map((row) => row.id)).toEqual(['d', 'b', 'c', 'a', 'e']);
  });

  it('treats the later row as newer when year and season are identical, without mutating the input', () => {
    const input = [
      bundle('first', '1405-1406', 'one'),
      bundle('second', '1405-1406', 'one'),
    ];
    expect(sortSemesterBundlesNewestFirst(input).map((row) => row.id)).toEqual([
      'second',
      'first',
    ]);
    expect(input.map((row) => row.id)).toEqual(['first', 'second']);
  });

  it('maps capacity kind to semesters_all structure', () => {
    expect(nestStructureForCapacityKind('internship')).toBe('semester');
    expect(nestStructureForCapacityKind('apprenticeship')).toBe('podmani');
  });

  it('maps nest day 0–5 to a single weekday', () => {
    expect(nestDaysToSelectedDays([0, 1])).toEqual(['sat']);
    expect(nestDaysToSelectedDays([5])).toEqual(['thu']);
    expect(nestDaysToSelectedDays([])).toEqual([]);
    expect(selectedDaysToNestDays(['tue'])).toEqual([3]);
  });

  it('parses lesson level from persian title', () => {
    expect(lessonLevelFromTitle('کارورزی ۲')).toBe(2);
    expect(lessonLevelFromTitle('درس')).toBe(1);
  });

  it('parses semesters_all bundle and professor-capacity row', () => {
    const bundle = parseNestSemesterBundle({
      id: '6a96bc5ec0dbacb9d068188b',
      season: 'one',
      structure: 'podmani',
      academicYears: '۱۴۰۵ -۱۴۰7',
      lessons: [
        {
          id: '6a96bc5ec0dbacb9d068188c',
          title: 'کارورزی ۱',
          capacity: 30,
          days: [0],
        },
      ],
    });
    expect(bundle?.id).toBe('6a96bc5ec0dbacb9d068188b');
    expect(bundle?.lessons).toHaveLength(1);
    expect(termTitleFromBundle(bundle!)).toContain('پودمان اول');

    const row = parseNestProfessorCapacity({
      professorId: 'prof-1',
      lessonId: '6a96bc5ec0dbacb9d068188c',
      semesterId: '6a96bc5ec0dbacb9d068188b',
      days: [1],
      capacity: 14,
    });
    expect(row?.capacity).toBe(14);
  });

  it('builds a new course when GET is empty and a write dto from draft', () => {
    const course = toCapacityCourseFromLesson({
      lesson: {
        id: 'lesson-1',
        title: 'کارورزی ۱',
        capacity: 30,
        days: [0],
      },
      kind: 'internship',
      maxCapacity: 15,
      row: null,
    });
    expect(course.existsOnServer).toBe(false);
    expect(course.total).toBe(0);
    expect(course.selectedDays).toEqual([]);

    const dto = toWriteDto({
      professorId: 'prof-1',
      semesterId: 'sem-1',
      course: { ...course, total: 12, selectedDays: ['mon'] },
      maxCapacity: 15,
    });
    expect(dto).toEqual({
      professorId: 'prof-1',
      lessonId: 'lesson-1',
      semesterId: 'sem-1',
      days: [2],
      capacity: 12,
    });
  });

  it('marks lessons as inactive when the Nest lesson is archived', () => {
    const course = toCapacityCourseFromLesson({
      lesson: {
        id: 'lesson-1',
        title: 'کارورزی ۱',
        status: false,
      },
      kind: 'internship',
      maxCapacity: 15,
      row: null,
    });

    expect(course.isActive).toBe(false);
  });

  it('clamps existing capacity to generalProfessorCapacity', () => {
    const course = toCapacityCourseFromLesson({
      lesson: { id: 'lesson-1', title: 'کارورزی ۱', capacity: 30 },
      kind: 'internship',
      maxCapacity: 15,
      row: {
        professorId: 'prof-1',
        lessonId: 'lesson-1',
        semesterId: 'sem-1',
        days: [0],
        capacity: 40,
      },
    });
    expect(course.existsOnServer).toBe(true);
    expect(course.total).toBe(15);
    expect(parseGeneralProfessorCapacity({ generalProfessorCapacity: 20 })).toBe(
      20
    );
  });
});
