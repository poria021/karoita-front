import { describe, expect, it } from 'vitest';

import { sortTermsNewestFirst } from './sortTermsNewestFirst';

const title = (term: { title: string }) => term.title;

describe('sortTermsNewestFirst', () => {
  it('sorts by academic year, then season (summer after second after first)', () => {
    const sorted = sortTermsNewestFirst(
      [
        { title: 'نیم‌سال اول 1404-1405' },
        { title: 'تابستان 1404-1405' },
        { title: 'نیم‌سال دوم 1404-1405' },
        { title: 'نیم‌سال اول 1405-1406' },
      ],
      title
    );
    expect(sorted.map(title)).toEqual([
      'نیم‌سال اول 1405-1406',
      'تابستان 1404-1405',
      'نیم‌سال دوم 1404-1405',
      'نیم‌سال اول 1404-1405',
    ]);
  });

  it('reads Persian digits and keeps the original order on ties', () => {
    const sorted = sortTermsNewestFirst(
      [{ title: 'ترم الف' }, { title: 'ترم ب' }, { title: 'نیم‌سال اول ۱۴۰۵-۱۴۰۶' }],
      title
    );
    expect(sorted.map(title)).toEqual([
      'نیم‌سال اول ۱۴۰۵-۱۴۰۶',
      'ترم الف',
      'ترم ب',
    ]);
  });
});
