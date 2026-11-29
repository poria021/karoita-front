import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/admin-catalog/admin-catalog.api', () => ({
  adminCatalogApi: { listSemestersAll: vi.fn() },
}));

import { adminCatalogApi } from '@/services/admin-catalog/admin-catalog.api';
import { listRealCapacityCourses } from './real-organizational-capacities';

describe('listRealCapacityCourses', () => {
  beforeEach(() => {
    vi.mocked(adminCatalogApi.listSemestersAll).mockReset();
  });

  it('keeps the originalLesson id of each term lesson when the backend links one', async () => {
    vi.mocked(adminCatalogApi.listSemestersAll).mockResolvedValue([
      {
        id: 'sem-1',
        season: 'one',
        structure: 'semester',
        lessons: [
          {
            id: 'les-1',
            title: 'کارورزی1',
            originalLesson: { id: 'orig-1', lessonTitle: 'کارورزی ۱' },
          },
          { id: 'les-2', title: 'بدون لینک', originalLesson: null },
          { _id: 'les-3', title: 'بدون فیلد' },
        ],
      },
    ] as never);

    await expect(listRealCapacityCourses('internship', 'sem-1')).resolves.toEqual([
      { id: 'les-1', title: 'کارورزی1', originalLessonId: 'orig-1' },
      { id: 'les-2', title: 'بدون لینک' },
      { id: 'les-3', title: 'بدون فیلد' },
    ]);
  });
});
