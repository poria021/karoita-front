import type { UserRole } from '@/types/auth';
import type {
  Bulletin,
  BulletinAuthor,
  BulletinKind,
  UpsertBulletinInput,
} from '@/types/bulletins';
import {
  isLearnerDashboardRole,
  isStaffAdminRole,
} from '@/types/role-taxonomy';

/**
 * سلسله‌مراتب انتشار اطلاعیه — اطلاعیهٔ هر پنل فقط در داشبورد نقش‌های زیرمجموعه‌اش دیده می‌شود.
 * نقش بدون زیرمجموعه (دانشجو، مهارت‌آموز) اطلاعیه منتشر نمی‌کند.
 * سطح نقش است، نه سازمان: دانشکده به همهٔ دانشجویان اعلام می‌کند تا Nest فیلتر سازمانی بدهد.
 */
const ANNOUNCEMENT_AUDIENCE: Record<UserRole, readonly UserRole[]> = {
  super_admin: [
    'assistant_admin',
    'central_organization',
    'provincial_university',
    'faculty_role',
    'regional_edu_admin',
    'school_principal',
    'supervisor_professor',
    'mentor_teacher',
    'student',
    'skill_learner',
  ],
  assistant_admin: [
    'central_organization',
    'provincial_university',
    'faculty_role',
    'regional_edu_admin',
    'school_principal',
    'supervisor_professor',
    'mentor_teacher',
    'student',
    'skill_learner',
  ],
  central_organization: [
    'provincial_university',
    'faculty_role',
    'regional_edu_admin',
    'school_principal',
    'supervisor_professor',
    'mentor_teacher',
    'student',
    'skill_learner',
  ],
  provincial_university: [
    'faculty_role',
    'supervisor_professor',
    'school_principal',
    'mentor_teacher',
    'student',
    'skill_learner',
  ],
  faculty_role: [
    'supervisor_professor',
    'school_principal',
    'mentor_teacher',
    'student',
    'skill_learner',
  ],
  regional_edu_admin: ['school_principal', 'mentor_teacher', 'student', 'skill_learner'],
  school_principal: ['mentor_teacher', 'student', 'skill_learner'],
  supervisor_professor: ['student', 'skill_learner'],
  mentor_teacher: ['student', 'skill_learner'],
  student: [],
  skill_learner: [],
};

/** تبلیغ برای همهٔ پنل‌ها جز خود ستاد مدیریت. */
const ADVERTISEMENT_AUDIENCE: readonly UserRole[] =
  ANNOUNCEMENT_AUDIENCE.assistant_admin;

/** سقف OpenAPI Nest (`CreateAdvertisementDto`). */
export const BULLETIN_TITLE_MAX = 50;
export const BULLETIN_BODY_MAX = 250;

export function canPublishAdvertisements(
  role: UserRole | string | null | undefined
): boolean {
  return isStaffAdminRole(role);
}

/**
 * فقط ستاد (مدیر ارشد و دستیار) مخاطب را روی استان هم محدود می‌کند. بقیهٔ پنل‌ها
 * (استاد/معلم راهنما، مدیر مدرسه، دانشکده، …) فقط نقش‌های زیرمجموعه را انتخاب می‌کنند؛
 * دامنهٔ سازمانی را Nest از خود پنل می‌گیرد و `provinces` برایشان همیشه خالی است.
 */
export function canTargetProvinces(
  role: UserRole | string | null | undefined
): boolean {
  return isStaffAdminRole(role);
}

export function audienceRolesFor(
  role: UserRole | string | null | undefined,
  kind: BulletinKind
): readonly UserRole[] {
  if (kind === 'advertisement') {
    return canPublishAdvertisements(role) ? ADVERTISEMENT_AUDIENCE : [];
  }
  if (!role || !Object.prototype.hasOwnProperty.call(ANNOUNCEMENT_AUDIENCE, role)) {
    return [];
  }
  return ANNOUNCEMENT_AUDIENCE[role as UserRole];
}

export function canPublishAnnouncements(
  role: UserRole | string | null | undefined
): boolean {
  return audienceRolesFor(role, 'announcement').length > 0;
}

/** نقش‌هایی که پنل اطلاعیه‌ها/تبلیغات در داشبوردشان معنا دارد (کسی بالادستشان منتشر می‌کند). */
export function canReceiveBulletins(
  role: UserRole | string | null | undefined
): boolean {
  if (!role) return false;
  return Object.values(ANNOUNCEMENT_AUDIENCE).some((audience) =>
    audience.includes(role as UserRole)
  );
}

/** تب‌های هاب `/karvita/announcements` — هم‌تراز RouteService.karvita.announcements. */
export type AnnouncementsHubTab =
  | 'announcement'
  | 'advertisement'
  | 'received'
  | 'notifications';

/** سقف پیش‌نمایش باکس میز کار (صفحهٔ API هنوز صفحه‌بندی ندارد). */
export const DASHBOARD_ANNOUNCEMENTS_PREVIEW_LIMIT = 20;

