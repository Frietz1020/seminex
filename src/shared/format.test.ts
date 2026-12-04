import { describe, expect, it } from 'vitest';
import {
  formatLongDateTime,
  formatMediumDate,
  formatMediumDateTime,
  formatShortTime,
  getInitials,
} from './format';

describe('getInitials', () => {
  it('extracts up to two uppercase initials from a display name', () => {
    expect(getInitials('Ana Cruz')).toBe('AC');
    expect(getInitials('ana maria cruz')).toBe('AM');
    expect(getInitials('  Juan   Dela   Cruz  ')).toBe('JD');
    expect(getInitials('Single')).toBe('S');
    expect(getInitials('')).toBe('');
    expect(getInitials('   ')).toBe('');
  });
});

describe('date and time formatters', () => {
  const sampleIso = '2026-11-18T14:30:00.000Z';
  const sampleDate = new Date(sampleIso);

  it('formats medium dates identically to Intl.DateTimeFormat', () => {
    const expected = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(sampleDate);
    expect(formatMediumDate(sampleIso)).toBe(expected);
    expect(formatMediumDate(sampleDate)).toBe(expected);
  });

  it('formats medium date-times identically to Intl.DateTimeFormat', () => {
    const expected = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(sampleDate);
    expect(formatMediumDateTime(sampleIso)).toBe(expected);
    expect(formatMediumDateTime(sampleDate)).toBe(expected);
  });

  it('formats long date-times identically to Intl.DateTimeFormat', () => {
    const expected = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(sampleDate);
    expect(formatLongDateTime(sampleIso)).toBe(expected);
    expect(formatLongDateTime(sampleDate)).toBe(expected);
  });

  it('formats short times identically to Intl.DateTimeFormat', () => {
    const expected = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(sampleDate);
    expect(formatShortTime(sampleIso)).toBe(expected);
    expect(formatShortTime(sampleDate)).toBe(expected);
  });
});
