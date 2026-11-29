import {
  readTrainees,
  withDerived,
  writeTrainees,
} from '@/services/daily-approvals/mock/mock-daily-approvals-persistence';
import { matchesCourse } from '@/services/daily-approvals/mock/mock-daily-approvals-query';
import type {
  BulkExtendDailyApprovalWeeksInput,
  BulkExtendDailyApprovalWeeksResult,
  DailyApprovalTrainee,
  DailyApprovalWeek,
  UpdateDailyApprovalWeekInput,
  UpdateMentorDailyApprovalWeekInput,
  UpdatePrincipalDailyApprovalWeekInput,
} from '@/types/daily-approvals';

export function updateMockDailyApprovalWeek(
  input: UpdateDailyApprovalWeekInput
): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === input.traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  if (trainee.status === 'dropped') {
    throw new Error('این کارورز از کلاس آموزشی اخراج شده است.');
  }

  const weekIndex = trainee.weeks.findIndex((week) => week.id === input.weekId);
  if (weekIndex < 0) throw new Error('گزارش هفته یافت نشد.');

  const feedback = input.advisorFeedback.trim();
  const hasScore =
    input.score !== null && Number.isFinite(input.score) && input.score >= 0;
  const visited = input.schoolVisited === true;
  if (!feedback && !hasScore && !visited) {
    throw new Error('ثبت نمره یا بازخورد اصلاحی الزامی است.');
  }
  if (hasScore && (input.score! < 0 || input.score! > 100)) {
    throw new Error('نمره علمی باید عددی بین 0 تا 100 باشد.');
  }

  const current = trainee.weeks[weekIndex]!;
  // فقط ثبت حضور در مدرسه: بدون نمره و بدون بازخورد، وضعیت/نمره/بازخورد دست‌نخورده می‌ماند
  // (هم‌راستا با real که فقط `mentor-present` را می‌فرستد).
  const visitOnly = !hasScore && !feedback;
  const nextWeek: DailyApprovalWeek = visitOnly
    ? {
        ...current,
        schoolVisited: true,
        mentorPresent: true,
        readBySupervisor: true,
      }
    : {
        ...current,
        status: hasScore ? 'graded' : 'needs_edit',
        score: hasScore ? input.score : null,
        // حضور مستقل از نمره است (بازدید ثبت‌شده قبلی هم برداشته نمی‌شود).
        schoolVisited: visited || current.schoolVisited === true,
        mentorPresent: current.mentorPresent === true || visited,
        isExtended: false,
        feedback: {
          ...current.feedback,
          advisor: feedback,
        },
        readBySupervisor: true,
      };

  const nextWeeks = [...trainee.weeks];
  nextWeeks[weekIndex] = nextWeek;
  const nextTrainee = withDerived({ ...trainee, weeks: nextWeeks });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}

export function updateMockMentorDailyApprovalWeek(
  input: UpdateMentorDailyApprovalWeekInput
): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === input.traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  if (trainee.status === 'dropped') {
    throw new Error('این کارورز از کلاس آموزشی اخراج شده است.');
  }

  const weekIndex = trainee.weeks.findIndex((week) => week.id === input.weekId);
  if (weekIndex < 0) throw new Error('گزارش هفته یافت نشد.');

  const mentorFeedback = input.mentorFeedback.trim();
  if (!input.mentorRating) {
    throw new Error('ثبت امتیاز شایستگی معلم راهنما الزامی است.');
  }

  const nextWeeks = [...trainee.weeks];
  nextWeeks[weekIndex] = {
    ...trainee.weeks[weekIndex]!,
    status: 'approved',
    isExtended: false,
    feedback: {
      ...trainee.weeks[weekIndex]!.feedback,
      ...(mentorFeedback ? { mentor: mentorFeedback } : {}),
      mentorRating: input.mentorRating,
    },
    readBySupervisor: true,
  };

  const nextTrainee = withDerived({ ...trainee, weeks: nextWeeks });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}

