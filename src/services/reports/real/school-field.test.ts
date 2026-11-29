import { describe, expect, it } from 'vitest';

import { readSchoolFields } from '@/services/reports/real/school-field';

describe('readSchoolFields', () => {
  it('reads a { title, district } object', () => {
    expect(readSchoolFields({ title: 'نمونه', district: 'منطقه ۱' })).toEqual({
      schoolName: 'نمونه',
      regionName: 'منطقه ۱',
    });
  });

  it('reads an array of { title, district } (what the dev API returns for teachers)', () => {
    expect(
      readSchoolFields([
        { title: '2 علی', district: '1 منطقه' },
        { title: 'دوم', district: '1 منطقه' },
      ])
    ).toEqual({ schoolName: '2 علی، دوم', regionName: '1 منطقه' });
  });

  it('reads a plain string and leaves the region empty', () => {
    expect(readSchoolFields('مدرسه')).toEqual({
      schoolName: 'مدرسه',
      regionName: undefined,
    });
  });

  it('returns empty fields for null / empty input', () => {
    const empty = { schoolName: undefined, regionName: undefined };
    expect(readSchoolFields(null)).toEqual(empty);
    expect(readSchoolFields(undefined)).toEqual(empty);
    expect(readSchoolFields([])).toEqual(empty);
    expect(readSchoolFields({ title: null, district: null })).toEqual(empty);
  });
});
