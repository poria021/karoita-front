'use client';

import { useMemo, type CSSProperties } from 'react';

import { KvEmptyState } from '@/components/shared/KvEmptyState';
import { KvTypography } from '@/components/shared/KvTypography';
import { ReportCompareCharts } from '@/features/karvita/reports/components/ReportCompareCharts';
import { cn } from '@/lib/utils';
import { workbenchBoxToneClass } from '@/lib/workbench-grid';
import type { LessonReportFilter } from '@/services/reports/real/lesson-reports.api';
import type { UserRole } from '@/types/auth';
import type { ReportCompareItem } from '@/types/reports';
import { toPersianDigits } from '@/utils/persianDigits';

import { useDashboardCourseGradeAverages } from '../hooks/useDashboardCourseGradeAverages';
import {
  COURSE_BAR_BASE_COLOR,
  COURSE_GRADE_MAX,
} from '../lib/course-grade-averages';
import { WorkbenchBoxBusy } from './WorkbenchBoxBusy';
import { WorkbenchUnavailableNote } from './WorkbenchUnavailableNote';

const METRIC_KEY = 'average';
const Y_TICKS = [0, 5, 10, 15, 20];
/** تُن‌های همین رنگ برند — سایت رسمی است؛ تنوعِ رنگیِ دسته‌ایِ قبلی را نمی‌خواهیم. */
const BRAND_BAR_COLOR = COURSE_BAR_BASE_COLOR;

function formatAverage(value: number): string {
  return toPersianDigits(Math.round(value * 10) / 10);
}

export type DashboardCourseAveragesChartProps = LessonReportFilter & {
  role: UserRole;
  className?: string;
  style?: CSSProperties;
};

/**
 * «میانگین نمرهٔ دروس» — داده از `GET /reports/lessons/average-scores`
 * (معلم راهنما، مدیر مدرسه، استاد راهنما). هر آیتم یک میله است:
 * `title` روی محور، `averageScore` ارتفاع میله (از ۲۰)؛ میانگین بر پایهٔ نمرهٔ جاری
 * فراگیران حساب می‌شود و در طول ترم با ثبت هر نمره به‌روز می‌شود.
 * `null` یعنی در آن درس هنوز هیچ نمره‌ای ثبت نشده و میله خالی و بدون عدد می‌ماند.
 * اگر `data` خالی باشد یا همهٔ درس‌ها `null` باشند، به‌جای نمودار، حالت خالی نشان داده می‌شود.
 * `semesterId` / `structure` اختیاری‌اند؛ با تغییرشان همان درخواست دوباره زده می‌شود.
 * نمودار را همان `ReportCompareCharts` (نمودار صفحهٔ مقایسه) می‌کشد.
 */
export function DashboardCourseAveragesChart({
  role,
  semesterId,
  structure,
  className,
  style,
}: DashboardCourseAveragesChartProps) {
  const { isLoading, isError, isForbidden, courses } = useDashboardCourseGradeAverages(
    role,
    { semesterId, structure }
  );

  const items = useMemo<ReportCompareItem[]>(
    () =>
      courses.map((course, index) => {
        // بدون کلید = مقدار ندارد؛ نمودار آن را null می‌بیند (میلهٔ خالی، بدون عدد).
        const metrics: Record<string, number> = {};
        if (course.averageScore !== null) {
          metrics[METRIC_KEY] = course.averageScore;
        }
        return {
          id: `lesson-${index}`,
          name: course.title,
          metrics,
          info:
            course.averageScore === null
              ? [{ label: 'میانگین', value: 'هنوز نمره‌ای ثبت نشده' }]
              : [],
        };
      }),
    [courses]
  );

  // درس هست ولی هیچ‌کدام میانگین عددی ندارند → نمودار فقط میله‌های خالی می‌کشد؛
  // در این حالت باید حالت خالی نشان داد، نه نمودار بی‌محتوا.
  const hasScores = courses.some((course) => course.averageScore !== null);

  if (isLoading || isError || !hasScores) {
    // همان الگوی باکس‌های میز کار: حالت خالی/خطا = حاشیهٔ خط‌چین؛ در حال بارگذاری = باکس عادی.
    const isEmpty = !isLoading;
    return (
      <div className={className} style={style}>
        <section
          aria-labelledby="dashboard-course-averages-title"
          className={cn(
            'relative flex h-full min-h-[18rem] min-w-0 flex-1 flex-col gap-kv-pair overflow-hidden rounded-kv-shell border px-kv-group py-kv-group',
            workbenchBoxToneClass(isEmpty)
          )}
        >
          <header className="flex shrink-0 flex-col">
            <KvTypography
              variant="subtitle"
              as="h3"
              id="dashboard-course-averages-title"
              className="min-w-0 truncate"
            >
              میانگین نمرهٔ دروس
            </KvTypography>
          </header>
          {isLoading ? (
            <WorkbenchBoxBusy
              label="در حال بارگذاری میانگین نمرهٔ دروس"
              className="min-h-0"
            />
          ) : isError ? (
            <WorkbenchUnavailableNote forbidden={isForbidden} />
          ) : (
            <KvEmptyState
              title={
                courses.length === 0
                  ? 'هنوز درسی برای نمایش میانگین نمره وجود ندارد.'
                  : 'هنوز برای دروس نمره‌ای ثبت نشده است.'
              }
              className="min-h-0 flex-1"
            />
          )}
        </section>
      </div>
    );
  }

  return (
    <div className={className} style={style}>
      <ReportCompareCharts
        items={items}
        metrics={[METRIC_KEY]}
        metricKey={METRIC_KEY}
        metricTitles={{ [METRIC_KEY]: 'میانگین نمره' }}
        title="میانگین نمرهٔ دروس"
        yDomain={[0, COURSE_GRADE_MAX]}
        yTicks={Y_TICKS}
        formatValue={formatAverage}
        barSize={28}
        chartHeight={170}
        fillHeight
        brandToneBase={BRAND_BAR_COLOR}
        flat
      />
    </div>
  );
}
