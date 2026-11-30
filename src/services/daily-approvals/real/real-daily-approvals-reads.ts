import {
  toDailyApprovalRealCatalogCourses,
} from '@/services/daily-approvals/daily-approval-catalog-mappers';
import { DAILY_APPROVAL_PASSING_SCORE } from '@/features/karvita/daily-approvals/constants';
import {
  buildDailyApprovalProgressiveGradeFromSummary,
} from '@/services/daily-approvals/daily-approval-derived';
import { loadWeekConversationMessages } from '@/services/daily-approvals/real/real-daily-approvals-conversations';
import { conversationsApi } from '@/services/conversations/real/conversations.api';
import {
  resolveLatestStudentSubmission,
  resolveWeekFeedback,
} from '@/services/internship-enrollment/real/mappers/week-feedback';
import {
  listRealCapacityCourses,
  listRealCapacityTerms,
} from '@/services/organizational-capacities/real/real-organizational-capacities';
import { nestStructureForCapacityKind } from '@/services/organizational-capacities/real/real-organizational-capacities-mappers';
import { loadAllSemesters } from '@/features/karvita/dashboard/hooks/useCurrentTerms';
import {
  pickCurrentSemester,
  semesterKind,
  type CurrentTermKind,
} from '@/features/karvita/dashboard/lib/current-terms';
import { getRealAcademicSettings } from '@/services/syllabus-config/real/real-syllabus-reads';
import {
  isAdvisorRejectionSuperseded,
  mapWeekStatus,
  isWeekArchived,
  studentWeekId,
} from '@/services/internship-enrollment/real/real-enrollment-mappers';
import { strictLessonLevelFromTitle } from '@/services/internship-enrollment/real/mappers/lesson-matching';
import { resolveEnrollmentMentor } from '@/services/internship-enrollment/real/mappers/enrollment-summary';
import { studentEnrollmentsApi } from '@/services/internship-enrollment/real/student-enrollments.api';
import { requireNestTransport } from '@/services/require-nest-transport';
import { useUserStore } from '@/store/useUserStore';
import type { UserRole } from '@/types/auth';
import type {
  DailyApprovalAttachment,
  DailyApprovalCourseFilter,
  DailyApprovalProgressiveGrade,
  DailyApprovalTermOption,
  DailyApprovalTrainee,
  DailyApprovalTraineeStatus,
  DailyApprovalWeek,
  DailyApprovalWeekDetail,
  ListDailyApprovalsInput,
  ListDailyApprovalsPage,
} from '@/types/daily-approvals';
import type { InternshipEnrollmentLevel } from '@/types/internship-enrollment';
import type { NestConversation } from '@/types/nest-conversations';
import type {
  NestMentorStudent,
  NestMentorCapacity,
  NestScoreSummary,
  NestStudentWeek,
} from '@/types/nest-student-enrollments';
import type { NestStudentEnrollment } from '@/types/nest-student-enrollments';

/**
 * فقط فراگیر به `open-course-selection` دسترسی دارد (نقش‌های دیگر ۴۰۳).
 * میز کار ارزیابی/منطقه چند بار listTerms می‌زند؛ نباید همان GET شکست‌خورده را تکرار کند.
 */
function shouldSkipOpenCourseSelection(): boolean {
  const role = useUserStore.getState().activeUser?.role;
  // بدون نقش معلوم open را امتحان می‌کنیم (مثل قبل)؛ فقط نقش‌های غیر فراگیر را skip می‌کنیم.
  if (!role) return false;
  return role !== 'student' && role !== 'skill_learner';
}

const STAFF_SEMESTERS_TTL_MS = 30_000;
let staffSemestersCache: {
  at: number;
  promise: ReturnType<typeof loadAllSemesters>;
} | null = null;

/**
 * `GET /admin/semester` را چند ثانیه کش می‌کند؛ میز کار چند بار listTerms می‌زند و
 * وقتی مسیر برای نقش بسته باشد `loadAllSemesters` چند درخواست جایگزین هم می‌زند.
 */
