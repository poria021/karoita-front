import { describe, expect, it } from 'vitest';

import {
  isOptionalOrganizationField,
  orgAccountRequiresCity,
  orgAccountRequiresCollege,
  orgAccountRequiresDistrict,
  orgAccountRequiresProvince,
} from './roleFieldStrategy';

describe('orgAccountRequires*', () => {
  it('derives province/college/city/district from ROLE_FIELD_STRATEGY', () => {
    expect(orgAccountRequiresProvince('provincial_university')).toBe(true);
    expect(orgAccountRequiresCollege('provincial_university')).toBe(false);

    expect(orgAccountRequiresProvince('faculty_role')).toBe(true);
    expect(orgAccountRequiresCollege('faculty_role')).toBe(true);
    expect(orgAccountRequiresCity('faculty_role')).toBe(false);

    expect(orgAccountRequiresProvince('regional_edu_admin')).toBe(true);
    expect(orgAccountRequiresCity('regional_edu_admin')).toBe(true);
    expect(orgAccountRequiresDistrict('regional_edu_admin')).toBe(false);

    expect(orgAccountRequiresProvince('central_organization')).toBe(false);
    expect(orgAccountRequiresProvince('')).toBe(false);
  });
});

describe('isOptionalOrganizationField', () => {
  it('treats district as optional for regional_edu_admin, mentor_teacher and school_principal', () => {
    expect(isOptionalOrganizationField('regional_edu_admin', 'district')).toBe(true);
    expect(isOptionalOrganizationField('mentor_teacher', 'district')).toBe(true);
    expect(isOptionalOrganizationField('school_principal', 'district')).toBe(true);
  });

  it('keeps province and city required for regional_edu_admin', () => {
    expect(isOptionalOrganizationField('regional_edu_admin', 'province')).toBe(false);
    expect(isOptionalOrganizationField('regional_edu_admin', 'city')).toBe(false);
  });
});
