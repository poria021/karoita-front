'use client';

import { useQuery } from '@tanstack/react-query';

import { DASHBOARD_QUERY } from '@/lib/dashboard-query-keys';
import { QUERY_STALE_MS } from '@/lib/query-stale';
import { isForbiddenError } from '@/services/api-error';
import { usersApi } from '@/services/users/users.api';
import type { UserRole } from '@/types/auth';

import {
  buildDashboardCountCards,
  hasDashboardCountCards,
  mergeDashboardCounts,
  type DashboardCountCard,
} from '../lib/dashboard-count-cards';
import { loadOpenSemesters, type OpenSemester } from './openSemesters';

export type DashboardCountCardsState = {
  isLoading: boolean;
  isError: boolean;
  isForbidden: boolean;
  /** هیچ نیم‌سال بازی نیست؛ بدون `semesterId` بک‌اند ۴۲۲ می‌دهد پس درخواستی نرفته. */
  noOpenSemester: boolean;
  /** فقط کارت‌های همین نقش، به ترتیب نمایش. */
  cards: DashboardCountCard[];
};

function semesterIdOf(
  open: readonly OpenSemester[] | undefined,
  kind: OpenSemester['kind']
): string {
  return open?.find((item) => item.kind === kind)?.semester.id ?? '';
}

/**
 * `GET /users/dashboard/counts?semesterId=` برای میز کار دانشگاه استانی، مدیر دانشکده،
 * آموزش و پرورش منطقه، مدیر مدرسه، استاد راهنما و معلم راهنما.
 * - فقط `semesterId` می‌رود؛ محدودهٔ استان/دانشکده/منطقه/مدرسه را بک‌اند از توکن می‌گیرد.
 * - دانشجو از نیم‌سال ترمیِ باز و مهارت‌آموز از پودمانِ باز می‌آید (دو درخواست موازی).
 * - شناسهٔ نیم‌سال‌ها در کلید کوئری است؛ با عوض‌شدن نیم‌سال دوباره گرفته می‌شود.
 * همهٔ باکس‌های یک پنل یک کلید را مشترک می‌خوانند، پس فقط یک بار از سرور می‌آید.
 */
export function useDashboardCountCards(
  role: UserRole
): DashboardCountCardsState {
  const enabled = hasDashboardCountCards(role);

  const semestersQuery = useQuery({
    queryKey: DASHBOARD_QUERY.dashboardOpenSemesters,
    queryFn: loadOpenSemesters,
    enabled,
    staleTime: QUERY_STALE_MS.module,
    retry: false,
  });

  const termId = semesterIdOf(semestersQuery.data, 'semester');
  const moduleId = semesterIdOf(semestersQuery.data, 'podmani');
  const hasSemester = Boolean(termId || moduleId);

  const countsQuery = useQuery({
    queryKey: DASHBOARD_QUERY.dashboardCountCards(role, termId, moduleId),
    queryFn: async () => {
      const [term, module] = await Promise.all([
        termId ? usersApi.dashboardCounts({ semesterId: termId }) : null,
        moduleId ? usersApi.dashboardCounts({ semesterId: moduleId }) : null,
      ]);
      return mergeDashboardCounts({ term, module });
    },
    enabled: enabled && semestersQuery.isSuccess && hasSemester,
    staleTime: QUERY_STALE_MS.module,
  });

  if (!enabled) {
    return {
      isLoading: false,
      isError: false,
      isForbidden: false,
      noOpenSemester: false,
      cards: [],
    };
  }

  if (semestersQuery.isSuccess && !hasSemester) {
    return {
      isLoading: false,
      isError: false,
      isForbidden: false,
      noOpenSemester: true,
      cards: [],
    };
  }

  const dto = countsQuery.data ?? null;
  return {
    isLoading:
      semestersQuery.isPending || (hasSemester && countsQuery.isPending),
    isError: semestersQuery.isError || countsQuery.isError,
    isForbidden:
      isForbiddenError(semestersQuery.error) ||
      isForbiddenError(countsQuery.error),
    noOpenSemester: false,
    cards: buildDashboardCountCards(role, dto),
  };
}
