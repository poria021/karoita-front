import type { UserRole } from '@/types/auth';
import type { NestDashboardCountsDto } from '@/types/nest-users';

import { count } from './dashboard-counts';

/**
 * کارت‌های شمارندهٔ میز کار هر نقش — فقط از `GET /users/dashboard/counts`.
 * دانشجو و مهارت‌آموز همیشه دو کارت جدا هستند و هیچ‌وقت در یک عدد «فراگیران» جمع نمی‌شوند.
 */
export type DashboardCountCardId =
  | 'universities'
  | 'mentors'
  | 'schools'
  | 'teachers'
  | 'students'
  | 'trainees';

export type DashboardCountCard = {
  id: DashboardCountCardId;
  label: string;
  value: number;
};

const CARD_LABEL: Record<DashboardCountCardId, string> = {
  universities: 'دانشکده‌ها',
  mentors: 'اساتید',
  schools: 'مدارس',
  teachers: 'معلمان',
  students: 'دانشجو',
  trainees: 'مهارت‌آموز',
};

/**
 * فقط همین کارت‌ها برای هر نقش نشان داده می‌شوند؛ فیلدهای دیگر در پاسخ صفرند و رندر نمی‌شوند.
 * سازمان مرکزی / ادمین / مدیر ارشد اینجا نیستند: داشبورد کامل قبلی را نگه می‌دارند.
 */
const CARDS_BY_ROLE: Partial<
  Record<UserRole, readonly DashboardCountCardId[]>
> = {
  // دانشگاه استانی
  provincial_university: ['universities', 'mentors', 'students', 'trainees'],
  // مدیر دانشکده
  faculty_role: ['mentors', 'students', 'trainees', 'schools'],
  // آموزش و پرورش منطقه
  regional_edu_admin: ['schools', 'teachers', 'students', 'trainees'],
  // مدیر مدرسه
  school_principal: ['teachers', 'students', 'trainees'],
  // معلم راهنما
  mentor_teacher: ['students', 'trainees'],
  // استاد راهنما
  supervisor_professor: ['schools', 'students', 'trainees'],
};

const NO_CARDS: readonly DashboardCountCardId[] = [];

export function dashboardCountCardIdsForRole(
  role: UserRole
): readonly DashboardCountCardId[] {
  return CARDS_BY_ROLE[role] ?? NO_CARDS;
}

export function hasDashboardCountCards(role: UserRole): boolean {
  return dashboardCountCardIdsForRole(role).length > 0;
}

function valueFor(id: DashboardCountCardId, dto: NestDashboardCountsDto): number {
  switch (id) {
    case 'universities':
      return count(dto.places?.universities);
    case 'schools':
      return count(dto.places?.schools);
    case 'mentors':
      return count(dto.roles?.mentor);
    case 'teachers':
      return count(dto.roles?.teacher);
    case 'students':
      return count(dto.roles?.student);
    case 'trainees':
      return count(dto.roles?.trainee);
    default: {
      const _exhaustive: never = id;
      return _exhaustive;
    }
  }
}

export function buildDashboardCountCards(
  role: UserRole,
  dto: NestDashboardCountsDto | null | undefined
): DashboardCountCard[] {
  if (!dto) return [];
  return dashboardCountCardIdsForRole(role).map((id) => ({
    id,
    label: CARD_LABEL[id],
    value: valueFor(id, dto),
  }));
}

/**
 * پاسخ‌های `dashboard/counts` به‌تفکیک نیم‌سال بازِ هر نوع؛ `null` یعنی آن نوع
 * نیم‌سال بازی ندارد و درخواستی برایش فرستاده نشده.
 */
export type DashboardCountsBySemester = {
  term: NestDashboardCountsDto | null;
  module: NestDashboardCountsDto | null;
};

/**
 * بک‌اند فقط یک `semesterId` می‌گیرد و فقط `roles.student` / `roles.trainee` به آن
 * وابسته‌اند؛ مکان‌ها و بقیهٔ نقش‌ها از نیم‌سال مستقل‌اند.
 * پس دانشجو از پاسخ نیم‌سال ترمی و مهارت‌آموز از پاسخ پودمان می‌آید (نوعی که نیم‌سال
 * بازی ندارد صفر می‌شود، نه «همهٔ نیم‌سال‌ها») و بقیه از هر پاسخی که هست.
 */
export function mergeDashboardCounts(
  bySemester: DashboardCountsBySemester
): NestDashboardCountsDto | null {
  const base = bySemester.term ?? bySemester.module;
  if (!base) return null;
  return {
    places: base.places,
    roles: {
      ...base.roles,
      student: count(bySemester.term?.roles?.student),
      trainee: count(bySemester.module?.roles?.trainee),
    },
  };
}
