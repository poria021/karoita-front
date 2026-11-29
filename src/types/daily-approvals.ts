import type {
  InternshipCompetencyRating,
  InternshipCourseKind,
  InternshipEnrollmentLevel,
  InternshipWeeklyReportFeedback,
  InternshipWeeklyReportFile,
  InternshipWeeklySessionState,
} from '@/types/internship-enrollment';
import type { OffsetLimitPage } from '@/utils/offset-limit-page';

export type DailyApprovalCompetencyRating = InternshipCompetencyRating;

export type DailyApprovalCourseKind = InternshipCourseKind;

/** فیلتر خوانده/وضعیت از مرجع `readFilterStatus`. */
export type DailyApprovalReadFilter = 'all' | 'read' | 'unread' | 'dropped';

/**
 * فیلتر درس از مرجع `selectedCourse` / `getGradingCourses()`.
 * مقدار در state/API انگلیسی می‌ماند؛ برچسب UI فارسی است.
 */
export type DailyApprovalCourseFilter =
  | 'all'
  | 'intern1'
  | 'intern2'
  | 'intern3'
  | 'intern4'
  | 'appr1'
  | 'appr2'
  // درس داینامیک مدیر ارشد: شناسهٔ leaf کاتالوگ (mock). Nest فعلاً فقط شناسه‌های بالا را می‌شناسد.
  | (string & {});

export type DailyApprovalCatalogCourse = {
  id: string;
  title: string;
  courseFilter: Exclude<DailyApprovalCourseFilter, 'all'>;
  /** Id of the original-lessons catalog row this term lesson was copied from (semesters_all `originalLesson.id`). */
  originalLessonId?: string;
};

export type DailyApprovalWeekOption = {
  value: string;
  label: string;
  weekNumber: number;
};

export type DailyApprovalTraineeStatus = 'active' | 'dropped';

export type DailyApprovalWeekState = InternshipWeeklySessionState;

export type DailyApprovalAttachment = InternshipWeeklyReportFile & {
  url?: string;
};

/** گزینهٔ سلکت‌باکس نیم‌سال؛ `ended` فقط وقتی معلوم باشد (از API نیم‌سال باز) پر می‌شود. */
export type DailyApprovalTermOption = {
  id: string;
  title: string;
  ended?: boolean;
};

export type DailyApprovalWeek = {
  id: string;
  weekNumber: number;
  status: DailyApprovalWeekState;
  score: number | null;
  /** نمرهٔ وزن‌دار این هفته از Nest (`weightedScore`) — فقط داده؛ وزن هفته در هیچ مودالی نمایش داده نمی‌شود. */
  weightedScore?: number | null;
  text: string;
  files: DailyApprovalAttachment[];
  /** زمان (ISO) آخرین ارسال گزارش فراگیر برای این هفته. */
  submittedAt?: string | null;
  feedback: InternshipWeeklyReportFeedback;
  readBySupervisor: boolean;
  isExtended?: boolean;
  /** فیلد خام `teacherStatus`/`schoolAdminStatus` — برای قفل‌شدن مودال خودِ همان نقش. */
  teacherStatus?: 'send' | null;
  schoolAdminStatus?: 'send' | null;
  /** استاد راهنما در این جلسه به مدرسه رفته و بازدید حضوری داشته است. */
  schoolVisited?: boolean;
  /** استاد راهنما حضورش در مدرسه را اعلام کرده (`isMentorPresent`). */
  mentorPresent?: boolean;
  /** تأیید مدیر مدرسه بر حضور استاد راهنما و زمان آن (ISO). */
  mentorPresenceApproved?: boolean;
  mentorPresentAt?: string | null;
  /** تأیید مدیر مدرسه بر حضور کارورز و زمان آن (ISO). */
  studentPresenceApproved?: boolean;
  studentPresentAt?: string | null;
  /**
   * کلید `canWatchOthers` (پیش‌فرض false): متن و نمرهٔ گزارش همان لحظهٔ ارسال برای استاد راهنما،
   * معلم راهنما و مدیر مدرسه می‌رود، اما «فایل‌های پیوست» فقط دست استاد راهنماست تا وقتی
   * استاد این کلید را true کند — بعد برای معلم راهنما و مدیر مدرسه هم باز می‌شود.
   */
  canWatchOthers?: boolean;
  /** فایل‌های پیوست این هفته برای نقش جاری پنهان شده (کلید `canWatchOthers` خاموش است). */
  filesHidden?: boolean;
  /** هفته در سرفصل بایگانی شده (`weekId.status === false`). */
  isArchived?: boolean;
};

export type DailyApprovalProgressiveGrade = {
  gradedCount: number;
  final20: number | null;
  statusLabel: 'در جریان' | 'فاقد نمره' | 'قبول' | 'مردود' | 'حذف';
};

