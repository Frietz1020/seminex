---
title: Hosting & Deployment
aliases: [Deployment, Vercel, Supabase Deploy]
tags: [architecture, deployment]
updated: 2026-12-04
status: active
---

# Hosting & Deployment

Back to [[Home]] | See also: [[System Overview]], [[Edge Functions]].

## Production Topology

- **Frontend Hosting:** Vercel (static Vite SPA build from `dist/`, configured via `vercel.json`).
  - Rewrites all routes to `/index.html`.
  - Sets `no-cache, no-store, must-revalidate` on `/index.html` and `/sw.js`, and 1-year `immutable` caching on hashed `/assets/*`.
  - Enforces security headers on all routes: `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `style-src 'self' 'unsafe-inline'`, `connect-src 'self' https://*.supabase.co wss://*.supabase.co`, `img-src 'self' data: blob: https://*.supabase.co`, `font-src 'self' data:`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`), `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()`.
  - Serves canonical SEO and discovery assets on `https://seminex.vercel.app` from `public/`: `favicon.ico`, `og-image.png`, `sitemap.xml`, `robots.txt`, and `llms.txt`.
- **Backend & Storage:** Supabase project `davqbdrwsmgwpezqnaoy`.

## Required Environment Variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Vercel / `.env.local` | Supabase project REST/Auth URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vercel / `.env.local` | Supabase anon/publishable client key |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase Edge Functions (auto-injected) | Edge Function auth verification and service-role RPC/Storage access |
| `ALLOWED_ORIGINS` | Supabase Edge Function secret (optional) | Comma-separated CORS origin allowlist parsed by `_shared/cors.ts` (wildcards `*` stripped; defaults to `https://seminex.vercel.app`, `http://localhost:5173`, `http://127.0.0.1:5173`) |

## Build & Deploy Commands

```bash
# Local development
npm run dev

# Production typecheck + Vite bundle
npm run build

# Lint & Unit Tests
npm run lint
npm test

# Deploy Supabase Edge Functions (4 functions)
npx supabase functions deploy issue-certificate --project-ref davqbdrwsmgwpezqnaoy --yes
npx supabase functions deploy regenerate-certificate --project-ref davqbdrwsmgwpezqnaoy --yes
npx supabase functions deploy upload-webinar-proof --project-ref davqbdrwsmgwpezqnaoy --yes
npx supabase functions deploy upload-seminar-cover --project-ref davqbdrwsmgwpezqnaoy --yes
```

## Hosting-Required Root Files

Only the following root files/folders are needed for hosting & CI:
`index.html`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vercel.json`, `eslint.config.js`, `.env.example`, `.gitattributes`, `.gitignore`, `README.md`, `src/`, `public/`, `supabase/`, `.github/`.

Non-hosting archives (`graphify-out/`, `docs/`, `tmp/`, `SecureBackups/`, local CLI homes) live in `redundant/` (gitignored).
