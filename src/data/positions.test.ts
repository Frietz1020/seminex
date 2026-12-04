import { describe, expect, it } from 'vitest';
import {
  FACULTY_POSITIONS,
  OFFICER_POSITIONS,
  canFacultyManage,
  canOrgMemberWrite,
} from './positions';

describe('CCS officer and faculty position permissions', () => {
  it('defines all 15 CCS officer positions and 11 faculty positions', () => {
    expect(OFFICER_POSITIONS).toHaveLength(15);
    expect(FACULTY_POSITIONS).toHaveLength(11);
  });

  it('grants write access only to authorized officer positions', () => {
    const expectedWrite = new Set([
      'President',
      'Vice President - Internal',
      'Vice President - External',
      'Secretary - Main Internal',
      'Secretary - Main External',
      'Business Manager - Main',
    ]);

    for (const position of OFFICER_POSITIONS) {
      expect(canOrgMemberWrite(position), position).toBe(expectedWrite.has(position));
    }
  });

  it('handles legacy and unset officer positions identically to SQL', () => {
    expect(canOrgMemberWrite(undefined)).toBe(true);
    expect(canOrgMemberWrite(null)).toBe(true);
    expect(canOrgMemberWrite('')).toBe(true);
    expect(canOrgMemberWrite('   ')).toBe(true);
    expect(canOrgMemberWrite('Secretary')).toBe(true);
    expect(canOrgMemberWrite('Treasurer')).toBe(false);
    expect(canOrgMemberWrite('Auditor')).toBe(false);
    expect(canOrgMemberWrite('Public Information Officer')).toBe(false);
    expect(canOrgMemberWrite('PIO')).toBe(false);
    expect(canOrgMemberWrite('PIO - Main')).toBe(false);
    expect(canOrgMemberWrite('Assistant Secretary')).toBe(false);
    expect(canOrgMemberWrite('Asst. Business Manager')).toBe(false);
  });

  it('grants management access only to authorized faculty positions', () => {
    const expectedManage = new Set([
      'College Dean',
      'Asst. College Dean',
      'Org. Adviser',
      'Org. Co-Adviser',
    ]);

    for (const position of FACULTY_POSITIONS) {
      expect(canFacultyManage(position), position).toBe(expectedManage.has(position));
    }
  });

  it('handles legacy and unset faculty positions identically to SQL', () => {
    expect(canFacultyManage(undefined)).toBe(true);
    expect(canFacultyManage(null)).toBe(true);
    expect(canFacultyManage('')).toBe(true);
    expect(canFacultyManage('Faculty adviser')).toBe(true);
    expect(canFacultyManage('Assistant College Dean')).toBe(true);
    expect(canFacultyManage('Organization Adviser')).toBe(true);
    expect(canFacultyManage('Organization Co-Adviser')).toBe(true);
    expect(canFacultyManage('Program Chair')).toBe(false);
    expect(canFacultyManage('Regular Faculty Member')).toBe(false);
  });
});