export type DailyApprovalTrainee = {
  id: string;
  traineeName: string;
  identifier: string;
  major: string;
  schoolName: string | null;
  kind: DailyApprovalCourseKind;
  level: InternshipEnrollmentLevel;
  courseKey: Exclude<DailyApprovalCourseFilter, 'all'>;
  courseTitle: string;
  termId: string;
  termTitle: string;
  status: DailyApprovalTraineeStatus;
  unreadCount: number;
  hasSubmitted: boolean;
  progressiveGrade: DailyApprovalProgressiveGrade;
  weeks: DailyApprovalWeek[];
  /** فقط real — برای تشخیص پیام معلم در گفتگوی هفته (ببین `loadRealDailyApprovalWeekDetail`). */
  teacherId?: string | null;
};

/** جزئیات یک هفته که فقط به‌درخواست (موقع باز شدن مودال) خوانده می‌شود، نه در لیست. */
export type DailyApprovalWeekDetail = {
  text: string;
  files: DailyApprovalAttachment[];
  /** فایل‌های پیوست برای نقش جاری پنهان شده (`canWatchOthers` خاموش). */
  filesHidden?: boolean;
  submittedAt?: string | null;
  feedback: InternshipWeeklyReportFeedback;
};

export type ListDailyApprovalsInput = {
  kind: DailyApprovalCourseKind;
  query: string;
  readFilter: DailyApprovalReadFilter;
  course: DailyApprovalCourseFilter;
  /**
   * محدودهٔ درس انتخاب‌شده در ماژول (شناسهٔ فیلتر زیرمجموعه‌ها / `lessonId` ترم).
   * وقتی `course` برابر `all` است فقط همین‌ها دیده می‌شوند.
   * mock: leaf کاتالوگ؛ real: `courseFilter` درس‌های ترمِ همان ماژول.
   */
  scopeKeys?: readonly string[];
  termId: string;
  offset: number;
  limit: number;
  /**
   * فقط نمره: برای هر فراگیر تنها score-summary خوانده می‌شود و گفتگوها (که فقط برای شمارش
   * پیام‌های نخوانده و «ارسال‌شده» لازم‌اند) خوانده نمی‌شوند؛ پس unreadCount صفر و
   * hasSubmitted نادرست می‌ماند. میز کار فقط نمره می‌خواهد. mock این گزینه را نادیده می‌گیرد.
   */
  gradesOnly?: boolean;
};

export type ListDailyApprovalsPage = OffsetLimitPage<DailyApprovalTrainee> & {
  terms: Array<{ id: string; title: string }>;
};

export type UpdateDailyApprovalWeekInput = {
  traineeId: string;
  weekId: string;
  /** ASCII ۰–۱۰۰؛ خالی/`null` + بازخورد → `needs_edit`. */
  score: number | null;
  advisorFeedback: string;
  /** همراه نمرهٔ نهایی ثبت می‌شود: استاد در این جلسه به مدرسه رفته است. */
  schoolVisited?: boolean;
};

/** برای معلم راهنما امتیاز الزامی است؛ بازخورد متنی اختیاری. */
export type UpdateMentorDailyApprovalWeekInput = {
  traineeId: string;
  weekId: string;
  mentorFeedback: string;
  mentorRating: DailyApprovalCompetencyRating;
};

/** برای مدیر مدرسه امتیاز اختیاری است — می‌تواند فقط یکی از امتیاز/بازخورد را ثبت کند. */
export type UpdatePrincipalDailyApprovalWeekInput = {
  traineeId: string;
  weekId: string;
  principalFeedback: string;
  principalRating: DailyApprovalCompetencyRating | null;
  /** روزهای تأییدشدهٔ حضور در مدرسه (`YYYY-MM-DD`) — اختیاری. */
  principalAttendance?: string[];
  /** روزهای (`YYYY-MM-DD`) تأییدشدهٔ بازدید استاد راهنما از مدرسه — اختیاری. */
  principalSupervisorVisits?: string[];
};

export type ExtendDailyApprovalWeekInput = {
  traineeId: string;
  weekId: string;
};

/** بازگشایی گروهی هفته‌ها برای گروه kind/ترم/درس فعال. */
export type BulkExtendDailyApprovalWeeksInput = {
  kind: DailyApprovalCourseKind;
  termId: string;
  course: DailyApprovalCourseFilter;
  /** شماره هفته انگلیسی (`1…N`) برای تمدید / نگه‌داشتن تمدید. */
  weekNumbers: number[];
  /**
   * هفته‌هایی که قبلاً تمدید شده و باید لغو شوند (مهلت به overdue برمی‌گردد).
   */
  revokeWeekNumbers?: number[];
};

export type BulkExtendDailyApprovalWeeksResult = {
  affectedTraineeCount: number;
  extendedPairCount: number;
  revokedPairCount: number;
};

export type DropDailyApprovalTraineeInput = {
  traineeId: string;
};
