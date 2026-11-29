'use client';

import { useState } from 'react';
import { useEffect } from 'react';

import { Badge } from '@/components/ui/badge';
import { FaIcon } from '@/components/shared/FaIcon';
import { KvAlert } from '@/components/shared/KvAlert';
import { KvScrollArea } from '@/components/shared/KvScrollArea';
import { KvButton } from '@/components/shared/KvButton';
import { KvBusySurface } from '@/components/shared/table/KvBusySurface';
import {
  KvDialog,
  KvDialogContent,
  KvDialogDescription,
  KvDialogFooter,
  KvDialogHeader,
  KvDialogTitle,
} from '@/components/shared/KvDialog';
import { KvMultiFileDropzone } from '@/components/shared/fields/KvMultiFileDropzone';
import { KvTextArea } from '@/components/shared/fields/KvTextArea';
import { KvTypography } from '@/components/shared/KvTypography';
import { useWeeklyReportModal } from '@/features/karvita/internship-enrollment/hooks/useWeeklyReportModal';
import { competencyRatingLabel } from '@/features/karvita/daily-approvals/constants';
import {
  WEEKLY_REPORT_ACCEPT,
  WEEKLY_REPORT_ACCEPT_LABEL,
  WEEKLY_REPORT_INVALID_TYPE_MESSAGE,
  WEEKLY_REPORT_MAX_FILE_SIZE_MB,
  WEEKLY_REPORT_MAX_TOTAL_SIZE_MB,
} from '@/services/internship-enrollment/weekly-report-attachment-limits';
import type {
  InternshipCompetencyRating,
  InternshipEnrollmentActor,
  InternshipEnrollmentPageState,
  InternshipEnrollmentRecordStatus,
  InternshipWeeklySession,
  InternshipWeeklySessionState,
} from '@/types/internship-enrollment';
import { faIcons } from '@/utils/iconMap';
import { formatJalaliDateTimeDisplay } from '@/utils/formatJalaliDate';

import {
  effectiveWeeklySessionState,
  isWeekNotSubmittedAfterTermEnd,
} from '../lib/weekly-report-lock';

type WeeklyReportModalProps = {
  open: boolean;
  week: InternshipWeeklySession | null;
  actor: InternshipEnrollmentActor;
  state: InternshipEnrollmentPageState;
  onClose: () => void;
  onReopen: (week: InternshipWeeklySession) => void;
  onWeekUpdated: (week: InternshipWeeklySession) => void;
};

type StatusBadgeMeta = {
  label: string;
  variant: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'brand';
};

function weekStatusBadge(
  week: InternshipWeeklySession,
  enrollmentStatus: InternshipEnrollmentRecordStatus
): StatusBadgeMeta {
  if (isWeekNotSubmittedAfterTermEnd(week, enrollmentStatus)) {
    return { label: 'ارسال نشده', variant: 'danger' };
  }

  const status = effectiveWeeklySessionState(week, enrollmentStatus);
  const map: Partial<Record<InternshipWeeklySessionState, StatusBadgeMeta>> = {
    locked_future: { label: 'هنوز باز نشده', variant: 'default' },
    draft: {
      label:
        week.text?.trim() || (week.files?.length ?? 0) > 0
          ? 'پیش‌نویس'
          : 'ثبت نشده',
      variant: 'default',
    },
    extended: { label: 'تمدید', variant: 'brand' },
    pending: { label: 'ارسال شده', variant: 'info' },
    needs_edit: { label: 'نیازمند ویرایش', variant: 'warning' },
    approved: { label: 'تایید معلم', variant: 'success' },
    graded: { label: 'نمره نهایی', variant: 'success' },
    archived: { label: 'بایگانی شده', variant: 'default' },
    locked_dropped: { label: 'حذف', variant: 'danger' },
    overdue: { label: 'منقضی شده', variant: 'danger' },
  };

  return map[status] ?? { label: 'پیش‌نویس', variant: 'default' };
}

function FeedbackBlock({
  title,
  icon,
  body,
  rating,
  at,
}: {
  title: string;
  icon: (typeof faIcons)[keyof typeof faIcons];
  body: string;
  rating?: InternshipCompetencyRating;
  at?: string;
}) {
  const atLabel = formatJalaliDateTimeDisplay(at);
  return (
    <KvAlert
      variant="warning"
      title={title}
      icon={<FaIcon icon={icon} size="sm" />}
      description={
        <div className="flex flex-col gap-kv-pair">
          {rating ? (
            <KvTypography variant="body" as="p" weight="bold">
              سطح شایستگی: {competencyRatingLabel(rating)}
            </KvTypography>
          ) : null}
          <KvTypography variant="body" as="p">
            {body}
          </KvTypography>
          {atLabel ? (
            <KvTypography variant="caption" tone="muted" as="p">
              {atLabel}
            </KvTypography>
          ) : null}
        </div>
      }
    />
  );
}

