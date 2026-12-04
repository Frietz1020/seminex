import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiErrorCode, ApiResult } from '../api/client';
import { expireSession } from '../session/storage';

export type ResourceState<T> =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; code: ApiErrorCode }
  | { status: 'success'; data: T; fromCache: boolean };

/**
 * Loads data and exposes loading, empty, error, and success states.
 * "key" restarts the load when it changes. A session_expired error ends the session,
 * and the route guard then sends the student to sign in.
 */
export function useResource<T>(
  load: () => Promise<ApiResult<T>>,
  key: string,
  isEmpty?: (data: T) => boolean,
) {
  const loadRef = useRef(load);
  const isEmptyRef = useRef(isEmpty);
  useEffect(() => {
    loadRef.current = load;
    isEmptyRef.current = isEmpty;
  });

  const [attempt, setAttempt] = useState(0);
  const requestToken = `${key}:${attempt}`;
  const [settled, setSettled] = useState<{ token: string; state: ResourceState<T> } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadRef.current()
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) {
          if (result.error.code === 'session_expired') expireSession();
          setSettled({ token: requestToken, state: { status: 'error', code: result.error.code } });
          return;
        }
        setSettled({
          token: requestToken,
          state: isEmptyRef.current?.(result.data)
            ? { status: 'empty' }
            : { status: 'success', data: result.data, fromCache: result.fromCache === true },
        });
      })
      .catch(() => {
        if (cancelled) return;
        setSettled({ token: requestToken, state: { status: 'error', code: 'network' } });
      });
    return () => {
      cancelled = true;
    };
  }, [requestToken]);

  const state: ResourceState<T> = settled?.token === requestToken ? settled.state : { status: 'loading' };
  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  return { state, reload };
}