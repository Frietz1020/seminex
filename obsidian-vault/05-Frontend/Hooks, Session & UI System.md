---
title: Hooks, Session & UI System
aliases: [Hooks, UI Components, Design System, Export Utility]
tags: [frontend, architecture]
updated: 2026-12-04
status: active
---

# Hooks, Session & UI System

Back to [[Home]] | See also: [[Routing & Portals]], [[Server Clock & Offline Strategy]], [[API Client Reference]].

## Custom Hooks (`src/hooks/`)

| Hook / Module | Responsibility |
| --- | --- |
| `serverClock.ts` | Shared monotonic authoritative clock singleton (`syncServerClock`, `getEstimatedServerNow`, `getProvisionalNow`, `checkServerClock`, `subscribeServerClock`, `resetServerClockForTests`) |
| `useNow.ts` | Subscribes to `serverClock` and ticks locally on `intervalMs` (default `30_000`, `15_000` on `AttendancePrompt` & `SeminarPage`) with zero per-tick RPCs |
| `useResource.ts` | Generic async loader with `loading` / `success` / `empty` / `error` states, unhandled rejection catching, and `reload()` |
| `useOnlineStatus.ts` | Reactive `navigator.onLine` subscription |
| `useSidebarCollapsed.ts` | Persistent desktop sidebar collapse state shared by `AppShell` and `OrgShell` |
| `useCooldown.ts` | Countdown cooldown helper for OTP resend actions |
| `useMediaQuery.ts` | Responsive media query listener |

## Session & Context Providers (`src/session/` & `src/app/`)
- `storage.ts` & `useSession.ts`: Session state, `useSessionState(isOnline)` with post-await unmount/race guards and server-time expiry checks, `seminex:session-changed` custom event, and `expireSession()`.
- `ProfileProvider.tsx`: Cached student profile context across StudentPortal.
- `OrgIdentityProvider.tsx`: Active officer/adviser organization identity context across OrgShell.
- `privateData.ts`: Clears sensitive per-user `localStorage` and private CacheStorage caches on sign-out while preserving `workbox-precache-*` caches.
- `ErrorBoundary.tsx`: Top-level error boundary with `componentDidCatch` logging (`reportClientError`) and optional `window.__SEMINEX_REPORT_ERROR__` telemetry hook.

## Design System & Shared Utilities
- **Theme (`src/styles/index.css`):** Warm maroon and cream Tailwind v4 design system defined with OKLCH color tokens (`surface-card`, `surface-container-low`, `border-subtle`, `primary`, `status-available`, `danger`), 16px mobile input font sizing (preventing iOS zoom), and 44px minimum touch targets.
- **Icons (`src/components/ui/Icon.tsx` & `icons.ts`):** Unified Material Symbols (`@material-symbols/svg-400`); `lucide-react` completely removed.
- **Core UI Primitives (`src/components/ui/` & `src/features/legal/`):** `Button`, `Dialog` (with `preventClose` prop for in-flight actions), `BottomSheet` (with body scroll lock), `Alert`, `Toast`, `Tabs`, `SegmentedControl`, `ProgressBar` (GPU-composited `scaleX` transforms), `StatusBadge`, `Avatar`, `ExportMenu`, `TextField`, `PasswordField`, `SelectField`, `StateMessage`, `ErrorSummary`, and `DataPrivacyCard` (`src/features/legal/DataPrivacyCard.tsx`).
- **Shared Utilities (`src/shared/`):**
  - `format.ts`: Shared date/time and label formatting helpers.
  - `saveBlob.ts`: Browser file download helper.
  - `exportTable.ts` + `ExportMenu.tsx`: Zero-dependency client-side export to UTF-8 `.csv` (with formula-prefix neutralization), Markdown `.md`, and OOXML `.xlsx` (with XML 1.0 control-character stripping) used in `OrgHistoryPage`, `OrgSeminarDetailsPage`, `AdminSeminarsPage`, and `AdminAuditLogPage`.
  - `certificateConstraints.ts`: Shared render limit constants and box-clamping helpers.
