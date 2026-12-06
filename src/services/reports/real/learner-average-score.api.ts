/**
 * «میانگین نمرهٔ فراگیران» — یک عدد برای باکس نمرات میز کار:
 * `GET v1/reports/learners/average-score`
 *
 * نقش از توکن خوانده می‌شود (`role` فرستاده نمی‌شود) و محدوده سمت سرور است:
 * معلم راهنما / استاد راهنما (فراگیران خودش)، مدیر مدرسه، آموزش و پرورش منطقه،
 * مدیر دانشکده و دانشگاه استانی. نقش‌های دیگر ۴۰۳ می‌گیرند.
 * فیلتر نیم‌سال همان `LessonReportFilter` است؛ بدون آن سرور همهٔ نیم‌سال‌ها را جمع می‌زند.
 */
import { apiClient } from '@/services/api-client';

import {
  lessonReportQuery,
  type LessonReportFilter,
} from './lesson-reports.api';

export const LEARNER_AVERAGE_SCORE_PATH = 'v1/reports/learners/average-score';

export type LearnerAverageScore = {
  /** میانگین نمرهٔ نهایی (از ۲۰)؛ `null` یعنی هنوز نمره‌ای ثبت نشده. */
  averageScore: number | null;
  /** تعداد فراگیرانی که نمرهٔ نهایی دارند. */
  learnerCount: number;
  /** تعداد نمره‌هایی که میانگین از آن‌ها ساخته شده (وزن ترکیب چند ترم). */
  scoreCount: number;
};

export const EMPTY_LEARNER_AVERAGE_SCORE: LearnerAverageScore = {
  averageScore: null,
  learnerCount: 0,
  scoreCount: 0,
};

function readFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function readCount(value: unknown): number {
  const parsed = readFiniteNumber(value);
  return parsed !== null && parsed > 0 ? Math.floor(parsed) : 0;
}

export function mapLearnerAverageScore(raw: unknown): LearnerAverageScore {
  if (!raw || typeof raw !== 'object') return EMPTY_LEARNER_AVERAGE_SCORE;
  const rec = raw as Record<string, unknown>;
  const averageScore = readFiniteNumber(rec.averageScore);
  const learnerCount = readCount(rec.learnerCount);
  // سرورِ قدیمی `scoreCount` نمی‌دهد؛ آن‌وقت تعداد فراگیر وزن است.
  const scoreCount = readCount(rec.scoreCount) || learnerCount;
  return { averageScore, learnerCount, scoreCount };
}

/**
 * ترکیب چند پاسخ (مثلاً ترم جاریِ ترمی + پودمانی) در یک میانگین وزنی؛
 * وزن هر پاسخ تعداد نمره‌های آن است. پاسخِ بدون نمره وارد حساب نمی‌شود.
 */
export function combineLearnerAverageScores(
  parts: readonly LearnerAverageScore[]
): LearnerAverageScore {
  let weightedSum = 0;
  let scoreCount = 0;
  let learnerCount = 0;
  for (const part of parts) {
    if (part.averageScore === null) continue;
    const weight = part.scoreCount > 0 ? part.scoreCount : 1;
    weightedSum += part.averageScore * weight;
    scoreCount += weight;
    learnerCount += part.learnerCount;
  }
  if (scoreCount === 0) return EMPTY_LEARNER_AVERAGE_SCORE;
  return {
    averageScore: Math.round((weightedSum / scoreCount) * 100) / 100,
    learnerCount,
    scoreCount,
  };
}

/** `GET /reports/learners/average-score` — یک عدد برای باکس نمرات. */
export async function fetchLearnerAverageScore(
  filter: LessonReportFilter = {}
): Promise<LearnerAverageScore> {
  const raw = await apiClient.getJson<unknown>(
    LEARNER_AVERAGE_SCORE_PATH,
    undefined,
    { searchParams: lessonReportQuery(filter) }
  );
  return mapLearnerAverageScore(raw);
}
