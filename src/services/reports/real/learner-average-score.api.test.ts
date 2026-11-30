import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getJson } = vi.hoisted(() => ({ getJson: vi.fn() }));

vi.mock('@/services/api-client', async () => {
  const { ApiClientError } = await import('@/services/api-error');
  return {
    ApiClientError,
    apiClient: { getJson, baseUrl: 'http://localhost/api/nest' },
  };
});

import {
  combineLearnerAverageScores,
  fetchLearnerAverageScore,
  mapLearnerAverageScore,
} from '@/services/reports/real/learner-average-score.api';

describe('learner average score API', () => {
  beforeEach(() => {
    getJson.mockReset();
  });

  it('مسیر مطابق Nest است و فقط semesterId/structure دارای مقدار را می‌فرستد', async () => {
    getJson.mockResolvedValue({ averageScore: 16.4, learnerCount: 3, scoreCount: 4 });
    await fetchLearnerAverageScore();
    await fetchLearnerAverageScore({ semesterId: 's1', structure: 'semester' });
    expect(getJson.mock.calls[0]![0]).toBe('v1/reports/learners/average-score');
    expect(getJson.mock.calls[0]![2].searchParams).toEqual({});
    expect(getJson.mock.calls[1]![2].searchParams).toEqual({
      semesterId: 's1',
      structure: 'semester',
    });
  });

  it('پاسخ را می‌خواند؛ نبودِ نمره یا پاسخ نامعتبر یعنی خالی', () => {
    expect(
      mapLearnerAverageScore({ averageScore: 16.4, learnerCount: 3, scoreCount: 4 })
    ).toEqual({ averageScore: 16.4, learnerCount: 3, scoreCount: 4 });
    expect(
      mapLearnerAverageScore({ averageScore: null, learnerCount: 0, scoreCount: 0 })
    ).toEqual({ averageScore: null, learnerCount: 0, scoreCount: 0 });
    expect(mapLearnerAverageScore(null)).toEqual({
      averageScore: null,
      learnerCount: 0,
      scoreCount: 0,
    });
  });

  it('سرورِ بدون scoreCount: تعداد فراگیر وزن می‌شود', () => {
    expect(mapLearnerAverageScore({ averageScore: 15, learnerCount: 6 })).toEqual({
      averageScore: 15,
      learnerCount: 6,
      scoreCount: 6,
    });
  });

  it('چند ترم در یک میانگین وزنی ترکیب می‌شوند و ترمِ بدون نمره نادیده است', () => {
    expect(
      combineLearnerAverageScores([
        { averageScore: 18, learnerCount: 1, scoreCount: 1 },
        { averageScore: 12, learnerCount: 3, scoreCount: 3 },
        { averageScore: null, learnerCount: 0, scoreCount: 0 },
      ])
    ).toEqual({ averageScore: 13.5, learnerCount: 4, scoreCount: 4 });
    expect(combineLearnerAverageScores([])).toEqual({
      averageScore: null,
      learnerCount: 0,
      scoreCount: 0,
    });
  });

  it('خطای API بالا می‌رود تا UI حالت خطا نشان دهد', async () => {
    getJson.mockRejectedValue(new Error('forbidden'));
    await expect(fetchLearnerAverageScore()).rejects.toThrow('forbidden');
  });
});
