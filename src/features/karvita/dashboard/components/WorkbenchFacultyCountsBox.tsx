'use client';

import type { CSSProperties } from 'react';

import type { UserRole } from '@/types/auth';

import { WorkbenchDashboardCountCards } from './WorkbenchDashboardCountCards';

export type WorkbenchFacultyCountsBoxProps = {
  role: UserRole;
  /**
   * ستون باریک تبلیغ دسکتاپ: کارت‌ها از md به بالا زیر هم.
   * موبایل (تمام‌عرض) کنار هم.
   */
  stacked?: boolean;
  className?: string;
  style?: CSSProperties;
};

/**
 * «آمار دانشکده / دانشگاه» — از `GET /users/dashboard/counts`.
 * - دانشگاه استانی: دانشکده‌ها، اساتید، دانشجو، مهارت‌آموز.
 * - مدیر دانشکده: اساتید، دانشجو، مهارت‌آموز، مدارس.
 */
export function WorkbenchFacultyCountsBox({
  role,
  stacked = false,
  className,
  style,
}: WorkbenchFacultyCountsBoxProps) {
  const scopeLabel =
    role === 'provincial_university' ? 'دانشگاه' : 'دانشکده';
  return (
    <WorkbenchDashboardCountCards
      role={role}
      label={`آمار ${scopeLabel}`}
      stacked={stacked}
      className={className}
      style={style}
    />
  );
}
