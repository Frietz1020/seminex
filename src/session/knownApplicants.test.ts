import { beforeEach, describe, expect, it } from 'vitest';
import {
  KNOWN_APPLICANTS_KEY,
  clearKnownApplicants,
  listKnownApplicants,
  recordKnownApplicant,
  removeKnownApplicant,
} from './knownApplicants';

describe('knownApplicants storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('deduplicates by studentId, sorts most-recent-first, and preserves fullName when re-recorded without one', () => {
    recordKnownApplicant({ studentId: '202400001', fullName: 'Juan Dela Cruz', lastUsedAt: 1000 });
    recordKnownApplicant({ studentId: '202400002', fullName: 'Maria Santos', lastUsedAt: 2000 });
    recordKnownApplicant({ studentId: '202400001', fullName: '', lastUsedAt: 3000 });

    const list = listKnownApplicants();
    expect(list).toEqual([
      { studentId: '202400001', fullName: 'Juan Dela Cruz', lastUsedAt: 3000 },
      { studentId: '202400002', fullName: 'Maria Santos', lastUsedAt: 2000 },
    ]);

    recordKnownApplicant({ studentId: '202400002', fullName: 'Maria L. Santos', lastUsedAt: 4000 });
    expect(listKnownApplicants()).toEqual([
      { studentId: '202400002', fullName: 'Maria L. Santos', lastUsedAt: 4000 },
      { studentId: '202400001', fullName: 'Juan Dela Cruz', lastUsedAt: 3000 },
    ]);
  });

  it('caps the list at 10 most recent entries', () => {
    for (let index = 1; index <= 12; index += 1) {
      recordKnownApplicant({
        studentId: `2024000${String(index).padStart(2, '0')}`,
        fullName: `Student ${index}`,
        lastUsedAt: index * 1000,
      });
    }

    const list = listKnownApplicants();
    expect(list).toHaveLength(10);
    expect(list[0]?.studentId).toBe('202400012');
    expect(list[9]?.studentId).toBe('202400003');
  });

  it('removes a single applicant and clears all applicants', () => {
    recordKnownApplicant({ studentId: '202400001', fullName: 'Juan Dela Cruz', lastUsedAt: 1000 });
    recordKnownApplicant({ studentId: '202400002', fullName: 'Maria Santos', lastUsedAt: 2000 });

    removeKnownApplicant('202400001');
    expect(listKnownApplicants()).toEqual([
      { studentId: '202400002', fullName: 'Maria Santos', lastUsedAt: 2000 },
    ]);

    clearKnownApplicants();
    expect(listKnownApplicants()).toEqual([]);
    expect(window.localStorage.getItem(KNOWN_APPLICANTS_KEY)).toBeNull();
  });

  it('recovers safely from corrupt or unexpected JSON in localStorage', () => {
    window.localStorage.setItem(KNOWN_APPLICANTS_KEY, '{not-valid-json');
    expect(listKnownApplicants()).toEqual([]);

    window.localStorage.setItem(KNOWN_APPLICANTS_KEY, JSON.stringify({ studentId: '202400001' }));
    expect(listKnownApplicants()).toEqual([]);

    window.localStorage.setItem(
      KNOWN_APPLICANTS_KEY,
      JSON.stringify([
        { studentId: '', fullName: 'Blank ID', lastUsedAt: 100 },
        { studentId: '202400001', fullName: 'Valid Student', lastUsedAt: 500 },
        { studentId: '202400002', fullName: 123, lastUsedAt: 600 },
        null,
      ]),
    );
    expect(listKnownApplicants()).toEqual([
      { studentId: '202400001', fullName: 'Valid Student', lastUsedAt: 500 },
    ]);
  });
});
