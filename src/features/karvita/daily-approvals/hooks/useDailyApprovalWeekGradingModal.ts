'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';

import { useLocalFormDraft } from '@/hooks/useLocalFormDraft';
import type {
  DailyApprovalCompetencyRating,
  DailyApprovalTrainee,
  DailyApprovalWeek,
} from '@/types/daily-approvals';
import type { UserRole } from '@/types/auth';
import { toPersianDigits } from '@/utils/persianDigits';

import { normalizeDailyApprovalScoreInput } from '../lib/dailyApprovalScore';
import { getPrincipalAttendanceDays } from '../lib/principalAttendanceDays';

type UseDailyApprovalWeekGradingModalInput = {
  role: UserRole | null | undefined;
  trainee: DailyApprovalTrainee | null;
  week: DailyApprovalWeek | null;
  actionBusy: boolean;
  onClose: () => void;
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
  /** فقط تأیید روزهای بازدید استاد — وقتی ارزیابی اصلی مدیر قفل شده است. */
  onSavePrincipalVisits: (input: {
    principalSupervisorVisits: string[];
    principalAttendance?: string[];
  }) => Promise<void>;
  /** مدیر بدون دسترسی به گزارش: فقط حضور کارورز/بازدید استاد ثبت می‌شود. */
  principalPresenceOnly?: boolean;
};

function modalTitle(
  role: UserRole | null | undefined,
  traineeName: string
): string {
  if (role === 'supervisor_professor') {
    return `ثبت ارزشیابی کارورز - ${traineeName}`;
  }
  if (role === 'mentor_teacher') {
    return `ارزیابی کارورز - ${traineeName}`;
  }
  return `ارزیابی مدیر مدرسه - ${traineeName}`;
}

// تابع کمکی برای آماده‌سازی مقادیر اولیه (بیرون از هوک برای جلوگیری از رندرهای بیهوده)
// امتیاز پیش‌فرض روی «انتخاب‌نشده» می‌ماند (نه ۵) — چون معلم باید واقعاً یک
// مقدار انتخاب کند، و مدیر مدرسه اصلاً مجبور نیست امتیاز بدهد.
function getInitialGradingForm(week: DailyApprovalWeek | null) {
  return {
    advisorFeedback: week?.feedback.advisor ?? '',
    scoreInput: week?.score === null ? '' : String(week?.score ?? ''),
    mentorRating: (week?.feedback.mentorRating ?? null) as DailyApprovalCompetencyRating | null,
    mentorFeedback: week?.feedback.mentor ?? '',
    principalRating: (week?.feedback.principalRating ?? null) as DailyApprovalCompetencyRating | null,
    principalFeedback: week?.feedback.principal ?? '',
    principalAttendance: week?.feedback.principalAttendance ?? [],
    principalSupervisorVisits: week?.feedback.principalSupervisorVisits ?? [],
  };
}

