import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResult, SessionIdentity } from '../api/types';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn<() => Promise<ApiResult<SessionIdentity | null>>>(),
  clearPrivateUserData: vi.fn<(studentId: string) => Promise<void>>(),
  getEstimatedServerNow: vi.fn<() => number | null>(),
  getProvisionalNow: vi.fn<() => { now: number; authoritative: boolean } | null>(),
}));

vi.mock('../api/client', () => ({ api: { getSession: mocks.getSession } }));
vi.mock('./privateData', () => ({ clearPrivateUserData: mocks.clearPrivateUserData }));
vi.mock('../hooks/serverClock', () => ({
  getEstimatedServerNow: mocks.getEstimatedServerNow,
  getProvisionalNow: mocks.getProvisionalNow,
}));

import { clearSession, saveCachedIdentity } from './storage';
import { useSessionState } from './useSession';

const userA: SessionIdentity = {
  studentId: '202400001',
  expiresAt: Date.now() + 60_000,
  role: 'participant',
  organizationIds: [],
};

const userB: SessionIdentity = {
  studentId: '202400002',
  expiresAt: Date.now() + 60_000,
  role: 'participant',
  organizationIds: [],
};

beforeEach(() => {
  clearSession();
  mocks.getSession.mockReset();
  mocks.clearPrivateUserData.mockReset();
  mocks.clearPrivateUserData.mockResolvedValue(undefined);
  mocks.getEstimatedServerNow.mockReset();
  mocks.getEstimatedServerNow.mockReturnValue(null);
  mocks.getProvisionalNow.mockReset();
  mocks.getProvisionalNow.mockReturnValue(null);
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
});

afterEach(() => {
  cleanup();
});

describe('useSessionState', () => {
  it('does not let a stale clearPrivateUserData cleanup overwrite a newer sign-in', async () => {
    saveCachedIdentity(userA);

    let resolveCleanup!: () => void;
    const pendingCleanup = new Promise<void>((resolve) => {
      resolveCleanup = resolve;
    });
    mocks.clearPrivateUserData
      .mockReturnValueOnce(pendingCleanup)
      .mockResolvedValue(undefined);

    mocks.getSession
      .mockResolvedValueOnce({ ok: true, data: null })
      .mockResolvedValueOnce({ ok: true, data: userB });

    const { result } = renderHook(() => useSessionState(true));

    await waitFor(() => {
      expect(mocks.clearPrivateUserData).toHaveBeenCalledWith(userA.studentId);
    });

    // A newer sign-in occurs while the prior sign-out cleanup is still in flight.
    act(() => {
      window.dispatchEvent(new Event('seminex:session-changed'));
    });

    await waitFor(() => {
      expect(result.current).toEqual({ status: 'signedIn', identity: userB });
    });

    // Now the stale cleanup from request #1 resolves.
    await act(async () => {
      resolveCleanup();
      await Promise.resolve();
    });

    expect(result.current).toEqual({ status: 'signedIn', identity: userB });
    expect(JSON.parse(localStorage.getItem('seminex.identity') ?? 'null')).toEqual(userB);
  });

  it('keeps status offline when subscribeSession fires while offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    saveCachedIdentity(userA);
    mocks.getSession.mockResolvedValue({ ok: false, error: { code: 'network' } });

    const { result } = renderHook(() => useSessionState(false));

    await waitFor(() => {
      expect(result.current).toEqual({ status: 'offline', identity: userA });
    });

    act(() => {
      saveCachedIdentity(userA);
    });

    expect(result.current).toEqual({ status: 'offline', identity: userA });
  });

  it('uses estimated server time so a skewed local clock does not prematurely expire a valid session', async () => {
    const serverNow = Date.now() - 3_600_000;
    const validOnServer: SessionIdentity = {
      ...userA,
      // Expired according to local Date.now(), but still valid according to server time.
      expiresAt: serverNow + 1_800_000,
    };
    mocks.getEstimatedServerNow.mockReturnValue(serverNow);
    mocks.getSession.mockResolvedValue({ ok: true, data: validOnServer });

    const { result } = renderHook(() => useSessionState(true));

    await waitFor(() => {
      expect(result.current).toEqual({ status: 'signedIn', identity: validOnServer });
    });
  });
});