/** صفحهٔ هاب: هر بار ۲۰ مورد؛ اسکرول داخل باکس موارد بعدی را می‌آورد. */
export const HUB_INBOX_PAGE_SIZE = 20;

/** دسترسی به هاب: ناشر یا گیرندۀ اطلاعیه. */
export function canAccessAnnouncementsHub(
  role: UserRole | string | null | undefined
): boolean {
  return canPublishAnnouncements(role) || canReceiveBulletins(role);
}

/**
 * باکس اعلان کنار دریافتی — برای گیرنده‌های غیر دانشجو/مهارت‌آموز.
 * دانشجو و مهارت‌آموز تب جدا «اعلان‌های سیستم» دارند.
 */
export function showsAnnouncementsHubNotifications(
  role: UserRole | string | null | undefined
): boolean {
  return canReceiveBulletins(role) && !isLearnerDashboardRole(role);
}

/**
 * تب‌های مجاز هاب بر اساس نقش.
 * مدیر ارشد: فقط انتشار؛ دانشجو/مهارت‌آموز: دریافتی + اعلان؛ ناشران: انتشار (+ تبلیغ) + دریافتی.
 */
export function announcementsHubTabsFor(
  role: UserRole | string | null | undefined
): AnnouncementsHubTab[] {
  const tabs: AnnouncementsHubTab[] = [];
  if (canPublishAnnouncements(role)) tabs.push('announcement');
  if (canPublishAdvertisements(role)) tabs.push('advertisement');
  if (canReceiveBulletins(role)) tabs.push('received');
  if (isLearnerDashboardRole(role)) tabs.push('notifications');
  return tabs;
}

export function defaultAnnouncementsHubTab(
  role: UserRole | string | null | undefined
): AnnouncementsHubTab {
  const tabs = announcementsHubTabsFor(role);
  return tabs[0] ?? 'received';
}

/** «دریافتی» = منتشرشده برای این نقش؛ «منتشرشده» = موارد خود پنل (پیش‌نمایش). */
export type DashboardBulletinSource = 'received' | 'published';

/**
 * هر پنل در میز کار باکس تبلیغ و باکس اطلاعیه دارد.
 * ستاد تبلیغ خودش را پیش‌نمایش می‌بیند.
 * مدیر ارشد بالادستی ندارد؛ روی میز کار همهٔ اطلاعیه‌های فعال سامانه را (حالت دریافتی) می‌بیند.
 */
export function dashboardBulletinSources(
  role: UserRole | string | null | undefined
): { advertisement: DashboardBulletinSource; announcement: DashboardBulletinSource } {
  return {
    advertisement: canPublishAdvertisements(role) ? 'published' : 'received',
    announcement:
      role === 'super_admin' || canReceiveBulletins(role)
        ? 'received'
        : 'published',
  };
}

/**
 * مالکیت پنل: مدیر ارشد و دستیار یک ستاد مشترک‌اند و موارد هم را مدیریت می‌کنند؛
 * بقیه فقط موارد نقش خودشان را.
 */
export function isBulletinOwnedBy(
  bulletin: Pick<Bulletin, 'authorRole'>,
  role: UserRole | string | null | undefined
): boolean {
  if (isStaffAdminRole(role)) return isStaffAdminRole(bulletin.authorRole);
  return bulletin.authorRole === role;
}

/** دادهٔ قدیمی localStorage بدون استان/وضعیت را به شکل فعلی برمی‌گرداند. */
export function normalizeBulletin(row: Bulletin): Bulletin {
  return {
    ...row,
    provinces: Array.isArray(row.provinces) ? row.provinces : [],
    isActive: row.isActive !== false,
  };
}

/**
 * استان بیننده با استان‌های مخاطب می‌خواند؟ ندادن `viewerProvinces` = بدون فیلتر استان.
 * مخاطب خالی (دادهٔ قدیمی) یعنی همهٔ استان‌ها؛ بیننده‌ای که استانی ندارد
 * فقط موارد بدون محدودیت استان را می‌بیند.
 */
function matchesProvinces(
  provinces: readonly string[],
  viewerProvinces: readonly string[] | undefined
): boolean {
  if (viewerProvinces === undefined || provinces.length === 0) return true;
  return viewerProvinces.some((title) => provinces.includes(title));
}

/**
 * آیا این مورد در داشبورد نقش بیننده دیده می‌شود؟ مخاطب ذخیره‌شده
 * دوباره با سلسله‌مراتب فعلی قطع داده می‌شود تا دادهٔ قدیمی به نقش بالادست نشت نکند.
 * مورد غیرفعال برای هیچ مخاطبی نمایش داده نمی‌شود.
 */
export function isBulletinVisibleTo(
  bulletin: Bulletin,
  viewerRole: UserRole | string | null | undefined,
  viewerProvinces?: readonly string[]
): boolean {
  if (!viewerRole) return false;
  if (bulletin.isActive === false) return false;
  const role = viewerRole as UserRole;
  if (!bulletin.audienceRoles.includes(role)) return false;
  if (!matchesProvinces(bulletin.provinces ?? [], viewerProvinces)) return false;
  return audienceRolesFor(bulletin.authorRole, bulletin.kind).includes(role);
}