function loadStaffSemesters(): ReturnType<typeof loadAllSemesters> {
  const now = Date.now();
  if (staffSemestersCache && now - staffSemestersCache.at < STAFF_SEMESTERS_TTL_MS) {
    return staffSemestersCache.promise;
  }
  const promise = loadAllSemesters();
  staffSemestersCache = { at: now, promise };
  // شکست کش نمی‌شود تا درخواست بعدی دوباره امتحان کند.
  promise.catch(() => {
    if (staffSemestersCache?.promise === promise) staffSemestersCache = null;
  });
  return promise;
}

/**
 * نقش‌های غیر فراگیر به `open-course-selection` دسترسی ندارند؛ نیم‌سال باز را از
 * `GET /admin/semester` و با همان قاعدهٔ «نیم‌سال جاری» میز کار (`pickCurrentSemester`:
 * اول کلاس‌های در جریان، بعد انتخاب واحد باز) پیدا می‌کنیم و بقیه را `ended` می‌گذاریم.
 * اگر فهرست نیامد یا پاسخ هیچ گیتی (`startClasses`/`courseSelection`) نداشت، وضعیت
 * نامعلوم است و `ended` ست نمی‌شود (پیش‌فرض صفحه همان جدیدترین ترم می‌ماند).
 */
async function flagOpenTermForStaff(
  kind: ListDailyApprovalsInput['kind'],
  terms: DailyApprovalTermOption[]
): Promise<DailyApprovalTermOption[]> {
  const semesters = await loadStaffSemesters().catch(() => undefined);
  if (!semesters) return terms;

  const termKind: CurrentTermKind =
    nestStructureForCapacityKind(kind) === 'podmani' ? 'podmani' : 'semester';
  const gatesKnown = semesters.some(
    (item) =>
      semesterKind(item) === termKind &&
      (typeof item.startClasses === 'boolean' ||
        typeof item.courseSelection === 'boolean')
  );
  if (!gatesKnown) return terms;

  const current = pickCurrentSemester(semesters, termKind);
  const currentId = current ? current.id || current._id : undefined;
  return terms.map((term) => ({
    ...term,
    ended: !currentId || term.id !== currentId,
  }));
}

/**
 * فهرست نیم‌سال‌ها برای سلکت‌باکس استاد/معلم/مدیر مدرسه — همان منطق صفحهٔ گزارش‌نویسی
 * دانشجو: نیم‌سالِ باز از `GET /student-enrollments/open-course-selection` گرفته می‌شود و
 * هر نیم‌سالِ دیگر «پایان‌یافته» (آرشیو) حساب می‌شود (ببین `isActiveInOpenTerm` در
 * `real-enrollment-reads.ts`). اگر درخواست خطا بدهد یا ساختار نیم‌سالِ باز با نوع این
 * ماژول (کارورزی/کارآموزی) نخواند، وضعیت نامعلوم است و `ended` ست نمی‌شود.
 *
 * نقش‌های غیر فراگیر (استاد/معلم/مدیر) `open-course-selection` را صدا نمی‌زنند؛
 * نیم‌سال باز آن‌ها از `flagOpenTermForStaff` می‌آید.
 */
export async function listRealDailyApprovalTerms(
  kind: ListDailyApprovalsInput['kind']
): Promise<DailyApprovalTermOption[]> {
  // جدیدترین نیم‌سال اول — همهٔ نقش‌ها (و پیش‌فرض صفحه) به همین ترتیب تکیه می‌کنند.
  const terms = await listRealCapacityTerms(kind);
  if (shouldSkipOpenCourseSelection()) return flagOpenTermForStaff(kind, terms);

  const open = await studentEnrollmentsApi
    .getOpenCourseSelection()
    .catch(() => undefined);
  if (open === undefined) return terms;

  if (open) {
    const expected = nestStructureForCapacityKind(kind);
    const structure = String(open.structure);
    const sameKind =
      structure === expected ||
      (expected === 'podmani' && structure === 'modular');
    if (!sameKind) return terms;
  }

  return terms.map((term) => ({
    ...term,
    ended: !open || term.id !== open.id,
  }));
}

function extractSchoolName(
  schoolId: NestStudentEnrollment['schoolId']
): string | null {
  if (!schoolId || typeof schoolId === 'string') return null;
  const record = schoolId as { title?: string; name?: string };
  return record.title ?? record.name ?? null;
}

