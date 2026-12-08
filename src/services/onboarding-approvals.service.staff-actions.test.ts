import { beforeEach, describe, expect, it, vi } from 'vitest';

import { adminsApi } from '@/services/admin-user-creation/real/admins.api';
import { OnboardingApprovalsService } from '@/services/onboarding-approvals.service';
import { usersApi } from '@/services/users/users.api';
import type { StaffAdminAccount } from '@/types/admin-user-creation';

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
    remove: vi.fn(),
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

const assistantAdmin: StaffAdminAccount = {
  id: 'adm-1',
  firstName: 'سارا',
  lastName: 'محمدی',
  mobile: '09111111111',
  role: 'assistant_admin',
  statusName: 'inactive',
  createdAt: '2026-08-29T14:11:55.298Z',
};

describe('OnboardingApprovalsService real — assistant admin actions', () => {
  beforeEach(() => {
    vi.mocked(adminsApi.update).mockReset();
    vi.mocked(adminsApi.remove).mockReset();
    vi.mocked(usersApi.update).mockReset();
    vi.mocked(usersApi.getById).mockReset();
    vi.mocked(usersApi.remove).mockReset();
  });

  it('deletes an assistant admin via DELETE /admin/admins/{id}', async () => {
    vi.mocked(adminsApi.remove).mockResolvedValue(null);

    await OnboardingApprovalsService.deleteUser('adm-1', 'assistant_admin');

    expect(adminsApi.remove).toHaveBeenCalledWith('adm-1');
    expect(usersApi.remove).not.toHaveBeenCalled();
  });

  it('deletes a regular user via DELETE /users/{id}', async () => {
    vi.mocked(usersApi.remove).mockResolvedValue(null);

    await OnboardingApprovalsService.deleteUser('user-1', 'organization_center');

    expect(usersApi.remove).toHaveBeenCalledWith('user-1');
    expect(adminsApi.remove).not.toHaveBeenCalled();
  });

  it('re-approves an assistant admin by setting status active (1)', async () => {
    vi.mocked(adminsApi.update).mockResolvedValue({
      ...assistantAdmin,
      statusName: 'active',
    });

    const result = await OnboardingApprovalsService.approveIdentityDoc(
      'adm-1',
      'assistant_admin'
    );

    expect(adminsApi.update).toHaveBeenCalledWith('adm-1', { status: 1 });
    expect(usersApi.getById).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: 'adm-1', docStatus: 'approved' });
  });

  it('rejects an assistant admin by setting status inactive (2)', async () => {
    vi.mocked(adminsApi.update).mockResolvedValue(assistantAdmin);

    const result = await OnboardingApprovalsService.rejectIdentityDoc(
      'adm-1',
      'مدرک منقضی شده است',
      'assistant_admin'
    );

    expect(adminsApi.update).toHaveBeenCalledWith('adm-1', { status: 2 });
    expect(usersApi.getById).not.toHaveBeenCalled();
    expect(usersApi.update).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: 'adm-1', docStatus: 'rejected' });
  });
});
