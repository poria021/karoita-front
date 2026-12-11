'use client';

import type { CSSProperties } from 'react';

import type { UserRole } from '@/types/auth';

import { WorkbenchDashboardCountCards } from './WorkbenchDashboardCountCards';

export type WorkbenchRegionalCountsBoxProps = {
  /** پیش‌فرض: آموزش و پرورش منطقه (تنها نقشی که این باکس را دارد). */
  role?: UserRole;
  /**
   * ستون باریک تبلیغ دسکتاپ: کارت‌ها از md به بالا زیر هم.
   * موبایل (تمام‌عرض) کنار هم.
   */
  stacked?: boolean;
  className?: string;
  style?: CSSProperties;
};

/**
 * «آمار منطقه» — میز کار آموزش و پرورش منطقه: مدارس، معلمان، دانشجو و مهارت‌آموز
 * از `GET /users/dashboard/counts`.
 */
export function WorkbenchRegionalCountsBox({
  role = 'regional_edu_admin',
  stacked = false,
  className,
  style,
}: WorkbenchRegionalCountsBoxProps) {
  return (
    <WorkbenchDashboardCountCards
      role={role}
      label="آمار منطقه"
      stacked={stacked}
      className={className}
      style={style}
    />
  );
}
