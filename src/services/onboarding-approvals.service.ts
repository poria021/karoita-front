import { IS_MOCK_MODE, throwRealModeNotImplemented } from '@/lib/api-mode';
import { delayMockAdminListPage } from '@/lib/mock-admin-list-delay';
import { adminsApi } from '@/services/admin-user-creation/real/admins.api';
import {
  NEST_ADMIN_STATUS_ACTIVE,
  NEST_ADMIN_STATUS_INACTIVE,
} from '@/services/admin-user-creation/real/to-nest-admin-create';
import { subscribeMockAuthUsers } from '@/services/auth/mock/mock-auth.store';
import { mapNestAuthUser } from '@/services/auth/real/nest-auth-mappers';
import { assertMockClientHasPermission } from '@/services/mock/mock-authz';
import {
  collectProvinces,
  deleteMockApprovalUser,
  listFilteredUsers,
  patchApprovalUser,
  requireExistingMockUser,
  restoreMockApprovalUser,
} from '@/services/onboarding-approvals/mock/mock-onboarding-approvals';
import { usersApi } from '@/services/users/users.api';
import type { StaffAdminAccount } from '@/types/admin-user-creation';
import type {
  ListOnboardingApprovalsFilters,
  ListOnboardingApprovalsPage,
  OnboardingApprovalProvince,
  OnboardingApprovalUser,
} from '@/types/onboarding-approvals';
import { isStaffAdminRole } from '@/types/role-taxonomy';
import {
  DEFAULT_PAGE_LIMIT,
  estimateHasNextPageTotal,
  sliceOffsetLimitPage,
} from '@/utils/offset-limit-page';
import { persianToEnglishDigits } from '@/utils/persianDigits';

export const ONBOARDING_APPROVALS_PAGE_SIZE = DEFAULT_PAGE_LIMIT;

/** سقف صفحه‌های واکشی ادمین‌ها (تعداد ادمین‌ها کم است؛ فقط محافظ حلقه). */
const STAFF_ADMIN_FETCH_PAGE_SIZE = 100;
const STAFF_ADMIN_FETCH_MAX_PAGES = 10;

function requireOnboardingReview(): void {
  if (!IS_MOCK_MODE) {
    throwRealModeNotImplemented('OnboardingApprovalsService');
  }
  assertMockClientHasPermission('onboarding.review');
}

/** نگاشت `docStatus` فرانت به فیلتر `status` در Nest. */
function nestStatusLabel(
  docStatus: 'approved' | 'rejected' | 'pending_admin'
): 'CONFIRM' | 'REJECT' | 'PENDING' {
  if (docStatus === 'approved') return 'CONFIRM';
  if (docStatus === 'rejected') return 'REJECT';
  return 'PENDING';
}

function staffAdminToApprovalUser(
  admin: StaffAdminAccount
): OnboardingApprovalUser {
  const fullName = `${admin.firstName} ${admin.lastName}`.trim();
  const active = admin.statusName === 'active';
  return {
    id: admin.id,
    mobile: admin.mobile,
    role: admin.role,
    firstName: admin.firstName,
    lastName: admin.lastName,
    approved: active,
    docStatus: active ? 'approved' : 'rejected',
    hasPassword: true,
    fullName: fullName || 'ثبت‌نشده',
  };
}

/**
 * دستیار ادمین / ادمین کل از `GET /admin/admins` می‌آیند، نه `GET /users`.
 * دستیار ادمین فعال = «تاییدشده»، غیرفعال = «ردشده» (ادمین کل در این لیست نمایش داده نمی‌شود)؛
 * در تب در‌انتظار برنمی‌گردد و با فیلتر استان هم نیست (ادمین استان ندارد).
 * خطای این واکشی نباید کل لیست کاربران را خراب کند.
 */
