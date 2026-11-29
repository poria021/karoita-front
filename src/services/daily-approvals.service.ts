import { isMockApiMode, isRealApiMode } from '@/lib/api-mode';
import { delayMockAdminListPage } from '@/lib/mock-admin-list-delay';
import { listRealCapacityCourses } from '@/services/organizational-capacities/real/real-organizational-capacities';
import {
  toDailyApprovalRealCatalogCourses,
  toDailyApprovalWeekOptions,
} from '@/services/daily-approvals/daily-approval-catalog-mappers';
import {
  bulkExtendMockDailyApprovalWeeks,
  dropMockDailyApprovalTrainee,
  extendMockDailyApprovalWeek,
  listMockDailyApprovalCourses,
  listMockDailyApprovalWeeks,
  listMockDailyApprovals,
  listTermsForDailyApprovalKind,
  markMockWeekRead,
  restoreMockDailyApprovalTrainee,
  setMockDailyApprovalCanWatchOthers,
  updateMockDailyApprovalWeek,
  updateMockMentorDailyApprovalWeek,
  updateMockPrincipalDailyApprovalWeek,
  updateMockPrincipalSupervisorVisits,
} from '@/services/daily-approvals/mock/mock-daily-approvals-store';
import {
  approveRealPrincipalSupervisorVisits,
  assertDailyApprovalsMutationReady,
  dropRealDailyApprovalTrainee,
  markRealDailyApprovalWeekOpened,
  scoreRealDailyApprovalWeek,
  setRealDailyApprovalCanWatchOthers,
  submitMentorFeedbackReal,
  submitPrincipalFeedbackReal,
} from '@/services/daily-approvals/real/real-daily-approvals-mutations';
import {
  getRealDailyApprovalsMentorCapacity,
  listRealDailyApprovalTerms,
  listRealDailyApprovals,
  loadRealDailyApprovalWeekDetail,
  loadRealDailyApprovalTraineeWeeks,
  readRealWeekCanWatchOthers,
  refreshRealDailyApprovalTraineeDerived,
  type DailyApprovalTraineeDerived,
} from '@/services/daily-approvals/real/real-daily-approvals-reads';
import {
  getRealAcademicSettings,
  getRealWeeksForLesson,
} from '@/services/syllabus-config/real/real-syllabus-reads';
import {
  isAttachmentObserverRole,
  maskDetailAttachments,
  maskTraineeAttachments,
} from '@/services/daily-approvals/attachment-visibility';
import { readDailyApprovalPassingScoreThreshold } from '@/services/syllabus-config/mock/mock-syllabus-daily-approvals-reads';
import {
  assertMockClientHasPermission,
  MOCK_AUTHZ_DENIED,
} from '@/services/mock/mock-authz';
import { useUserStore } from '@/store/useUserStore';
import type { UserRole } from '@/types/auth';
import type { NestMentorCapacity } from '@/types/nest-student-enrollments';
import type {
  BulkExtendDailyApprovalWeeksInput,
  BulkExtendDailyApprovalWeeksResult,
  DailyApprovalCatalogCourse,
  DailyApprovalCourseFilter,
  DailyApprovalCourseKind,
  DailyApprovalTrainee,
  DailyApprovalTraineeStatus,
  DailyApprovalTermOption,
  DailyApprovalWeekDetail,
  DailyApprovalWeek,
  DailyApprovalWeekOption,
  DropDailyApprovalTraineeInput,
  ExtendDailyApprovalWeekInput,
  ListDailyApprovalsInput,
  ListDailyApprovalsPage,
  UpdateDailyApprovalWeekInput,
  UpdateMentorDailyApprovalWeekInput,
  UpdatePrincipalDailyApprovalWeekInput,
} from '@/types/daily-approvals';
import { DEFAULT_PAGE_LIMIT } from '@/utils/offset-limit-page';

export const DAILY_APPROVALS_PAGE_SIZE = DEFAULT_PAGE_LIMIT;

const REVIEW_ROLES = new Set<UserRole>([
  'supervisor_professor',
  'mentor_teacher',
  'school_principal',
]);

function requireDailyApprovalsReview(): void {
  if (isRealApiMode()) {
    assertDailyApprovalsMutationReady('DailyApprovalsService');
  }
  assertMockClientHasPermission('daily-approval.review');
  const actor = useUserStore.getState().activeUser;
  if (!actor || !REVIEW_ROLES.has(actor.role)) {
    throw new Error(MOCK_AUTHZ_DENIED);
  }
}

