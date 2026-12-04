---
title: Server Clock & Offline Strategy
aliases: [Server Clock, Offline Cache, PWA]
tags: [architecture, frontend, performance]
updated: 2026-12-04
status: active
---

# Server Clock & Offline Strategy

Back to [[Home]] | See also: [[System Overview]], [[Hooks, Session & UI System]].

## Authoritative Server Clock (`src/hooks/serverClock.ts`)

> [!important] Security Invariant
> Authoritative writes, QR challenges, confirmation windows, scan windows, and evaluations **never** trust an unanchored local clock: `getEstimatedServerNow()` and `useNow()` remain `null` until Postgres `get_server_time` returns a valid ISO timestamp.
> For read-only offline cold-start views only, `getProvisionalNow()` returns `{ now, authoritative: false }` using `Date.now() + persistedOffsetMs` (persisted in `localStorage` under `seminex.serverClock.offsetMs` whenever a server sync succeeds), automatically upgrading to `{ now, authoritative: true }` once anchored.

### How It Works
- **Single Deduplicated Anchor:** All `useNow()` hooks share one singleton store in `src/hooks/serverClock.ts`. Concurrent mounts trigger **1** `get_server_time` RPC.
- **Monotonic Local Ticking:** Once anchored with NTP midpoint (`syncedPerfMs = reqStartPerf + rtt/2`, `syncedWallMs = Date.now() - rtt/2`), `getEstimatedServerNow()` advances locally via `serverEpochMs + (performance.now() - syncedPerfMs)` with **zero RPCs per tick**.
- **Sleep/Suspend Protection:** `Date.now()` is used *strictly* to detect OS sleep jumps (`|wallElapsed - perfElapsed| > 5_000ms`). On jump detection, the anchor is invalidated (`null`) so stale timestamps are never returned and a deduplicated resync fires immediately.
- **Resync & Backoff Cadence:**
  - Unanchored boot failure: retries at `1s → 2s → 5s → 15s → 30s` and immediately on `window` `online`.
  - Anchored steady state: background drift resync every **5 minutes** (`DRIFT_RESYNC_MS = 300_000`) and on `visibilitychange` when stale (`> 30s`).
  - All listeners and timers tear down automatically when subscriber count hits `0`.

## PWA & Offline Caching

- **App Shell (`vite.config.ts`):** `vite-plugin-pwa` (Workbox) precaches static assets (`js`, `css`, `html`, `svg`, `png`, `woff2`) with `navigateFallback: '/index.html'`. No runtime API caching in Workbox.
- **Sign-Out Cache Preservation (`src/session/privateData.ts`):** `clearPrivateUserData()` clears per-user `localStorage` caches and deletes private CacheStorage buckets while explicitly preserving `workbox-precache-*` caches so the PWA shell stays offline-ready across sign-outs.
- **Structured Offline Cache (`src/api/offlineCache.ts` & `src/api/orgOfflineCache.ts`):**
  - Caches profile, seminar listings, completed history (`cacheHistoryItems` / `readHistoryItems` for `listHistory`), and active tickets per Student ID so students can view saved details offline.
  - Uses non-destructive `mergeRegisteredItems()` when listing available seminars or paginated/filtered `listMySeminars` pages so partial fetches do not wipe other cached registrations or tickets (full replacement via `cacheRegisteredItems()` runs only on complete, unfiltered listings).
  - `prefetchTickets()` in `src/api/client.ts` short-circuits when all registered tickets are already cached and deduplicates its 60s server-time lookup.
  - Ephemeral QR challenges (`SEMINEX1:...`) are **never** cached offline; live attendance scanning requires connectivity.
- **Session Expiry & Race Guards (`src/session/useSession.ts`):**
  - `useSessionState(isOnline)` guards post-await state updates against unmounted/stale effects and evaluates session expiry against server time (`getEstimatedServerNow() ?? getProvisionalNow()?.now ?? Date.now()`).
