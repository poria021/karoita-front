'use client';

import type { CSSProperties } from 'react';

import { KvEmptyState } from '@/components/shared/KvEmptyState';
import { KvTypography } from '@/components/shared/KvTypography';
import { cn } from '@/lib/utils';
import { workbenchBoxToneClass } from '@/lib/workbench-grid';
import type { UserRole } from '@/types/auth';
import { formatScore } from '@/utils/formatScore';
import { toPersianDigits } from '@/utils/persianDigits';

import { useDashboardLearnerAverageScore } from '../hooks/useDashboardLearnerAverageScore';
import { WorkbenchBoxBusy } from './WorkbenchBoxBusy';
import { WorkbenchUnavailableNote } from './WorkbenchUnavailableNote';

export type WorkbenchStudentGradesCardProps = {
  role: UserRole;
  className?: string;
  style?: CSSProperties;
  /**
   * ارتفاع کوتاه‌تر برای ستون تبلیغ دانشکده / منطقه — زیر تبلیغ و بالای آمار.
   */
  compact?: boolean;
};

/** عنوان باکس بر اساس نقش پنل. */
const ROLE_TITLES: Partial<Record<UserRole, string>> = {
  supervisor_professor: 'نمره استاد',
  mentor_teacher: 'نمره معلم',
  school_principal: 'نمره مدرسه',
  regional_edu_admin: 'نمره منطقه',
  faculty_role: 'نمره دانشکده',
  provincial_university: 'نمره دانشگاه',
};

const FALLBACK_TITLE = 'نمرات فراگیران';

/**
 * کارت نمرات میز کار (عنوان بر اساس نقش: استاد / معلم / مدرسه / منطقه / دانشکده / دانشگاه):
 * یک عدد — میانگین نمرهٔ نهایی (از ۲۰) فراگیرانِ همان محدوده در ترم جاری —
 * از `GET /reports/learners/average-score`؛ محدوده را سرور از نقش کاربر می‌گیرد.
 */
export function WorkbenchStudentGradesCard({
  role,
  className,
  style,
  compact = false,
}: WorkbenchStudentGradesCardProps) {
  const { isLoading, isError, isForbidden, summary } =
    useDashboardLearnerAverageScore(role);
  const { averageScore, learnerCount } = summary;
  const isEmpty = isError || (!isLoading && averageScore === null);
  const title = ROLE_TITLES[role] ?? FALLBACK_TITLE;

  return (
    <section
      aria-labelledby="dashboard-student-grades-card-title"
      style={style}
      className={cn(
        'relative flex min-w-0 flex-col gap-kv-pair overflow-hidden rounded-kv-shell border px-kv-group py-kv-group',
        compact ? 'min-h-0 max-h-[14rem]' : 'h-full min-h-[18rem]',
        workbenchBoxToneClass(isEmpty),
        className
      )}
    >
      <header className="flex shrink-0 flex-col">
        <KvTypography
          variant="subtitle"
          as="h3"
          id="dashboard-student-grades-card-title"
          className="min-w-0 truncate"
        >
          {title}
        </KvTypography>
        <KvTypography variant="caption" tone="muted" as="p">
          بر اساس میانگین نمرات فراگیران
        </KvTypography>
      </header>

      {isError ? (
        <WorkbenchUnavailableNote forbidden={isForbidden} />
      ) : isLoading ? (
        <WorkbenchBoxBusy
          label="در حال بارگذاری نمرات فراگیران"
          className="min-h-0"
        />
      ) : averageScore === null ? (
        <KvEmptyState
          title="هنوز نمره‌ای برای نمایش نیست."
          className="min-h-0 flex-1"
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-kv-pair text-center">
          <span className="flex items-baseline gap-1.5">
            <span className="font-sans text-4xl font-black leading-none tabular-nums text-kv-text">
              {formatScore(averageScore)}
            </span>
            <span className="text-xs leading-none text-kv-text-faint">
              از ۲۰
            </span>
          </span>
          <KvTypography variant="caption" tone="muted" as="p">
            میانگین نمرهٔ {toPersianDigits(learnerCount)} فراگیر
          </KvTypography>
        </div>
      )}
    </section>
  );
}
