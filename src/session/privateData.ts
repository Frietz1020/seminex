import { clearOrgOfflineCache } from '../api/orgOfflineCache';
import { clearOfflineCache } from '../api/offlineCache';

/** Clears account-scoped app data and origin service-worker caches when an account leaves. */
export async function clearPrivateUserData(accountId: string): Promise<void> {
  clearOfflineCache(accountId);
  clearOrgOfflineCache(accountId);
  try {
    window.localStorage.removeItem(`seminex.adviser.profile.${accountId}`);
  } catch {
    // Storage unavailable; nothing left to clear.
  }
  try {
    if (typeof caches === 'undefined') return;
    const names = await caches.keys();
    const privateCaches = names.filter((name) => !name.startsWith('workbox-precache'));
    await Promise.allSettled(privateCaches.map((name) => caches.delete(name)));
  } catch {
    // CacheStorage can be unavailable in restricted browser contexts; account storage is still cleared.
  }
}
