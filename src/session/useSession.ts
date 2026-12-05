import { useEffect, useState, useSyncExternalStore } from 'react';
import { api } from '../api/client';
import type { SessionIdentity } from '../api/types';
import { subscribeAuthState } from '../api/supabaseClient';
import { getEstimatedServerNow, getProvisionalNow } from '../hooks/serverClock';
import { clearOrgOfflineCache } from '../api/orgOfflineCache';
import { clearPrivateUserData } from './privateData';
import {
  clearSession,
  expireSession,
  getCachedIdentity,
  getSessionIdentity,
  saveCachedIdentity,
  subscribeSession,
} from './storage';

export type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; identity: SessionIdentity }
  | { status: 'offline'; identity: SessionIdentity | null };

/** Synchronous safe identity snapshot for shells and data loaders. */
export function useSession(): SessionIdentity | null {
  return useSyncExternalStore(subscribeSession, getSessionIdentity, () => null);
}

/** Bootstraps identity from the API and keeps local identity limited to shell rendering. */
export function useSessionState(isOnline: boolean): SessionState {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    let requestId = 0;
    const isCurrent = (id: number) => active && id === requestId;
    const load = async () => {
      const currentRequest = ++requestId;
      const result = await api.getSession();
      if (!isCurrent(currentRequest)) return;
      if (result.ok) {
        if (result.data) {
          const now = getEstimatedServerNow() ?? getProvisionalNow()?.now ?? Date.now();
          if (result.data.expiresAt <= now) {
            const departing = getCachedIdentity();
            if (departing) {
              await clearPrivateUserData(departing.studentId);
              if (!isCurrent(currentRequest)) return;
            }
            expireSession();
            setState({ status: 'signedOut' });
            return;
          }
          const previous = getCachedIdentity();
          if (previous && previous.studentId !== result.data.studentId) {
            await clearPrivateUserData(previous.studentId);
            if (!isCurrent(currentRequest)) return;
          } else if (
            previous
            && (
              previous.role !== result.data.role
              || previous.organizationIds.some((id) => !result.data!.organizationIds.includes(id))
            )
          ) {
            clearOrgOfflineCache(previous.studentId);
          }
          saveCachedIdentity(result.data);
          setState({ status: 'signedIn', identity: result.data });
          return;
        }
        const departing = getCachedIdentity();
        if (departing) {
          await clearPrivateUserData(departing.studentId);
          if (!isCurrent(currentRequest)) return;
        }
        clearSession();
        setState({ status: 'signedOut' });
        return;
      }
      if (result.error.code === 'network') {
        setState({ status: 'offline', identity: getCachedIdentity() });
        return;
      }
      if (result.error.code === 'session_expired') {
        const departing = getCachedIdentity();
        if (departing) {
          await clearPrivateUserData(departing.studentId);
          if (!isCurrent(currentRequest)) return;
        }
        expireSession();
        setState({ status: 'signedOut' });
        return;
      }
      const departing = getCachedIdentity();
      if (departing) {
        await clearPrivateUserData(departing.studentId);
        if (!isCurrent(currentRequest)) return;
      }
      clearSession();
      setState({ status: 'signedOut' });
    };
    void load();

    const unsubscribe = subscribeSession(() => {
      const identity = getSessionIdentity();
      if (!identity) {
        setState({ status: 'signedOut' });
        return;
      }
      const offline = !isOnline || (typeof navigator !== 'undefined' && !navigator.onLine);
      setState(offline ? { status: 'offline', identity } : { status: 'signedIn', identity });
    });
    const refreshAfterAuth = () => {
      if (active) void load();
    };
    const unsubscribeAuth = subscribeAuthState(refreshAfterAuth);
    window.addEventListener('seminex:session-changed', refreshAfterAuth);
    return () => {
      active = false;
      unsubscribe();
      unsubscribeAuth();
      window.removeEventListener('seminex:session-changed', refreshAfterAuth);
    };
  }, [isOnline]);

  return state;
}
