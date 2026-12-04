import { getSupabaseClient } from './supabaseClient';
import type { ApiErrorCode, ApiResult, CursorPage, CursorPageRequest } from './types';
import type {
  AdviserAuditActionKey,
  AdviserAuditEvent,
  AdviserAuditEventsRequest,
  AdviserDirectoryMember,
  AdviserSeminarDashboardItem,
  AdviserSeminarMetrics,
  OrgRequest,
  OrgSeminar,
} from './orgTypes';

type Row = Record<string, unknown>;
type DbError = { code?: string; message?: string };

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(row: Row, key: string): string | null {
  return typeof row[key] === 'string' ? row[key] as string : null;
}

function optionalString(row: Row, key: string): string | undefined | null {
  if (row[key] === undefined || row[key] === null) return undefined;
  return typeof row[key] === 'string' ? row[key] as string : null;
}

function requestFromRow(value: unknown): OrgRequest | null {
  if (!isRow(value)) return null;
  const id = requiredString(value, 'id');
  const studentId = requiredString(value, 'studentId');
  const fullName = requiredString(value, 'fullName');
  const organizationId = requiredString(value, 'organizationId');
  const position = requiredString(value, 'position');
  const requestedAt = requiredString(value, 'requestedAt');
  const statement = optionalString(value, 'statement');
  const decidedAt = optionalString(value, 'decidedAt');
  const decidedByAdviserId = optionalString(value, 'decidedByAdviserId');
  const decisionNote = optionalString(value, 'decisionNote');
  if (!id || !studentId || fullName === null || !organizationId || !position || !requestedAt
    || statement === null || decidedAt === null || decidedByAdviserId === null || decisionNote === null
    || (value.status !== 'pending' && value.status !== 'approved' && value.status !== 'rejected')) return null;

  const request: OrgRequest = {
    id,
    studentId,
    fullName,
    organizationId,
    position,
    requestedAt,
    status: value.status,
  };
  if (statement !== undefined) request.statement = statement;
  if (decidedAt !== undefined) request.decidedAt = decidedAt;
  if (decidedByAdviserId !== undefined) request.decidedByAdviserId = decidedByAdviserId;
  if (decisionNote !== undefined) request.decisionNote = decisionNote;
  return request;
}

function directoryMemberFromRow(value: unknown): AdviserDirectoryMember | null {
  if (!isRow(value)) return null;
  const id = requiredString(value, 'id');
  const organizationId = requiredString(value, 'organizationId');
  const fullName = requiredString(value, 'fullName');
  const email = requiredString(value, 'email');
  const studentId = optionalString(value, 'studentId');
  const position = requiredString(value, 'position');
  const appointedAt = requiredString(value, 'appointedAt');
  if (!id || !organizationId || fullName === null || email === null || studentId === null
    || !position || appointedAt === null || (value.status !== 'active' && value.status !== 'removed')
    || (value.category !== 'member' && value.category !== 'adviser')) return null;

  const member: AdviserDirectoryMember = {
    id,
    organizationId,
    fullName,
    email,
    position,
    status: value.status,
    appointedAt,
    category: value.category,
  };
  if (studentId !== undefined) member.studentId = studentId;
  return member;
}

function apiError(error: DbError): ApiErrorCode {
  const message = error.message?.toLowerCase() ?? '';
  const stableCodes: ApiErrorCode[] = ['validation_failed', 'conflict', 'not_found', 'forbidden'];
  return stableCodes.find((code) => message.includes(code)) ?? (error.code === '42501' ? 'forbidden' : 'network');
}

function failure<T>(code: ApiErrorCode): ApiResult<T> {
  return { ok: false, error: { code } };
}

function listFromRows<T>(value: unknown, fromRow: (row: unknown) => T | null): T[] | null {
  if (!Array.isArray(value)) return null;
  const rows = value.map(fromRow);
  return rows.some((row) => row === null) ? null : rows as T[];
}

