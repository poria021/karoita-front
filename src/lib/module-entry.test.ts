import { describe, expect, it } from 'vitest';

import { moduleKeyForPath } from './module-entry';

describe('moduleKeyForPath', () => {
  it('uses the first segment after /karvita', () => {
    expect(moduleKeyForPath('/karvita/dashboard')).toBe('dashboard');
    expect(moduleKeyForPath('/karvita/reports/weekly')).toBe('reports');
    expect(moduleKeyForPath('/karvita/announcements')).toBe('announcements');
  });

  it('treats every internship level as its own module, sub-pages included', () => {
    expect(moduleKeyForPath('/karvita/internships/2')).toBe('internships/2');
    expect(moduleKeyForPath('/karvita/internships/2/materials')).toBe(
      'internships/2'
    );
    expect(moduleKeyForPath('/karvita/internships/3')).not.toBe(
      moduleKeyForPath('/karvita/internships/2')
    );
  });

  it('maps the internships index to level 1 so the redirect is not a module change', () => {
    expect(moduleKeyForPath('/karvita/internships')).toBe('internships/1');
    expect(moduleKeyForPath('/karvita/internships/1')).toBe('internships/1');
  });

  it('ignores query string and hash', () => {
    expect(moduleKeyForPath('/karvita/dashboard?tab=a#x')).toBe('dashboard');
  });
});
