import { persianToEnglishDigits } from '@/utils/persianDigits';

/** سال شروع (۴ رقمی) × ۱۰ + فصل؛ عنوان‌ها مثل «نیم‌سال دوم 1405-1406» یا «تابستان 1405-1406». */
function termRank(title: string): number {
  const text = persianToEnglishDigits(title);
  const startYear = Number(/\d{4}/.exec(text)?.[0] ?? 0);
  const season = text.includes('تابستان') ? 3 : text.includes('دوم') ? 2 : 1;
  return startYear * 10 + season;
}

/**
 * ترتیب سلکت‌باکس‌های نیم‌سال: جدیدترین اول (سال شروع، بعد فصل؛ تابستان بعد از دوم).
 * عنوان‌هایی که سال ندارند یا رتبهٔ برابر دارند، ترتیب اولیه را نگه می‌دارند.
 */
export function sortTermsNewestFirst<T>(
  items: readonly T[],
  getTitle: (item: T) => string
): T[] {
  return items
    .map((item, index) => ({ item, index, rank: termRank(getTitle(item)) }))
    .sort((left, right) => right.rank - left.rank || left.index - right.index)
    .map(({ item }) => item);
}