function requireReviewRole(role: UserRole): void {
  requireDailyApprovalsReview();
  const actor = useUserStore.getState().activeUser;
  if (!actor || actor.role !== role) {
    throw new Error(MOCK_AUTHZ_DENIED);
  }
}

/**
 * shape خالی `DailyApprovalTrainee` برای mutationهای real که فقط پاسخ خالی
 * بک‌اند را دارند (score/conversations بدنهٔ مفید برنمی‌گردانند). فراخوان
 * (`useDailyApprovalsActions`) مقدار برگشتی را دور می‌ریزد و بعد از ثبت
 * `list.reload()` می‌زند — این فقط برای رعایت قرارداد تایپ متد سرویس است.
 */
function emptyDailyApprovalStub(
  traineeId: string,
  weekId: string
): DailyApprovalTrainee {
  return {
    id: traineeId,
    traineeName: '',
    identifier: '',
    major: '',
    schoolName: null,
    kind: 'internship',
    level: 1,
    courseKey: 'intern1',
    courseTitle: '',
    termId: '',
    termTitle: '',
    status: 'active',
    unreadCount: 0,
    hasSubmitted: true,
    progressiveGrade: { gradedCount: 0, final20: null, statusLabel: 'در جریان' },
    weeks: [
      {
        id: weekId,
        weekNumber: 0,
        status: 'graded',
        score: null,
        text: '',
        files: [],
        feedback: {},
        readBySupervisor: false,
      },
    ],
  };
}

/**
 * نمرهٔ گزارش هفتگی کارورز.
 * picker نیم‌سال/درس از `semesters_all`؛ هفته از `GET weeks/lesson`؛ بقیهٔ mutationها fail-closed.
 */