async function invoke<T>(
  name: string,
  args: Record<string, unknown> | undefined,
  fromValue: (value: unknown) => T | null,
): Promise<ApiResult<T>> {
  const supabase = getSupabaseClient();
  if (!supabase) return failure('configuration_error');
  try {
    const { data, error } = args === undefined
      ? await supabase.rpc(name)
      : await supabase.rpc(name, args);
    if (error) return failure(apiError(error));
    const mapped = fromValue(data);
    return mapped === null ? failure('network') : { ok: true, data: mapped };
  } catch {
    return failure('network');
  }
}

export function listAdviserOrgRequests(): Promise<ApiResult<OrgRequest[]>> {
  return invoke('list_adviser_org_requests', undefined, (value) => listFromRows(value, requestFromRow));
}

export function listAdviserOrgMembers(): Promise<ApiResult<AdviserDirectoryMember[]>> {
  return invoke('list_adviser_org_members', undefined, (value) => listFromRows(value, directoryMemberFromRow));
}

export function decideAdviserOrgRequest(
  requestId: string,
  decision: 'approved' | 'rejected',
  decisionNote?: string,
): Promise<ApiResult<OrgRequest>> {
  return invoke('decide_adviser_org_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_decision_note: decisionNote?.trim() || null,
  }, requestFromRow);
}

export function updateAdviserMemberPosition(memberId: string, position: string): Promise<ApiResult<AdviserDirectoryMember>> {
  return invoke('update_adviser_member_position', {
    p_membership_id: memberId,
    p_position: position.trim(),
  }, directoryMemberFromRow);
}

const AUDIT_ACTION_KEYS: ReadonlySet<AdviserAuditActionKey> = new Set([
  'request',
  'approved',
  'rejected',
  'appointed',
  'draft',
  'corrected',
  'cert_regenerated',
  'cancelled',
]);

