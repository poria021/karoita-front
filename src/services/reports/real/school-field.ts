/**
 * خواندن «مدرسه و منطقه» از یک ردیف گزارش.
 *
 * Nest در گزارش‌های مختلف `school` را به شکل‌های متفاوت می‌دهد (و بسته به نسخهٔ
 * دیپلوی‌شده ممکن است عوض شود): رشته، آبجکت `{ title, district }` یا آرایه‌ای از
 * آن‌ها (کاربرانی که چند مدرسه دارند، مثل معلم‌ها). همهٔ نگاشت‌های گزارش باید از
 * همین تابع استفاده کنند تا هیچ شکلی باعث خالی‌ماندن ستون مدرسه/منطقه نشود.
 */
export type SchoolFields = {
  /** عنوان مدرسه(ها)؛ چندتا با «،» به هم وصل می‌شوند. */
  schoolName?: string;
  /** منطقهٔ مدرسه(ها)؛ چندتا با «،» به هم وصل می‌شوند. */
  regionName?: string;
};

function text(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number') return String(value);
  return undefined;
}

function joinUnique(values: (string | undefined)[]): string | undefined {
  const unique = Array.from(
    new Set(values.filter((v): v is string => Boolean(v)))
  );
  return unique.length > 0 ? unique.join('، ') : undefined;
}

export function readSchoolFields(raw: unknown): SchoolFields {
  const list = Array.isArray(raw) ? raw : raw != null ? [raw] : [];
  const titles: (string | undefined)[] = [];
  const districts: (string | undefined)[] = [];
  for (const item of list) {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      titles.push(text(rec.title) ?? text(rec.name));
      districts.push(text(rec.district));
    } else {
      titles.push(text(item));
    }
  }
  return { schoolName: joinUnique(titles), regionName: joinUnique(districts) };
}
