/**
 * Canonical CCS student organization officer and faculty positions, plus
 * client-side permission helpers mirroring SQL `private.can_org_member_write`
 * and `private.can_faculty_manage`.
 */

export const OFFICER_POSITIONS = [
  'President',
  'Vice President - Internal',
  'Vice President - External',
  'Secretary - Main Internal',
  'Secretary - Asst. Internal',
  'Secretary - Main External',
  'Secretary - Asst. External',
  'Treasurer - Main',
  'Treasurer - Asst.',
  'Auditor - Main',
  'Auditor - Asst.',
  'Public Information Officer - Main',
  'Public Information Officer - Asst.',
  'Business Manager - Main',
  'Business Manager - Asst.',
] as const;

export type OfficerPosition = (typeof OFFICER_POSITIONS)[number];

export const FACULTY_POSITIONS = [
  'College Dean',
  'Asst. College Dean',
  'Program Chair',
  'Org. Adviser',
  'Org. Co-Adviser',
  'Alumni Coordinator',
  'DIEU Focal Person',
  'TVET & ODL Coordinator',
  'Program Research Coordinator',
  'Program Community Extension Services Coordinator',
  'Regular Faculty Member',
] as const;

export type FacultyPosition = (typeof FACULTY_POSITIONS)[number];

export const OFFICER_POSITION_OPTIONS = OFFICER_POSITIONS.map((label) => ({
  value: label,
  label,
}));

export const FACULTY_POSITION_OPTIONS = FACULTY_POSITIONS.map((label) => ({
  value: label,
  label,
}));

const ASSISTANT_TOKEN_RE = /(^|[^a-z])(asst\.?|assistant)([^a-z]|$)/;

const READ_ONLY_OFFICER_POSITIONS = new Set([
  'treasurer',
  'treasurer - main',
  'auditor',
  'auditor - main',
  'public information officer',
  'public information officer - main',
  'pio',
  'pio - main',
]);

const MANAGING_FACULTY_POSITIONS = new Set([
  'college dean',
  'asst. college dean',
  'assistant college dean',
  'org. adviser',
  'org adviser',
  'organization adviser',
  'org. co-adviser',
  'org co-adviser',
  'organization co-adviser',
  'faculty adviser',
]);

/**
 * Mirrors SQL `private.can_org_member_write(p_position text)`.
 * Returns false for assistant positions and for Treasurer, Auditor, and PIO roles.
 */
export function canOrgMemberWrite(position: string | null | undefined): boolean {
  const normalized = position?.trim().toLowerCase() ?? '';
  if (!normalized) return true;
  if (ASSISTANT_TOKEN_RE.test(normalized)) return false;
  if (READ_ONLY_OFFICER_POSITIONS.has(normalized)) return false;
  return true;
}

/**
 * Mirrors SQL `private.can_faculty_manage(p_position text)`.
 * Returns true for College Dean, Asst. College Dean, Org. Adviser, Org. Co-Adviser,
 * and legacy unset or 'Faculty adviser' records; false for all other faculty roles.
 */
export function canFacultyManage(position: string | null | undefined): boolean {
  const normalized = position?.trim().toLowerCase() ?? '';
  if (!normalized) return true;
  return MANAGING_FACULTY_POSITIONS.has(normalized);
}
