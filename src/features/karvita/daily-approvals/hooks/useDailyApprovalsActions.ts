'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';

import { IS_MOCK_MODE, isRealApiMode } from '@/lib/api-mode';
import { scheduleOptimisticMutation, scheduleUndoableMutation } from '@/lib/undoable-mutation';
import { DailyApprovalsService } from '@/services/daily-approvals.service';
import { maskWeekAttachments } from '@/services/daily-approvals/attachment-visibility';
import { useUserStore } from '@/store/useUserStore';
import type {
  DailyApprovalCompetencyRating,
  DailyApprovalCourseFilter,
  DailyApprovalCourseKind,
  DailyApprovalTrainee,
  DailyApprovalWeek,
  DailyApprovalWeekDetail,
} from '@/types/daily-approvals';

import {
  applyOptimisticBulkExtendWeeks,
  buildBulkExtendUndoMessage,
} from '../lib/bulkExtendOptimistic';
import {
  scheduleWeekGradingSave,
  type DailyApprovalGradingTarget,
} from '../lib/scheduleWeekGradingSave';
import type { UseDailyApprovalsListReturn } from './useDailyApprovalsList';

type UseDailyApprovalsActionsArgs = {
  list: UseDailyApprovalsListReturn;
  kind: DailyApprovalCourseKind;
  termId: string;
};