const LEVEL_MAP: Record<
  Exclude<DailyApprovalCourseFilter, 'all'>,
  InternshipEnrollmentLevel
> = {
  intern1: 1,
  intern2: 2,
  intern3: 3,
  intern4: 4,
  appr1: 1,
  appr2: 2,
};

const EMPTY_GRADE: DailyApprovalProgressiveGrade = {
  gradedCount: 0,
  final20: null,
  statusLabel: 'در جریان',
};

type LessonLookup = Map<
  string,
  {
    courseKey: Exclude<DailyApprovalCourseFilter, 'all'>;
    courseTitle: string;
    level: number;
  }
>;

function mapRow(
  row: NestMentorStudent,
  fallbackCourseKey: Exclude<DailyApprovalCourseFilter, 'all'>,
  input: ListDailyApprovalsInput,
  lessonLookup: LessonLookup
): DailyApprovalTrainee {
  const id = row.id ?? row._id ?? row.studentId ?? '';
  const firstName = row.student?.firstName ?? '';
  const lastName = row.student?.lastName ?? '';
  const traineeName =
    [firstName, lastName].filter(Boolean).join(' ') || 'نامشخص';
  const status: DailyApprovalTraineeStatus =
    row.status === 'dropped' || row.status === 'cancelled' ? 'dropped' : 'active';

  const lessonId = typeof row.lessonId === 'string' ? row.lessonId : undefined;
  const resolved = lessonId ? lessonLookup.get(lessonId) : undefined;
  const courseKey = resolved?.courseKey ?? lessonId ?? fallbackCourseKey;
  const courseTitle = resolved?.courseTitle ?? '';

  return {
    id,
    traineeName,
    identifier: row.student?.phone ?? id,
    major: '',
    schoolName: extractSchoolName(row.schoolId),
    // برای تشخیص پیام معلم در گفتگوی هفته وقتی استاد راهنما مودال را باز
    // می‌کند — ببین loadRealDailyApprovalWeekDetail پایین همین فایل.
    teacherId: resolveEnrollmentMentor(row)?.id ?? null,
    kind: input.kind,
    level: resolved?.level ?? LEVEL_MAP[courseKey] ?? 1,
    courseKey,
    courseTitle,
    termId: input.termId,
    termTitle: '',
    status,
    unreadCount: 0,
    hasSubmitted: false,
    progressiveGrade: EMPTY_GRADE,
    // زیر پر می‌شود — ببین loadRealDailyApprovalWeeks در listRealDailyApprovals.
    weeks: [],
  };
}

/**
 * GET `/student-enrollments/{id}/weeks` → کارت‌های هفتهٔ همین فراگیر برای گرید نمره‌دهی.
 * متن/فایل هر هفته اینجا خوانده نمی‌شود (یعنی N نامزد × M هفته درخواستِ
 * submissions اضافه می‌شد که برای یک لیست صفحه‌بندی‌شده سنگین است) — مودال
 * نمره‌دهی برای همین یک هفته، جدا و به‌درخواست، متن/فایل را می‌خواند.
 *
 * رنگ/وضعیت کارت و نمره از چهار فیلد صریح `mentorStatus`/`teacherStatus`/
 * `studentStatus` و `status` کلی هفته مشتق می‌شوند (ببین `mapWeekStatus`)، نه
 * از حدس‌زدن روی گفتگو. `teacherStatus`/`schoolAdminStatus` خام هم روی
 * `DailyApprovalWeek` می‌مانند تا مودال ارزیابی معلم راهنما/مدیر مدرسه بتواند
 * قفل‌بودن فرم خودش را تشخیص دهد (ببین `useDailyApprovalWeekGradingModal`).
 */