async function listStaffAdminApprovalUsers(
  filters: ListOnboardingApprovalsFilters
): Promise<OnboardingApprovalUser[]> {
  if (filters.status === 'pending_admin') return [];
  const wantedStatus = filters.status === 'approved' ? 'active' : 'inactive';
  if (filters.province && filters.province !== 'all') return [];

  try {
    const rows: StaffAdminAccount[] = [];
    for (let page = 1; page <= STAFF_ADMIN_FETCH_MAX_PAGES; page += 1) {
      const result = await adminsApi.list({
        page,
        limit: STAFF_ADMIN_FETCH_PAGE_SIZE,
      });
      rows.push(...result.data);
      if (!result.hasNextPage) break;
    }

    const q = persianToEnglishDigits(filters.query ?? '')
      .trim()
      .toLowerCase();

    return rows
      .filter(
        (admin) =>
          admin.statusName === wantedStatus &&
          admin.role === 'assistant_admin'
      )
      .map(staffAdminToApprovalUser)
      .filter((user) => {
        if (!q) return true;
        const haystack = [user.fullName, user.id, persianToEnglishDigits(user.mobile)]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  } catch {
    return [];
  }
}

/**
 * صف تأیید مدرک هویت. فیلتر Nest روی `status` است نه `docStatus`.
 * قبل از PATCH باید GET شود وگرنه فیلدهای اجباری خالی می‌مانند.
 */
export const OnboardingApprovalsService = {
  async listPage(
    filters: ListOnboardingApprovalsFilters
  ): Promise<ListOnboardingApprovalsPage> {
    if (!IS_MOCK_MODE) {
      const limit = filters.limit ?? ONBOARDING_APPROVALS_PAGE_SIZE;
      const offset = filters.offset ?? 0;

      const staff = await listStaffAdminApprovalUsers(filters);

      // صفحهٔ اول همهٔ ادمین‌ها را جلوی کاربران می‌گذارد؛ offset صفحه‌های بعدی
      // (مجموع آیتم‌های لود‌شده) باید تعداد ادمین‌ها را کم کند تا صفحه‌بندی /users جابه‌جا نشود.
      const userOffset = Math.max(0, offset - staff.length);
      const nestStatus = nestStatusLabel(filters.status);
      const page = Math.floor(userOffset / limit) + 1;

      const nestFilters: Record<string, unknown> = { status: nestStatus };
      if (filters.query?.trim()) nestFilters.firstName = filters.query.trim();
      if (filters.province && filters.province !== 'all') {
        nestFilters.provinceId = filters.province;
      }

      const raw = await usersApi.list({
        page,
        limit,
        filters: JSON.stringify(nestFilters),
      });

      const users: OnboardingApprovalUser[] = raw.data.map((row) => {
        const u = mapNestAuthUser(row);
        return { ...u, fullName: `${u.firstName} ${u.lastName}`.trim() };
      });

      const items = offset === 0 ? [...staff, ...users] : users;

      return {
        items,
        total: estimateHasNextPageTotal(offset, items.length, raw.hasNextPage),
        hasMore: raw.hasNextPage,
        provinces: [],
      };
    }

    requireOnboardingReview();
    await delayMockAdminListPage();

    const all = listFilteredUsers(filters);
    const page = sliceOffsetLimitPage(
      all,
      filters.offset ?? 0,
      filters.limit ?? ONBOARDING_APPROVALS_PAGE_SIZE
    );

    return {
      ...page,
      provinces: collectProvinces().map((title) => ({ id: title, title })),
    };
  },

  /**
   * `documentStatus: CONFIRM` — اول GET تا فیلدهای اجباری خالی نروند.
   * دستیار ادمین: `PUT /admin/admins/{id}` با `status: active`.
   */
  async approveIdentityDoc(
    userId: string,
    role?: string
  ): Promise<OnboardingApprovalUser> {
    if (!IS_MOCK_MODE) {
      if (isStaffAdminRole(role)) {
        const admin = await adminsApi.update(userId, {
          status: NEST_ADMIN_STATUS_ACTIVE,
        });
        return staffAdminToApprovalUser(admin);
      }

      const current = await usersApi.getById(userId);

      const raw = await usersApi.update(userId, {
        documentStatus: 'CONFIRM',
        firstName: current.firstName,
        lastName: current.lastName,
        userUniqueId: current.userUniqueId ?? undefined,
      });

      const u = mapNestAuthUser(raw);
      return { ...u, fullName: `${u.firstName} ${u.lastName}`.trim() };
    }

    requireOnboardingReview();
    requireExistingMockUser(userId);
    await new Promise((resolve) => setTimeout(resolve, 250));
    return patchApprovalUser(userId, {
      docStatus: 'approved',
      approved: true,
      adminRequestMessage: undefined,
    });
  },

  /**
   * `documentStatus: REJECT`. در Swagger، `rejectDescription` آبجکت تکی است نه آرایه.
   * برای دستیار ادمین (`role` از نوع staff) رکورد در `/users` نیست؛ رد صلاحیت =
   * `PUT /admin/admins/{id}` با `status: inactive` (دلیل در بک‌اند ادمین ذخیره نمی‌شود).
   */
  async rejectIdentityDoc(
    userId: string,
    reason: string,
    role?: string
  ): Promise<OnboardingApprovalUser> {
    if (!IS_MOCK_MODE) {
      const trimmed = reason.trim();
      if (!trimmed) {
        throw new Error(
          'لطفاً علت نقص یا عدم تایید مدارک را بنویسید یا انتخاب کنید.'
        );
      }

      if (isStaffAdminRole(role)) {
        const admin = await adminsApi.update(userId, {
          status: NEST_ADMIN_STATUS_INACTIVE,
        });
        return {
          ...staffAdminToApprovalUser(admin),
          approved: false,
          docStatus: 'rejected',
          adminRequestMessage: trimmed,
        };
      }

      const current = await usersApi.getById(userId);

      const raw = await usersApi.update(userId, {
        documentStatus: 'REJECT',
        firstName: current.firstName,
        lastName: current.lastName,
        userUniqueId: current.userUniqueId ?? undefined,
        rejectDescription: { id: 1, description: trimmed },
      });

      const u = mapNestAuthUser(raw);
      return { ...u, fullName: `${u.firstName} ${u.lastName}`.trim() };
    }

    requireOnboardingReview();
    const trimmed = reason.trim();
    if (!trimmed) {
      throw new Error(
        'لطفاً علت نقص یا عدم تایید مدارک را بنویسید یا انتخاب کنید.'
      );
    }
    requireExistingMockUser(userId);
    await new Promise((resolve) => setTimeout(resolve, 250));
    return patchApprovalUser(userId, {
      docStatus: 'rejected',
      approved: false,
      adminRequestMessage: trimmed,
    });
  },

  async listProvinces(): Promise<OnboardingApprovalProvince[]> {
    if (!IS_MOCK_MODE) {
      const { adminCatalogApi } = await import(
        '@/services/admin-catalog/admin-catalog.api'
      );
      const provinces = await adminCatalogApi.getAllProvinces();
      const seen = new Set<string>();
      return provinces
        .filter((p) => {
          if (seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        })
        .map((p) => ({ id: p.id, title: p.title }));
    }
    requireOnboardingReview();
    return collectProvinces().map((title) => ({ id: title, title }));
  },

  /**
   * DELETE /api/v1/users/{id} — لایو ۲۰۴؛ برای دستیار ادمین
   * DELETE /api/v1/admin/admins/{id} (فقط سوپرادمین).
   * در mock رکورد را برمی‌دارد و برای لغو نگه می‌دارد.
   */
  async deleteUser(userId: string, role?: string): Promise<void> {
    if (!IS_MOCK_MODE) {
      if (isStaffAdminRole(role)) {
        await adminsApi.remove(userId);
        return;
      }
      await usersApi.remove(userId);
      return;
    }
    requireOnboardingReview();
    deleteMockApprovalUser(userId);
  },

  /** برگرداندن حذف mock؛ در real درخواست حذف تا بسته شدن toast اصلاً نمی‌رود. */
  async restoreUser(userId: string): Promise<void> {
    if (!IS_MOCK_MODE) return;
    requireOnboardingReview();
    restoreMockApprovalUser(userId);
  },

  /** فقط در mock به store کاربران وصل می‌شود؛ در real mode تا SSE خالی است. */
  subscribeDirectoryChanges(listener: () => void): () => void {
    if (!IS_MOCK_MODE) {
      return () => {};
    }
    return subscribeMockAuthUsers(listener);
  },
};