/** جدیدترین اول. */
export function sortBulletins(rows: readonly Bulletin[]): Bulletin[] {
  return [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** سقف پیش‌نمایش «آخرین اطلاعیه‌های منتشرشده» روی میز کار ارشد. */
export const SENIOR_PUBLISHED_ANNOUNCEMENTS_LIMIT = 5;

/**
 * اطلاعیه‌های فعال منتشرشده، جدیدترین اول — برای باکس میز کار مدیر ارشد.
 */
export function pickLatestPublishedAnnouncements(
  rows: readonly Bulletin[],
  limit = SENIOR_PUBLISHED_ANNOUNCEMENTS_LIMIT
): Bulletin[] {
  return sortBulletins(
    rows.filter((row) => row.kind === 'announcement' && row.isActive)
  ).slice(0, limit);
}

/** لینک تبلیغ: مسیر داخلی (`/…`) یا http(s) مطلق — هم‌ارز قرارداد Nest. */
function isSafeAdLink(value: string): boolean {
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  return isSafeHttpUrl(value);
}

function isSafeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** پیام فارسی برای فرم؛ `null` یعنی ورودی معتبر است. */
export function validateBulletinInput(
  input: UpsertBulletinInput,
  authorRole: UserRole
): string | null {
  if (input.kind === 'advertisement' && !canPublishAdvertisements(authorRole)) {
    return 'انتشار تبلیغ فقط برای مدیر ارشد و دستیارانش مجاز است.';
  }
  const allowed = audienceRolesFor(authorRole, input.kind);
  if (allowed.length === 0) {
    return 'پنل شما زیرمجموعه‌ای برای انتشار اطلاعیه ندارد.';
  }
  const title = input.title.trim();
  if (!title) return 'عنوان الزامی است.';
  if (title.length > BULLETIN_TITLE_MAX) {
    return `عنوان حداکثر ${BULLETIN_TITLE_MAX} نویسه است.`;
  }
  const isAd = input.kind === 'advertisement';
  const body = input.body.trim();
  const hasImage = Boolean(input.imageFile || input.imageUrl);
  // تبلیغ: توضیحات یا تصویر (یکی کافی است)؛ اطلاعیه: متن الزامی است.
  if (isAd) {
    if (!body && !hasImage) return 'توضیحات یا تصویر تبلیغ الزامی است.';
  } else if (!body) {
    return 'متن الزامی است.';
  }
  if (body.length > BULLETIN_BODY_MAX) {
    return `متن حداکثر ${BULLETIN_BODY_MAX} نویسه است.`;
  }
  if (input.audienceRoles.length === 0) {
    return 'دست‌کم یک مخاطب انتخاب کنید.';
  }
  if (input.audienceRoles.some((role) => !allowed.includes(role))) {
    return 'مخاطب انتخاب‌شده زیرمجموعهٔ پنل شما نیست.';
  }
  if (canTargetProvinces(authorRole) && input.provinces.length === 0) {
    return 'دست‌کم یک استان انتخاب کنید.';
  }
  const link = input.linkUrl?.trim();
  if (input.kind === 'advertisement' && link && !isSafeAdLink(link)) {
    return 'لینک باید مسیر داخلی (/…) یا http:// و https:// باشد.';
  }
  const image = input.imageUrl;
  if (
    input.kind === 'advertisement' &&
    image &&
    !input.imageFile &&
    !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(image) &&
    !isSafeHttpUrl(image) &&
    !image.startsWith('/api/files/media')
  ) {
    return 'فرمت تصویر تبلیغ معتبر نیست.';
  }
  return null;
}

function newBulletinId(): string {
  return `bul_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function buildBulletin(
  input: UpsertBulletinInput,
  author: BulletinAuthor,
  existing?: Bulletin,
  now: Date = new Date()
): Bulletin {
  const stamp = now.toISOString();
  const isAd = input.kind === 'advertisement';
  const link = isAd ? input.linkUrl?.trim() : '';
  const image = isAd ? input.imageUrl : '';
  const format = isAd
    ? (existing?.format ?? (image ? 'image' : 'text'))
    : 'text';
  // نویسنده/زمان ایجاد اصلی می‌ماند؛ ویرایش دستیار، تبلیغ مدیر ارشد را تصاحب نمی‌کند.
  return {
    id: existing?.id ?? newBulletinId(),
    kind: input.kind,
    title: input.title.trim(),
    body: input.body.trim(),
    ...(link ? { linkUrl: link } : {}),
    ...(image ? { imageUrl: image } : {}),
    format,
    authorRole: existing?.authorRole ?? author.role,
    authorName: existing?.authorName ?? author.name,
    audienceRoles: [...new Set(input.audienceRoles)],
    provinces: canTargetProvinces(existing?.authorRole ?? author.role)
      ? [...new Set(input.provinces.map((title) => title.trim()).filter(Boolean))]
      : [],
    isActive: existing?.isActive ?? true,
    createdAt: existing?.createdAt ?? stamp,
    updatedAt: stamp,
  };
}
