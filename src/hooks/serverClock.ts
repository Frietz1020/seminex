import { api } from '../api/client';

/** Periodic background drift resync cadence while at least one consumer is mounted. */
export const DRIFT_RESYNC_MS = 5 * 60_000;
/** Maximum age before tab resume / reconnect triggers a fresh sample. */
export const RESUME_STALE_MS = 30_000;
/** Divergence between wall clock and monotonic clock that indicates OS sleep/suspend. */
export const SLEEP_JUMP_THRESHOLD_MS = 5_000;

const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 15_000, 30_000] as const;
const PERSISTED_OFFSET_KEY = 'seminex.serverClock.offsetMs';
const MAX_PERSISTED_OFFSET_MS = 24 * 60 * 60 * 1000;
const MAX_SYNC_RTT_MS = 10_000;

type ClockAnchor = {
  serverEpochMs: number;
  syncedPerfMs: number;
  syncedWallMs: number;
};

export type ProvisionalNow = {
  now: number;
  authoritative: boolean;
};

type SyncOptions = {
  force?: boolean;
  maxAgeMs?: number;
};

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function readPersistedOffsetMs(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(PERSISTED_OFFSET_KEY);
    if (raw === null) return 0;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && Math.abs(parsed) <= MAX_PERSISTED_OFFSET_MS ? parsed : 0;
  } catch {
    return 0;
  }
}

function persistOffsetMs(offsetMs: number): void {
  if (!Number.isFinite(offsetMs)) return;
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PERSISTED_OFFSET_KEY, String(Math.round(offsetMs)));
  } catch {
    // Storage unavailable; provisional offline clock falls back to 0 offset.
  }
}

let anchor: ClockAnchor | null = null;
let inFlight: Promise<number | null> | null = null;
let inFlightSeq = 0;
let requestSeq = 0;
let latestCommittedSeq = 0;
let retryIndex = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let driftTimer: ReturnType<typeof setInterval> | null = null;
let listenersAttached = false;

const subscribers = new Set<() => void>();

function notifySubscribers(): void {
  for (const listener of subscribers) {
    listener();
  }
}

function clearRetryTimer(): void {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function clearDriftTimer(): void {
  if (driftTimer !== null) {
    clearInterval(driftTimer);
    driftTimer = null;
  }
}

function hasSleepJump(current: ClockAnchor): boolean {
  const perfElapsed = performance.now() - current.syncedPerfMs;
  const wallElapsed = Date.now() - current.syncedWallMs;
  return Math.abs(wallElapsed - perfElapsed) > SLEEP_JUMP_THRESHOLD_MS;
}

function isStale(maxAgeMs: number): boolean {
  if (!anchor) return true;
  if (hasSleepJump(anchor)) return true;
  const perfElapsed = performance.now() - anchor.syncedPerfMs;
  const wallElapsed = Date.now() - anchor.syncedWallMs;
  return perfElapsed >= maxAgeMs || wallElapsed >= maxAgeMs;
}

function scheduleBootRetry(): void {
  if (anchor !== null || subscribers.size === 0 || retryTimer !== null || inFlight !== null) return;
  const delay = RETRY_DELAYS_MS[Math.min(retryIndex, RETRY_DELAYS_MS.length - 1)]!;
  retryIndex += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (anchor === null && subscribers.size > 0) {
      void syncServerClock({ force: true });
    }
  }, delay);
}

/**
 * Pure read of the current estimated server epoch in ms derived from the last
 * authoritative `get_server_time` sample plus monotonic `performance.now()` elapsed time.
 * Returns `null` when unanchored or when an OS sleep/suspend jump has invalidated the anchor.
 */
export function getEstimatedServerNow(): number | null {
  if (!anchor) return null;
  if (hasSleepJump(anchor)) return null;
  const elapsed = Math.max(0, performance.now() - anchor.syncedPerfMs);
  return Math.round(anchor.serverEpochMs + elapsed);
}

/**
 * Read-only clock for rendering cached views.
 * Returns `{ now, authoritative: true }` when anchored to server time.
 * When offline and unanchored (e.g. cold start in airplane mode), falls back to
 * `Date.now() + persistedOffset` (or `Date.now()` if no offset was ever saved)
 * with `authoritative: false`. Write paths and QR issuance must use
 * `getEstimatedServerNow()` instead.
 */