function numberValue(row: Row, key: string, fallback = 0): number {
  const value = row[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function dashboardSeminarFromRow(value: unknown): OrgSeminar | null {
  if (!isRow(value)) return null;
  const id = requiredString(value, 'id');
  const organizationId = requiredString(value, 'organizationId');
  const startsAt = requiredString(value, 'startsAt');
  const endsAt = requiredString(value, 'endsAt');
  if (!id || !organizationId || !startsAt || !endsAt) return null;
  const speakerRow = isRow(value.speaker) ? value.speaker : {};
  const seminar: OrgSeminar = {
    id,
    organizationId,
    reference: requiredString(value, 'reference') ?? '',
    title: requiredString(value, 'title') ?? '',
    description: requiredString(value, 'description') ?? '',
    speaker: {
      name: requiredString(speakerRow, 'name') ?? '',
      role: requiredString(speakerRow, 'role') ?? '',
    },
    venue: requiredString(value, 'venue') ?? '',
    department: requiredString(value, 'department') ?? '',
    topics: stringArray(value.topics),
    startsAt,
    endsAt,
    capacity: numberValue(value, 'capacity', 1),
    registeredCount: numberValue(value, 'registeredCount'),
    requiredAttendancePercent: numberValue(value, 'requiredAttendancePercent', 60),
    seminarType: value.seminarType === 'webinar' ? 'webinar' : 'seminar',
    confirmationOpensMinutesBefore: numberValue(value, 'confirmationOpensMinutesBefore', 1440),
    confirmationClosesMinutesBefore: numberValue(value, 'confirmationClosesMinutesBefore', 60),
    registrationClosed: false,
    endedEarlyAt: null,
    cancellation: null,
    publicationStatus:
      value.publicationStatus === 'archived' || value.publicationStatus === 'cancelled'
        ? value.publicationStatus
        : 'published',
  };
  const overview = optionalString(value, 'overview');
  const venueGuidelines = optionalString(value, 'venueGuidelines');
  const imageUrl = optionalString(value, 'imageUrl');
  const curriculumCredit = optionalString(value, 'curriculumCredit');
  const organizingBody = optionalString(value, 'organizingBody');
  const certificateEligibility = optionalString(value, 'certificateEligibility');
  if (overview) seminar.overview = overview;
  if (venueGuidelines) seminar.venueGuidelines = venueGuidelines;
  if (imageUrl) seminar.imageUrl = imageUrl;
  if (curriculumCredit) seminar.curriculumCredit = curriculumCredit;
  if (organizingBody) seminar.organizingBody = organizingBody;
  if (certificateEligibility) seminar.certificateEligibility = certificateEligibility;
  if (Array.isArray(value.objectives)) seminar.objectives = stringArray(value.objectives);
  return seminar;
}

function dashboardMetricsFromRow(value: unknown): AdviserSeminarMetrics | null {
  if (!isRow(value)) return null;
  const rate = value.attendanceRate;
  if (rate !== null && rate !== undefined && (typeof rate !== 'number' || !Number.isFinite(rate))) {
    return null;
  }
  return {
    registrationCount: numberValue(value, 'registrationCount'),
    confirmedCount: numberValue(value, 'confirmedCount'),
    timeInCount: numberValue(value, 'timeInCount'),
    completedCount: numberValue(value, 'completedCount'),
    evaluationCount: numberValue(value, 'evaluationCount'),
    issuedCertificateCount: numberValue(value, 'issuedCertificateCount'),
    attendanceRate: typeof rate === 'number' ? rate : null,
  };
}

function dashboardItemFromRow(value: unknown): AdviserSeminarDashboardItem | null {
  if (!isRow(value)) return null;
  const seminar = dashboardSeminarFromRow(value.seminar);
  const metrics = dashboardMetricsFromRow(value.metrics);
  if (!seminar || !metrics) return null;
  return { seminar, metrics };
}

function auditEventFromRow(value: unknown): AdviserAuditEvent | null {
  if (!isRow(value)) return null;
  const id = requiredString(value, 'id');
  const at = requiredString(value, 'at');
  const actionKey = requiredString(value, 'actionKey') as AdviserAuditActionKey | null;
  const action = requiredString(value, 'action');
  const actor = requiredString(value, 'actor');
  const role = requiredString(value, 'role');
  const target = requiredString(value, 'target');
  const targetId = requiredString(value, 'targetId');
  const context = requiredString(value, 'context');
  const reason = requiredString(value, 'reason');
  if (
    !id || !at || !actionKey || !AUDIT_ACTION_KEYS.has(actionKey)
    || action === null || actor === null || role === null
    || target === null || targetId === null || context === null || reason === null
  ) {
    return null;
  }
  return { id, at, actionKey, action, actor, role, target, targetId, context, reason };
}

function cursorPageFromValue<T>(
  value: unknown,
  fromRow: (row: unknown) => T | null,
): CursorPage<T> | null {
  if (!isRow(value)) return null;
  const items = listFromRows(value.items, fromRow);
  const nextCursor = value.nextCursor === null || value.nextCursor === undefined
    ? null
    : typeof value.nextCursor === 'string'
      ? value.nextCursor
      : undefined;
  if (!items || nextCursor === undefined) return null;
  return { items, nextCursor };
}

export function removeAdviserMember(memberId: string): Promise<ApiResult<AdviserDirectoryMember>> {
  return invoke('remove_adviser_member', { p_membership_id: memberId }, directoryMemberFromRow);
}

export function getAdviserSeminarDashboard(
  request?: Pick<CursorPageRequest, 'cursor' | 'pageSize'>,
): Promise<ApiResult<CursorPage<AdviserSeminarDashboardItem>>> {
  return invoke(
    'get_adviser_seminar_dashboard',
    {
      p_cursor: request?.cursor ?? null,
      p_page_size: request?.pageSize ?? null,
    },
    (value) => cursorPageFromValue(value, dashboardItemFromRow),
  );
}

export function listAdviserAuditEvents(
  request?: AdviserAuditEventsRequest,
): Promise<ApiResult<CursorPage<AdviserAuditEvent>>> {
  return invoke(
    'list_adviser_audit_events',
    {
      p_cursor: request?.cursor ?? null,
      p_page_size: request?.pageSize ?? null,
      p_action_key: request?.actionKey ?? null,
      p_from: request?.from ?? null,
      p_through: request?.through ?? null,
    },
    (value) => cursorPageFromValue(value, auditEventFromRow),
  );
}
