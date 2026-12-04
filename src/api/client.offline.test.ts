import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SeminarListItem, Ticket } from './types';
import { cacheItem, cacheTicket, readItem, readRegisteredItems, readTicket } from './offlineCache';

const mocks = vi.hoisted(() => ({
  getTicket: vi.fn(),
  getSeminar: vi.fn(),
  listAvailableSeminars: vi.fn(),
  listMySeminars: vi.fn(),
  listHistory: vi.fn(),
  getServerTime: vi.fn(),
}));

vi.mock('./auth', () => ({
  signIn: vi.fn(),
  signOut: vi.fn(),
  getProfile: vi.fn(),
}));
vi.mock('./seminars', () => ({
  getTicket: mocks.getTicket,
  getSeminar: mocks.getSeminar,
  listAvailableSeminars: mocks.listAvailableSeminars,
  listMySeminars: mocks.listMySeminars,
  listHistory: mocks.listHistory,
}));
vi.mock('./serverTime', () => ({ getServerTime: mocks.getServerTime }));
vi.mock('./attendance', () => ({ acknowledgeAttendance: vi.fn() }));
vi.mock('./evaluations', () => ({
  listEvaluationsDue: vi.fn(),
  getEvaluationSurvey: vi.fn(),
  submitEvaluation: vi.fn(),
  getOrgSeminarEvaluation: vi.fn(),
}));
vi.mock('./certificates', () => ({
  getCertificate: vi.fn(),
  getOrgSeminarCertificates: vi.fn(),
  getOrgCertificate: vi.fn(),
  regenerateOrgCertificate: vi.fn(),
}));
vi.mock('./adviser', () => ({
  listAdviserOrgRequests: vi.fn(),
  listAdviserOrgMembers: vi.fn(),
  updateAdviserMemberPosition: vi.fn(),
  removeAdviserMember: vi.fn(),
  decideAdviserOrgRequest: vi.fn(),
  getAdviserSeminarDashboard: vi.fn(),
  listAdviserAuditEvents: vi.fn(),
}));

import { api } from './client';

const STUDENT_A = '202400001';
const STUDENT_B = '202400002';

function setSignedInStudent(studentId: string | null) {
  if (!studentId) {
    localStorage.removeItem('seminex.identity');
    return;
  }
  localStorage.setItem(
    'seminex.identity',
    JSON.stringify({
      studentId,
      expiresAt: Date.now() + 60_000,
      role: 'participant',
      organizationIds: [],
    }),
  );
}

function makeItem(
  id: string,
  options: { registered?: boolean; status?: 'registered' | 'confirmed' | 'released' | 'cancelled'; endsAt?: string } = {},
): SeminarListItem {
  const { registered = true, status = 'confirmed', endsAt = '2026-12-10T10:00:00.000Z' } = options;
  return {
    seminar: {
      id,
      seminarType: 'seminar',
      reference: `SEM-${id}`,
      title: `Seminar ${id}`,
      description: 'Test seminar',
      speaker: { name: 'Speaker', role: 'Guest' },
      venue: 'Main Hall',
      department: 'CCS',
      topics: [],
      startsAt: '2026-12-10T08:00:00.000Z',
      endsAt,
      capacity: 100,
      registeredCount: 10,
      requiredAttendancePercent: 60,
    },
    registration: registered
      ? {
          reference: `REG-${id}`,
          registeredAt: '2026-12-01T00:00:00.000Z',
          status,
          confirmedAt: status === 'confirmed' ? '2026-12-01T00:05:00.000Z' : null,
          attendanceAckAt: null,
          timeIn: null,
          timeOut: null,
          evaluationSubmittedAt: null,
          certificateIssuedAt: null,
        }
      : null,
  };
}

function makeTicket(seminarId: string, studentId = STUDENT_A): Ticket {
  return { seminarId, studentId, issuedAt: '2026-12-01T00:05:00.000Z' };
}

async function flushMicrotasks() {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve();
  }
}