function mapDailyApprovalWeek(
  week: NestStudentWeek,
  index: number,
  rejectionSuperseded = false
): DailyApprovalWeek {
  const completed = week.status === 'completed';
  return {
    id: studentWeekId(week),
    weekNumber: index + 1,
    status: mapWeekStatus(week, { rejectionSuperseded }),
    score: completed && typeof week.score === 'number' ? week.score : null,
    weightedScore: typeof week.weightedScore === 'number' ? week.weightedScore : null,
    text: '',
    files: [],
    feedback: {},
    readBySupervisor: false,
    teacherStatus: week.teacherStatus ?? null,
    schoolAdminStatus: week.schoolAdminStatus ?? null,
    schoolVisited: week.schoolVisited === true,
    mentorPresent: week.isMentorPresent === true,
    mentorPresenceApproved: week.isApprovedBySchoolAdminMentorPresent === true,
    mentorPresentAt: week.mentorPresentAt ?? null,
    studentPresenceApproved: week.isApprovedBySchoolAdminStudentPresent === true,
    studentPresentAt: week.studentPresentAt ?? null,
    canWatchOthers: week.canWatchOthers === true,
    isArchived: isWeekArchived(week),
  };
}

/**
 * همهٔ گفتگوهای این ثبت‌نام را یک‌بار می‌خواند — هم برای جمع `unreadCount`
 * (ببین کامنت پایین) هم برای وضعیت «ارسال شده» هر هفته در `mapDailyApprovalWeek`،
 * تا به‌جای N درخواست (یکی به‌ازای هر هفته) فقط یک درخواست به‌ازای هر فراگیر بزنیم.
 */
async function loadRealEnrollmentConversations(
  enrollmentId: string
): Promise<NestConversation[]> {
  if (!enrollmentId) return [];
  try {
    return await conversationsApi.listByEnrollment(enrollmentId);
  } catch {
    return [];
  }
}

/**
 * هفته‌هایی که بک‌اند هنوز mentorStatus را send نگه داشته ولی دانشجو بعد از
 * بازخورد رد استاد دوباره ارسال کرده. فقط برای هفته‌های نیازمند ویرایش گفتگو
 * خوانده می‌شود (نه همهٔ هفته‌ها) تا هزینهٔ درخواست اضافه محدود بماند.
 */
async function findSupersededRejectionWeekIds(
  enrollmentId: string,
  weeks: readonly NestStudentWeek[]
): Promise<Set<string>> {
  const candidates = weeks.filter(
    (week) =>
      week.status !== 'completed' &&
      week.mentorStatus === 'send' &&
      !isWeekArchived(week)
  );
  const ids = await Promise.all(
    candidates.map(async (week) => {
      const id = studentWeekId(week);
      const messages = await loadWeekConversationMessages(enrollmentId, id, weeks);
      const feedback = resolveWeekFeedback(messages, {});
      const latestSubmission = resolveLatestStudentSubmission(messages, {});
      return isAdvisorRejectionSuperseded(feedback?.advisorAt, [
        week.submittedAt,
        latestSubmission?.createdAt,
      ])
        ? id
        : null;
    })
  );
  return new Set(ids.filter((id): id is string => id !== null));
}

async function loadRealDailyApprovalWeeks(
  enrollmentId: string
): Promise<DailyApprovalWeek[]> {
  if (!enrollmentId) return [];
  try {
    const weeks = await studentEnrollmentsApi.listWeeks(enrollmentId);
    const superseded = await findSupersededRejectionWeekIds(enrollmentId, weeks);
    return weeks.map((week, index) =>
      mapDailyApprovalWeek(week, index, superseded.has(studentWeekId(week)))
    );
  } catch {
    return [];
  }
}

/**
 * GET `/student-enrollments/{id}/score-summary` — همان endpointای که داشبورد
 * دانشجو نمرهٔ کارنامهٔ جاری‌اش را از آن می‌گیرد؛ اینجا هم برای همان فراگیر
 * صدا زده می‌شود تا نمرهٔ استاد و دانشجو از یک منبع (بک‌اند) محاسبه شوند، نه
 * میانگین‌گیری جداگانهٔ سمت کلاینت.
 */
async function loadRealDailyApprovalScoreSummary(
  enrollmentId: string
): Promise<NestScoreSummary | null> {
  if (!enrollmentId) return null;
  try {
    return await studentEnrollmentsApi.getScoreSummary(enrollmentId);
  } catch {
    return null;
  }
}

