/**
 * Token-free device list of participant-only accounts that have signed in on this browser.
 * Used by OrganizationSignUpPage to offer an account chooser when multiple students share a device.
 * Never stores tokens, passwords, or private data.
 */

export const KNOWN_APPLICANTS_KEY = 'seminex.knownApplicants';
const MAX_KNOWN_APPLICANTS = 10;

export interface KnownApplicant {
  studentId: string;
  fullName: string;
  lastUsedAt: number;
}

function isValidEntry(value: unknown): value is KnownApplicant {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<KnownApplicant>;
  return (
    typeof candidate.studentId === 'string' &&
    candidate.studentId.trim().length > 0 &&
    typeof candidate.fullName === 'string' &&
    typeof candidate.lastUsedAt === 'number' &&
    Number.isFinite(candidate.lastUsedAt)
  );
}

function normalizeList(entries: KnownApplicant[]): KnownApplicant[] {
  const byId = new Map<string, KnownApplicant>();
  for (const raw of entries) {
    const studentId = raw.studentId.trim();
    if (!studentId) continue;
    const fullName = raw.fullName.trim();
    const existing = byId.get(studentId);
    if (!existing) {
      byId.set(studentId, { studentId, fullName, lastUsedAt: raw.lastUsedAt });
      continue;
    }
    if (raw.lastUsedAt >= existing.lastUsedAt) {
      byId.set(studentId, {
        studentId,
        fullName: fullName || existing.fullName,
        lastUsedAt: raw.lastUsedAt,
      });
    } else if (!existing.fullName && fullName) {
      byId.set(studentId, { ...existing, fullName });
    }
  }
  return [...byId.values()]
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    .slice(0, MAX_KNOWN_APPLICANTS);
}

function writeList(entries: KnownApplicant[]): void {
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(KNOWN_APPLICANTS_KEY);
    } else {
      window.localStorage.setItem(KNOWN_APPLICANTS_KEY, JSON.stringify(entries));
    }
  } catch {
    // Storage unavailable; ignore silently.
  }
}

export function listKnownApplicants(): KnownApplicant[] {
  try {
    const raw = window.localStorage.getItem(KNOWN_APPLICANTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return normalizeList(parsed.filter(isValidEntry));
  } catch {
    return [];
  }
}

export function recordKnownApplicant(input: {
  studentId: string;
  fullName: string;
  lastUsedAt?: number;
}): KnownApplicant[] {
  const studentId = input.studentId.trim();
  if (!studentId) return listKnownApplicants();
  const fullName = input.fullName.trim();
  const lastUsedAt = typeof input.lastUsedAt === 'number' && Number.isFinite(input.lastUsedAt)
    ? input.lastUsedAt
    : Date.now();

  const current = listKnownApplicants();
  const previous = current.find((item) => item.studentId === studentId);
  const updated: KnownApplicant = {
    studentId,
    fullName: fullName || previous?.fullName || '',
    lastUsedAt,
  };
  const next = normalizeList([
    updated,
    ...current.filter((item) => item.studentId !== studentId),
  ]);
  writeList(next);
  return next;
}

export function removeKnownApplicant(studentId: string): KnownApplicant[] {
  const target = studentId.trim();
  if (!target) return listKnownApplicants();
  const next = listKnownApplicants().filter((item) => item.studentId !== target);
  writeList(next);
  return next;
}

export function clearKnownApplicants(): void {
  writeList([]);
}
