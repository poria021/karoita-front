'use client';

import type { CSSProperties } from 'react';

import type { UserRole } from '@/types/auth';

import { WorkbenchDashboardCountCards } from './WorkbenchDashboardCountCards';

export type WorkbenchLearnerCountsBoxProps = {
  role: UserRole;
  /** کارت‌ها زیر هم و تمام‌عرض (ستون باریک تبلیغ)؛ پیش‌فرض کنار هم. */
  stacked?: boolean;
  className?: string;
  style?: CSSProperties;
};

const LABEL_BY_ROLE: Partial<Record<UserRole, string>> = {
  school_principal: 'آمار مدرسه',
  supervisor_professor: 'آمار استاد راهنما',
  mentor_teacher: 'تعداد فراگیران',
};

/**
 * کارت‌های شمارندهٔ پنل‌های ارزیابی از `GET /users/dashboard/counts`:
 * - مدیر مدرسه: معلمان، دانشجو، مهارت‌آموز.
 * - استاد راهنما: مدارس، دانشجو، مهارت‌آموز.
 * - معلم راهنما: دانشجو، مهارت‌آموز.
 * دانشجو و مهارت‌آموز همیشه دو کارت جدا هستند (هرگز یک عدد «فراگیران» نمی‌شوند).
 */
export function WorkbenchLearnerCountsBox({
  role,
  stacked = false,
  className,
  style,
}: WorkbenchLearnerCountsBoxProps) {
  return (
    <WorkbenchDashboardCountCards
      role={role}
      label={LABEL_BY_ROLE[role] ?? 'تعداد فراگیران'}
      stacked={stacked}
      className={className}
      style={style}
    />
  );
}
