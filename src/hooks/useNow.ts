import { useEffect, useState } from 'react';
import { checkServerClock, getProvisionalNow, subscribeServerClock } from './serverClock';

/**
 * Current lifecycle time for read-only views.
 * Uses authoritative server time when synced, and falls back to provisional wall-clock
 * time (adjusted by the last persisted server offset) on offline cold starts so cached
 * pages remain reachable. Writes/QR must use `getEstimatedServerNow()` directly.
 */
export function useNow(intervalMs = 30_000): number | null {
  const [now, setNow] = useState<number | null>(() => getProvisionalNow()?.now ?? null);

  useEffect(() => {
    let active = true;
    const syncState = () => {
      if (!active) return;
      const authoritative = checkServerClock();
      setNow(authoritative ?? getProvisionalNow()?.now ?? null);
    };
    const unsubscribe = subscribeServerClock(syncState);
    queueMicrotask(syncState);
    const id = window.setInterval(syncState, intervalMs);
    return () => {
      active = false;
      window.clearInterval(id);
      unsubscribe();
    };
  }, [intervalMs]);

  return now;
}