export function getProvisionalNow(): ProvisionalNow | null {
  const authoritativeNow = getEstimatedServerNow();
  if (authoritativeNow !== null) {
    return { now: authoritativeNow, authoritative: true };
  }
  if (isOffline()) {
    return { now: Math.round(Date.now() + readPersistedOffsetMs()), authoritative: false };
  }
  return null;
}

/**
 * Checks whether the current anchor was invalidated by OS sleep/suspend.
 * Call from effects or interval ticks (never during render) so stale anchors are
 * cleared and a deduplicated resync is triggered.
 */
export function checkServerClock(): number | null {
  if (anchor && hasSleepJump(anchor)) {
    anchor = null;
    notifySubscribers();
    void syncServerClock({ maxAgeMs: RESUME_STALE_MS });
    return null;
  }
  return getEstimatedServerNow();
}

/**
 * Synchronizes the shared clock with Postgres `get_server_time`.
 * Deduplicates concurrent in-flight requests unless `force` is explicitly set.
 */
export function syncServerClock(options: SyncOptions = {}): Promise<number | null> {
  const { force = false, maxAgeMs = DRIFT_RESYNC_MS } = options;

  if (anchor && hasSleepJump(anchor)) {
    anchor = null;
    notifySubscribers();
  }

  if (!force && !isStale(maxAgeMs)) {
    return Promise.resolve(getEstimatedServerNow());
  }

  if (!force && inFlight) {
    return inFlight;
  }

  clearRetryTimer();
  const seq = ++requestSeq;
  inFlightSeq = seq;
  const reqStartPerf = performance.now();

  const request = (async (): Promise<number | null> => {
    try {
      const result = await api.getServerTime();
      const reqEndPerf = performance.now();
      const rtt = Math.max(0, reqEndPerf - reqStartPerf);
      const rttHalf = rtt / 2;
      const timestamp = result.ok ? Date.parse(result.data.now) : Number.NaN;

      if (Number.isFinite(timestamp) && (rtt <= MAX_SYNC_RTT_MS || anchor === null)) {
        if (seq > latestCommittedSeq) {
          latestCommittedSeq = seq;
          anchor = {
            serverEpochMs: timestamp,
            syncedPerfMs: reqStartPerf + rttHalf,
            syncedWallMs: Date.now() - rttHalf,
          };
          persistOffsetMs(anchor.serverEpochMs - anchor.syncedWallMs);
          retryIndex = 0;
          clearRetryTimer();
          notifySubscribers();
        }
        return getEstimatedServerNow();
      }
    } catch {
      // Keep previous anchor (or null) on transport error.
    }

    if (inFlightSeq === seq) {
      inFlight = null;
    }
    if (anchor === null && !inFlight) {
      scheduleBootRetry();
    }
    return getEstimatedServerNow();
  })();

  inFlight = request;
  void request.finally(() => {
    if (inFlightSeq === seq) {
      inFlight = null;
    }
  });

  return request;
}

function handleVisibilityChange(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    void syncServerClock({ maxAgeMs: RESUME_STALE_MS });
  }
}

function handleOnline(): void {
  void syncServerClock({ force: anchor === null, maxAgeMs: RESUME_STALE_MS });
}

function handleOffline(): void {
  if (anchor === null) {
    notifySubscribers();
  }
}

function attachGlobalListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }
  driftTimer = setInterval(() => {
    void syncServerClock({ maxAgeMs: DRIFT_RESYNC_MS });
  }, DRIFT_RESYNC_MS);
}

function detachGlobalListeners(): void {
  if (!listenersAttached) return;
  listenersAttached = false;
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  }
  clearDriftTimer();
  clearRetryTimer();
}

/** Subscribes to authoritative clock updates and manages shared lifecycle listeners. */
export function subscribeServerClock(listener: () => void): () => void {
  subscribers.add(listener);
  if (subscribers.size === 1) {
    attachGlobalListeners();
  }
  if (isStale(DRIFT_RESYNC_MS)) {
    void syncServerClock({ maxAgeMs: DRIFT_RESYNC_MS });
  }
  return () => {
    subscribers.delete(listener);
    if (subscribers.size === 0) {
      detachGlobalListeners();
    }
  };
}

/** Resets all module state for isolated unit tests. */
export function resetServerClockForTests(): void {
  subscribers.clear();
  detachGlobalListeners();
  anchor = null;
  inFlight = null;
  inFlightSeq = 0;
  latestCommittedSeq = ++requestSeq;
  retryIndex = 0;
}
