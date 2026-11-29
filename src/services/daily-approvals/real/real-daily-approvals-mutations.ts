import { throwRealModeNotImplemented } from '@/lib/api-mode';
import { conversationsApi } from '@/services/conversations/real/conversations.api';
import { findWeekConversationId } from '@/services/daily-approvals/real/real-daily-approvals-conversations';
import { studentEnrollmentsApi } from '@/services/internship-enrollment/real/student-enrollments.api';
import { studentWeeksApi } from '@/services/internship-enrollment/real/student-weeks.api';
import { requireNestTransport } from '@/services/require-nest-transport';
import type {
  DailyApprovalCompetencyRating,
  UpdateDailyApprovalWeekInput,
  UpdateMentorDailyApprovalWeekInput,
  UpdatePrincipalDailyApprovalWeekInput,
} from '@/types/daily-approvals';

/**
 * mutationهای تأیید روزانه — بیشترشان در Nest هنوز به فرانت وصل نشده‌اند.
 * خواندن ترم/درس/هفته از capacities + syllabus است (در facade جدا).
 * استثنا `scoreRealDailyApprovalWeek` است — پایین همین فایل.
 */
export function assertDailyApprovalsMutationReady(surface: string): never {
  throwRealModeNotImplemented(surface);
}

/**
 * PATCH `/api/v1/conversations/{id}/read` — علامت‌زدن گفتگوی این هفته به‌عنوان
 * خوانده‌شده برای بازبین جاری (استاد/معلم/مدیر)، وقتی مودال نمره‌دهی باز می‌شود.
 * best-effort: نبودِ گفتگو یا خطای شبکه نباید مانع باز شدن مودال شود — قبلاً
 * این نقطه بدون شرط `throwRealModeNotImplemented` می‌زد و هر بار باز کردن
 * گزارش در real mode یک خطای غیرواقعی نشان می‌داد.
 */
export async function markRealDailyApprovalWeekOpened(input: {
  traineeId: string;
  weekId: string;
}): Promise<void> {
  requireNestTransport('DailyApprovalsService.openWeek');
  try {
    const conversationId = await findWeekConversationId(
      input.traineeId,
      input.weekId
    );
    await conversationsApi.markRead(conversationId);
  } catch {
    // best-effort
  }
}

/**
 * PATCH `/api/v1/student-weeks/{id}/score` — نمرهٔ عددی استاد راهنما (قبولی/بستن هفته).
 * `score: null` یعنی رد با بازخورد («نیازمند ویرایش») — طبق سناریوی محصول این
 * دو عمل متقابلاً منحصرند، پس اینجا نمره ثبت نمی‌شود، فقط بازخورد متنی استاد
 * روی `POST /conversations/{id}/messages` می‌رود؛ همان مکانیزمی که
 * `submitMentorFeedbackReal`/`submitPrincipalFeedbackReal` هم استفاده می‌کنند.
 * تشخیص «رد» دیگر با مقایسهٔ زمانِ پیام نیست — بک‌اند خودش `mentorStatus` را
 * `'send'` می‌کند و `mapWeekStatus` از همان فیلد (به‌همراه `status` کلی هفته)
 * رنگ کارت را مشتق می‌کند.
 * نقش استاد/دسترسی را خودِ Nest چک می‌کند (نه فرانت).
 */
export async function scoreRealDailyApprovalWeek(
  input: UpdateDailyApprovalWeekInput
): Promise<void> {
  requireNestTransport('DailyApprovalsService.updateWeekEvaluation');

  if (input.score !== null) {
    // حضور استاد قبل از نمره می‌رود تا اگر رد شد، نمره‌ای نیمه‌کاره ثبت نشود
    // و کاربر بتواند با همان مودال دوباره تلاش کند.
    if (input.schoolVisited === true) {
      await studentWeeksApi.setMentorPresent(input.weekId, true);
    }
    await studentWeeksApi.score(
      input.weekId,
      input.score,
      input.schoolVisited === true
    );
    return;
  }

  // حضور استاد در مدرسه به نمره وابسته نیست — با زدن دکمهٔ ثبت همین‌جا اعمال می‌شود
  // تا مدیر مدرسه بتواند تأییدش کند (idempotent؛ اگر بعدش پیام رد شد، دوباره امتحان می‌شود).
  const visited = input.schoolVisited === true;
  if (visited) {
    await studentWeeksApi.setMentorPresent(input.weekId, true);
  }

  const text = input.advisorFeedback.trim();
  if (!text) {
    // فقط ثبت حضور: نه نمره، نه بازخورد — پیامی هم به گفتگو نمی‌رود.
    if (visited) return;
    throw new Error('برای رد گزارش بدون نمره، ثبت بازخورد متنی الزامی است.');
  }
  const conversationId = await findWeekConversationId(
    input.traineeId,
    input.weekId
  );
  await conversationsApi.postMessage(conversationId, { text });
}

/**
 * PATCH `/api/v1/student-enrollments/{id}/cancel` — حذف کارورز از کلاس توسط
 * استاد راهنما. `traineeId` همان id ثبت‌نام است (`NestMentorStudent.id`).
 */
export async function dropRealDailyApprovalTrainee(
  traineeId: string
): Promise<void> {
  requireNestTransport('DailyApprovalsService.dropTrainee');
  await studentEnrollmentsApi.cancel(traineeId);
}

/** `YYYY-MM-DD` های انتخاب‌شده → ISO نیمه‌شب محلیِ زودترین روز. */
function earliestDayIso(isoDates: readonly string[]): string {
  const [y, m, d] = [...isoDates].sort()[0]!.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toISOString();
}