/**
 * جمع `unreadCount` همهٔ گفتگوهای این ثبت‌نام برای بازبین جاری — چون
 * `DailyApprovalWeek.readBySupervisor` روی داده واقعی همیشه `false` می‌ماند
 * (هیچ فیلد «خوانده‌شده» در پاسخ `weeks` نیست)، محاسبهٔ unreadCount مشترک
 * mock (`withDerivedDailyApprovalTrainee`) از روی همان فیلد همیشه همه‌چیز را
 * «نخوانده» نشان می‌داد؛ این تابع مقدار واقعی را جایگزین می‌کند.
 */
function sumUnreadCount(conversations: readonly NestConversation[]): number {
  return conversations.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
}

export type DailyApprovalTraineeDerived = Pick<
  DailyApprovalTrainee,
  'weeks' | 'hasSubmitted' | 'unreadCount' | 'progressiveGrade'
>;

/**
 * هفته‌ها/unreadCount/نمرهٔ پیش‌رونده یک فراگیر را می‌خواند — منطق مشترکِ
 * `listRealDailyApprovals` (برای همهٔ ردیف‌های یک صفحه) و
 * `refreshRealDailyApprovalTraineeDerived` (برای پچ محلیِ فقط یک ردیف بعد از
 * یک mutation، بدون رفرشِ کل صفحه).
 */
async function deriveDailyApprovalTraineeFields(
  enrollmentId: string,
  status: DailyApprovalTraineeStatus,
  passingScoreThreshold: number,
  options: { gradesOnly?: boolean } = {}
): Promise<DailyApprovalTraineeDerived> {
  if (options.gradesOnly) {
    // میز کار فقط نمره می‌خواهد: گفتگوها نمی‌آیند، و برای فراگیر حذف‌شده نمره همیشه null است
    // (ببین buildDailyApprovalProgressiveGradeFromSummary) پس score-summary هم لازم نیست.
    const summary =
      status === 'dropped'
        ? null
        : await loadRealDailyApprovalScoreSummary(enrollmentId);
    return {
      weeks: [],
      hasSubmitted: false,
      unreadCount: 0,
      progressiveGrade: buildDailyApprovalProgressiveGradeFromSummary(
        summary,
        status,
        passingScoreThreshold
      ),
    };
  }

  const [conversations, scoreSummary] = await Promise.all([
    loadRealEnrollmentConversations(enrollmentId),
    loadRealDailyApprovalScoreSummary(enrollmentId),
  ]);

  // `weeks` در لیست lazy است (خالی می‌آید)، پس «ارسال‌شده» را از گفتگوهای هفته‌ای
  // تشخیص می‌دهیم: هر گفتگوی هفته که پیامی (گزارش فراگیر) دارد یا نخوانده دارد.
  const hasSubmitted = conversations.some(
    (c) =>
      (c.type === 'week' || Boolean(c.weekId)) &&
      ((c.lastMessageSequence ?? 0) > 0 || (c.unreadCount ?? 0) > 0)
  );
  let progressiveGrade = buildDailyApprovalProgressiveGradeFromSummary(
    scoreSummary,
    status,
    passingScoreThreshold
  );
  if (status !== 'dropped' && hasSubmitted && progressiveGrade.gradedCount === 0) {
    progressiveGrade = { ...progressiveGrade, statusLabel: 'در جریان' };
  }

  return {
    weeks: [],
    hasSubmitted,
    unreadCount: sumUnreadCount(conversations),
    progressiveGrade,
  };
}

async function resolvePassingScoreThreshold(): Promise<number> {
  const settings = await getRealAcademicSettings();
  return settings.passingScoreThreshold || DAILY_APPROVAL_PASSING_SCORE;
}

/**
 * GET `/api/v1/student-enrollments/mentor/students`
 * لیست فراگیران منتور برای ماژول ارزیابی گزارش‌ها.
 */