export function updateMockPrincipalDailyApprovalWeek(
  input: UpdatePrincipalDailyApprovalWeekInput
): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === input.traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  if (trainee.status === 'dropped') {
    throw new Error('این کارورز از کلاس آموزشی اخراج شده است.');
  }

  const weekIndex = trainee.weeks.findIndex((week) => week.id === input.weekId);
  if (weekIndex < 0) throw new Error('گزارش هفته یافت نشد.');

  const principalFeedback = input.principalFeedback.trim();
  const attendance = input.principalAttendance ?? [];
  const supervisorVisits = input.principalSupervisorVisits ?? [];
  if (input.principalRating === null) {
    throw new Error('ثبت امتیاز شایستگی مدیر مدرسه الزامی است.');
  }

  const nextWeeks = [...trainee.weeks];
  nextWeeks[weekIndex] = {
    ...trainee.weeks[weekIndex]!,
    // هم‌راستا با real: approve-student-present / approve-mentor-present با زودترین روز.
    ...(attendance.length > 0
      ? { studentPresenceApproved: true, studentPresentAt: [...attendance].sort()[0] }
      : {}),
    ...(supervisorVisits.length > 0
      ? { mentorPresenceApproved: true, mentorPresentAt: [...supervisorVisits].sort()[0] }
      : {}),
    feedback: {
      ...trainee.weeks[weekIndex]!.feedback,
      ...(principalFeedback ? { principal: principalFeedback } : {}),
      principalRating: input.principalRating,
      ...(attendance.length > 0 ? { principalAttendance: [...attendance].sort() } : {}),
      ...(supervisorVisits.length > 0
        ? { principalSupervisorVisits: [...supervisorVisits].sort() }
        : {}),
    },
    readBySupervisor: true,
  };

  const nextTrainee = withDerived({ ...trainee, weeks: nextWeeks });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}

/** هم‌راستا با real: فقط تأیید روزهای بازدید استاد (بدون پیام/امتیاز مدیر). */
export function updateMockPrincipalSupervisorVisits(input: {
  traineeId: string;
  weekId: string;
  supervisorVisits: string[];
  studentAttendance?: string[];
}): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === input.traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  if (trainee.status === 'dropped') {
    throw new Error('این کارورز از کلاس آموزشی اخراج شده است.');
  }
  const weekIndex = trainee.weeks.findIndex((week) => week.id === input.weekId);
  if (weekIndex < 0) throw new Error('گزارش هفته یافت نشد.');
  const attendance = [...(input.studentAttendance ?? [])].sort();
  if (input.supervisorVisits.length === 0 && attendance.length === 0) {
    throw new Error('لطفاً بازدید استاد راهنما را تأیید کنید.');
  }

  const current = trainee.weeks[weekIndex]!;
  const sorted = [...input.supervisorVisits].sort();
  const nextWeeks = [...trainee.weeks];
  nextWeeks[weekIndex] = {
    ...current,
    ...(attendance.length > 0
      ? { studentPresenceApproved: true, studentPresentAt: attendance[0] }
      : {}),
    ...(sorted.length > 0
      ? { mentorPresenceApproved: true, mentorPresentAt: sorted[0] }
      : {}),
    feedback: {
      ...current.feedback,
      ...(attendance.length > 0 ? { principalAttendance: attendance } : {}),
      ...(sorted.length > 0 ? { principalSupervisorVisits: sorted } : {}),
    },
  };
  const nextTrainee = withDerived({ ...trainee, weeks: nextWeeks });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}

function applyExtendToWeek(week: DailyApprovalWeek): DailyApprovalWeek {
  return {
    ...week,
    status: 'extended',
    isExtended: true,
    readBySupervisor: true,
  };
}

function applyRevokeExtendToWeek(week: DailyApprovalWeek): DailyApprovalWeek {
  return {
    ...week,
    status: 'overdue',
    isExtended: false,
  };
}

function normalizeBulkWeekNumbers(weekNumbers: readonly number[]): number[] {
  return [
    ...new Set(
      weekNumbers.filter(
        (weekNumber) =>
          Number.isInteger(weekNumber) && weekNumber >= 1 && weekNumber <= 32
      )
    ),
  ];
}

export function extendMockDailyApprovalWeek(input: {
  traineeId: string;
  weekId: string;
}): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === input.traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  if (trainee.status === 'dropped') {
    throw new Error('این کارورز از کلاس آموزشی اخراج شده است.');
  }
  const weekIndex = trainee.weeks.findIndex((week) => week.id === input.weekId);
  if (weekIndex < 0) throw new Error('گزارش هفته یافت نشد.');
  const week = trainee.weeks[weekIndex]!;
  if (week.status === 'graded') {
    throw new Error('هفته نمره‌گذاری‌شده قابل تمدید نیست.');
  }

  const nextWeeks = [...trainee.weeks];
  nextWeeks[weekIndex] = applyExtendToWeek(week);
  const nextTrainee = withDerived({ ...trainee, weeks: nextWeeks });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}

/**
 * تمدید / لغو تمدید گروهی برای همه کارورزان فعالِ فیلتر kind/term/course.
 * هفته‌های graded نادیده گرفته می‌شوند؛ لغو فقط روی هفته‌های extended اعمال می‌شود.
 */
