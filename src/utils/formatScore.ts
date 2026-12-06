import { toPersianDigits } from '@/utils/persianDigits';

/** تعداد رقم اعشار نمایش نمره در همهٔ گزارش‌ها. */
export const SCORE_FRACTION_DIGITS = 2;

/**
 * نمره را همیشه با ۲ رقم اعشار و ارقام فارسی نشان می‌دهد (۱۵ → ۱۵٫۰۰ با نقطهٔ
 * اعشار پروژه: `۱۵.۰۰`). مقدار نامعتبر (null/undefined/NaN) → `fallback`.
 */
export function formatScore(
  value: number | null | undefined,
  fallback = '—'
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return toPersianDigits(value.toFixed(SCORE_FRACTION_DIGITS));
}