export function WeeklyReportModal({
  open,
  week,
  actor,
  state,
  onClose,
  onReopen,
  onWeekUpdated,
}: WeeklyReportModalProps) {
  // `week` در والد همزمان با بسته‌شدن مودال null می‌شود (یک state واحد برای
  // open/week)، پس اگر مستقیماً به هوک پاس بدیم، هر بار reopen حتی برای همون
  // هفته باعث resetForm کامل فرم می‌شد (به نظر می‌رسید داده دوباره لود شده).
  // آخرین هفتهٔ معتبر رو نگه می‌داریم تا هویت هفته فقط با تغییر واقعیِ هفته
  // عوض بشه، نه با باز/بسته شدن مودال.
  const [lastWeek, setLastWeek] = useState<InternshipWeeklySession | null>(null);
  if (week && week !== lastWeek) {
    setLastWeek(week);
  }
  const effectiveWeek = week ?? lastWeek;
  // کلید کش شامل status/score هم هست، نه فقط id: وقتی استاد نمرهٔ نهایی را ثبت
  // می‌کند (هفته قفل/نمره‌دار می‌شود)، این کلید عوض می‌شود و گفتگو دوباره
  // fetch می‌شود. بدون این، اگر دانشجو همین هفته را قبل از نمره‌دادن یک‌بار در
  // همین نشست مرورگر باز کرده بود، نتیجهٔ کش‌شدهٔ قدیمی (بدون پیام‌های تازه‌ای
  // که دور نمره‌دهی توسط معلم/مدیر/استاد ثبت شده‌اند) دوباره نمایش داده می‌شد.
  const conversationCacheKey = effectiveWeek
    ? `${effectiveWeek.id}|${effectiveWeek.status}|${effectiveWeek.score ?? ''}`
    : null;
  const [conversationLoadedKey, setConversationLoadedKey] = useState<string | null>(null);
  const [conversationFailedKey, setConversationFailedKey] = useState<string | null>(null);
  // «در حال بارگذاری» از روی state مشتق می‌شود (نه setState داخل effect): تا وقتی
  // گفتگوی این هفته نه لود شده و نه خطا داده، یعنی هنوز باید گرفته شود.
  const conversationLoading =
    open &&
    !!effectiveWeek &&
    !!state.enrollment?.weeksAreReal &&
    conversationLoadedKey !== conversationCacheKey &&
    conversationFailedKey !== conversationCacheKey;
  useEffect(() => {
    const enrollment = state.enrollment;
    if (!conversationLoading || !effectiveWeek || !enrollment || !conversationCacheKey) return;
    let current = true;
    void import('@/services/internship-enrollment.service')
      .then(({ InternshipEnrollmentService }) =>
        InternshipEnrollmentService.getWeeklyConversationDetail({
          actor,
          level: state.level,
          enrollmentId: enrollment.enrollmentId,
          weekId: effectiveWeek.id,
          professorId: state.enrollment?.supervisorId,
          mentorId: enrollment.mentorId,
        })
      )
      .then((detail) => {
        if (!current) return;
        setConversationLoadedKey(conversationCacheKey);
        onWeekUpdated({
          ...effectiveWeek,
          text: detail.text,
          files: detail.files ?? [],
          feedback: detail.feedback,
          reportSubmittedAt: detail.submittedAt,
        });
      })
      .catch(() => {
        if (current) setConversationFailedKey(conversationCacheKey);
      });
    return () => {
      current = false;
    };
  }, [conversationLoading, effectiveWeek, conversationCacheKey, state.enrollment, state.level, actor, onWeekUpdated]);

  const modal = useWeeklyReportModal({
    actor,
    state,
    week: effectiveWeek,
    open,
    onClose,
    onReopen,
    onWeekUpdated,
  });

  if (!effectiveWeek || (open && effectiveWeek && state.enrollment?.weeksAreReal && conversationLoadedKey !== conversationCacheKey) || conversationLoading) {
    if (!open) return null;

    // اولین باری که مودال باز می‌شه ولی هفته هنوز از والد نرسیده (مثلاً هنوز
    // در حال بارگذاری لیست هفته‌هاست)، به‌جای خالی نشون دادن مودال همون
    // اسپینر/متن لودینگ جدول‌ها رو نشون بده.
    return (
      <KvDialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
        <KvDialogContent size="lg" className="max-w-[640px]" showCloseButton>
          <KvDialogHeader>
            <KvDialogTitle className="sr-only">در حال بارگذاری گزارش هفتگی</KvDialogTitle>
          </KvDialogHeader>
          <KvBusySurface className="min-h-[240px]" />
        </KvDialogContent>
      </KvDialog>
    );
  }

  const enrollmentStatus = state.enrollment?.status ?? 'active';
  const statusBadge = weekStatusBadge(effectiveWeek, enrollmentStatus);

  return (
    <KvDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !modal.busy) onClose();
      }}
    >
      <KvDialogContent
        size="lg"
        className="max-w-[640px]"
        showCloseButton
        onPointerDownOutside={(event) => {
          if (modal.busy) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (modal.busy) event.preventDefault();
        }}
      >
        <KvDialogHeader>
          <div className="flex flex-wrap items-center gap-kv-pair">
            <KvDialogTitle className="me-auto">{modal.title}</KvDialogTitle>
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
          </div>
          <KvDialogDescription className="sr-only">
            ویرایش یا مشاهده گزارش هفتگی کارورزی
          </KvDialogDescription>
          {modal.reportSubmittedAt ? (
            <KvTypography variant="caption" tone="muted" as="p">
              تاریخ ارسال گزارش:{' '}
              {formatJalaliDateTimeDisplay(modal.reportSubmittedAt)}
            </KvTypography>
          ) : null}
        </KvDialogHeader>

        <KvScrollArea className="max-h-[min(70vh,560px)] overflow-y-auto pe-kv-micro [direction:ltr]">
          <div className="flex flex-col gap-kv-group [direction:rtl]">
            {modal.locked && modal.lockNotice ? (
              <KvAlert
                variant={modal.lockNotice.variant}
                title={modal.lockNotice.title}
                description={modal.lockNotice.description}
              />
            ) : null}

            {modal.feedback?.advisor ? (
              <FeedbackBlock
                title="بازخورد استاد راهنما:"
                icon={faIcons.userTie}
                body={modal.feedback.advisor}
                at={modal.feedback.advisorAt}
              />
            ) : null}
            {modal.feedback?.mentor ? (
              <FeedbackBlock
                title="بازخورد معلم راهنما:"
                icon={faIcons.chalkboardUser}
                body={modal.feedback.mentor}
                rating={modal.feedback.mentorRating}
                at={modal.feedback.mentorAt}
              />
            ) : null}
            {modal.feedback?.principal ? (
              <FeedbackBlock
                title="بازخورد مدیر مدرسه:"
                icon={faIcons.school}
                body={modal.feedback.principal}
                rating={modal.feedback.principalRating}
                at={modal.feedback.principalAt}
              />
            ) : null}

            <div className={modal.locked ? 'opacity-60' : undefined}>
              <KvTextArea
                label={false}
                size="lg"
                rows={7}
                locked={modal.locked}
                value={modal.text}
                scriptGuard="none"
                placeholder="گزارش دقیق خود را طبق سرفصل‌ها و آیین‌نگارش آموزشی در این بخش بنویسید..."
                onChange={(event) => modal.setText(event.target.value)}
              />
            </div>

            <KvMultiFileDropzone
              files={modal.files}
              disabled={modal.locked || modal.busy}
              readOnly={modal.locked}
              maxFileSizeMb={WEEKLY_REPORT_MAX_FILE_SIZE_MB}
              maxTotalSizeMb={WEEKLY_REPORT_MAX_TOTAL_SIZE_MB}
              accept={WEEKLY_REPORT_ACCEPT}
              acceptLabel={WEEKLY_REPORT_ACCEPT_LABEL}
              invalidTypeMessage={WEEKLY_REPORT_INVALID_TYPE_MESSAGE}
              onAdd={modal.addFiles}
              onRemove={modal.removeFile}
            />
          </div>
        </KvScrollArea>

        <KvDialogFooter>
          {modal.locked ? (
            <KvButton
              type="button"
              color="neutral"
              appearance="secondary"
              size="md"
              onClick={onClose}
            >
              بستن و بازگشت
            </KvButton>
          ) : (
            <>
              <KvButton
                type="button"
                color="neutral"
                appearance="secondary"
                size="md"
                disabled={modal.busy}
                onClick={onClose}
              >
                انصراف
              </KvButton>
              <KvButton
                type="button"
                color="success"
                appearance="solid"
                size="md"
                loading={modal.isSubmitting}
                disabled={modal.busy}
                icon={<FaIcon icon={faIcons.cloudArrowUp} size="xs" />}
                onClick={() => void modal.submitForFeedback()}
              >
                ارسال برای بازخورد
              </KvButton>
            </>
          )}
        </KvDialogFooter>
      </KvDialogContent>
    </KvDialog>
  );
}
