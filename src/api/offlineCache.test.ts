import { beforeEach, describe, expect, it } from 'vitest';
import type { SeminarListItem, Ticket } from './types';
import {
  cacheHistoryItems,
  cacheItem,
  cacheTicket,
  clearOfflineCache,
  mergeRegisteredItems,
  readHistoryItems,
  readItem,
  readRegisteredItems,
  readTicket,
} from './offlineCache';

const webinarItem: SeminarListItem = {
  seminar: {
    id: 'webinar-1',
    seminarType: 'webinar',
    reference: 'WEB-1',
    title: 'Online seminar',
    description: 'Online session',
    speaker: { name: 'Speaker', role: 'Guest' },
    venue: '',
    department: 'CCS',
    topics: [],
    startsAt: '2026-11-06T08:00:00.000Z',
    endsAt: '2026-11-06T10:00:00.000Z',
    capacity: 20,
    registeredCount: 1,
    requiredAttendancePercent: 60,
    joinUrl: 'https://meet.example.test/private-room',
  },
  registration: {
    reference: 'TKT-1',
    registeredAt: '2026-11-01T00:00:00.000Z',
    status: 'confirmed',
    confirmedAt: '2026-11-01T00:01:00.000Z',
    attendanceAckAt: null,
    timeIn: null,
    timeOut: null,
    evaluationSubmittedAt: null,
    certificateIssuedAt: null,
  },
};

describe('student offline cache', () => {
  beforeEach(() => localStorage.clear());

  it('never stores a server-gated webinar join URL', () => {
    cacheItem('209999901', webinarItem);

    expect(readItem('209999901', webinarItem.seminar.id)?.seminar.joinUrl).toBeUndefined();
    expect(localStorage.getItem('seminex.offline.v3.209999901')).not.toContain('private-room');
  });

  it('removes webinar join URLs left in older version-three cache entries', () => {
    localStorage.setItem('seminex.offline.v3.209999901', JSON.stringify({
      version: 3,
      cachedAt: '2026-11-06T00:00:00.000Z',
      items: { [webinarItem.seminar.id]: webinarItem },
      tickets: {},
    }));

    expect(readItem('209999901', webinarItem.seminar.id)?.seminar.joinUrl).toBeUndefined();
    expect(localStorage.getItem('seminex.offline.v3.209999901')).not.toContain('private-room');
  });

  it('mergeRegisteredItems merges items without wiping other cached seminars or tickets', () => {
    const studentId = '209999901';
    const existingTicket: Ticket = {
      seminarId: webinarItem.seminar.id,
      studentId,
      issuedAt: '2026-11-01T00:00:00.000Z',
    };
    cacheItem(studentId, webinarItem);
    cacheTicket(studentId, existingTicket);

    const secondItem: SeminarListItem = {
      ...webinarItem,
      seminar: { ...webinarItem.seminar, id: 'sem-2', title: 'Second seminar' },
    };
    const unregisteredItem: SeminarListItem = {
      ...webinarItem,
      seminar: { ...webinarItem.seminar, id: 'sem-3', title: 'Unregistered seminar' },
      registration: null,
    };

    mergeRegisteredItems(studentId, [secondItem, unregisteredItem]);

    expect(readRegisteredItems(studentId).map((i) => i.seminar.id).sort()).toEqual(['sem-2', 'webinar-1']);
    expect(readTicket(studentId, webinarItem.seminar.id)).toEqual(existingTicket);
    expect(readItem(studentId, 'sem-2')?.seminar.joinUrl).toBeUndefined();
    expect(readItem(studentId, 'sem-3')).toBeNull();
  });

  it('mergeRegisteredItems removes tickets for cancelled or released registrations without touching others', () => {
    const studentId = '209999901';
    const secondItem: SeminarListItem = {
      ...webinarItem,
      seminar: { ...webinarItem.seminar, id: 'sem-2', title: 'Second seminar' },
    };
    cacheItem(studentId, webinarItem);
    cacheItem(studentId, secondItem);
    cacheTicket(studentId, { seminarId: 'webinar-1', studentId, issuedAt: '2026-11-01T00:00:00.000Z' });
    cacheTicket(studentId, { seminarId: 'sem-2', studentId, issuedAt: '2026-11-01T00:00:00.000Z' });

    mergeRegisteredItems(studentId, [
      {
        ...secondItem,
        registration: { ...secondItem.registration!, status: 'cancelled' },
      },
    ]);

    expect(readTicket(studentId, 'sem-2')).toBeNull();
    expect(readTicket(studentId, 'webinar-1')).not.toBeNull();
  });

  it('caches and reads history items without joinUrl, and clears them on clearOfflineCache', () => {
    const studentId = '209999901';
    cacheHistoryItems(studentId, [webinarItem]);

    const saved = readHistoryItems(studentId);
    expect(saved).toHaveLength(1);
    expect(saved[0].seminar.id).toBe(webinarItem.seminar.id);
    expect(saved[0].seminar.joinUrl).toBeUndefined();

    clearOfflineCache(studentId);
    expect(readHistoryItems(studentId)).toEqual([]);
  });
});
