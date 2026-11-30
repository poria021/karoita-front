import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

import { loadAllSemesters } from '@/features/karvita/dashboard/hooks/useCurrentTerms';
import { studentEnrollmentsApi } from '@/services/internship-enrollment/real/student-enrollments.api';
import { listRealCapacityTerms } from '@/services/organizational-capacities/real/real-organizational-capacities';
import { useUserStore } from '@/store/useUserStore';

import { listRealDailyApprovalTerms } from './real-daily-approvals-reads';

vi.mock('@/features/karvita/dashboard/hooks/useCurrentTerms', () => ({
  loadAllSemesters: vi.fn(),
}));

vi.mock('@/services/internship-enrollment/real/student-enrollments.api', () => ({
  studentEnrollmentsApi: {
    getOpenCourseSelection: vi.fn(),
  },
}));

vi.mock(
  '@/services/organizational-capacities/real/real-organizational-capacities',
  () => ({
    listRealCapacityTerms: vi.fn(),
    listRealCapacityCourses: vi.fn(async () => []),
  })
);

const NEWEST_FIRST = [
  { id: 'sem-2', title: 'نیم‌سال دوم' },
  { id: 'sem-1', title: 'نیم‌سال اول' },
];

function semester(
  id: string,
  gates: { startClasses?: boolean; courseSelection?: boolean },
  structure: 'semester' | 'podmani' = 'semester'
) {
  return { id, season: 'one', structure, ...gates } as never;
}

describe('listRealDailyApprovalTerms — استاد/معلم/مدیر', () => {
  // کشِ کوتاه‌مدتِ فهرست نیم‌سال‌ها را بین تست‌ها با جلو بردن ساعت دور می‌زنیم.
  let clock = Date.UTC(2030, 0, 1);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    clock += 60_000;
    vi.setSystemTime(clock);
    vi.mocked(loadAllSemesters).mockReset();
    vi.mocked(studentEnrollmentsApi.getOpenCourseSelection).mockReset();
    vi.mocked(listRealCapacityTerms).mockResolvedValue(NEWEST_FIRST);
    useUserStore.setState({ activeUser: { role: 'mentor' } as never });
  });

  afterEach(() => {
    vi.useRealTimers();
    useUserStore.setState({ activeUser: null });
  });

  it('ترم باز (کلاس‌ها در جریان) را ended:false و بقیه را ended:true می‌کند', async () => {
    vi.mocked(loadAllSemesters).mockResolvedValue([
      semester('sem-1', { startClasses: false, courseSelection: false }),
      semester('sem-2', { startClasses: true, courseSelection: false }),
    ]);

    await expect(listRealDailyApprovalTerms('internship')).resolves.toEqual([
      { id: 'sem-2', title: 'نیم‌سال دوم', ended: false },
      { id: 'sem-1', title: 'نیم‌سال اول', ended: true },
    ]);
    // نقش غیر فراگیر نباید به endpoint مخصوص دانشجو درخواست بزند.
    expect(studentEnrollmentsApi.getOpenCourseSelection).not.toHaveBeenCalled();
  });

  it('وقتی ترم قدیمی هنوز باز است، ترم جدیدِ باز انتخاب می‌شود نه قدیمی', async () => {
    vi.mocked(loadAllSemesters).mockResolvedValue([
      semester('sem-1', { startClasses: true, courseSelection: false }),
      semester('sem-2', { startClasses: true, courseSelection: false }),
    ]);

    const terms = await listRealDailyApprovalTerms('internship');

    expect(terms.find((term) => term.id === 'sem-2')?.ended).toBe(false);
    expect(terms.find((term) => term.id === 'sem-1')?.ended).toBe(true);
  });

  it('همهٔ گیت‌ها بسته → همه ended (پیش‌فرض صفحه جدیدترین ترم می‌ماند)', async () => {
    vi.mocked(loadAllSemesters).mockResolvedValue([
      semester('sem-1', { startClasses: false, courseSelection: false }),
      semester('sem-2', { startClasses: false, courseSelection: false }),
    ]);

    await expect(listRealDailyApprovalTerms('internship')).resolves.toEqual([
      { id: 'sem-2', title: 'نیم‌سال دوم', ended: true },
      { id: 'sem-1', title: 'نیم‌سال اول', ended: true },
    ]);
  });

  it('فقط ترم‌های همان نوع را حساب می‌کند (کارآموزی = پودمان)', async () => {
    vi.mocked(listRealCapacityTerms).mockResolvedValue([
      { id: 'mod-1', title: 'پودمان اول' },
    ]);
    vi.mocked(loadAllSemesters).mockResolvedValue([
      semester('sem-2', { startClasses: true }, 'semester'),
      semester('mod-1', { startClasses: true }, 'podmani'),
    ]);

    await expect(
      listRealDailyApprovalTerms('apprenticeship')
    ).resolves.toEqual([{ id: 'mod-1', title: 'پودمان اول', ended: false }]);
  });

  it('اگر فهرست نیم‌سال‌ها خطا بدهد، وضعیت نامعلوم است و ended ست نمی‌شود', async () => {
    vi.mocked(loadAllSemesters).mockRejectedValue(new Error('403'));

    await expect(listRealDailyApprovalTerms('internship')).resolves.toEqual(
      NEWEST_FIRST
    );
  });

  it('اگر پاسخ هیچ گیتی نداشت، ended ست نمی‌شود', async () => {
    vi.mocked(loadAllSemesters).mockResolvedValue([
      semester('sem-1', {}),
      semester('sem-2', {}),
    ]);

    await expect(listRealDailyApprovalTerms('internship')).resolves.toEqual(
      NEWEST_FIRST
    );
  });
});