describe('client offline cache behavior', () => {
  beforeEach(() => {
    localStorage.clear();
    setSignedInStudent(STUDENT_A);
    for (const mock of Object.values(mocks)) mock.mockReset();
    mocks.getServerTime.mockResolvedValue({ ok: true, data: { now: '2026-12-05T00:00:00.000Z' } });
    mocks.getTicket.mockImplementation(async (seminarId: string) => ({
      ok: true,
      data: makeTicket(seminarId, STUDENT_A),
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('listAvailableSeminars merges registered items without wiping other cached seminars or QR tickets', async () => {
    const existingItem = makeItem('sem-1');
    const existingTicket = makeTicket('sem-1');
    cacheItem(STUDENT_A, existingItem);
    cacheTicket(STUDENT_A, existingTicket);

    const availableReg = makeItem('sem-2');
    const availableOpen = makeItem('sem-3', { registered: false });
    mocks.listAvailableSeminars.mockResolvedValue({
      ok: true,
      data: { items: [availableReg, availableOpen], nextCursor: null },
    });

    const result = await api.listAvailableSeminars();
    expect(result.ok).toBe(true);

    // Original seminar and its offline QR ticket MUST NOT be wiped
    expect(readItem(STUDENT_A, 'sem-1')).toEqual(existingItem);
    expect(readTicket(STUDENT_A, 'sem-1')).toEqual(existingTicket);
    // Newly seen registered seminar is merged, unregistered seminar is not cached
    expect(readItem(STUDENT_A, 'sem-2')).toEqual(availableReg);
    expect(readItem(STUDENT_A, 'sem-3')).toBeNull();
  });

  it('listMySeminars({ cursor }) merges page 2+ without wiping page 1 and its cached tickets', async () => {
    const page1Item = makeItem('sem-p1');
    const page1Ticket = makeTicket('sem-p1');
    cacheItem(STUDENT_A, page1Item);
    cacheTicket(STUDENT_A, page1Ticket);

    const page2Item = makeItem('sem-p2');
    mocks.listMySeminars.mockResolvedValue({
      ok: true,
      data: { items: [page2Item], nextCursor: null },
    });

    const result = await api.listMySeminars({ cursor: 'page-2-cursor' });
    expect(result.ok).toBe(true);

    expect(readItem(STUDENT_A, 'sem-p1')).toEqual(page1Item);
    expect(readTicket(STUDENT_A, 'sem-p1')).toEqual(page1Ticket);
    expect(readItem(STUDENT_A, 'sem-p2')).toEqual(page2Item);
  });

  it('listMySeminars({ search }) merges without wiping other cached seminars or tickets', async () => {
    const existingItem = makeItem('sem-1');
    const existingTicket = makeTicket('sem-1');
    cacheItem(STUDENT_A, existingItem);
    cacheTicket(STUDENT_A, existingTicket);

    const matchedItem = makeItem('sem-2');
    mocks.listMySeminars.mockResolvedValue({
      ok: true,
      data: { items: [matchedItem], nextCursor: null },
    });

    const result = await api.listMySeminars({ search: 'Seminar sem-2' });
    expect(result.ok).toBe(true);

    expect(readItem(STUDENT_A, 'sem-1')).toEqual(existingItem);
    expect(readTicket(STUDENT_A, 'sem-1')).toEqual(existingTicket);
    expect(readItem(STUDENT_A, 'sem-2')).toEqual(matchedItem);
  });

  it('listMySeminars on unfiltered page 1 with nextCursor === null prunes stale seminars and tickets', async () => {
    cacheItem(STUDENT_A, makeItem('sem-old'));
    cacheTicket(STUDENT_A, makeTicket('sem-old'));

    const currentItem = makeItem('sem-current');
    mocks.listMySeminars.mockResolvedValue({
      ok: true,
      data: { items: [currentItem], nextCursor: null },
    });

    await api.listMySeminars();

    expect(readItem(STUDENT_A, 'sem-old')).toBeNull();
    expect(readTicket(STUDENT_A, 'sem-old')).toBeNull();
    expect(readRegisteredItems(STUDENT_A).map((i) => i.seminar.id)).toEqual(['sem-current']);
  });

  it('prefetchTickets verifies currentStudent() === student before writing fetched tickets', async () => {
    let resolveTicket!: (value: { ok: true; data: Ticket }) => void;
    mocks.getTicket.mockReturnValue(
      new Promise((resolve) => {
        resolveTicket = resolve;
      }),
    );
    mocks.listMySeminars.mockResolvedValue({
      ok: true,
      data: { items: [makeItem('sem-prefetch')], nextCursor: null },
    });

    await api.listMySeminars();
    await flushMicrotasks();

    // User switches account (or signs out) before the in-flight getTicket resolves
    setSignedInStudent(STUDENT_B);
    resolveTicket({ ok: true, data: makeTicket('sem-prefetch', STUDENT_A) });
    await flushMicrotasks();

    expect(readTicket(STUDENT_A, 'sem-prefetch')).toBeNull();
    expect(readTicket(STUDENT_B, 'sem-prefetch')).toBeNull();
  });

  it('prefetchTickets handles getTicket and getServerTime rejections cleanly without unhandled rejections', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (event: PromiseRejectionEvent) => {
      unhandled.push(event.reason);
    };
    window.addEventListener('unhandledrejection', onUnhandled);

    try {
      mocks.getTicket.mockRejectedValue(new Error('network boom'));
      mocks.listAvailableSeminars.mockResolvedValue({
        ok: true,
        data: { items: [makeItem('sem-fail-ticket')], nextCursor: null },
      });

      await api.listAvailableSeminars();
      await flushMicrotasks();

      expect(mocks.getTicket).toHaveBeenCalledWith('sem-fail-ticket');
      expect(readTicket(STUDENT_A, 'sem-fail-ticket')).toBeNull();
      expect(unhandled).toEqual([]);
    } finally {
      window.removeEventListener('unhandledrejection', onUnhandled);
    }
  });

  it('listHistory caches unfiltered page 1 and returns cached history with fromCache on network failure', async () => {
    const historyItem = makeItem('sem-past', { endsAt: '2026-01-01T10:00:00.000Z' });
    mocks.listHistory.mockResolvedValueOnce({
      ok: true,
      data: { items: [historyItem], nextCursor: null },
    });

    const online = await api.listHistory({ pageSize: 999 });
    expect(online).toEqual({ ok: true, data: { items: [historyItem], nextCursor: null } });

    mocks.listHistory.mockResolvedValueOnce({
      ok: false,
      error: { code: 'network' },
    });

    const offline = await api.listHistory({ pageSize: 999 });
    expect(offline).toEqual({
      ok: true,
      data: { items: [historyItem], nextCursor: null },
      fromCache: true,
    });
  });
});
