'use client';

import { useState } from 'react';

import { FaIcon } from '@/components/shared/FaIcon';
import { KvAlert } from '@/components/shared/KvAlert';
import { KvScrollArea } from '@/components/shared/KvScrollArea';
import { KvButton } from '@/components/shared/KvButton';
import { KvBusySurface } from '@/components/shared/table/KvBusySurface';
import { KvTypography } from '@/components/shared/KvTypography';
import {
  canObserverSeeAttachments,
  isAttachmentObserverRole,
} from '@/services/daily-approvals/attachment-visibility';
import {
  KvDialog,
  KvDialogContent,
  KvDialogDescription,
  KvDialogFooter,
  KvDialogHeader,
  KvDialogTitle,
} from '@/components/shared/KvDialog';
import type {
  DailyApprovalCompetencyRating,
  DailyApprovalTrainee,
  DailyApprovalWeek,
} from '@/types/daily-approvals';
import type { InternshipCompetencyRating } from '@/types/internship-enrollment';
import type { UserRole } from '@/types/auth';
import { faIcons } from '@/utils/iconMap';
import { formatJalaliDateTimeDisplay } from '@/utils/formatJalaliDate';

import { competencyRatingLabel } from '../constants';
import { useDailyApprovalWeekGradingModal } from '../hooks/useDailyApprovalWeekGradingModal';
import { DailyApprovalCanWatchOthersToggle } from './DailyApprovalCanWatchOthersToggle';
import { DailyApprovalMentorGradingFields } from './DailyApprovalMentorGradingFields';
import { DailyApprovalPresenceStatus } from './DailyApprovalPresenceStatus';
import { DailyApprovalPrincipalGradingFields } from './DailyApprovalPrincipalGradingFields';
import { DailyApprovalSupervisorGradingFields } from './DailyApprovalSupervisorGradingFields';
import { DailyApprovalWeekReportReadonly } from './DailyApprovalWeekReportReadonly';

