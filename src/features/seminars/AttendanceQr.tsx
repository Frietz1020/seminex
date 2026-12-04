import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api/client';
import { getEstimatedServerNow } from '../../hooks/serverClock';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { QrCode } from './QrCode';

const QR_GRACE_PERIOD_MS = 60 * 60 * 1_000;
const MAX_TIMEOUT_MS = 2_147_483_647;
const EXPIRY_RETRY_DELAYS_MS = [5_000, 10_000, 30_000, 60_000] as const;

export function attendanceChallengePayload(challenge: string): string {
  if (!/^[a-f0-9]{64}$/.test(challenge)) throw new Error('Invalid attendance challenge.');
  return `SEMINEX1:${challenge}`;
}

export function parseAttendanceChallengePayload(value: string): string | null {
  const match = /^SEMINEX1:([a-f0-9]{64})$/.exec(value.trim());
  return match?.[1] ?? null;
}

export interface AttendanceChallengeController {
  online: boolean;
  effectiveServerNow: number | null;
  acknowledged: boolean;
  expired: boolean;
  failed: boolean;
  challenge: { key: string; value: string; expiresAt: number } | null;
  retry: () => void;
}

export function useAttendanceChallenge({
  seminarId,
  acknowledged,
  endsAt,
  serverNow,
  enabled = true,
}: {
  seminarId: string;
  acknowledged: boolean;
  endsAt: string;
  serverNow: number | null;
  enabled?: boolean;
}): AttendanceChallengeController {
  const online = useOnlineStatus();
  const [challengeState, setChallengeState] = useState<{ key: string; value: string; expiresAt: number } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [refreshedServerNow, setRefreshedServerNow] = useState<number | null>(null);
  const issuedAttemptRef = useRef<string | null>(null);
  const eligibilityKey = `${seminarId}:${endsAt}`;
  const issueAttemptKey = `${eligibilityKey}:${retryCount}`;
  const expiresAtFromSeminar = useMemo(() => Date.parse(endsAt) + QR_GRACE_PERIOD_MS, [endsAt]);
  const baselineServerNow = serverNow ?? getEstimatedServerNow();
  const effectiveServerNow = baselineServerNow === null
    ? refreshedServerNow
    : refreshedServerNow === null
      ? baselineServerNow
      : Math.max(baselineServerNow, refreshedServerNow);
  const challenge = challengeState?.key === eligibilityKey ? challengeState : null;
  const failed = failedKey === eligibilityKey;
  const expired = Number.isFinite(expiresAtFromSeminar)
    && effectiveServerNow !== null
    && Number.isFinite(effectiveServerNow)
    && effectiveServerNow > expiresAtFromSeminar;
  const canIssue = enabled && online && acknowledged && effectiveServerNow !== null
    && Number.isFinite(effectiveServerNow) && !expired;

  useEffect(() => {
    if (!canIssue) return;
    if (issuedAttemptRef.current === issueAttemptKey) return;
    issuedAttemptRef.current = issueAttemptKey;
    let active = true;
    let completed = false;

    const issue = async () => {
      const result = await api.issueAttendanceChallenge(seminarId);
      if (!active || issuedAttemptRef.current !== issueAttemptKey) return;
      if (!result.ok) {
        completed = true;
        setFailedKey(eligibilityKey);
        return;
      }

      const challengeExpiry = Date.parse(result.data.expiresAt);
      const serverTimeResult = await api.getServerTime();
      if (!active || issuedAttemptRef.current !== issueAttemptKey) return;
      if (!serverTimeResult.ok) {
        completed = true;
        setFailedKey(eligibilityKey);
        return;
      }
      const freshServerNow = Date.parse(serverTimeResult.data.now);
      if (!Number.isFinite(challengeExpiry) || !Number.isFinite(freshServerNow) || challengeExpiry <= freshServerNow) {
        completed = true;
        setFailedKey(eligibilityKey);
        return;
      }

      completed = true;
      setRefreshedServerNow(freshServerNow);
      setFailedKey(null);
      setChallengeState({ key: eligibilityKey, value: result.data.challenge, expiresAt: challengeExpiry });
    };

    void issue();
    return () => {
      active = false;
      if (!completed && issuedAttemptRef.current === issueAttemptKey) {
        issuedAttemptRef.current = null;
      }
    };
  }, [canIssue, eligibilityKey, issueAttemptKey, seminarId]);

  const effectiveServerNowRef = useRef<number | null>(effectiveServerNow);
  useEffect(() => {
    effectiveServerNowRef.current = effectiveServerNow;
  }, [effectiveServerNow]);

  useEffect(() => {
    if (!enabled || !challenge) return;
    let active = true;
    let timer = 0;
    let transientFailures = 0;

    const scheduleRetry = () => {
      window.clearTimeout(timer);
      const delay = EXPIRY_RETRY_DELAYS_MS[Math.min(transientFailures, EXPIRY_RETRY_DELAYS_MS.length - 1)]!;
      transientFailures += 1;
      timer = window.setTimeout(() => { void checkExpiry(); }, delay);
    };

    const scheduleCheck = (referenceNow: number) => {
      window.clearTimeout(timer);
      const remainingMs = challenge.expiresAt - referenceNow;
      const delay = Math.min(MAX_TIMEOUT_MS, Math.max(1, remainingMs + 1));
      timer = window.setTimeout(() => { void checkExpiry(); }, delay);
    };

    const checkExpiry = async () => {
      const result = await api.getServerTime();
      if (!active) return;
      if (!result.ok) {
        scheduleRetry();
        return;
      }
      transientFailures = 0;
      const currentServerTime = Date.parse(result.data.now);
      setRefreshedServerNow(currentServerTime);
      if (!Number.isFinite(currentServerTime) || currentServerTime > challenge.expiresAt) {
        setChallengeState(null);
      } else {
        scheduleCheck(currentServerTime);
      }
    };

    scheduleCheck(effectiveServerNowRef.current ?? getEstimatedServerNow() ?? challenge.expiresAt);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkExpiry();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [challenge, enabled]);

  const retry = useCallback(() => {
    setFailedKey(null);
    setRetryCount((value) => value + 1);
  }, []);

  return { online, effectiveServerNow, acknowledged, expired, failed, challenge, retry };
}

export function AttendanceQr({
  seminarId,
  title,
  size,
  acknowledged,
  endsAt,
  serverNow,
  controller,
}: {
  seminarId: string;
  title: string;
  size: number;
  acknowledged: boolean;
  endsAt: string;
  serverNow: number | null;
  controller?: AttendanceChallengeController;
}) {
  const internalController = useAttendanceChallenge({
    seminarId,
    acknowledged,
    endsAt,
    serverNow,
    enabled: !controller,
  });
  const state = controller ?? internalController;

  if (!state.online) return <p role="status" className="font-caption text-caption text-text-secondary">Connect to show your attendance QR.</p>;
  if (state.effectiveServerNow === null || !Number.isFinite(state.effectiveServerNow)) return <p role="status" className="font-caption text-caption text-text-secondary">Checking seminar time…</p>;
  if (!state.acknowledged) return <p role="status" className="font-caption text-caption text-text-secondary">Attendance acknowledgement is required before your QR becomes available.</p>;
  if (state.expired) return <p role="status" className="font-caption text-caption text-text-secondary">This attendance QR has expired.</p>;
  if (state.failed) return <div className="flex flex-col items-center gap-1 text-center"><p role="alert" className="font-caption text-caption text-danger">A live attendance QR could not be loaded.</p><button type="button" onClick={state.retry} className="font-caption text-caption font-semibold text-primary underline">Try again</button></div>;
  if (!state.challenge) return <p role="status" className="font-caption text-caption text-text-secondary">Loading a secure attendance QR…</p>;
  return (
    <div aria-label={`Attendance QR for ${title}`} className="flex flex-col items-center gap-2 text-center">
      <div className="inline-flex items-center justify-center rounded-xl border border-border-subtle bg-white p-2.5 shadow-xs">
        <QrCode value={attendanceChallengePayload(state.challenge.value)} size={size} label={`Attendance QR for ${title}`} />
      </div>
      <p role="status" className="max-w-[15rem] font-caption text-caption leading-snug tabular-nums text-text-secondary">
        Use this QR for Time-In and Time-Out until {new Date(state.challenge.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.
      </p>
    </div>
  );
}
