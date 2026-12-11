import { describe, expect, it } from 'vitest';

import type { NestDashboardCountsDto } from '@/types/nest-users';

import {
  buildDashboardCountCards,
  dashboardCountCardIdsForRole,
  hasDashboardCountCards,
  mergeDashboardCounts,
} from './dashboard-count-cards';

function dto(
  places: Partial<NestDashboardCountsDto['places']> = {},
  roles: Partial<NestDashboardCountsDto['roles']> = {}
): NestDashboardCountsDto {
  return {
    places: {
      educationalDistricts: 0,
      cities: 0,
      provinces: 0,
      universities: 0,
      degrees: 0,
      schools: 0,
      ...places,
    },
    roles: {
      mentor: 0,
      trainee: 0,
      student: 0,
      schoolDistrict: 0,
      schoolAdmin: 0,
      teacher: 0,
      organizationCenter: 0,
      universityProvince: 0,
      university: 0,
      ...roles,
    },
  };
}

describe('dashboardCountCardIdsForRole', () => {
  it('هر نقش فقط کارت‌های خودش را دارد و دانشجو/مهارت‌آموز جدا هستند', () => {
    expect(dashboardCountCardIdsForRole('provincial_university')).toEqual([
      'universities',
      'mentors',
      'students',
      'trainees',
    ]);
    expect(dashboardCountCardIdsForRole('mentor_teacher')).toEqual([
      'students',
      'trainees',
    ]);
    expect(dashboardCountCardIdsForRole('school_principal')).toEqual([
      'teachers',
      'students',
      'trainees',
    ]);
  });

  it('نقش‌های بدون کارت شمارنده کارتی ندارند', () => {
    expect(hasDashboardCountCards('regional_edu_admin')).toBe(true);
    expect(hasDashboardCountCards('super_admin' as never)).toBe(false);
  });
});

describe('buildDashboardCountCards', () => {
  it('بدون پاسخ سرور کارتی نمی‌سازد', () => {
    expect(buildDashboardCountCards('regional_edu_admin', null)).toEqual([]);
    expect(buildDashboardCountCards('regional_edu_admin', undefined)).toEqual(
      []
    );
  });

  it('مقدارها را از places و roles می‌خواند و فیلد خراب را صفر می‌کند', () => {
    const data = dto({ schools: 12 }, { teacher: 7, student: 30, trainee: 5 });
    (data.roles as { teacher: unknown }).teacher = 'x';
    const cards = buildDashboardCountCards('regional_edu_admin', data);
    expect(cards.map((c) => [c.id, c.value])).toEqual([
      ['schools', 12],
      ['teachers', 0],
      ['students', 30],
      ['trainees', 5],
    ]);
  });
});

describe('mergeDashboardCounts', () => {
  it('دانشجو از ترم و مهارت‌آموز از پودمان می‌آید', () => {
    const merged = mergeDashboardCounts({
      term: dto({ schools: 4 }, { student: 10, trainee: 99, teacher: 3 }),
      module: dto({ schools: 4 }, { student: 77, trainee: 6, teacher: 3 }),
    });
    expect(merged?.roles.student).toBe(10);
    expect(merged?.roles.trainee).toBe(6);
    expect(merged?.roles.teacher).toBe(3);
    expect(merged?.places.schools).toBe(4);
  });

  it('نوعی که نیم‌سال باز ندارد صفر می‌شود', () => {
    const onlyTerm = mergeDashboardCounts({
      term: dto({}, { student: 10, trainee: 50 }),
      module: null,
    });
    expect(onlyTerm?.roles.student).toBe(10);
    expect(onlyTerm?.roles.trainee).toBe(0);

    const onlyModule = mergeDashboardCounts({
      term: null,
      module: dto({}, { student: 50, trainee: 6 }),
    });
    expect(onlyModule?.roles.student).toBe(0);
    expect(onlyModule?.roles.trainee).toBe(6);
  });

  it('هیچ پاسخی نباشد null می‌دهد', () => {
    expect(mergeDashboardCounts({ term: null, module: null })).toBeNull();
  });
});
