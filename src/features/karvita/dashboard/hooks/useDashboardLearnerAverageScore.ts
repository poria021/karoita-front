'use client';

import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';

import { DASHBOARD_QUERY } from '@/lib/dashboard-query-keys';
import { QUERY_STALE_MS } from '@/lib/query-stale';
import { isForbiddenError } from '@/services/api-error';
import {
  combineLearnerAverageScores,
  EMPTY_LEARNER_AVERAGE_SCORE,
  fetchLearnerAverageScore,
  type LearnerAverageScore,
} from '@/services/reports/real/learner-average-score.api';
import type { UserRole } from '@/types/auth';

import { useReportSemesterFilters } from './useReportSemesterFilters';

export type DashboardLearnerAverageScoreState = {
  isLoading: boolean;
  isError: boolean;
  isForbidden: boolean;
  /** یک عدد برای باکس؛ `averageScore: null` یعنی هنوز نمره‌ای ثبت نشده. */
  summary: LearnerAverageScore;
};

/**
 * باکس نمرات میز کار (فراگیران / مدرسه / منطقه / دانشکده / استان) —
 * `GET /reports/learners/average-score`. نقش از توکن خوانده می‌شود و محدوده
 * سمت سرور است. سرور بدون `semesterId` همهٔ نیم‌سال‌ها را جمع می‌زند، پس مثل
 * «میانگین نمرهٔ دروس» ترم جاری هر مسیر (ترمی/پودمانی) را می‌فرستیم و پاسخ‌ها
 * در یک میانگین وزنی یکی می‌شوند.
 */
export function useDashboardLearnerAverageScore(
  role: UserRole
): DashboardLearnerAverageScoreState {
  const semesterFilters = useReportSemesterFilters(role);

  const queries = useQueries({
    queries: semesterFilters.filters.map((item) => ({
      queryKey: DASHBOARD_QUERY.learnerAverageScore(
        role,
        item.semesterId ?? '',
        item.structure ?? ''
      ),
      queryFn: () =>
        fetchLearnerAverageScore({
          semesterId: item.semesterId || undefined,
          structure: item.structure,
        }),
      staleTime: QUERY_STALE_MS.module,
    })),
  });

  const dataKey = queries.map((query) => query.dataUpdatedAt).join('|');
  const summary = useMemo(() => {
    void dataKey;
    const parts = queries.flatMap((query) => (query.data ? [query.data] : []));
    return parts.length > 0
      ? combineLearnerAverageScores(parts)
      : EMPTY_LEARNER_AVERAGE_SCORE;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `dataKey` همان داده‌هاست
  }, [dataKey]);

  const isLoading =
    semesterFilters.isPending || queries.some((query) => query.isPending);
  const isError =
    semesterFilters.isError ||
    (queries.some((query) => query.isError) &&
      queries.every((query) => !query.data));

  return {
    isLoading,
    isError,
    isForbidden: queries.some((query) => isForbiddenError(query.error)),
    summary,
  };
}
