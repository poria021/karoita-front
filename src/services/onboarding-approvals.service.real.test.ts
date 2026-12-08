import { beforeEach, describe, expect, it, vi } from 'vitest';

import { adminsApi } from '@/services/admin-user-creation/real/admins.api';
import { OnboardingApprovalsService } from '@/services/onboarding-approvals.service';
import { usersApi } from '@/services/users/users.api';
import type { StaffAdminAccount } from '@/types/admin-user-creation';

// IS_MOCK_MODE یک snapshot سطح ماژول است؛ برای مسیر real باید جایگزین شود.
vi.mock('@/lib/api-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-mode')>()),
  IS_MOCK_MODE: false,
}));

vi.mock('@/services/admin-user-creation/real/admins.api', () => ({
  adminsApi: {
    create: vi.fn(),
    list: vi.fn(),
    getById: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('@/services/users/users.api', () => ({
  usersApi: {
    list: vi.fn(),
    getById: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

function staffAdmin(
  overrides: Partial<StaffAdminAccount> = {}
): StaffAdminAccount {
  return {
    id: 'adm-1',
    firstName: 'سارا',
    lastName: 'محمدی',
    mobile: '09111111111',
    role: 'assistant_admin',
    statusName: 'active',
    createdAt: '2026-08-29T14:11:55.298Z',
    ...overrides,
  };
}

function nestUserRow(id: string, firstName = 'Ali') {
  return {
    id,
    phone: '09386951413',
    provider: '',
    socialId: '',
    firstName,
    lastName: 'Karimi',
    photo: { id: '', path: '' },
    role: { id: '1', name: 'organization_center' },
    status: { id: '1', name: 'active' },
    userUniqueId: '',
    city: null,
    educationalDistrict: null,
    school: null,
    createdAt: '',
    updatedAt: '',
    deletedAt: null,
  };
}

const baseFilters = {
  status: 'approved' as const,
  query: '',
  province: 'all',
  offset: 0,
  limit: 10,
};

describe('OnboardingApprovalsService real — staff admins in approved list', () => {
  beforeEach(() => {
    vi.mocked(adminsApi.list).mockReset();
    vi.mocked(usersApi.list).mockReset();
    vi.mocked(usersApi.list).mockResolvedValue({
      data: [nestUserRow('user-1')],
      hasNextPage: false,
    } as never);
  });

  it('puts active assistant admins before users on the approved tab', async () => {
    vi.mocked(adminsApi.list).mockResolvedValue({
      data: [staffAdmin()],
      hasNextPage: false,
    });

    const page = await OnboardingApprovalsService.listPage(baseFilters);

    expect(page.items.map((item) => item.id)).toEqual(['adm-1', 'user-1']);
    expect(page.items[0]).toMatchObject({
      role: 'assistant_admin',
      approved: true,
      docStatus: 'approved',
      fullName: 'سارا محمدی',
    });
    expect(usersApi.list).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 1,
        limit: 10,
        filters: JSON.stringify({ status: 'CONFIRM' }),
      })
    );
  });

  it('skips inactive admins', async () => {
    vi.mocked(adminsApi.list).mockResolvedValue({
      data: [
        staffAdmin({ id: 'adm-1' }),
        staffAdmin({ id: 'adm-2', statusName: 'inactive' }),
      ],
      hasNextPage: false,
    });

    const page = await OnboardingApprovalsService.listPage(baseFilters);

    expect(page.items.some((item) => item.id === 'adm-2')).toBe(false);
    expect(page.items.some((item) => item.id === 'adm-1')).toBe(true);
  });

  it('does not list super admins', async () => {
    vi.mocked(adminsApi.list).mockResolvedValue({
      data: [
        staffAdmin({ id: 'adm-1', role: 'assistant_admin' }),
        staffAdmin({ id: 'sa-1', role: 'super_admin' }),
      ],
      hasNextPage: false,
    });

    const page = await OnboardingApprovalsService.listPage(baseFilters);

    expect(page.items.map((item) => item.id)).toEqual(['adm-1', 'user-1']);
    expect(page.items.some((item) => item.role === 'super_admin')).toBe(false);
  });

  it('does not fetch admins on the pending_admin tab', async () => {
    const page = await OnboardingApprovalsService.listPage({
      ...baseFilters,
      status: 'pending_admin',
    });

    expect(adminsApi.list).not.toHaveBeenCalled();
    expect(page.items.map((item) => item.id)).toEqual(['user-1']);
  });

  it('lists inactive assistant admins (not active ones) on the rejected tab', async () => {
    vi.mocked(adminsApi.list).mockResolvedValue({
      data: [
        staffAdmin({ id: 'adm-1', statusName: 'active' }),
        staffAdmin({ id: 'adm-2', statusName: 'inactive' }),
        staffAdmin({ id: 'sa-1', role: 'super_admin', statusName: 'inactive' }),
      ],
      hasNextPage: false,
    });

    const page = await OnboardingApprovalsService.listPage({
      ...baseFilters,
      status: 'rejected',
    });

    expect(page.items.map((item) => item.id)).toEqual(['adm-2', 'user-1']);
    expect(page.items[0]).toMatchObject({
      role: 'assistant_admin',
      approved: false,
      docStatus: 'rejected',
    });
  });

  it('does not fetch admins when a province filter is active', async () => {
    const page = await OnboardingApprovalsService.listPage({
      ...baseFilters,
      province: 'prov-1',
    });

    expect(adminsApi.list).not.toHaveBeenCalled();
    expect(page.items.map((item) => item.id)).toEqual(['user-1']);
  });

  it('filters admins by the search query (name or mobile)', async () => {
    vi.mocked(adminsApi.list).mockResolvedValue({
      data: [
        staffAdmin({ id: 'adm-1', firstName: 'سارا', mobile: '09111111111' }),
        staffAdmin({ id: 'adm-2', firstName: 'علی', mobile: '09122222222' }),
      ],
      hasNextPage: false,
    });

    const byName = await OnboardingApprovalsService.listPage({
      ...baseFilters,
      query: 'علی',
    });
    expect(byName.items.map((item) => item.id)).toEqual(['adm-2', 'user-1']);

    const byMobile = await OnboardingApprovalsService.listPage({
      ...baseFilters,
      query: '۰۹۱۱۱۱۱۱۱۱۱',
    });
    expect(byMobile.items.map((item) => item.id)).toEqual(['adm-1', 'user-1']);
  });

  it('still returns users when GET /admin/admins fails', async () => {
    vi.mocked(adminsApi.list).mockRejectedValue(new Error('boom'));

    const page = await OnboardingApprovalsService.listPage(baseFilters);

    expect(page.items.map((item) => item.id)).toEqual(['user-1']);
  });

  it('follows hasNextPage when collecting admins', async () => {
    vi.mocked(adminsApi.list)
      .mockResolvedValueOnce({
        data: [staffAdmin({ id: 'adm-1' })],
        hasNextPage: true,
      })
      .mockResolvedValueOnce({
        data: [staffAdmin({ id: 'adm-2' })],
        hasNextPage: false,
      });

    const page = await OnboardingApprovalsService.listPage(baseFilters);

    expect(adminsApi.list).toHaveBeenCalledTimes(2);
    expect(adminsApi.list).toHaveBeenNthCalledWith(1, { page: 1, limit: 100 });
    expect(adminsApi.list).toHaveBeenNthCalledWith(2, { page: 2, limit: 100 });
    expect(page.items.map((item) => item.id)).toEqual([
      'adm-1',
      'adm-2',
      'user-1',
    ]);
  });

  it('shows admins only on the first page and shifts the /users page by their count', async () => {
    vi.mocked(adminsApi.list).mockResolvedValue({
      data: [staffAdmin({ id: 'adm-1' })],
      hasNextPage: false,
    });

    // صفحهٔ اول: ۱ ادمین + ۱۰ کاربر = offset بعدی ۱۱.
    const second = await OnboardingApprovalsService.listPage({
      ...baseFilters,
      offset: 11,
    });

    expect(second.items.map((item) => item.id)).toEqual(['user-1']);
    expect(usersApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 10 })
    );
  });
});
