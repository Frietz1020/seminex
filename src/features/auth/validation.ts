import { STUDENT_EMAIL_DOMAIN, STUDENT_ID_LENGTH } from '../../config';

const ESCAPED_INSTITUTIONAL_DOMAIN = STUDENT_EMAIL_DOMAIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TRAILING_INSTITUTIONAL_DOMAIN = new RegExp(`@${ESCAPED_INSTITUTIONAL_DOMAIN}$`, 'i');
const INSTITUTIONAL_EMAIL_PATTERN = new RegExp(`^[^\\s@]+@${ESCAPED_INSTITUTIONAL_DOMAIN}$`, 'i');

/** Keeps digits only and caps the length, so pasted text such as an email still works. */
export function sanitizeStudentId(value: string): string {
  return value.replace(/\D/g, '').slice(0, STUDENT_ID_LENGTH);
}

/** Strips a trailing institutional domain so pasted/autofilled emails fit the fixed domain suffix. */
export function stripInstitutionalDomain(value: string): string {
  return value.replace(TRAILING_INSTITUTIONAL_DOMAIN, '');
}

/** Resolves a faculty email local-part or full institutional email into a full address for validation/submission. */
export function resolveInstitutionalEmail(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('@') || /\s/.test(trimmed)) return trimmed;
  return `${trimmed}@${STUDENT_EMAIL_DOMAIN}`;
}

/** Resolves a Student ID or faculty local-part for password recovery while preserving numeric/foreign validation errors. */
export function resolvePasswordResetIdentifier(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('@') || /\s/.test(trimmed) || /^\d+$/.test(trimmed)) return trimmed;
  return `${trimmed}@${STUDENT_EMAIL_DOMAIN}`;
}

export function validateStudentId(value: string): string | undefined {
  return /^20\d{7}$/.test(value) ? undefined : 'Student ID must be 9 digits and start with 20.';
}

export function validateInstitutionalEmail(value: string): string | undefined {
  return INSTITUTIONAL_EMAIL_PATTERN.test(resolveInstitutionalEmail(value))
    ? undefined
    : 'Enter your Gordon College faculty email.';
}

export function validatePasswordResetIdentifier(value: string): string | undefined {
  const identifier = value.trim();
  if (/^20\d{7}$/.test(identifier)) return undefined;
  return INSTITUTIONAL_EMAIL_PATTERN.test(identifier)
    ? undefined
    : `Enter your 9-digit Student ID or a faculty email ending in @${STUDENT_EMAIL_DOMAIN}.`;
}

export function validateSignInPassword(value: string): string | undefined {
  return value ? undefined : 'Password is missing. Enter your password.';
}

export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (value: string) => value.length >= 8 },
  { id: 'uppercase', label: '1 uppercase letter', test: (value: string) => /[A-Z]/.test(value) },
  { id: 'number', label: '1 number', test: (value: string) => /\d/.test(value) },
  { id: 'special', label: '1 special character', test: (value: string) => /[^A-Za-z0-9\s]/.test(value) },
] as const;

export function validateNewPassword(value: string): string | undefined {
  return PASSWORD_RULES.every((rule) => rule.test(value))
    ? undefined
    : 'Password is missing some requirements. Meet every item in the list below.';
}

/** One letter, uppercased. Anything else is dropped as the person types. */
export function sanitizeMiddleInitial(value: string): string {
  return value.replace(/[^\p{L}]/gu, '').slice(0, 1).toUpperCase();
}

export function validateRequiredName(value: string, label: string): string | undefined {
  return value.trim() ? undefined : `${label} is missing. Enter your ${label.toLowerCase()}.`;
}

export function validateSelection(value: string, label: string): string | undefined {
  return value ? undefined : `${label} is not selected. Select your ${label.toLowerCase()}.`;
}