/** ASCII '1'..'5' → عدد ۱ تا ۵ برای بدنهٔ `POST /conversations/{id}/messages`. */
function ratingToNumber(rating: DailyApprovalCompetencyRating): number {
  return Number(rating);
}

/**
 * POST `/api/v1/conversations/{id}/messages` — امتیاز شایستگی (۱ تا ۵) معلم
 * راهنما الزامی است، بازخورد متنی اختیاری. لایو تأیید شد بدنهٔ POST خودش
 * `rating` می‌گیرد، پس نیازی به endpoint جدا نیست.
 */
export async function submitMentorFeedbackReal(
  input: UpdateMentorDailyApprovalWeekInput
): Promise<void> {
  requireNestTransport('DailyApprovalsService.updateMentorWeekEvaluation');
  const text = input.mentorFeedback.trim();
  const conversationId = await findWeekConversationId(
    input.traineeId,
    input.weekId
  );
  await conversationsApi.postMessage(conversationId, {
    ...(text ? { text } : {}),
    rating: ratingToNumber(input.mentorRating),
  });
}

/**
 * POST `/api/v1/conversations/{id}/messages` — امتیاز شایستگی (۱ تا ۵) مدیر
 * مدرسه الزامی است و بازخورد توصیفی اختیاری (همین‌جا و در فرم اعتبارسنجی می‌شود).
 * روزهای حضور کارورز/بازدید استاد هم با
 * PATCH `/student-weeks/{id}/approve-student-present` و `approve-mentor-present` ثبت می‌شوند.
 */
export async function submitPrincipalFeedbackReal(
  input: UpdatePrincipalDailyApprovalWeekInput
): Promise<void> {
  requireNestTransport('DailyApprovalsService.updatePrincipalWeekEvaluation');
  if (input.principalRating === null) {
    throw new Error('ثبت امتیاز شایستگی مدیر مدرسه الزامی است.');
  }
  const attendance = input.principalAttendance ?? [];
  const supervisorVisits = input.principalSupervisorVisits ?? [];

  // تأیید حضورها قبل از پیام می‌رود تا اگر رد شد، پیام یک‌بارمصرف مدیر
  // (`schoolAdminStatus`) ثبت نشود و بتواند با همان مودال دوباره تلاش کند.
  // Nest فقط یک زمان برای هر حضور نگه می‌دارد → اولین روز تأییدشده.
  if (attendance.length > 0) {
    await studentWeeksApi.approveStudentPresent(
      input.weekId,
      true,
      earliestDayIso(attendance)
    );
  }
  if (supervisorVisits.length > 0) {
    await studentWeeksApi.approveMentorPresent(
      input.weekId,
      true,
      earliestDayIso(supervisorVisits)
    );
  }

  // فقط متن بازخورد خودِ مدیر در پیام می‌رود؛ روزهای حضور/بازدید جداگانه با
  // approve-student-present / approve-mentor-present ثبت می‌شوند و نباید به
  // متن گزارش اضافه شوند (در مودال استاد راهنما دیده می‌شد).
  const text = input.principalFeedback.trim();
  const conversationId = await findWeekConversationId(
    input.traineeId,
    input.weekId
  );
  await conversationsApi.postMessage(conversationId, {
    ...(text ? { text } : {}),
    rating: ratingToNumber(input.principalRating),
  });
}

/**
 * فقط تأیید روزهای بازدید استاد راهنما از مدرسه توسط مدیر مدرسه
 * (PATCH `/student-weeks/{id}/approve-mentor-present`). بعد از نمرهٔ نهایی
 * استاد، ارزیابی یک‌بارمصرف مدیر قفل است و پیام/امتیاز جدید نمی‌رود؛ ولی تأیید
 * بازدید استاد مستقل از آن است و باید همچنان قابل ثبت باشد.
 */
export async function approveRealPrincipalSupervisorVisits(input: {
  weekId: string;
  supervisorVisits: string[];
  /** تأیید حضور کارورز؛ وقتی مدیر به گزارش دسترسی ندارد و نمی‌تواند ارزیابی ثبت کند. */
  studentAttendance?: string[];
}): Promise<void> {
  requireNestTransport('DailyApprovalsService.updatePrincipalSupervisorVisits');
  const attendance = input.studentAttendance ?? [];
  if (input.supervisorVisits.length === 0 && attendance.length === 0) {
    throw new Error('لطفاً حضور کارورز یا بازدید استاد راهنما را تأیید کنید.');
  }
  if (attendance.length > 0) {
    await studentWeeksApi.approveStudentPresent(
      input.weekId,
      true,
      earliestDayIso(attendance)
    );
  }
  if (input.supervisorVisits.length > 0) {
    await studentWeeksApi.approveMentorPresent(
      input.weekId,
      true,
      earliestDayIso(input.supervisorVisits)
    );
  }
}

/**
 * PATCH `/api/v1/student-weeks/{id}/can-watch-others` — استاد راهنما اجازه
 * می‌دهد این کارورز گزارش‌های هم‌کلاسی‌هایش را ببیند. نقش را Nest چک می‌کند.
 */
export async function setRealDailyApprovalCanWatchOthers(input: {
  weekId: string;
  canWatchOthers: boolean;
}): Promise<void> {
  requireNestTransport('DailyApprovalsService.setCanWatchOthers');
  await studentWeeksApi.setCanWatchOthers(input.weekId, input.canWatchOthers);
}
