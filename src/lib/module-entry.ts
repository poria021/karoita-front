/**
 * کلید «ماژول» یک مسیر پنل — برای تشخیص اینکه کاربر وارد ماژول جدیدی شده
 * (کلیک روی آیتم دیگر سایدبار) یا فقط داخل همان ماژول جابه‌جا شده است.
 *
 * - `/karvita/internships/{level}` و همهٔ زیرصفحه‌هایش (مثل `/materials`) → `internships/{level}`
 *   (هر سطح کارورزی/کارآموزی یک ماژول جدا در سایدبار است).
 * - `/karvita/internships` (ایندکس؛ سطح ۱ را نشان می‌دهد) → `internships/1`.
 * - بقیه: اولین بخش بعد از `/karvita` (مثلاً `dashboard`، `reports`، `announcements`).
 */
export function moduleKeyForPath(pathname: string): string {
  const clean = pathname.split(/[?#]/)[0] ?? '';
  const segments = clean.split('/').filter(Boolean);
  const rest = segments[0] === 'karvita' ? segments.slice(1) : segments;
  if (rest[0] === 'internships') {
    return `internships/${rest[1] ?? '1'}`;
  }
  return rest[0] ?? '';
}
