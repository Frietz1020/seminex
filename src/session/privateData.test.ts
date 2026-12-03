import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPrivateUserData } from './privateData';

describe('private data cleanup', () => {
  beforeEach(() => localStorage.clear());

  it('removes per-user reads, drafts, organization cache, and non-precache service-worker caches while preserving Workbox precache', async () => {
    localStorage.setItem('seminex.offline.v3.student-1', '{"private":"read and draft"}');
    localStorage.setItem('seminex.org.offline.v1.student-1', '{"private":"org data"}');
    localStorage.setItem('seminex.offline.v3.student-2', '{"private":"other account"}');
    const del = vi.fn().mockResolvedValue(true);
    vi.stubGlobal('caches', {
      keys: vi.fn().mockResolvedValue(['workbox-precache-v2-https://seminex.app/', 'workbox-precache-v1', 'seminex-runtime']),
      delete: del,
    });

    await clearPrivateUserData('student-1');

    expect(localStorage.getItem('seminex.offline.v3.student-1')).toBeNull();
    expect(localStorage.getItem('seminex.org.offline.v1.student-1')).toBeNull();
    expect(localStorage.getItem('seminex.offline.v3.student-2')).not.toBeNull();
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith('seminex-runtime');
    expect(del).not.toHaveBeenCalledWith('workbox-precache-v1');
    expect(del).not.toHaveBeenCalledWith('workbox-precache-v2-https://seminex.app/');
  });
});
