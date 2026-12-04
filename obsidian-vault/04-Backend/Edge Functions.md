---
title: Edge Functions
aliases: [Supabase Functions, Deno Functions, PDF Renderer]
tags: [edge-function, backend]
updated: 2026-12-04
status: active
---

# Supabase Edge Functions

Back to [[Home]] | See also: [[Evaluation & Certificate Issuance]], [[Registration & Attendance Flow]], [[Hosting & Deployment]].

All 4 Edge Functions run on Deno with `verify_jwt = true` in `supabase/config.toml` and share origin-validated CORS headers via `_shared/cors.ts` (`ALLOWED_ORIGINS`).

## 1. `issue-certificate` (`supabase/functions/issue-certificate/`)
- **Endpoint:** `POST /functions/v1/issue-certificate` with `{ seminarId: uuid }`.
- **Static Assets:** `resvg.wasm`, `webp_dec.wasm`, `fonts/Outfit-Variable.ttf`.
- **Pipeline:**
  1. Verifies caller JWT via `sessionClient.auth.getUser()`.
  2. Validates UUID body via `request.ts` (`parseIssueCertificateRequest`).
  3. Calls `get_certificate_generation_input(p_seminar_id)`. If already `issued`, returns `200 { status: 'issued', serial }`.
  4. Renders SVG → PNG via `Resvg` (`render_certificate.ts`) with QR (`qrcode.react`) and embeds into a PDF via `pdf-lib`.
  5. Validates template against `CERTIFICATE_RENDER_LIMITS` (`maxSide: 8192`, `maxPixels: 24_000_000`, `maxImageBytes: 5 MiB`) and the 16-font whitelist (`FONT_FAMILIES`).
  6. Uploads PDF to `certificates/<seminarId>/<registrationId>.pdf` via service role and calls `finalize_certificate_issuance`.
- **Errors:** `400 validation_failed`, `401 session_expired`, `403 forbidden`, `404 not_found`, `409 not_available`, `502 network`.

## 2. `regenerate-certificate` (`supabase/functions/regenerate-certificate/`)
- **Endpoint:** `POST /functions/v1/regenerate-certificate` with `{ registrationId: uuid }`.
- **Pipeline:** Normalizes `registrationId` to lowercase (`normalizeRegistrationId`), calls `get_certificate_regeneration_input` (restricted to `org_member`), validates the current `objectPath` via `isValidCertificateObjectPath` (accepting both initial `<seminarId>/<registrationId>.pdf` and previously regenerated `<seminarId>/<registrationId>/<requestId>.pdf` paths for repeat regeneration), re-renders the PDF via shared `render_certificate.ts`, uploads to `<seminarId>/<registrationId>/<requestId>.pdf` (`upsert: false`), and commits `finalize_certificate_regeneration` (with post-error reconciliation & orphan cleanup on failure).

## 3. `upload-webinar-proof` (`supabase/functions/upload-webinar-proof/`)
- **Endpoint:** `POST /functions/v1/upload-webinar-proof` (`multipart/form-data`: `seminarId`, `kind`, `idempotencyKey`, `file`).
- **Pipeline:** Validates caller-supplied UUID `idempotencyKey` and PNG/JPEG magic bytes (<= 5 MB), pre-checks idempotent replay, seminar type/publication/time window, confirmed registration, and active proof conflicts before writing to Storage, uploads to `webinar-proofs/<userId>/<seminarId>/<uuid>.<ext>`, and registers via `register_webinar_proof` (returning `502` on storage/DB transport failures and logging any failed orphan/duplicate cleanup).

## 4. `upload-seminar-cover` (`supabase/functions/upload-seminar-cover/`)
- **Endpoint:** `POST /functions/v1/upload-seminar-cover` (`multipart/form-data`: `draftId`, optional `organizationId`, `file`).
- **Pipeline:** Verifies caller JWT, validates PNG/JPEG/WebP magic bytes and 5 MB cap (`validation.ts`), verifies the unpublished draft and active `org_member` membership via service role, uploads to `seminar-covers/<organizationId>/<draftId>/<uuid>.<ext>` (`upsert: false`), and returns `201 { objectPath, publicUrl }` (cleaning up and logging on public URL failure).

## Shared Modules (`supabase/functions/_shared/`)
- `cors.ts`: `DEFAULT_ALLOWED_ORIGINS`, `parseAllowedOrigins()`, and `buildCorsHeaders(request)` using `ALLOWED_ORIGINS` (strips `*` wildcards, sets `Vary: Origin`).
- `certificateConstraints.ts`: `CERTIFICATE_RENDER_LIMITS`, `isCertificateCanvasWithinLimits()`, `clampCertificateBox()` (imported by both Edge Functions and frontend `CertificateDesigner` / `SeminarEditorPage`).
- `certificateImage.ts`: Raster magic-byte MIME normalization (`PNG`, `JPEG`, `WebP`), header-level dimension checks (`isCertificatePngWithinLimits` via IHDR, `isCertificateJpegWithinLimits` via SOF markers, `isCertificateWebpWithinLimits` via VP8/VP8L/VP8X, unified in `isCertificateRasterWithinLimits`), and `isCertificateRenderedSizeWithinLimits` for SVG rendered width/height bounds.
