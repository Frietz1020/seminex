---
title: Adviser Governance Workflow
aliases: [Adviser Portal, Admin Portal, Approvals]
tags: [workflow, security, adviser]
updated: 2026-12-04
status: active
---

# Adviser Governance Workflow

Back to [[Home]] | See also: [[Security & Access Control]], [[Routing & Portals]], [[RPC Functions & Triggers]].

## Capabilities (`/org/adviser/*`)

Faculty Advisers sign in at `/admin/sign-in` and operate strictly inside the `/org/adviser/*` route tree:

1. **Access Requests (`/org/adviser/requests`, `OrganizationApprovalsPage.tsx`):**
   - Reviews pending student officer applications (`list_adviser_org_requests`, supporting keyset pagination).
   - Approves or rejects requests (`decide_adviser_org_request`), granting active `org_member` membership on approval.
2. **Organization Members (`/org/adviser/members`, `AdminMembersPage.tsx`):**
   - Lists active officers (`list_adviser_org_members`, supporting keyset pagination).
   - Updates officer positions (`update_adviser_member_position`) or removes memberships (`remove_adviser_member`).
3. **Seminars Oversight (`/org/adviser/seminars`, `AdminSeminarsPage.tsx`):**
   - Strictly read-only view of all organization seminars powered by the batched `get_adviser_seminar_dashboard` RPC (eliminating per-seminar client waterfalls), with lazy attendance ledger fetching when opening a seminar's detail drawer, plus multi-format table export (`.csv`, `.md`, `.xlsx` via `ExportMenu.tsx`).
   - Advisers are blocked in SQL (`20261204000000_enforce_org_member_on_draft_delete_and_cert_regen.sql`) from deleting `seminar_drafts` or invoking certificate regeneration RPCs (`get_certificate_regeneration_input`, `finalize_certificate_regeneration`).
4. **Audit Log (`/org/adviser/audit-log`, `AdminAuditLogPage.tsx`):**
   - Server-aggregated chronological activity log powered by `list_adviser_audit_events` (keyset-paginated with `actionKey`, `from`, and `through` filters across access requests, decisions, appointments, drafts, attendance ledger, certificate regenerations, and cancelled seminars) with multi-format table export.
5. **Adviser Profile (`/org/adviser/profile`, `AdminProfilePage.tsx`):**
   - Institutional adviser identity details and sign-out.
