'use client';

import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { KvSelectField } from '@/components/shared/fields/KvSelectField';
import { KvSelectItem } from '@/components/shared/fields/KvSelect';
import { KvTextArea } from '@/components/shared/fields/KvTextArea';
import { KvTypography } from '@/components/shared/KvTypography';
import type {
  DailyApprovalCompetencyRating,
  DailyApprovalWeek,
} from '@/types/daily-approvals';

import type { PrincipalAttendanceDay } from '../lib/principalAttendanceDays';
import {
  competencyRatingLabel,
  DAILY_APPROVAL_COMPETENCY_OPTIONS,
} from '../constants';
import { PresenceStateBadge } from './DailyApprovalPresenceStatus';

type DailyApprovalPrincipalGradingFieldsProps = {
  principalRating: DailyApprovalCompetencyRating | null;
  principalFeedback: string;
  onPrincipalRatingChange: (value: DailyApprovalCompetencyRating) => void;
  onPrincipalFeedbackChange: (value: string) => void;
  attendanceDays: PrincipalAttendanceDay[];
  attendanceDates: string[];
  onAttendanceDatesChange: (value: string[]) => void;
  supervisorVisitDates: string[];
  onSupervisorVisitDatesChange: (value: string[]) => void;
  /** هفتهٔ جاری — برای نمایش بج‌های وضعیت حضور کنار چک‌باکس‌ها. */
  week: DailyApprovalWeek;
  /**
   * ارزیابی مدیر قبلاً ثبت/قفل شده: مقادیر نمایش داده می‌شوند ولی فقط
   * تأیید بازدید استاد قابل ویرایش می‌ماند.
   */
  locked?: boolean;
  /**
   * استاد راهنما اجازهٔ دسترسی به گزارش را نداده: فقط چک‌باکس‌های حضور
   * نمایش داده می‌شوند و سطح شایستگی/بازخورد مخفی است.
   */
  reportAccessDenied?: boolean;
};

/**
 * روزِ پیش‌فرضی که با تیک‌زدن چک‌باکس ذخیره می‌شود: امروز اگر داخل هفتهٔ
 * نمایش‌داده‌شده باشد، وگرنه اولین روز هفته. (بک‌اند فقط یک زمان برای هر
 * حضور نگه می‌دارد، پس انتخاب روزبه‌روز لازم نیست.)
 */
function defaultPresenceIso(days: PrincipalAttendanceDay[]): string | null {
  if (days.length === 0) return null;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
  return days.find((day) => day.isoDate === today)?.isoDate ?? days[0]!.isoDate;
}

/**
 * یک چک‌باکس «بودن / نبودن» — هم‌استایل چک‌باکس «به مدرسه رفته‌ام» پنل استاد
 * راهنما. مقدار همچنان به‌صورت آرایهٔ تاریخ نگه داشته می‌شود تا قرارداد
 * فرم و سرویس تغییر نکند: تیک‌خورده = یک تاریخ، تیک‌نخورده = آرایهٔ خالی.
 */
function PresenceCheckbox({
  title,
  description,
  hint,
  badge,
  days,
  selected,
  onChange,
  disabled = false,
}: {
  title: string;
  description?: string;
  hint?: ReactNode;
  /** بج وضعیت (اعلام‌شده/تأییدشده) که انتهای همان ردیف می‌نشیند. */
  badge?: ReactNode;
  days: PrincipalAttendanceDay[];
  selected: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}) {
  const checked = selected.length > 0;

  return (
    <div className="space-y-kv-pair">
      {hint}
      <label
        className={`flex items-start gap-kv-pair rounded-kv-control border border-kv-border bg-kv-surface-muted p-kv-group ${
          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
        }`}
      >
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-kv-brand disabled:cursor-not-allowed disabled:opacity-60"
          disabled={disabled}
          checked={checked}
          onChange={(event) => {
            if (!event.target.checked) {
              onChange([]);
              return;
            }
            const iso = defaultPresenceIso(days);
            onChange(iso ? [iso] : []);
          }}
        />
        <span className="space-y-1">
          <KvTypography variant="caption" weight="bold" as="span">
            {title}
          </KvTypography>
          {description ? (
            <KvTypography variant="caption" tone="muted" as="p">
              {description}
            </KvTypography>
          ) : null}
        </span>
        {badge ? <span className="ms-auto shrink-0 self-center">{badge}</span> : null}
      </label>
    </div>
  );
}

type DailyApprovalPrincipalVisitFieldsProps = {
  attendanceDays: PrincipalAttendanceDay[];
  supervisorVisitDates: string[];
  onSupervisorVisitDatesChange: (value: string[]) => void;
  mentorDeclaredPresence?: boolean;
};

/**
 * بعد از نمرهٔ نهایی استاد ارزیابی مدیر قفل می‌شود، ولی تأیید بازدید
 * استاد از مدرسه هنوز باید باز باشد — این بلوک فقط همان چک‌باکس را نشان می‌دهد.
 */