function FeedbackHistoryBlock({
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
      variant="info"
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

type DailyApprovalWeekGradingModalProps = {
  open: boolean;
  role: UserRole | null | undefined;
  trainee: DailyApprovalTrainee | null;
  week: DailyApprovalWeek | null;
  actionBusy: boolean;
  loading?: boolean;
  /** حد نصاب قبولی سیستم (۰–۱۰۰) از تنظیمات عمومی ترم‌ها. */
  passingScoreThreshold?: number;
  onClose: () => void;
  onCanWatchOthersChange: (value: boolean) => Promise<void>;
  onSaveSupervisor: (input: {
    score: number | null;
    advisorFeedback: string;
    schoolVisited: boolean;
  }) => Promise<void>;
  onSaveMentor: (input: {
    mentorFeedback: string;
    mentorRating: DailyApprovalCompetencyRating;
  }) => Promise<void>;
  onSavePrincipal: (input: {
    principalFeedback: string;
    principalRating: DailyApprovalCompetencyRating | null;
    principalAttendance: string[];
    principalSupervisorVisits: string[];
  }) => Promise<void>;
  onSavePrincipalVisits: (input: {
    principalSupervisorVisits: string[];
    principalAttendance?: string[];
  }) => Promise<void>;
};

export function DailyApprovalWeekGradingModal({
  open,
  role,
  trainee,
  week,
  actionBusy,
  loading = false,
  passingScoreThreshold,
  onClose,
  onCanWatchOthersChange,
  onSaveSupervisor,
  onSaveMentor,
  onSavePrincipal,
  onSavePrincipalVisits,
}: DailyApprovalWeekGradingModalProps) {
  // مودال قبلاً با `if (!trainee || !week) return null` کاملاً unmount می‌شد؛
  // چون trainee/week در والد با بسته‌شدن مودال بلافاصله null می‌شوند، این باعث
  // می‌شد کل state فرم/هوک هر بار از صفر ساخته شود و به نظر برسد داده دوباره
  // لود شده. اینجا آخرین مقدار معتبر را نگه می‌داریم تا فقط نمایش Dialog با
  // `open` کنترل شود، نه mount/unmount کل کامپوننت.
  const [lastTarget, setLastTarget] = useState<{
    trainee: DailyApprovalTrainee;
    week: DailyApprovalWeek;
  } | null>(null);
  if (trainee && week && (trainee !== lastTarget?.trainee || week !== lastTarget?.week)) {
    setLastTarget({ trainee, week });
  }
  const effectiveTrainee = trainee ?? lastTarget?.trainee ?? null;
  const effectiveWeek = week ?? lastTarget?.week ?? null;
  // معلم/مدیر تا وقتی استاد راهنما اجازه نداده گزارش را نمی‌بینند.
  const observerReportBlocked =
    isAttachmentObserverRole(role) &&
    effectiveWeek !== null &&
    !canObserverSeeAttachments(effectiveWeek);

  const modal = useDailyApprovalWeekGradingModal({
    role,
    trainee: effectiveTrainee,
    week: effectiveWeek,
    actionBusy,
    onClose,
    onSaveSupervisor,
    onSaveMentor,
    onSavePrincipal,
    onSavePrincipalVisits,
    principalPresenceOnly: role === 'school_principal' && observerReportBlocked,
  });

  if (!effectiveTrainee || !effectiveWeek || loading) {
    if (!open) return null;

    // اولین باری که مودال باز می‌شه ولی trainee/week هنوز از لیست والد آماده
    // نشده (مثلاً لیست هنوز در حال بارگذاری است)، به‌جای خالی نشون دادن مودال
    // همون اسپینر/متن لودینگ جدول‌ها رو نشون بده.
    return (
      <KvDialog open={open} onOpenChange={(next) => { if (!next && !actionBusy) onClose(); }}>
        <KvDialogContent size="lg" className="max-w-[640px]" showCloseButton>
          <KvDialogHeader>
            <KvDialogTitle className="sr-only">در حال بارگذاری ارزیابی</KvDialogTitle>
          </KvDialogHeader>
          <KvBusySurface className="min-h-[240px]" />
        </KvDialogContent>
      </KvDialog>
    );
  }

  const saveLabel =
    role === 'supervisor_professor'
      ? modal.scoreInput.trim() === ''
        ? modal.advisorFeedback.trim() === '' && modal.schoolVisited
          ? 'ثبت حضور در مدرسه'
          : 'ثبت بازخورد اصلاحی'
        : 'ثبت و تایید نهایی نمره'
      : role === 'mentor_teacher'
        ? 'ثبت نهایی ارزیابی مربی'
        : role === 'school_principal' && modal.principalAlreadySubmitted
          ? 'ثبت بازدید استاد'
          : role === 'school_principal' && observerReportBlocked
            ? 'ثبت حضور و بازدید'
            : 'ثبت نهایی ارزیابی مدیر';

  // هر سه مسیر به بک‌اند واقعی وصل‌اند: نمرهٔ استاد → `PATCH student-weeks/{id}/score`؛
  // رد بدون نمره (استاد) و بازخورد+امتیاز معلم/مدیر → `POST conversations/{id}/messages`
  // (ببین `scoreRealDailyApprovalWeek`/`submitMentorFeedbackReal`/`submitPrincipalFeedbackReal`).
  // معلم راهنما امتیاز الزامی دارد (بازخورد اختیاری)؛ مدیر مدرسه هردو اختیاری‌اند
  // (اعتبارسنجی «حداقل یکی» در خودِ `save()` با toast انجام می‌شود).
  // مدیر مدرسه بعد از قفل‌شدن ارزیابی‌اش (مثلاً با نمرهٔ نهایی استاد) هنوز
  // می‌تواند روزهای بازدید استاد را تأیید کند، پس دکمهٔ ثبتش مخفی نمی‌شود.
  const principalVisitsOnly =
    role === 'school_principal' && modal.principalAlreadySubmitted;
  // مدیر بدون دسترسی به گزارش: ارزیابی توصیفی ممکن نیست، فقط حضور/بازدید.
  const principalPresenceOnly =
    role === 'school_principal' &&
    observerReportBlocked &&
    !modal.principalAlreadySubmitted;

  const alreadySubmitted =
    (role === 'supervisor_professor' && modal.supervisorLocked) ||
    (role === 'mentor_teacher' && modal.mentorAlreadySubmitted);

  // وقتی ارزیابی هر نقش قفل می‌شود، فرمش دیگر مخفی نمی‌شود؛ مقدارِ ثبت‌شده
  // (مستقیم از هفتهٔ بارگذاری‌شده، نه state فرم/پیش‌نویس) غیرفعال نمایش داده می‌شود.
  const supervisorLocked = role === 'supervisor_professor' && modal.supervisorLocked;
  const mentorLocked = role === 'mentor_teacher' && modal.mentorAlreadySubmitted;
  const principalLocked = role === 'school_principal' && modal.principalAlreadySubmitted;
  const lockedFeedback = effectiveWeek.feedback;

  const saveDisabled =
    modal.disabled ||
    (role === 'mentor_teacher' && modal.mentorRatingMissing) ||
    (principalVisitsOnly && modal.principalSupervisorVisits.length === 0) ||
    (principalPresenceOnly &&
      modal.principalSupervisorVisits.length === 0 &&
      modal.principalAttendance.length === 0);

  const mentorReportBlocked = role === 'mentor_teacher' && observerReportBlocked;

  const saveButton = alreadySubmitted || mentorReportBlocked ? null : (
    <KvButton
      type="button"
      color={
        role === 'supervisor_professor' && modal.scoreInput.trim() === ''
          ? 'warning'
          : 'success'
      }
      appearance="solid"
      size="md"
      disabled={saveDisabled}
      loading={actionBusy}
      onClick={() => void modal.save()}
    >
      {saveLabel}
    </KvButton>
  );

  return (
    <KvDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !actionBusy) onClose();
      }}
    >
      <KvDialogContent
        size="lg"
        className="max-w-[640px]"
        showCloseButton
        onPointerDownOutside={(event) => {
          if (actionBusy) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (actionBusy) event.preventDefault();
        }}
      >
        <KvDialogHeader>
          <div className="flex items-start justify-between gap-kv-pair">
            <div className="min-w-0 space-y-1">
              <KvDialogTitle>{modal.title}</KvDialogTitle>
              <KvDialogDescription>{modal.subtitle}</KvDialogDescription>
            </div>
            {effectiveWeek.schoolVisited || effectiveWeek.mentorPresent ? (
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-kv-success-soft px-2 py-0.5 text-xs font-bold text-kv-success-soft-fg"
                title="استاد راهنما در این جلسه به مدرسه رفته و بازدید داشته است."
              >
                <FaIcon icon={faIcons.school} size="xs" />
                بازدید از مدرسه
              </span>
            ) : null}
          </div>
        </KvDialogHeader>

        <KvScrollArea className="-mx-kv-stack max-h-[min(70vh,560px)] overflow-y-auto px-kv-stack [direction:ltr] sm:-mx-kv-section sm:px-kv-section">
          <div className="flex flex-col gap-kv-group [direction:rtl]">
            {modal.dropped ? (
              <KvAlert
                variant="error"
                title="این کارورز از کلاس آموزشی اخراج شده است!"
                description="به علت اخراج تحصیلی توسط استاد راهنما، فرآیند ارزیابی این کارورز متوقف و پنل ارزیابی فریز گردیده است."
              />
            ) : null}

            <fieldset
              disabled={modal.disabled}
              className="min-w-0 space-y-kv-group border-0 p-0"
            >
              {observerReportBlocked ? (
                <KvAlert
                  variant="error"
                  title="شما مجوز دسترسی به این گزارش را ندارید"
                  description={
                    role === 'school_principal'
                      ? 'تا وقتی استاد راهنما دسترسی را فعال نکند، ثبت ارزیابی توصیفی ممکن نیست؛ فقط می‌توانید حضور کارورز و بازدید استاد را تأیید کنید.'
                      : 'تا وقتی استاد راهنما دسترسی را فعال نکند، امکان ثبت ارزیابی برای این گزارش وجود ندارد.'
                  }
                />
              ) : null}

              <DailyApprovalWeekReportReadonly week={effectiveWeek} />

              <DailyApprovalPresenceStatus week={effectiveWeek} />

              {/* بازخورد استاد همیشه اینجا نمایش داده می‌شود — DailyApprovalSupervisorGradingFields
                  آن را (چون فیلد قابل‌ویرایش خودِ استاد است) دوباره نشان نمی‌دهد.
                  بازخورد معلم/مدیر فقط برای بازبین‌های غیرِ استاد اینجا می‌آید — برای استاد
                  همین دو مورد با امتیاز و تاریخ در DailyApprovalSupervisorGradingFields هست. */}
              {!supervisorLocked && effectiveWeek.feedback.advisor ? (
                <FeedbackHistoryBlock
                  title="بازخورد استاد راهنما:"
                  icon={faIcons.userTie}
                  body={effectiveWeek.feedback.advisor}
                  at={effectiveWeek.feedback.advisorAt}
                />
              ) : null}
              {role !== 'supervisor_professor' && !mentorLocked && effectiveWeek.feedback.mentor ? (
                <FeedbackHistoryBlock
                  title="بازخورد معلم راهنما:"
                  icon={faIcons.chalkboardUser}
                  body={effectiveWeek.feedback.mentor}
                  rating={effectiveWeek.feedback.mentorRating}
                  at={effectiveWeek.feedback.mentorAt}
                />
              ) : null}
              {role !== 'supervisor_professor' && !principalLocked && effectiveWeek.feedback.principal ? (
                <FeedbackHistoryBlock
                  title="بازخورد مدیر مدرسه:"
                  icon={faIcons.school}
                  body={effectiveWeek.feedback.principal}
                  rating={effectiveWeek.feedback.principalRating}
                  at={effectiveWeek.feedback.principalAt}
                />
              ) : null}

              {role === 'supervisor_professor' ? (
                <>
                  <DailyApprovalSupervisorGradingFields
                    week={effectiveWeek}
                    schoolName={effectiveTrainee.schoolName}
                    locked={supervisorLocked}
                    advisorFeedback={
                      supervisorLocked ? (lockedFeedback.advisor ?? '') : modal.advisorFeedback
                    }
                    scoreInput={
                      supervisorLocked
                        ? effectiveWeek.score === null || effectiveWeek.score === undefined
                          ? ''
                          : String(effectiveWeek.score)
                        : modal.scoreInput
                    }
                    schoolVisited={
                      supervisorLocked
                        ? effectiveWeek.schoolVisited === true ||
                          effectiveWeek.mentorPresent === true
                        : modal.schoolVisited
                    }
                    canWatchOthers={effectiveWeek.canWatchOthers === true}
                    onSchoolVisitedChange={modal.setSchoolVisited}
                    onCanWatchOthersChange={onCanWatchOthersChange}
                    passingScoreThreshold={passingScoreThreshold}
                    onAdvisorFeedbackChange={modal.setAdvisorFeedback}
                    onScoreInputChange={modal.handleScoreInputChange}
                  />
                  {supervisorLocked ? (
                    <DailyApprovalCanWatchOthersToggle
                      title="نمایش فایل‌های پیوست به معلم راهنما و مدیر مدرسه"
                      description="متن گزارش برای هر سه نفر قابل مشاهده است؛ فایل‌های پیوست تا وقتی این گزینه فعال نباشد فقط برای شما باز می‌شود. تغییر فوراً ذخیره می‌شود."
                      checked={effectiveWeek.canWatchOthers === true}
                      onChange={onCanWatchOthersChange}
                    />
                  ) : null}
                </>
              ) : null}

              {role === 'mentor_teacher' && !observerReportBlocked ? (
                <DailyApprovalMentorGradingFields
                  locked={mentorLocked}
                  mentorRating={
                    mentorLocked
                      ? ((lockedFeedback.mentorRating ?? null) as DailyApprovalCompetencyRating | null)
                      : modal.mentorRating
                  }
                  mentorFeedback={
                    mentorLocked ? (lockedFeedback.mentor ?? '') : modal.mentorFeedback
                  }
                  onMentorRatingChange={modal.setMentorRating}
                  onMentorFeedbackChange={modal.setMentorFeedback}
                />
              ) : null}

              {role === 'school_principal' ? (
                <DailyApprovalPrincipalGradingFields
                  locked={principalLocked}
                  reportAccessDenied={observerReportBlocked}
                  principalRating={
                    principalLocked
                      ? ((lockedFeedback.principalRating ?? null) as DailyApprovalCompetencyRating | null)
                      : modal.principalRating
                  }
                  principalFeedback={
                    principalLocked ? (lockedFeedback.principal ?? '') : modal.principalFeedback
                  }
                  onPrincipalRatingChange={modal.setPrincipalRating}
                  onPrincipalFeedbackChange={modal.setPrincipalFeedback}
                  attendanceDays={modal.attendanceDays}
                  attendanceDates={
                    principalLocked
                      ? (lockedFeedback.principalAttendance ?? [])
                      : modal.principalAttendance
                  }
                  onAttendanceDatesChange={modal.setPrincipalAttendance}
                  supervisorVisitDates={modal.principalSupervisorVisits}
                  onSupervisorVisitDatesChange={modal.setPrincipalSupervisorVisits}
                  mentorDeclaredPresence={
                    effectiveWeek.mentorPresent === true ||
                    effectiveWeek.schoolVisited === true
                  }
                />
              ) : null}
            </fieldset>
          </div>
        </KvScrollArea>

        <KvDialogFooter>
          <KvButton
            type="button"
            color="neutral"
            appearance="secondary"
            size="md"
            disabled={actionBusy}
            onClick={onClose}
          >
            لغو
          </KvButton>

          {saveButton}
        </KvDialogFooter>
      </KvDialogContent>
    </KvDialog>
  );
}