export async function listRealDailyApprovals(
  input: ListDailyApprovalsInput
): Promise<ListDailyApprovalsPage> {
  requireNestTransport('DailyApprovalsService.listPage');

  const fallbackCourseKey: Exclude<DailyApprovalCourseFilter, 'all'> =
    input.course === 'all'
      ? input.kind === 'internship'
        ? 'intern1'
        : 'appr1'
      : input.course;

  // فیلتر درس در real خودِ `lessonId` است (از `listCourses` همان ترم)، نه کلید ثابت.
  const lessonId = input.course === 'all' ? undefined : input.course;
  // کاتالوگ فقط برای پر کردن courseTitle/courseKey هر ردیف
  const lessonLookup: LessonLookup = new Map();

  const [, passingScoreThreshold] = await Promise.all([
    (async () => {
      try {
        const courses = await listRealCapacityCourses(input.kind, input.termId);
        for (const c of toDailyApprovalRealCatalogCourses(courses)) {
          lessonLookup.set(c.id, {
            courseKey: c.courseFilter,
            courseTitle: c.title,
            level: strictLessonLevelFromTitle(c.title) ?? 1,
          });
        }
      } catch {
        // بدون کاتالوگ ادامه می‌دهیم؛ courseTitle خالی می‌ماند
      }
    })(),
    resolvePassingScoreThreshold(),
  ]);

  const page =
    input.limit > 0 ? Math.floor(input.offset / input.limit) + 1 : 1;

  const result = await studentEnrollmentsApi.listMentorStudents({
    semesterId: input.termId,
    lessonId,
    page,
    limit: input.limit,
  });

  let trainees = result.data.map((row) =>
    mapRow(row, fallbackCourseKey, input, lessonLookup)
  );

  // فیلتر متنی — API جستجوی نام ندارد، سمت کلاینت اعمال می‌شود
  const q = input.query.trim().toLowerCase();
  if (q) {
    trainees = trainees.filter(
      (t) =>
        t.traineeName.toLowerCase().includes(q) ||
        t.identifier.toLowerCase().includes(q)
    );
  }

  // محدودهٔ ماژول (`?module=`) وقتی «همه زیرمجموعه‌ها» انتخاب است —
  // API فقط یک `lessonId` می‌گیرد؛ بقیه سمت کلاینت مثل فیلتر نام.
  // `scopeKeys === []` یعنی این ماژول در ترم درسی ندارد → لیست خالی.
  if (input.course === 'all' && input.scopeKeys !== undefined) {
    const allowed = new Set(input.scopeKeys);
    trainees = trainees.filter((t) => allowed.has(t.courseKey));
  }

  // فیلتر وضعیت
  if (input.readFilter === 'dropped') {
    trainees = trainees.filter((t) => t.status === 'dropped');
  } else if (input.readFilter !== 'all') {
    trainees = trainees.filter((t) => t.status === 'active');
  }

  // بعد از فیلترها — گفتگوها/هفته‌ها و نمره را فقط برای ردیف‌هایی که واقعاً
  // نمایش داده می‌شوند می‌خوانیم؛ منطق مشترک با `refreshRealDailyApprovalTraineeDerived`
  // (پچ محلی فقط یک ردیف بعد از mutation، بدون این رفت‌وبرگشتِ کامل صفحه).
  const derivedByTrainee = await Promise.all(
    trainees.map((t) =>
      deriveDailyApprovalTraineeFields(t.id, t.status, passingScoreThreshold, {
        gradesOnly: input.gradesOnly,
      })
    )
  );
  trainees = trainees.map((t, index) => ({
    ...t,
    ...derivedByTrainee[index],
  }));

  const base = input.offset + trainees.length;
  return {
    items: trainees,
    total: result.hasNextPage ? base + 1 : base,
    hasMore: result.hasNextPage,
    terms: [],
  };
}

/**
 * هفته‌ها/unreadCount/نمرهٔ پیش‌رونده *فقط یک* فراگیر را دوباره می‌خواند (۳
 * درخواست) — برای پچ محلیِ همان یک ردیف در `list.items` بعد از یک mutation
 * (باز کردن هفته، ثبت نمره/بازخورد)، به‌جای `listRealDailyApprovals` کامل که
 * برای *همهٔ* فراگیرانِ صفحهٔ جاری ۳ درخواست به‌ازای هر نفر می‌زند.
 */