export function useDailyApprovalWeekGradingModal({
  role,
  trainee,
  week,
  actionBusy,
  onClose,
  onSaveSupervisor,
  onSaveMentor,
  onSavePrincipal,
  onSavePrincipalVisits,
  principalPresenceOnly = false,
}: UseDailyApprovalWeekGradingModalInput) {
  const {
    value: draftValue,
    hasDraft: hasGradingDraft,
    setValue: setGradingDraft,
    clearDraft: clearGradingDraft,
  } = useLocalFormDraft<{
    advisorFeedback: string;
    scoreInput: string;
    mentorFeedback: string;
    principalFeedback: string;
  }>({
    key:
      trainee && week
        ? `daily-approval-grading:${trainee.id}:${week.weekNumber}`
        : 'daily-approval-grading:placeholder',
    initialValue: {
      advisorFeedback: '',
      scoreInput: '',
      mentorFeedback: '',
      principalFeedback: '',
    },
  });

  // مقداردهی با Lazy Initializer برای بهینه‌سازی عملکرد در رندر اول
  const [advisorFeedback, setAdvisorFeedback] = useState(
    () => getInitialGradingForm(week).advisorFeedback
  );
  const [scoreInput, setScoreInput] = useState(
    () => getInitialGradingForm(week).scoreInput
  );
  const [schoolVisited, setSchoolVisited] = useState(
    () => week?.schoolVisited === true || week?.mentorPresent === true
  );
  const [mentorRating, setMentorRating] = useState<DailyApprovalCompetencyRating | null>(
    () => getInitialGradingForm(week).mentorRating
  );
  const [mentorFeedback, setMentorFeedback] = useState(
    () => getInitialGradingForm(week).mentorFeedback
  );
  const [principalRating, setPrincipalRating] =
    useState<DailyApprovalCompetencyRating | null>(
      () => getInitialGradingForm(week).principalRating
    );
  const [principalFeedback, setPrincipalFeedback] = useState(
    () => getInitialGradingForm(week).principalFeedback
  );

  const [principalAttendance, setPrincipalAttendance] = useState<string[]>(
    () => getInitialGradingForm(week).principalAttendance
  );
  const [principalSupervisorVisits, setPrincipalSupervisorVisits] = useState<string[]>(
    () => getInitialGradingForm(week).principalSupervisorVisits
  );
  const attendanceDays = getPrincipalAttendanceDays(week?.submittedAt);

  const resetForm = useCallback(() => {
    const initial = getInitialGradingForm(week);
    const restored = hasGradingDraft ? draftValue : null;
    setAdvisorFeedback(restored?.advisorFeedback ?? initial.advisorFeedback);
    setScoreInput(restored?.scoreInput ?? initial.scoreInput);
    setSchoolVisited(week?.schoolVisited === true || week?.mentorPresent === true);
    setMentorRating(initial.mentorRating);
    setMentorFeedback(restored?.mentorFeedback ?? initial.mentorFeedback);
    setPrincipalRating(initial.principalRating);
    setPrincipalFeedback(restored?.principalFeedback ?? initial.principalFeedback);
    setPrincipalAttendance(initial.principalAttendance);
    setPrincipalSupervisorVisits(initial.principalSupervisorVisits);
  },[draftValue, hasGradingDraft, week]);

  // هر بار trainee/week عوض بشه (نه فقط موقع باز شدن مودال) فرم رو ریست کن —
  // طبق الگوی رسمی React این کار مستقیم حین رندر انجام می‌شه، نه با
  // useEffect (که یک رندر اضافه/cascading render ایجاد می‌کرد):
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes
  // جزئیات هفته (بازخوردها/نمره) بعد از باز شدن مودال با `loadWeekDetail` می‌رسد و
  // شناسهٔ هفته عوض نمی‌شود؛ بدون امضای محتوا، state فرم با مقادیر خالیِ لیست
  // می‌ماند و مقادیر ثبت‌شده هیچ‌وقت داخل فیلدها نمی‌نشستند.
  const weekContentSignature = week
    ? JSON.stringify([week.score, week.status, week.schoolVisited, week.feedback])
    : '';
  const weekIdentity =
    trainee && week ? `${trainee.id}:${week.weekNumber}:${weekContentSignature}` : null;
  const [prevWeekIdentity, setPrevWeekIdentity] = useState(weekIdentity);
  if (weekIdentity !== prevWeekIdentity) {
    setPrevWeekIdentity(weekIdentity);
    resetForm();
  }

  const dropped = trainee?.status === 'dropped';
  const disabled = dropped || actionBusy;
  const mentorRatingMissing = mentorRating === null;
  // هفته وقتی `graded` است که استاد راهنما نمرهٔ نهایی داده — از آن به بعد
  // مودال هر سه نقش دیگر فقط‌نمایشی می‌شود (cascade)، صرف‌نظر از اینکه خودشان
  // قبلاً نظر ثبت کرده باشند یا نه.
  const weekCompleted = week?.status === 'graded';
  // معلم راهنما و مدیر مدرسه فقط یک بار می‌توانند روی هر گزارش نظر ثبت کنند —
  // با ثبت `teacherStatus`/`schoolAdminStatus === 'send'` فرم ورودی مخفی
  // می‌شود تا امکان ثبت مجدد/تغییر نباشد.
  const mentorAlreadySubmitted = weekCompleted || week?.teacherStatus === 'send';
  const principalAlreadySubmitted = weekCompleted || week?.schoolAdminStatus === 'send';
  // استاد راهنما برخلاف دو نقش بالا یک‌بارمصرف نیست — می‌تواند چندبار بازخورد
  // اصلاحی (رد بدون نمره) بفرستد؛ فقط با ثبت نمرهٔ نهایی (هفته `graded` می‌شود)
  // مودالش قفل می‌شود.
  const supervisorLocked = weekCompleted;
  const title = trainee ? modalTitle(role, trainee.traineeName) : '';
  const subtitle =
    trainee && week
      ? `ارزیابی هفته ${toPersianDigits(week.weekNumber)} - ${toPersianDigits(trainee.courseTitle)}`
      : '';

  const save = async () => {
    if (!trainee || !week || dropped) return;

    if (role === 'supervisor_professor') {
      const trimmed = scoreInput.trim();
      const feedback = advisorFeedback.trim();
      if (!trimmed && !feedback && !schoolVisited) {
        toast.error('لطفاً نمره، توضیحات بازخورد یا تیک حضور در مدرسه را ثبت نمایید.');
        return;
      }
      let score: number | null = null;
      if (trimmed) {
        const parsed = Number(trimmed);
        if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
          toast.error('لطفاً نمره معتبر بین ۰ تا ۱۰۰ وارد کنید.');
          return;
        }
        score = parsed;
      }
      await onSaveSupervisor({
        score,
        advisorFeedback,
        // حضور در مدرسه به نمره و بازخورد وابسته نیست و با زدن دکمهٔ ثبت اعمال می‌شود.
        schoolVisited,
      });
      clearGradingDraft();
      return;
    }

    if (role === 'mentor_teacher') {
      if (mentorRating === null) {
        toast.error('ثبت امتیاز شایستگی معلم راهنما الزامی است.');
        return;
      }
      await onSaveMentor({ mentorFeedback, mentorRating });
      clearGradingDraft();
      return;
    }

    if (role === 'school_principal') {
      // ارزیابی مدیر قبلاً ثبت/قفل شده (مثلاً بعد از نمرهٔ نهایی استاد): فقط
      // تأیید روزهای بازدید استاد مجاز است، نه پیام/امتیاز دوباره.
      if (principalAlreadySubmitted || principalPresenceOnly) {
        // وقتی ارزیابی قفل است حضور کارورز دیگر قابل ویرایش نیست.
        const attendanceToSave = principalAlreadySubmitted ? [] : principalAttendance;
        if (principalSupervisorVisits.length === 0 && attendanceToSave.length === 0) {
          toast.error(
            principalAlreadySubmitted
              ? 'لطفاً بازدید استاد راهنما را تأیید کنید.'
              : 'لطفاً حضور کارورز یا بازدید استاد راهنما را تأیید کنید.'
          );
          return;
        }
        await onSavePrincipalVisits({
          principalSupervisorVisits,
          principalAttendance: attendanceToSave,
        });
        clearGradingDraft();
        return;
      }
      if (principalRating === null) {
        toast.error('ثبت سطح شایستگی کارورز توسط مدیر مدرسه الزامی است.');
        return;
      }
      await onSavePrincipal({
        principalFeedback,
        principalRating,
        principalAttendance,
        principalSupervisorVisits,
      });
      clearGradingDraft();
    }
  };

  const persistGradingDraft = useCallback(
    (next: Partial<{
      advisorFeedback: string;
      scoreInput: string;
      mentorFeedback: string;
      principalFeedback: string;
    }>) => {
      setGradingDraft({
        advisorFeedback: next.advisorFeedback ?? advisorFeedback,
        scoreInput: next.scoreInput ?? scoreInput,
        mentorFeedback: next.mentorFeedback ?? mentorFeedback,
        principalFeedback: next.principalFeedback ?? principalFeedback,
      });
    },
    [advisorFeedback, mentorFeedback, principalFeedback, scoreInput, setGradingDraft]
  );

  return {
    title,
    subtitle,
    dropped,
    disabled,
    mentorRatingMissing,
    mentorAlreadySubmitted,
    principalAlreadySubmitted,
    supervisorLocked,
    advisorFeedback,
    setAdvisorFeedback: (next: string) => {
      setAdvisorFeedback(next);
      persistGradingDraft({ advisorFeedback: next });
    },
    scoreInput,
    handleScoreInputChange: (raw: string) => {
      const next = normalizeDailyApprovalScoreInput(raw);
      setScoreInput(next);
      persistGradingDraft({ scoreInput: next });
    },
    schoolVisited,
    setSchoolVisited,
    mentorRating,
    setMentorRating,
    mentorFeedback,
    setMentorFeedback: (next: string) => {
      setMentorFeedback(next);
      persistGradingDraft({ mentorFeedback: next });
    },
    principalRating,
    setPrincipalRating,
    principalFeedback,
    setPrincipalFeedback: (next: string) => {
      setPrincipalFeedback(next);
      persistGradingDraft({ principalFeedback: next });
    },
    attendanceDays,
    principalAttendance,
    setPrincipalAttendance,
    principalSupervisorVisits,
    setPrincipalSupervisorVisits,
    resetForm,
    save,
    close: onClose,
  };
}