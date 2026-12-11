'use client';

import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import type { CSSProperties } from 'react';

import { KvTypography } from '@/components/shared/KvTypography';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types/auth';
import { faIcons } from '@/utils/iconMap';

import { useDashboardCountCards } from '../hooks/useDashboardCountCards';
import type { DashboardCountCardId } from '../lib/dashboard-count-cards';
import { WorkbenchBoxBusy } from './WorkbenchBoxBusy';
import { WorkbenchCountCard } from './WorkbenchCountCard';
import { workbenchErrorText } from './WorkbenchUnavailableNote';

const CARD_ICON: Record<DashboardCountCardId, IconDefinition> = {
  universities: faIcons.university,
  mentors: faIcons.chalkboardUser,
  schools: faIcons.school,
  teachers: faIcons.userTie,
  students: faIcons.graduationCap,
  trainees: faIcons.screwdriverWrench,
};

/** ۳ کارت یک ردیف؛ ۱ و ۲ و ۴ کارت دو ستونه (۴ کارت = ۲×۲). */
function columnsClass(cardCount: number): string {
  if (cardCount === 3) return 'grid-cols-3';
  if (cardCount === 1) return 'grid-cols-1';
  return 'grid-cols-2';
}

export type WorkbenchDashboardCountCardsProps = {
  role: UserRole;
  /** نام باکس برای خوانندهٔ صفحه و متن خطا؛ مثلاً «آمار منطقه». */
  label: string;
  /** فقط همین کارت‌ها (به ترتیب نقش)؛ پیش‌فرض همهٔ کارت‌های نقش. */
  only?: readonly DashboardCountCardId[];
  /** ستون باریک تبلیغ دسکتاپ: کارت‌ها از md به بالا زیر هم. */
  stacked?: boolean;
  className?: string;
  style?: CSSProperties;
};

/**
 * کارت‌های شمارندهٔ میز کار از `GET /users/dashboard/counts` (نه API گزارش‌ها).
 * فقط کارت‌های نقش جاری رندر می‌شوند؛ دانشجو و مهارت‌آموز همیشه دو کارت جدا هستند.
 */
export function WorkbenchDashboardCountCards({
  role,
  label,
  only,
  stacked = false,
  className,
  style,
}: WorkbenchDashboardCountCardsProps) {
  const { isLoading, isError, isForbidden, noOpenSemester, cards } =
    useDashboardCountCards(role);
  const visible = only
    ? cards.filter((card) => only.includes(card.id))
    : cards;

  const unavailable = isError || (!isLoading && visible.length === 0);
  const unavailableText = noOpenSemester
    ? `نیم‌سال بازی برای نمایش ${label} نیست.`
    : workbenchErrorText(isForbidden, `${label} فعلاً در دسترس نیست.`);

  return (
    <section
      aria-label={label}
      aria-busy={isLoading}
      style={style}
      className={cn(
        'grid min-h-0 gap-kv-group',
        columnsClass(visible.length),
        stacked && 'md:grid-cols-1',
        className
      )}
    >
      {isLoading ? (
        <WorkbenchBoxBusy
          label={`در حال بارگذاری ${label}`}
          className="col-span-full min-h-24"
        />
      ) : unavailable ? (
        <div className="col-span-full flex min-h-24 items-center justify-center rounded-kv-control border border-dashed border-kv-border-strong px-2 py-3 text-center">
          <KvTypography variant="caption" tone="muted" as="p">
            {unavailableText}
          </KvTypography>
        </div>
      ) : (
        visible.map((card) => (
          <WorkbenchCountCard
            key={card.id}
            icon={CARD_ICON[card.id]}
            label={card.label}
            value={card.value}
          />
        ))
      )}
    </section>
  );
}