export async function refreshRealDailyApprovalTraineeDerived(
  enrollmentId: string,
  status: DailyApprovalTraineeStatus
): Promise<DailyApprovalTraineeDerived> {
  requireNestTransport('DailyApprovalsService.refreshTraineeDerived');
  const passingScoreThreshold = await resolvePassingScoreThreshold();
  return deriveDailyApprovalTraineeFields(
    enrollmentId,
    status,
    passingScoreThreshold
  );
}

export async function loadRealDailyApprovalTraineeWeeks(enrollmentId: string): Promise<DailyApprovalWeek[]> {
  return loadRealDailyApprovalWeeks(enrollmentId);
}

/**
 * GET `/api/v1/student-enrollments/mentor/capacity`
 * ظرفیت کل / انتخاب‌شده / باقی‌مانده منتور برای یک ترم.
 */
export async function getRealDailyApprovalsMentorCapacity(
  semesterId: string
): Promise<NestMentorCapacity> {
  requireNestTransport('DailyApprovalsService.getMentorCapacity');
  return studentEnrollmentsApi.getMentorCapacity(semesterId);
}

export type LoadDailyApprovalWeekDetailInput = {
  /** enrollment id — همان `trainee.id` در این ماژول. */
  enrollmentId: string;
  weekId: string;
  role: UserRole | null | undefined;
  /** `trainee.teacherId` — برای تشخیص پیام معلم وقتی استاد راهنما مودال را باز می‌کند. */
  teacherId?: string | null;
};

/**
 * فقط به‌درخواست (موقع باز شدن مودال نمره‌دهی یک هفتهٔ خاص) صدا زده می‌شود —
 * نه در لیست (ببین کامنت `mapDailyApprovalWeek` بالا). یک `GET messages` روی
 * گفتگوی هفته می‌خواند و از همان‌جا دو چیز استخراج می‌کند:
 * ۱) آخرین پیامِ خودِ دانشجو برای متن/فایل/زمان گزارش (`resolveLatestStudentSubmission`)
 *    — جایگزین `GET /student-weeks/{id}/submissions` که دیگر روی بک‌اند وجود
 *    ندارد (۴۰۴ «Cannot GET ...»، تأیید‌شده روی `karoita.darkube.ir`).
 * ۲) بازخورد/امتیاز/زمانِ استاد/معلم/مدیر با همان `resolveWeekFeedback` که سمت
 * خواندنِ دانشجو استفاده می‌شود، تا هر سه نقش و زمانِ هرکدام را ببینند؛ نقش
 * فرستنده از `senderId.role` می‌آید (لایو تأیید شد)، نه مقایسهٔ id با کاربر جاری.
 */
export async function loadRealDailyApprovalWeekDetail(
  input: LoadDailyApprovalWeekDetailInput
): Promise<DailyApprovalWeekDetail> {
  requireNestTransport('DailyApprovalsService.loadWeekDetail');

  const messages = await loadWeekConversationMessages(input.enrollmentId, input.weekId);
  const knownRoles = { mentorId: input.teacherId };
  const latestSubmission = resolveLatestStudentSubmission(messages, knownRoles);

  return {
    text: latestSubmission?.text ?? '',
    files: (latestSubmission?.files ?? []) as DailyApprovalAttachment[],
    submittedAt: latestSubmission?.createdAt ?? null,
    feedback: resolveWeekFeedback(messages, knownRoles) ?? {},
  };
}

/**
 * کلید تازهٔ `canWatchOthers` یک هفته را مستقیم از سرور می‌خواند.
 * مقدار داخل لیست ممکن است کهنه باشد (استاد بعد از آخرین بارگذاری لیست تیک را
 * زده یا برداشته) و قفل پیوست معلم/مدیر باید لحظهٔ باز شدن کارت معتبر باشد.
 * fail-closed: خطا یا نبودن هفته → false (پیوست پنهان می‌ماند).
 */
export async function readRealWeekCanWatchOthers(
  enrollmentId: string,
  weekId: string
): Promise<boolean> {
  if (!enrollmentId || !weekId) return false;
  try {
    const weeks = await studentEnrollmentsApi.listWeeks(enrollmentId);
    const week = weeks.find((item) => studentWeekId(item) === weekId);
    return week?.canWatchOthers === true;
  } catch {
    return false;
  }
}
