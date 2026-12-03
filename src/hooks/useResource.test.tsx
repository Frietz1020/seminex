import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiResult } from '../api/client';
import { useResource } from './useResource';

afterEach(() => cleanup());

describe('useResource', () => {
  it('transitions to a network error state when the loader rejects', async () => {
    const load = vi.fn<() => Promise<ApiResult<string>>>().mockRejectedValue(new Error('unexpected failure'));

    const { result } = renderHook(() => useResource(load, 'rejected-key'));
    expect(result.current.state).toEqual({ status: 'loading' });

    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'error', code: 'network' });
    });
  });

  it('ignores a stale rejection after the request key changes', async () => {
    let rejectFirst!: (reason?: unknown) => void;
    const firstPromise = new Promise<ApiResult<string>>((_resolve, reject) => {
      rejectFirst = reject;
    });
    const loadFirst = vi.fn<() => Promise<ApiResult<string>>>().mockReturnValue(firstPromise);
    const loadSecond = vi.fn<() => Promise<ApiResult<string>>>().mockResolvedValue({ ok: true, data: 'fresh' });

    const { result, rerender } = renderHook(
      ({ load, resourceKey }: { load: () => Promise<ApiResult<string>>; resourceKey: string }) =>
        useResource(load, resourceKey),
      { initialProps: { load: loadFirst, resourceKey: 'key-1' } },
    );

    rerender({ load: loadSecond, resourceKey: 'key-2' });
    await waitFor(() => {
      expect(result.current.state).toEqual({ status: 'success', data: 'fresh', fromCache: false });
    });

    rejectFirst(new Error('stale rejection'));
    await Promise.resolve();

    expect(result.current.state).toEqual({ status: 'success', data: 'fresh', fromCache: false });
  });
});
