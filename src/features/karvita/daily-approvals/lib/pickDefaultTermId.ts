type TermRef = { id: string; ended?: boolean };

/**
 * ترم پیش‌فرض صفحهٔ ارزیابی گزارش‌ها. فهرست ترم‌ها از جدیدترین به قدیمی‌ترین
 * مرتب است (real: `sortSemesterBundlesNewestFirst`)، پس:
 * - اگر فهرست پرچم `ended` دارد (فراگیر، و استاد/معلم/مدیر با گیت‌های نیم‌سال): ترم بازِ فهرست؛
 * - وگرنه (استاد/معلم/مدیر) یا وقتی همه پایان‌یافته‌اند: اولین عنصر، یعنی جدیدترین ترم.
 */
export function pickDefaultTermId(terms: readonly TermRef[]): string {
  if (terms.length === 0) return '';
  const open = terms.find((term) => term.ended === false);
  return (open ?? terms[0])?.id ?? '';
}
