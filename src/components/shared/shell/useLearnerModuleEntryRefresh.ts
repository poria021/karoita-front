'use client';

import { useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';

import { DASHBOARD_QUERY } from '@/lib/dashboard-query-keys';
import { moduleKeyForPath } from '@/lib/module-entry';

/** کوئری‌های مشترکی که سایدبار/شِل همیشه mount نگه می‌دارد. */
const SHELL_ENROLLMENT_QUERY_SUFFIXES = [
  'open-course-selection',
  'by-semester',
] as const;

/**
 * دانشجو / مهارت‌آموز: پروژه real-time نیست و سرور داده‌ای push نمی‌کند، پس
 * «ورود به یک ماژول» نقطهٔ طبیعی تازه‌سازی است.
 *
 * - ورود از ماژول دیگر (کلیک روی آیتم دیگر سایدبار): کش انتخاب واحد کهنه علامت می‌خورد؛
 *   صفحهٔ ماژول موقع mount دوباره می‌گیرد، و کوئری‌های همیشه‌mount شِل (سایدبار) همان لحظه refetch می‌شوند.
 * - کلیک دوباره روی همان ماژول، یا جابه‌جایی بین زیرصفحه‌هایش (مثل جزوات ↔ گزارش‌ها):
 *   هیچ refetch‌ای نیست؛ فقط کوئری‌هایی که هنوز داده ندارند اجرا می‌شوند.
 *
 * `useLayoutEffect`: effect والد قبل از subscribe شدن observerهای فرزندان (useEffect) اجرا می‌شود،
 * پس صفحه با mount شدن، کش کهنه را می‌بیند و فقط یک درخواست می‌زند.
 */
export function useLearnerModuleEntryRefresh(role: string | undefined): void {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const previousModule = useRef<string | null>(null);
  const isLearner = role === 'student' || role === 'skill_learner';

  useLayoutEffect(() => {
    if (!isLearner) {
      previousModule.current = null;
      return;
    }
    const current = moduleKeyForPath(pathname);
    const previous = previousModule.current;
    previousModule.current = current;
    if (previous === null || previous === current) return;

    void queryClient.invalidateQueries({
      queryKey: DASHBOARD_QUERY.internshipEnrollment,
      refetchType: 'none',
    });
    for (const suffix of SHELL_ENROLLMENT_QUERY_SUFFIXES) {
      void queryClient.refetchQueries({
        queryKey: [...DASHBOARD_QUERY.internshipEnrollment, suffix],
        type: 'active',
      });
    }
  }, [isLearner, pathname, queryClient]);
}