/** انتخاب، مودال نمره، حذف، و mutation تمدید گروهی. */
export function useDailyApprovalsActions({
  list,
  kind,
  termId,
}: UseDailyApprovalsActionsArgs) {
  const role = useUserStore((state) => state.activeUser?.role);
  const [selectedTraineeId, setSelectedTraineeId] = useState<string | null>(
    null
  );
  const [gradingTarget, setGradingTarget] =
    useState<DailyApprovalGradingTarget | null>(null);
  const [weekDetail, setWeekDetail] = useState<{
    traineeId: string;
    weekId: string;
    detail: DailyApprovalWeekDetail;
  } | null>(null);
  const [weekDetailLoading, setWeekDetailLoading] = useState(false);
  const [traineeWeeksLoading, setTraineeWeeksLoading] = useState(false);
  const [bulkExtendOpen, setBulkExtendOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const selectedTrainee =
    list.items.find((row) => row.id === selectedTraineeId) ?? null;
  const gradingTrainee =
    list.items.find((row) => row.id === gradingTarget?.traineeId) ?? null;
  const gradingWeekRaw =
    gradingTrainee?.weeks.find((week) => week.id === gradingTarget?.weekId) ??
    null;
  // فقط real — گزارش دانشجو/بازخورد قبلی را که در لیست خالی می‌آید (ببین
  // کامنت mapDailyApprovalWeek) با نتیجهٔ loadWeekDetail جایگزین می‌کند؛
  // چک traineeId/weekId مانع نشتِ جزئیات هفتهٔ قبلی حین بارگذاری هفتهٔ جدید می‌شود.
  const gradingWeek =
    gradingWeekRaw &&
    weekDetail &&
    weekDetail.traineeId === gradingTarget?.traineeId &&
    weekDetail.weekId === gradingTarget?.weekId
      ? {
          ...gradingWeekRaw,
          text: weekDetail.detail.text,
          files: weekDetail.detail.files,
          filesHidden: weekDetail.detail.filesHidden,
          submittedAt: weekDetail.detail.submittedAt,
          feedback: weekDetail.detail.feedback,
        }
      : gradingWeekRaw
        ? // تا رسیدن جزئیات (یا اگر خواندنش خطا داد) پیوستِ معلم/مدیر نباید «بدون ضمیمه» نشان داده شود.
          maskWeekAttachments(gradingWeekRaw, role)
        : null;

  // بعد از باز کردن/نمره‌دادن یک هفته، به‌جای `list.reload()` (که در real mode
  // کل صفحهٔ جاری را دوباره می‌خواند — ۳ درخواست به‌ازای هر فراگیرِ نمایش
  // داده‌شده) فقط همان یک فراگیر را دوباره می‌خوانیم و در کش لیست پچ می‌کنیم.
  // mock mode چون local/بی‌هزینه است و mutationها همین الان state را عوض
  // کرده‌اند، رفتار قبلی (`list.reload()`) را نگه می‌داریم.
  const refreshTraineeDerived = useCallback(
    async (traineeId: string, status: DailyApprovalTrainee['status']) => {
      if (!isRealApiMode()) {
        await list.reload();
        return;
      }
      try {
        // در real مقدار `derived.weeks` همیشه [] است (هفته‌ها lazy لود می‌شوند)؛
        // merge مستقیم آن کارت‌های هفتهٔ فراگیر را بعد از ثبت نمره پاک می‌کرد.
        // هفته‌ها را تازه می‌خوانیم تا وضعیت/نمرهٔ جدید دیده شود؛ اگر نتیجه خالی
        // یا ناموفق بود، هفته‌های فعلیِ ردیف دست‌نخورده می‌مانند.
        const [derived, weeks] = await Promise.all([
          DailyApprovalsService.refreshTraineeDerived({ traineeId, status }),
          DailyApprovalsService.loadTraineeWeeks(traineeId),
        ]);
        list.patchItems((prev) =>
          prev.map((row) =>
            row.id === traineeId
              ? {
                  ...row,
                  ...derived,
                  weeks: weeks.length > 0 ? weeks : row.weeks,
                }
              : row
          )
        );
      } catch {
        // best-effort — اگر رفرشِ سبکِ این یک ردیف خطا بدهد، UI با آخرین
        // state (optimistic/قبلی) می‌ماند؛ toast جدا نمی‌زنیم چون خودِ
        // mutation (باز کردن هفته/ثبت نمره) already موفق بوده.
      }
    },
    [list]
  );

  const clearSelection = useCallback(() => {
    setSelectedTraineeId(null);
    setGradingTarget(null);
  }, []);

  const selectTrainee = useCallback((trainee: DailyApprovalTrainee | null) => {
    setSelectedTraineeId(trainee?.id ?? null);
    if (!trainee || trainee.weeks.length > 0 || !isRealApiMode()) return;
    setTraineeWeeksLoading(true);
    void DailyApprovalsService.loadTraineeWeeks(trainee.id).then((weeks) => {
      list.patchItems((prev) => prev.map((row) => row.id === trainee.id ? { ...row, weeks } : row));
    }).finally(() => setTraineeWeeksLoading(false));
  }, [list]);

  const closeWeekGrading = useCallback(() => {
    setGradingTarget(null);
    setWeekDetail(null);
  }, []);

  const openWeekGrading = useCallback(
    async (trainee: DailyApprovalTrainee, week: DailyApprovalWeek) => {
      if (
        week.status === 'locked_future' ||
        week.status === 'locked_dropped' ||
        week.status === 'archived' ||
        // دانشجو هنوز گزارشی برای این هفته نفرستاده (studentStatus خالی) —
        // تا وقتی گزارشی نیست، استاد/معلم راهنما/مدیر مدرسه چیزی برای
        // بازخورد دادن ندارند.
        week.status === 'draft'
      ) {
        return;
      }
      setSelectedTraineeId(trainee.id);
      setGradingTarget({ traineeId: trainee.id, weekId: week.id });
      setWeekDetail(null);

      // best-effort، جدا از باز شدن مودال — اگر خواندن گزارش/بازخورد قبلی
      // خطا بدهد، مودال بدون آن‌ها هم باز می‌شود (توست جدا نمی‌زنیم).
      if (isRealApiMode()) {
        setWeekDetailLoading(true);
        void DailyApprovalsService.loadWeekDetail({
          traineeId: trainee.id,
          weekId: week.id,
          role,
          teacherId: trainee.teacherId,
          canWatchOthers: week.canWatchOthers,
        })
          .then((detail) => {
            setWeekDetail({ traineeId: trainee.id, weekId: week.id, detail });
          })
          .catch(() => {
            // گزارش/بازخورد قبلی نمایش داده نمی‌شود؛ ثبت بازخورد جدید همچنان کار می‌کند.
          }).finally(() => setWeekDetailLoading(false));
      }

      setActionBusy(true);
      try {
        await DailyApprovalsService.openWeek({
          traineeId: trainee.id,
          weekId: week.id,
        });
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : 'باز کردن گزارش هفته ناموفق بود.'
        );
      } finally {
        setActionBusy(false);
      }

      // رفرش unreadCount/وضعیت این فراگیر در پس‌زمینه — مودال (و loading
      // state آن که به actionBusy وصل است) منتظرش نمی‌ماند؛ قبلاً همین
      // `await list.reload()` باعث می‌شد مودال تا پایان رفرش کل لیست در حالت
      // loading/غیرقابل‌بستن بماند.
      void refreshTraineeDerived(trainee.id, trainee.status);
    },
    [refreshTraineeDerived, role]
  );

  const dropTrainee = useCallback(
    (trainee: DailyApprovalTrainee) => {
      const prevSelected = selectedTraineeId;
      const prevGrading = gradingTarget;
      const traineeSnapshot = structuredClone(trainee);
      let snapshot: DailyApprovalTrainee[] = [];
      let snapshotTotal = 0;

      scheduleUndoableMutation({
        tone: 'error',
        message: 'وضعیت کارورز به حذف تغییر یافت.',
        undoLabel: 'لغو',
        // real mode: commit تا بسته‌شدن toast به تأخیر می‌افتد تا «لغو» واقعی باشد.
        // mock mode: commit فوری لازم است تا داده در localStorage قبل از reload ذخیره شود.
        deferCommit: !IS_MOCK_MODE,
        apply: () => {
          list.patchItems(
            (prev) => {
              snapshot = prev;
              return prev.filter((row) => row.id !== trainee.id);
            },
            (prevTotal) => {
              snapshotTotal = prevTotal;
              return Math.max(0, prevTotal - 1);
            }
          );
          if (selectedTraineeId === trainee.id) {
            setSelectedTraineeId(null);
          }
          if (gradingTarget?.traineeId === trainee.id) {
            setGradingTarget(null);
          }
        },
        revert: () => {
          list.patchItems(() => snapshot, () => snapshotTotal);
          setSelectedTraineeId(prevSelected);
          setGradingTarget(prevGrading);
        },
        commit: async () => {
          setActionBusy(true);
          try {
            await DailyApprovalsService.dropTrainee({ traineeId: trainee.id });
          } finally {
            setActionBusy(false);
          }
        },
        reverse: async () => {
          setActionBusy(true);
          try {
            await DailyApprovalsService.restoreTrainee(traineeSnapshot);
          } finally {
            setActionBusy(false);
          }
        },
        // onCommitted عمداً حذف رفرش ندارد — patchItems بالا در `apply` از قبل
        // ردیف را حذف و total را کم کرده؛ حذف موفق چیز دیگری برای رفرش کردن
        // در بقیهٔ صفحه ندارد، پس `list.reload()` اینجا فقط ۳×N درخواستِ
        // بی‌فایده بود. «لغو» (`onUndone`) همچنان reload می‌زند چون بعد از
        // احیای فراگیر داده‌های واقعی (هفته‌ها/گفتگوها) باید از سرور بیایند.
        onUndone: () => {
          void list.reload();
        },
        onError: (error) => {
          toast.error(
            error instanceof Error ? error.message : ''
          );
        },
      });
    },
    [gradingTarget, list, selectedTraineeId]
  );

  const saveSupervisorWeek = useCallback(
    async (input: {
      score: number | null;
      advisorFeedback: string;
      schoolVisited: boolean;
    }) => {
      scheduleWeekGradingSave({
        gradingTarget,
        message:
          input.score === null
            ? input.advisorFeedback.trim() === ''
              ? 'حضور شما در مدرسه ثبت شد.'
              : 'بازخورد ذخیره شد؛ گزارش به وضعیت «نیازمند ویرایش» تغییر یافت.'
            : 'نمره نهایی گزارش با موفقیت ثبت شد.',
        setGradingTarget,
        commit: async (target) => {
          setActionBusy(true);
          try {
            await DailyApprovalsService.updateWeekEvaluation({
              traineeId: target.traineeId,
              weekId: target.weekId,
              score: input.score,
              advisorFeedback: input.advisorFeedback,
              schoolVisited: input.schoolVisited,
            });
          } finally {
            setActionBusy(false);
          }
        },
        onCommitted: async (target) => {
          await refreshTraineeDerived(
            target.traineeId,
            gradingTrainee?.status ?? 'active'
          );
        },
      });
    },
    [gradingTarget, gradingTrainee, refreshTraineeDerived]
  );

  /**
   * استاد راهنما: کلید `canWatchOthers` — فایل پیوست این هفته برای معلم راهنما و مدیر مدرسه.
   * optimistic — مودال قفل نمی‌شود؛ اگر Nest رد کرد مقدار قبلی برمی‌گردد.
   */
  const setCanWatchOthers = useCallback(
    async (canWatchOthers: boolean) => {
      if (!gradingTarget) return;
      const target = gradingTarget;
      const patch = (value: boolean) =>
        list.patchItems((prev) =>
          prev.map((row) =>
            row.id === target.traineeId
              ? {
                  ...row,
                  weeks: row.weeks.map((week) =>
                    week.id === target.weekId
                      ? { ...week, canWatchOthers: value }
                      : week
                  ),
                }
              : row
          )
        );
      patch(canWatchOthers);
      try {
        await DailyApprovalsService.setCanWatchOthers({
          ...target,
          canWatchOthers,
        });
        toast.success(
          canWatchOthers
            ? 'فایل‌های پیوست برای معلم راهنما و مدیر مدرسه باز شد.'
            : 'فایل‌های پیوست دوباره فقط برای شما قابل مشاهده است.'
        );
      } catch (error) {
        patch(!canWatchOthers);
        toast.error(
          error instanceof Error && error.message
            ? error.message
            : 'تغییر دسترسی مشاهده ناموفق بود.'
        );
      }
    },
    [gradingTarget, list]
  );

  const saveMentorWeek = useCallback(
    async (input: {
      mentorFeedback: string;
      mentorRating: DailyApprovalCompetencyRating;
    }) => {
      scheduleWeekGradingSave({
        gradingTarget,
        message:
          'ارزیابی با موفقیت ثبت نهایی شد و گزارش در وضعیت تایید قرار گرفت.',
        setGradingTarget,
        commit: async (target) => {
          setActionBusy(true);
          try {
            await DailyApprovalsService.updateMentorWeekEvaluation({
              traineeId: target.traineeId,
              weekId: target.weekId,
              mentorFeedback: input.mentorFeedback,
              mentorRating: input.mentorRating,
            });
          } finally {
            setActionBusy(false);
          }
        },
        onCommitted: async (target) => {
          await refreshTraineeDerived(
            target.traineeId,
            gradingTrainee?.status ?? 'active'
          );
        },
      });
    },
    [gradingTarget, gradingTrainee, refreshTraineeDerived]
  );

  const savePrincipalWeek = useCallback(
    async (input: {
      principalFeedback: string;
      principalRating: DailyApprovalCompetencyRating | null;
      principalAttendance: string[];
      principalSupervisorVisits: string[];
    }) => {
      scheduleWeekGradingSave({
        gradingTarget,
        message: 'ارزیابی توصیفی مدیر مدرسه با موفقیت ثبت نهایی شد.',
        setGradingTarget,
        commit: async (target) => {
          setActionBusy(true);
          try {
            await DailyApprovalsService.updatePrincipalWeekEvaluation({
              traineeId: target.traineeId,
              weekId: target.weekId,
              principalFeedback: input.principalFeedback,
              principalRating: input.principalRating,
              principalAttendance: input.principalAttendance,
              principalSupervisorVisits: input.principalSupervisorVisits,
            });
          } finally {
            setActionBusy(false);
          }
        },
        onCommitted: async (target) => {
          await refreshTraineeDerived(
            target.traineeId,
            gradingTrainee?.status ?? 'active'
          );
        },
      });
    },
    [gradingTarget, gradingTrainee, refreshTraineeDerived]
  );

  /**
   * مدیر مدرسه: ثبت فقط بازدید استاد (وقتی ارزیابی اصلی‌اش قفل شده) و/یا حضور
   * کارورز (وقتی استاد راهنما دسترسی به گزارش را نداده).
   */
  const savePrincipalSupervisorVisits = useCallback(
    async (input: {
      principalSupervisorVisits: string[];
      principalAttendance?: string[];
    }) => {
      scheduleWeekGradingSave({
        gradingTarget,
        message:
          (input.principalAttendance?.length ?? 0) > 0
            ? 'حضور کارورز و بازدید استاد ثبت شد.'
            : 'بازدید استاد راهنما از مدرسه ثبت شد.',
        setGradingTarget,
        commit: async (target) => {
          setActionBusy(true);
          try {
            await DailyApprovalsService.updatePrincipalSupervisorVisits({
              traineeId: target.traineeId,
              weekId: target.weekId,
              supervisorVisits: input.principalSupervisorVisits,
              studentAttendance: input.principalAttendance,
            });
          } finally {
            setActionBusy(false);
          }
        },
        onCommitted: async (target) => {
          await refreshTraineeDerived(
            target.traineeId,
            gradingTrainee?.status ?? 'active'
          );
        },
      });
    },
    [gradingTarget, gradingTrainee, refreshTraineeDerived]
  );

  const openBulkExtend = useCallback(() => {
    setBulkExtendOpen(true);
  }, []);

  const closeBulkExtend = useCallback(() => {
    if (actionBusy) return;
    setBulkExtendOpen(false);
  }, [actionBusy]);

  const bulkExtendWeeks = useCallback(
    (input: {
      course: DailyApprovalCourseFilter;
      weekNumbers: number[];
      revokeWeekNumbers: number[];
    }) => {
      if (!termId) {
        toast.error('نیم‌سال تحصیلی مشخص نشده است.');
        return;
      }

      let snapshot: DailyApprovalTrainee[] = [];
      let snapshotTotal = 0;
      const commitTermId = termId;
      const commitCourse = input.course;

      scheduleOptimisticMutation({
        tone: 'success',
        message: buildBulkExtendUndoMessage(
          input.weekNumbers,
          input.revokeWeekNumbers
        ),
        apply: () => {
          setBulkExtendOpen(false);
          list.patchItems(
            (prev) => {
              snapshot = prev;
              return applyOptimisticBulkExtendWeeks(
                prev,
                input.weekNumbers,
                input.revokeWeekNumbers,
                commitCourse
              );
            },
            (prevTotal) => {
              snapshotTotal = prevTotal;
              return prevTotal;
            }
          );
        },
        revert: () => {
          list.patchItems(() => snapshot, () => snapshotTotal);
        },
        commit: async () => {
          setActionBusy(true);
          try {
            await DailyApprovalsService.bulkExtendWeeks({
              kind,
              termId: commitTermId,
              course: commitCourse,
              weekNumbers: input.weekNumbers,
              revokeWeekNumbers: input.revokeWeekNumbers,
            });
          } finally {
            setActionBusy(false);
          }
        },
        onCommitted: async () => {
          await list.reload();
        },
        onError: (error) => {
          toast.error(
            error instanceof Error ? error.message : ''
          );
        },
      });
    },
    [kind, list, termId]
  );

  return {
    clearSelection,
    selectedTrainee,
    selectTrainee,
    actionBusy,
    dropTrainee,
    gradingOpen: gradingTarget !== null,
    gradingTrainee,
    gradingWeek,
    weekDetailLoading,
    traineeWeeksLoading,
    openWeekGrading,
    closeWeekGrading,
    saveSupervisorWeek,
    setCanWatchOthers,
    saveMentorWeek,
    savePrincipalWeek,
    savePrincipalSupervisorVisits,
    bulkExtendOpen,
    openBulkExtend,
    closeBulkExtend,
    bulkExtendWeeks,
  };
}

export type UseDailyApprovalsActionsReturn = ReturnType<
  typeof useDailyApprovalsActions
>;