export const DailyApprovalsService = {
  /** کارورزی → `structure=semester`؛ کارآموزی → `podmani` — همان کلید ظرفیت. */
  async listTerms(
    kind: DailyApprovalCourseKind
  ): Promise<DailyApprovalTermOption[]> {
    if (!isMockApiMode()) {
      return listRealDailyApprovalTerms(kind);
    }
    requireDailyApprovalsReview();
    return listTermsForDailyApprovalKind(kind);
  },

  async listCourses(input: {
    kind: DailyApprovalCourseKind;
    termId: string;
  }): Promise<DailyApprovalCatalogCourse[]> {
    if (!isMockApiMode()) {
      return toDailyApprovalRealCatalogCourses(
        await listRealCapacityCourses(input.kind, input.termId)
      );
    }
    requireDailyApprovalsReview();
    return listMockDailyApprovalCourses(input.kind);
  },

  async listWeeks(input: {
    kind: DailyApprovalCourseKind;
    termId: string;
    lessonId: string;
    courseFilter: Exclude<DailyApprovalCourseFilter, 'all'>;
  }): Promise<DailyApprovalWeekOption[]> {
    if (!isMockApiMode()) {
      const { weeks } = await getRealWeeksForLesson(input.termId, input.lessonId);
      return toDailyApprovalWeekOptions(
        weeks.filter((week) => week.status !== 'archived')
      );
    }
    requireDailyApprovalsReview();
    return listMockDailyApprovalWeeks(input.kind, input.courseFilter);
  },

  async getPassingScoreThreshold(): Promise<number> {
    if (!isMockApiMode()) {
      const settings = await getRealAcademicSettings();
      return settings.passingScoreThreshold;
    }
    requireDailyApprovalsReview();
    return readDailyApprovalPassingScoreThreshold();
  },

  async listPage(
    input: ListDailyApprovalsInput
  ): Promise<ListDailyApprovalsPage> {
    if (!isMockApiMode()) {
      return listRealDailyApprovals(input);
    }
    requireDailyApprovalsReview();
    await delayMockAdminListPage();
    const page = listMockDailyApprovals(input);
    const role = useUserStore.getState().activeUser?.role;
    if (!isAttachmentObserverRole(role)) return page;
    // گزارش برای هر سه نقش می‌رود؛ فایل پیوست تا اجازهٔ استاد (canWatchOthers) فقط دست استاد است.
    const threshold = readDailyApprovalPassingScoreThreshold();
    return {
      ...page,
      items: page.items.map((row) => maskTraineeAttachments(row, role, threshold)),
    };
  },

  async loadTraineeWeeks(traineeId: string): Promise<DailyApprovalWeek[]> {
    if (!isRealApiMode()) return [];
    return loadRealDailyApprovalTraineeWeeks(traineeId);
  },

  /** GET `/student-enrollments/mentor/capacity` — ظرفیت منتور در یک ترم. */
  async getMentorCapacity(semesterId: string): Promise<NestMentorCapacity> {
    return getRealDailyApprovalsMentorCapacity(semesterId);
  },

  /** باز کردن هفته را خوانده‌شده علامت می‌زند. */
  async openWeek(input: {
    traineeId: string;
    weekId: string;
  }): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      await markRealDailyApprovalWeekOpened(input);
      return emptyDailyApprovalStub(input.traineeId, input.weekId);
    }
    requireDailyApprovalsReview();
    return markMockWeekRead(input);
  },

  /**
   * فقط real — گزارش دانشجو (متن/فایل) + بازخورد قبلی نقش جاری را برای همین
   * یک هفته می‌خواند؛ mock همیشه این داده را از قبل توی `trainee.weeks` دارد
   * پس اینجا چیزی نمی‌خواند (خالی برگرداندن در mock باعث پاک‌شدن داده‌ی
   * موجود نمی‌شود چون فراخوان فقط در real mode این متد را صدا می‌زند —
   * ببین `openWeekGrading` در `useDailyApprovalsActions`).
   */
  async loadWeekDetail(input: {
    traineeId: string;
    weekId: string;
    role: UserRole | null | undefined;
    teacherId?: string | null;
    /** کلید استاد راهنما؛ فایل پیوست برای معلم/مدیر مدرسه فقط وقتی true است باز می‌شود. */
    canWatchOthers?: boolean;
  }): Promise<DailyApprovalWeekDetail> {
    // معلم/مدیر: کلید `canWatchOthers` را لحظهٔ باز شدن کارت تازه از سرور می‌خوانیم،
    // نه از کش لیست — وگرنه تیکِ تازهٔ استاد یک بار دیرتر اعمال می‌شد.
    const [detail, canWatchOthers] = await Promise.all([
      loadRealDailyApprovalWeekDetail({
        enrollmentId: input.traineeId,
        weekId: input.weekId,
        role: input.role,
        teacherId: input.teacherId,
      }),
      isAttachmentObserverRole(input.role)
        ? readRealWeekCanWatchOthers(input.traineeId, input.weekId)
        : Promise.resolve(input.canWatchOthers),
    ]);
    return maskDetailAttachments(detail, input.role, canWatchOthers);
  },

  /**
   * فقط real — هفته‌ها/unreadCount/نمرهٔ پیش‌رونده *فقط یک* فراگیر را دوباره
   * می‌خواند (۳ درخواست) تا فراخوان بتواند بعد از یک mutation فقط همان یک
   * ردیف را در کشِ لیست پچ کند، به‌جای `listPage` کامل برای کل صفحه — ببین
   * `refreshTraineeDerived` در `useDailyApprovalsActions`.
   */
  async refreshTraineeDerived(input: {
    traineeId: string;
    status: DailyApprovalTraineeStatus;
  }): Promise<DailyApprovalTraineeDerived> {
    return refreshRealDailyApprovalTraineeDerived(input.traineeId, input.status);
  },

  /**
   * real: `PATCH student-weeks/{id}/score` — فقط نمرهٔ عددی، بدون متن بازخورد
   * (هنوز جای واقعی ندارد). شیءِ برگشتی فقط برای رعایت قرارداد تایپه — تنها
   * فراخوان این متد (`useDailyApprovalsActions`) مقدارش را دور می‌ریزد و برای
   * تصویر واقعی بعد از ثبت `list.reload()` می‌زند.
   */
  async updateWeekEvaluation(
    input: UpdateDailyApprovalWeekInput
  ): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      await scoreRealDailyApprovalWeek(input);
      return emptyDailyApprovalStub(input.traineeId, input.weekId);
    }
    requireReviewRole('supervisor_professor');
    await new Promise((resolve) => setTimeout(resolve, 250));
    return updateMockDailyApprovalWeek({
      ...input,
      advisorFeedback: input.advisorFeedback.trim(),
    });
  },

  /**
   * real: امتیاز شایستگی (الزامی) + بازخورد متنی (اختیاری) معلم راهنما را
   * به‌عنوان یک پیام در گفتگوی هفته (`conversations`) می‌فرستد — ببین
   * `submitMentorFeedbackReal`. شیءِ برگشتی فقط برای رعایت قرارداد تایپه؛
   * فراخوان بعد از ثبت `list.reload()` می‌زند.
   */
  async updateMentorWeekEvaluation(
    input: UpdateMentorDailyApprovalWeekInput
  ): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      await submitMentorFeedbackReal(input);
      return emptyDailyApprovalStub(input.traineeId, input.weekId);
    }
    requireReviewRole('mentor_teacher');
    await new Promise((resolve) => setTimeout(resolve, 250));
    return updateMockMentorDailyApprovalWeek({
      ...input,
      mentorFeedback: input.mentorFeedback.trim(),
    });
  },

  /**
   * real: بازخورد توصیفی و/یا امتیاز شایستگی مدیر مدرسه (هر دو اختیاری، ولی
   * حداقل یکی الزامی) را به‌عنوان پیام در گفتگوی هفته می‌فرستد — ببین
   * `submitPrincipalFeedbackReal`.
   */
  async updatePrincipalWeekEvaluation(
    input: UpdatePrincipalDailyApprovalWeekInput
  ): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      await submitPrincipalFeedbackReal(input);
      return emptyDailyApprovalStub(input.traineeId, input.weekId);
    }
    requireReviewRole('school_principal');
    await new Promise((resolve) => setTimeout(resolve, 250));
    return updateMockPrincipalDailyApprovalWeek({
      ...input,
      principalFeedback: input.principalFeedback.trim(),
    });
  },

  /**
   * مدیر مدرسه: فقط تأیید روزهای بازدید استاد راهنما — حتی بعد از نمرهٔ نهایی
   * و قفل‌شدنِ ارزیابی مدیر. پیام/امتیازی ثبت نمی‌شود.
   */
  async updatePrincipalSupervisorVisits(input: {
    traineeId: string;
    weekId: string;
    supervisorVisits: string[];
    /** تأیید حضور کارورز (اختیاری) — برای مدیری که به گزارش دسترسی ندارد. */
    studentAttendance?: string[];
  }): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      await approveRealPrincipalSupervisorVisits({
        weekId: input.weekId,
        supervisorVisits: input.supervisorVisits,
        studentAttendance: input.studentAttendance,
      });
      return emptyDailyApprovalStub(input.traineeId, input.weekId);
    }
    requireReviewRole('school_principal');
    await new Promise((resolve) => setTimeout(resolve, 250));
    return updateMockPrincipalSupervisorVisits(input);
  },

  /** استاد راهنما: کلید `canWatchOthers` — باز/بسته‌کردن فایل پیوست این هفته برای معلم راهنما و مدیر مدرسه. */
  async setCanWatchOthers(input: {
    traineeId: string;
    weekId: string;
    canWatchOthers: boolean;
  }): Promise<void> {
    if (isRealApiMode()) {
      await setRealDailyApprovalCanWatchOthers(input);
      return;
    }
    requireReviewRole('supervisor_professor');
    await new Promise((resolve) => setTimeout(resolve, 200));
    setMockDailyApprovalCanWatchOthers(input);
  },

  async extendWeek(
    input: ExtendDailyApprovalWeekInput
  ): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      assertDailyApprovalsMutationReady('DailyApprovalsService.extendWeek');
    }
    requireReviewRole('supervisor_professor');
    await new Promise((resolve) => setTimeout(resolve, 200));
    return extendMockDailyApprovalWeek(input);
  },

  async bulkExtendWeeks(
    input: BulkExtendDailyApprovalWeeksInput
  ): Promise<BulkExtendDailyApprovalWeeksResult> {
    if (isRealApiMode()) {
      assertDailyApprovalsMutationReady('DailyApprovalsService.bulkExtendWeeks');
    }
    requireReviewRole('supervisor_professor');
    await new Promise((resolve) => setTimeout(resolve, 250));
    return bulkExtendMockDailyApprovalWeeks({
      ...input,
      weekNumbers: input.weekNumbers.map((weekNumber) =>
        Number(String(weekNumber))
      ),
      revokeWeekNumbers: (input.revokeWeekNumbers ?? []).map((weekNumber) =>
        Number(String(weekNumber))
      ),
    });
  },

  /** real: `PATCH student-enrollments/{id}/cancel` — حذف کارورز از کلاس. */
  async dropTrainee(
    input: DropDailyApprovalTraineeInput
  ): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      await dropRealDailyApprovalTrainee(input.traineeId);
      return emptyDailyApprovalStub(input.traineeId, '');
    }
    requireReviewRole('supervisor_professor');
    await new Promise((resolve) => setTimeout(resolve, 200));
    return dropMockDailyApprovalTrainee(input.traineeId);
  },

  /** برگرداندن snapshot قبل از حذف (فقط mock). */
  async restoreTrainee(
    trainee: DailyApprovalTrainee
  ): Promise<DailyApprovalTrainee> {
    if (isRealApiMode()) {
      assertDailyApprovalsMutationReady('DailyApprovalsService.restoreTrainee');
    }
    requireReviewRole('supervisor_professor');
    await new Promise((resolve) => setTimeout(resolve, 150));
    return restoreMockDailyApprovalTrainee(trainee);
  },
};
