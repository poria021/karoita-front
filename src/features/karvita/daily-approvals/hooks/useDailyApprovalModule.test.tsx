import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CourseDefinition } from '@/types/syllabus-config';

const PATH = '/karvita/daily-approvals';

const testState = vi.hoisted(() => ({
  /** وقتی مقدار دارد، snapshot قدیمی (عقب از URL زنده) را شبیه‌سازی می‌کند. */
  staleSearch: null as string | null,
}));

function course(id: string): CourseDefinition {
  return {
    id,
    title: `course-${id}`,
    audience: 'semester',
    isActive: true,
    subModules: [],
  } as unknown as CourseDefinition;
}

vi.mock('next/navigation', () => ({
  usePathname: () => '/karvita/daily-approvals',
}));

vi.mock('@/hooks/useActiveCourseDefinitions', () => ({
  useActiveCourseDefinitions: () => ({
    status: 'ready',
    semester: [course('A'), course('B')],
    modular: [],
  }),
}));

vi.mock('@/lib/shallow-location', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/shallow-location')>();
  return {
    ...actual,
    getShallowLocationSearch: () =>
      testState.staleSearch ?? actual.getShallowLocationSearch(),
  };
});

import { resetShallowLocationForTests } from '@/lib/shallow-location';

import { useDailyApprovalModule } from './useDailyApprovalModule';

function moduleInUrl(): string | null {
  return new URLSearchParams(window.location.search).get('module');
}

describe('useDailyApprovalModule', () => {
  beforeEach(() => {
    testState.staleSearch = null;
  });

  afterEach(() => {
    testState.staleSearch = null;
    resetShallowLocationForTests();
    window.history.replaceState(null, '', '/');
  });

  it('keeps ?module= of the clicked course when the search snapshot lags behind the real URL (navigation from another module)', async () => {
    // Next بعد از رندر اول pushState می‌زند: URL زنده درس B است ولی snapshot هنوز خالی است.
    window.history.replaceState(null, '', `${PATH}?kind=internship&module=B`);
    testState.staleSearch = '';

    const { result } = renderHook(() => useDailyApprovalModule('internship'));

    expect(moduleInUrl()).toBe('B');

    // snapshot به URL زنده می‌رسد → همان درس انتخاب‌شده.
    testState.staleSearch = null;
    await act(async () => {
      window.history.replaceState(
        window.history.state,
        '',
        `${PATH}?kind=internship&module=B`
      );
    });

    expect(result.current.courseModule?.id).toBe('B');
    expect(moduleInUrl()).toBe('B');
  });

  it('writes the first active course when ?module= is missing', () => {
    window.history.replaceState(null, '', `${PATH}?kind=internship`);

    const { result } = renderHook(() => useDailyApprovalModule('internship'));

    expect(result.current.courseModule?.id).toBe('A');
    expect(moduleInUrl()).toBe('A');
  });

  it('falls back to the first active course when ?module= is unknown', () => {
    window.history.replaceState(null, '', `${PATH}?kind=internship&module=zzz`);

    const { result } = renderHook(() => useDailyApprovalModule('internship'));

    expect(result.current.courseModule?.id).toBe('A');
    expect(moduleInUrl()).toBe('A');
  });
});
