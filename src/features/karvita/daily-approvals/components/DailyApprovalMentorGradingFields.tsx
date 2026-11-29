'use client';

import { Badge } from '@/components/ui/badge';
import { KvSelectField } from '@/components/shared/fields/KvSelectField';
import { KvSelectItem } from '@/components/shared/fields/KvSelect';
import { KvTextArea } from '@/components/shared/fields/KvTextArea';
import { KvTypography } from '@/components/shared/KvTypography';
import type { DailyApprovalCompetencyRating } from '@/types/daily-approvals';

import {
  competencyRatingLabel,
  DAILY_APPROVAL_COMPETENCY_OPTIONS,
} from '../constants';

type DailyApprovalMentorGradingFieldsProps = {
  mentorRating: DailyApprovalCompetencyRating | null;
  mentorFeedback: string;
  onMentorRatingChange: (value: DailyApprovalCompetencyRating) => void;
  onMentorFeedbackChange: (value: string) => void;
  /** ارزیابی قبلاً ثبت/قفل شده: مقادیر نمایش داده می‌شوند ولی غیرقابل‌ویرایش‌اند. */
  locked?: boolean;
};

export function DailyApprovalMentorGradingFields({
  mentorRating,
  mentorFeedback,
  onMentorRatingChange,
  onMentorFeedbackChange,
  locked = false,
}: DailyApprovalMentorGradingFieldsProps) {
  return (
    <fieldset
      disabled={locked}
      className="min-w-0 space-y-kv-group rounded-kv-panel border-2 border-kv-brand/25 bg-kv-brand-soft/40 p-kv-section shadow-kv-soft"
    >
      <div className="flex items-center gap-kv-pair border-b border-kv-brand/20 pb-kv-pair">
        <KvTypography variant="subtitle" as="h4" tone="brand">
          {locked
            ? 'ارزیابی شایستگی و بازخورد ثبت‌شده (مربی)'
            : 'ثبت بازخورد و ارزیابی شایستگی عملکرد (مربی)'}
        </KvTypography>
      </div>
      {locked ? (
        <KvTypography variant="caption" tone="muted" as="p">
          ارزیابی این هفته نهایی شده و قابل ویرایش نیست.
        </KvTypography>
      ) : null}

      <div className="space-y-kv-pair">
        <div className="flex items-center justify-between gap-kv-pair">
          <KvTypography variant="label" as="span">
            سطح شایستگی کارورز (الزامی):
          </KvTypography>
          {mentorRating === null && !locked ? (
            <Badge variant="danger">تکمیل این بخش اجباری است</Badge>
          ) : null}
        </div>
        <KvSelectField
          label={false}
          placeholder="انتخاب کنید"
          value={mentorRating ?? ''}
          displayValue={mentorRating ? competencyRatingLabel(mentorRating) : ''}
          contentClassName="z-[150]"
          onValueChange={(value) => {
            if (
              value === '1' ||
              value === '2' ||
              value === '3' ||
              value === '4' ||
              value === '5'
            ) {
              onMentorRatingChange(value);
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

      <div className="space-y-kv-pair">
        <KvTypography variant="label" as="span">
          {locked ? 'شرح بازخورد متنی:' : 'شرح بازخورد متنی (اختیاری):'}
        </KvTypography>
        <KvTextArea
          label={false}
          value={mentorFeedback}
          rows={3}
          maxLength={1200}
          placeholder="نقاط قوت، توصیه‌ها یا ضعف عملکرد کارورز را بنویسید..."
          onChange={(event) => onMentorFeedbackChange(event.target.value)}
        />
      </div>
    </fieldset>
  );
}
