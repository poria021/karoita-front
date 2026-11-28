import { describe, expect, it } from 'vitest';

import { pickDefaultTermId } from './pickDefaultTermId';

describe('pickDefaultTermId', () => {
  it('فهرست خالی → رشتهٔ خالی', () => {
    expect(pickDefaultTermId([])).toBe('');
  });

  it('بدون پرچم ended (استاد/معلم/مدیر) → اولین ترم فهرست = جدیدترین', () => {
    const terms = [{ id: 'new' }, { id: 'mid' }, { id: 'old' }];
    expect(pickDefaultTermId(terms)).toBe('new');
  });

  it('با پرچم ended → ترم باز', () => {
    const terms = [
      { id: 'closed', ended: true },
      { id: 'open', ended: false },
      { id: 'old', ended: true },
    ];
    expect(pickDefaultTermId(terms)).toBe('open');
  });

  it('همه ended → اولین ترم فهرست = جدیدترین', () => {
    const terms = [
      { id: 'a', ended: true },
      { id: 'b', ended: true },
    ];
    expect(pickDefaultTermId(terms)).toBe('a');
  });
});