export function bulkExtendMockDailyApprovalWeeks(
  input: BulkExtendDailyApprovalWeeksInput
): BulkExtendDailyApprovalWeeksResult {
  const weekNumbers = normalizeBulkWeekNumbers(input.weekNumbers);
  const revokeWeekNumbers = normalizeBulkWeekNumbers(
    input.revokeWeekNumbers ?? []
  ).filter((weekNumber) => !weekNumbers.includes(weekNumber));
  if (weekNumbers.length === 0 && revokeWeekNumbers.length === 0) {
    throw new Error('حداقل یک هفته را برای تمدید یا لغو تمدید انتخاب کنید.');
  }
  if (!input.termId) {
    throw new Error('نیم‌سال تحصیلی مشخص نشده است.');
  }

  const weekSet = new Set(weekNumbers);
  const revokeSet = new Set(revokeWeekNumbers);
  const trainees = readTrainees();
  let affectedTraineeCount = 0;
  let extendedPairCount = 0;
  let revokedPairCount = 0;

  const nextTrainees = trainees.map((trainee) => {
    if (trainee.kind !== input.kind) return trainee;
    if (trainee.termId !== input.termId) return trainee;
    if (!matchesCourse(trainee, input.course)) return trainee;
    if (trainee.status === 'dropped') return trainee;

    let touched = false;
    const nextWeeks = trainee.weeks.map((week) => {
      if (revokeSet.has(week.weekNumber)) {
        if (week.status === 'graded') return week;
        if (week.status !== 'extended' && week.isExtended !== true) {
          return week;
        }
        touched = true;
        revokedPairCount += 1;
        return applyRevokeExtendToWeek(week);
      }
      if (!weekSet.has(week.weekNumber)) return week;
      if (week.status === 'graded') return week;
      touched = true;
      extendedPairCount += 1;
      return applyExtendToWeek(week);
    });

    if (!touched) return trainee;
    affectedTraineeCount += 1;
    return withDerived({ ...trainee, weeks: nextWeeks });
  });

  if (extendedPairCount === 0 && revokedPairCount === 0) {
    throw new Error(
      'هیچ هفته‌ای برای تمدید یا لغو تمدید یافت نشد (ممکن است همه نمره‌گذاری شده باشند).'
    );
  }

  writeTrainees(nextTrainees);
  return { affectedTraineeCount, extendedPairCount, revokedPairCount };
}

export function dropMockDailyApprovalTrainee(
  traineeId: string
): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  const nextTrainee = withDerived({
    ...trainee,
    status: 'dropped',
    weeks: trainee.weeks.map((week) =>
      week.status === 'locked_future' || week.status === 'draft'
        ? { ...week, status: 'locked_dropped' as const }
        : week
    ),
  });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}

/** برگرداندن snapshot قبل از حذف. */
export function restoreMockDailyApprovalTrainee(
  trainee: DailyApprovalTrainee
): DailyApprovalTrainee {
  const trainees = readTrainees();
  const next = withDerived(structuredClone(trainee));
  const traineeIndex = trainees.findIndex((row) => row.id === trainee.id);
  const nextTrainees = [...trainees];
  if (traineeIndex >= 0) {
    nextTrainees[traineeIndex] = next;
  } else {
    nextTrainees.push(next);
  }
  writeTrainees(nextTrainees);
  return structuredClone(next);
}

export function markMockWeekRead(input: {
  traineeId: string;
  weekId: string;
}): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === input.traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  const weekIndex = trainee.weeks.findIndex((week) => week.id === input.weekId);
  if (weekIndex < 0) throw new Error('گزارش هفته یافت نشد.');
  const nextWeeks = [...trainee.weeks];
  nextWeeks[weekIndex] = {
    ...nextWeeks[weekIndex]!,
    readBySupervisor: true,
  };
  const nextTrainee = withDerived({ ...trainee, weeks: nextWeeks });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}

/** هم‌راستا با real: PATCH `student-weeks/{id}/can-watch-others`. */
export function setMockDailyApprovalCanWatchOthers(input: {
  traineeId: string;
  weekId: string;
  canWatchOthers: boolean;
}): DailyApprovalTrainee {
  const trainees = readTrainees();
  const traineeIndex = trainees.findIndex((row) => row.id === input.traineeId);
  if (traineeIndex < 0) throw new Error('کارورز موردنظر یافت نشد.');
  const trainee = trainees[traineeIndex]!;
  if (trainee.status === 'dropped') {
    throw new Error('این کارورز از کلاس آموزشی اخراج شده است.');
  }

  const weekIndex = trainee.weeks.findIndex((week) => week.id === input.weekId);
  if (weekIndex < 0) throw new Error('گزارش هفته یافت نشد.');

  const nextWeeks = [...trainee.weeks];
  nextWeeks[weekIndex] = {
    ...trainee.weeks[weekIndex]!,
    canWatchOthers: input.canWatchOthers,
  };
  const nextTrainee = withDerived({ ...trainee, weeks: nextWeeks });
  const nextTrainees = [...trainees];
  nextTrainees[traineeIndex] = nextTrainee;
  writeTrainees(nextTrainees);
  return structuredClone(nextTrainee);
}