export function DailyApprovalPrincipalVisitFields({
  attendanceDays,
  supervisorVisitDates,
  onSupervisorVisitDatesChange,
  mentorDeclaredPresence = false,
}: DailyApprovalPrincipalVisitFieldsProps) {
  return (
    <div className="space-y-kv-group rounded-kv-panel border-2 border-kv-brand/25 bg-kv-brand-soft/40 p-kv-section shadow-kv-soft">
      <div className="flex items-center gap-kv-pair border-b border-kv-brand/20 pb-kv-pair">
        <KvTypography variant="subtitle" as="h4" tone="brand">
          بازدید استاد راهنما از مدرسه
        </KvTypography>
      </div>
      <KvTypography variant="caption" tone="muted" as="p">
        ارزیابی شما برای این هفته نهایی شده است؛ فقط تأیید بازدید استاد
        هنوز قابل ثبت است.
      </KvTypography>
      <PresenceCheckbox
        title="استاد راهنما در این هفته به مدرسه آمده و بازدید داشته است."
        hint={
          mentorDeclaredPresence ? (
            <Badge variant="warning" className="mb-kv-pair">
              استاد راهنما حضور خود در مدرسه را برای این هفته اعلام کرده است
            </Badge>
          ) : null
        }
        days={attendanceDays}
        selected={supervisorVisitDates}
        onChange={onSupervisorVisitDatesChange}
      />
    </div>
  );
}

export function DailyApprovalPrincipalGradingFields({
  principalRating,
  principalFeedback,
  onPrincipalRatingChange,
  onPrincipalFeedbackChange,
  attendanceDays,
  attendanceDates,
  onAttendanceDatesChange,
  supervisorVisitDates,
  onSupervisorVisitDatesChange,
  week,
  locked = false,
  reportAccessDenied = false,
}: DailyApprovalPrincipalGradingFieldsProps) {
  // چک‌باکس‌های حضور عمداً بیرون پنل آبیِ ارزیابی و زیر آن می‌آیند، نه داخلش.
  const presenceBoxes = (
    <div className="space-y-kv-pair">
      <PresenceCheckbox
        title="کارورز در این هفته در مدرسه حضور داشته است."
        badge={<PresenceStateBadge week={week} kind="student" />}
        days={attendanceDays}
        selected={attendanceDates}
        onChange={onAttendanceDatesChange}
        disabled={locked}
      />

      <PresenceCheckbox
        title="استاد راهنما در این هفته به مدرسه آمده و بازدید داشته است."
        badge={<PresenceStateBadge week={week} kind="mentor" />}
        days={attendanceDays}
        selected={supervisorVisitDates}
        onChange={onSupervisorVisitDatesChange}
      />
    </div>
  );

  // بدون دسترسی به گزارش، ارزیابی توصیفی/امتیاز وجود ندارد؛ فقط چک‌باکس‌ها.
  if (reportAccessDenied) return presenceBoxes;

  return (
    <>
      <div className="space-y-kv-group rounded-kv-panel border-2 border-kv-brand/25 bg-kv-brand-soft/40 p-kv-section shadow-kv-soft">
        <div className="flex items-center gap-kv-pair border-b border-kv-brand/20 pb-kv-pair">
          <KvTypography variant="subtitle" as="h4" tone="brand">
            ارزیابی توصیفی مدیریت مدرسه
          </KvTypography>
        </div>
        {locked ? (
          <KvTypography variant="caption" tone="muted" as="p">
            ارزیابی شما برای این هفته نهایی شده است؛ فقط تأیید بازدید استاد
            هنوز قابل ثبت است.
          </KvTypography>
        ) : null}

        <fieldset disabled={locked} className="min-w-0 space-y-kv-group border-0 p-0">
          <div className="space-y-kv-pair">
            <div className="flex items-center justify-between gap-kv-pair">
              <KvTypography variant="label" as="span">
                سطح شایستگی کارورز (الزامی):
              </KvTypography>
              {principalRating === null && !locked ? (
                <Badge variant="danger">تکمیل این بخش اجباری است</Badge>
              ) : null}
            </div>
            <KvSelectField
              label={false}
              placeholder="انتخاب کنید"
              value={principalRating ?? ''}
              displayValue={principalRating ? competencyRatingLabel(principalRating) : ''}
              contentClassName="z-[150]"
              onValueChange={(value) => {
                if (
                  value === '1' ||
                  value === '2' ||
                  value === '3' ||
                  value === '4' ||
                  value === '5'
                ) {
                  onPrincipalRatingChange(value);
                }
              }}
            >
              {DAILY_APPROVAL_COMPETENCY_OPTIONS.map((option) => (
                <KvSelectItem key={option.value} value={option.value}>
                  {option.label}
                </KvSelectItem>
              ))}
            </KvSelectField>
          </div>
          <KvTextArea
            label="توضیحات و بازخورد کتبی مدیریت مدرسه (اختیاری):"
            value={principalFeedback}
            rows={3}
            maxLength={1200}
            placeholder="توضیحات اختیاری خود را بنویسید..."
            onChange={(event) => onPrincipalFeedbackChange(event.target.value)}
          />
        </fieldset>
      </div>

      {presenceBoxes}
    </>
  );
}
