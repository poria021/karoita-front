import { describe, expect, it } from 'vitest';

import { formatScore } from '@/utils/formatScore';

describe('formatScore', () => {
  it('همیشه دو رقم اعشار با ارقام فارسی نشان می‌دهد', () => {
    expect(formatScore(15)).toBe('۱۵.۰۰');
    expect(formatScore(15.3)).toBe('۱۵.۳۰');
    expect(formatScore(76.5)).toBe('۷۶.۵۰');
    expect(formatScore(0)).toBe('۰.۰۰');
  });

  it('بیش از دو رقم اعشار گرد می‌شود', () => {
    expect(formatScore(16.456)).toBe('۱۶.۴۶');
    expect(formatScore(13.5)).toBe('۱۳.۵۰');
  });

  it('مقدار نامعتبر خط تیره (یا fallback) برمی‌گرداند', () => {
    expect(formatScore(null)).toBe('—');
    expect(formatScore(undefined)).toBe('—');
    expect(formatScore(Number.NaN)).toBe('—');
    expect(formatScore(null, '')).toBe('');
  });
});
