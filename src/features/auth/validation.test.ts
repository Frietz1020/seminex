import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  resolveInstitutionalEmail,
  resolvePasswordResetIdentifier,
  stripInstitutionalDomain,
  validateInstitutionalEmail,
  validateNewPassword,
  validatePasswordResetIdentifier,
  validateStudentId,
} from './validation';

afterEach(() => vi.useRealTimers());

describe('password reset validation', () => {
  it('validates Student ID boundaries', () => {
    expect(validateStudentId('202410001')).toBeUndefined();
    expect(validateStudentId('123')).toBeDefined();
  });
  it('requires all password rules', () => {
    expect(validateNewPassword('short')).toBeDefined();
    expect(validateNewPassword('Seminex_2026')).toBeUndefined();
  });
  it('strips only the institutional domain suffix', () => {
    expect(stripInstitutionalDomain('jdelacruz@gordoncollege.edu.ph')).toBe('jdelacruz');
    expect(stripInstitutionalDomain('JDELACRUZ@GORDONCOLLEGE.EDU.PH')).toBe('JDELACRUZ');
    expect(stripInstitutionalDomain('202110482@gordoncollege.edu.ph')).toBe('202110482');
    expect(stripInstitutionalDomain('someone@gmail.com')).toBe('someone@gmail.com');
  });
  it('resolves and validates institutional faculty emails', () => {
    expect(resolveInstitutionalEmail('jdelacruz')).toBe('jdelacruz@gordoncollege.edu.ph');
    expect(resolveInstitutionalEmail('jdelacruz@gordoncollege.edu.ph')).toBe('jdelacruz@gordoncollege.edu.ph');
    expect(validateInstitutionalEmail('jdelacruz')).toBeUndefined();
    expect(validateInstitutionalEmail('jdelacruz@gordoncollege.edu.ph')).toBeUndefined();
    expect(validateInstitutionalEmail('someone@gmail.com')).toBeDefined();
    expect(validateInstitutionalEmail('')).toBeDefined();
  });
  it('resolves and validates password reset identifiers for students and faculty', () => {
    expect(resolvePasswordResetIdentifier('202110482')).toBe('202110482');
    expect(validatePasswordResetIdentifier(resolvePasswordResetIdentifier('202110482'))).toBeUndefined();
    expect(resolvePasswordResetIdentifier('12345')).toBe('12345');
    expect(validatePasswordResetIdentifier(resolvePasswordResetIdentifier('12345'))).toBeDefined();
    expect(resolvePasswordResetIdentifier('jdelacruz')).toBe('jdelacruz@gordoncollege.edu.ph');
    expect(validatePasswordResetIdentifier(resolvePasswordResetIdentifier('jdelacruz'))).toBeUndefined();
    expect(validatePasswordResetIdentifier(resolvePasswordResetIdentifier('someone@gmail.com'))).toBeDefined();
  });
});
