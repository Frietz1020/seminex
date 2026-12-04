// Organization data types. Student-side types stay in ./types and are reused here.

import type { Block, CursorPage, CursorPageRequest, EvaluationAnswers, Program, Seminar, SurveyOption, SurveyQuestion, YearLevel } from './types';

// ---- Organizations, people, and access -------------------------------------------

export interface Organization {
  id: string;
  name: string;
  department: string;
  /** The adviser who endorses members and decides requests. */
  adviserId: string;
}

/** Faculty adviser (Admin). Signs in with a faculty email. Seeded by the developer. */
export interface Adviser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  title: string;
  organizationIds: string[];
}

export type MembershipStatus = 'active' | 'removed';

/** An officer's place in an organization. Present only after an adviser approves a request. */
export interface Membership {
  id: string;
  organizationId: string;
  studentId: string;
  position: string;
  status: MembershipStatus;
  appointedAt: string;
  endorsedByAdviserId: string;
  /** Present only if an appointment letter exists. The profile links to it only when set. */
  appointmentLetterUrl?: string;
}

/** Adviser directory entry. Faculty advisers are listed with officers but cannot be removed here. */
export interface AdviserDirectoryMember {
  id: string;
  organizationId: string;
  fullName: string;
  email: string;
  studentId?: string;
  position: string;
  status: MembershipStatus;
  appointedAt: string;
  category: 'member' | 'adviser';
}

export type OrgRequestStatus = 'pending' | 'approved' | 'rejected';

/** Created by organization sign-up. The account has no org access until an adviser approves it. */
export interface OrgRequest {
  id: string;
  studentId: string;
  fullName: string;
  organizationId: string;
  position: string;
  /** Applicant's optional appointment/mandate note. */
  statement?: string;
  requestedAt: string;
  status: OrgRequestStatus;
  decidedAt?: string;
  decidedByAdviserId?: string;
  decisionNote?: string;
}

export interface OrgSignUpInput {
  organizationId: string;
  position: string;
  statement?: string;
}

export type OrgAccessStatus = 'pending' | 'approved' | 'rejected' | 'removed' | 'none';

export interface OrgAccessStatusResult {
  status: OrgAccessStatus;
  request: OrgRequest | null;
  organization: Organization | null;
  membership: Membership | null;
  adviser: Adviser | null;
}

export interface OrgSignInInput {
  /** A Student ID, or a faculty email for an adviser. */
  identifier: string;
  password: string;
}

/**
 * What an organization sign-in unlocked. "organization" and "adviser" open the org portal.
 * The other three signed the person in as a participant only.
 */
export type OrgAccess = 'organization' | 'adviser' | 'pending' | 'rejected' | 'none';

export interface OrgSignInResult {
  access: OrgAccess;
}

/** The signed-in org member or adviser, with the organization they act for. */
export interface OrgIdentity {
  role: 'org_member' | 'adviser';
  accountId: string;
  firstName: string;
  lastName: string;
  /** Student ID for an org member. Absent for an adviser. */
  studentId?: string;
  email: string;
  position: string;
  organization: Organization;
  /** Present for an org member: the appointment behind the access. */
  membership?: Membership;
  /** The adviser who endorsed the appointment, or the adviser themself. */
  adviser: Adviser;
  avatarUrl?: string;
}

// ---- Seminars --------------------------------------------------------------------

export interface CancellationRecord {
  reason: string;
  /** ISO 8601. */
  at: string;
  officerId: string;
  officerName: string;
}

/**
 * Fields the org side adds to a seminar. requiredAttendancePercent already lives on Seminar and is
 * the per-seminar value here. Lifecycle status is derived from the schedule plus these three flags.
 */
export interface OrgSeminarFields {
  organizationId: string;
  registrationClosed: boolean;
  /** Set by "End now". The seminar counts as ended from this time instead of endsAt. */
  endedEarlyAt: string | null;
  cancellation: CancellationRecord | null;
  publicationStatus?: 'published' | 'cancelled' | 'archived';
  confirmationOpensMinutesBefore?: number;
  confirmationClosesMinutesBefore?: number;
  joinUrl?: string;
}

export type OrgSeminar = Seminar & OrgSeminarFields;

/** The details step of the create and edit wizard. Every field is optional while a draft is open. */
export interface SeminarDetailsDraft {
  seminarType?: 'seminar' | 'webinar';
  title?: string;
  description?: string;
  speakerName?: string;
  speakerRole?: string;
  venue?: string;
  department?: string;
  startsAt?: string;
  endsAt?: string;
  capacity?: number;
  requiredAttendancePercent?: number;
  coverImageUrl?: string;
  confirmationOpensMinutesBefore?: number;
  confirmationClosesMinutesBefore?: number;
  joinUrl?: string;
}

export interface SeminarDraft {
  id: string;
  organizationId: string;
  createdByOfficerId: string;
  createdAt: string;
  updatedAt: string;
  details: SeminarDetailsDraft;
  certificate: CertificateTemplate | null;
  survey: AuthoredSurvey | null;
  /** When present, publishing updates this seminar instead of creating a new listing. */
  editingSeminarId?: string;
  /** Set by the server while a claimed draft is waiting for owned cover cleanup. */
  deletionRequestedAt?: string;
}

export type ReadinessItemId = 'details' | 'certificate' | 'survey';

export interface ReadinessItem {
  id: ReadinessItemId;
  label: string;
  passed: boolean;
  /** Says what is missing. Empty when the item passed. */
  reason: string;
}

/** Computed from a draft by getDraftReadiness. Never stored. */
export interface DraftReadiness {
  items: ReadinessItem[];
  ready: boolean;
  /** The reason of the first failing item, shown on a draft card when Publish is disabled. */
  firstBlockingReason: string | null;
}

// ---- Registrations ---------------------------------------------------------------

export interface RegistrationRemoval {
  reason: string;
  note: string;
  at: string;
  officerId: string;
  officerName: string;
}

/** A student registered for an org seminar, as an officer sees them. */
export interface OrgRegistration {
  id: string;
  seminarId: string;
  studentId: string;
  firstName: string;
  lastName: string;
  middleInitial: string;
  program: Program | null;
  yearLevel: YearLevel | null;
  block: Block | null;
  email: string;
  avatarUrl?: string;
  registeredAt: string;
  status?: 'registered' | 'confirmed' | 'released' | 'cancelled';
  confirmedAt?: string | null;
  attendanceAckAt?: string | null;
  /** Local projection used to preserve a student's evaluation completion after reload. */
  evaluationSubmittedAt?: string | null;
  /** Set when an officer removed the student. The row is kept for the record. */
  removal: RegistrationRemoval | null;
}

// ---- Attendance ledger -----------------------------------------------------------

export type LedgerKind = 'time_in' | 'time_out' | 'correction';
export type ScanMethod = 'qr' | 'manual' | 'webinar_proof' | 'correction';

/** Values an org client may submit; the server chooses the attendance kind and timestamp. */
export interface RecordOrgScanInput {
  seminarId: string;
  studentId: string;
  method: 'manual';
  idempotencyKey: string;
  reason?: string;
}

export interface RecordOrgChallengeScanInput {
  seminarId: string;
  challenge: string;
  idempotencyKey: string;
  kind: 'time_in' | 'time_out';
}

export interface ScannedStudentIdentity {
  studentId: string;
  firstName: string;
  lastName: string;
  middleInitial: string;
  program: Program | null;
  yearLevel: YearLevel | null;
  block: Block | null;
  avatarUrl?: string;
}

export interface RecordOrgScanResult {
  entry: ScanLedgerEntry;
  student: ScannedStudentIdentity;
}

/**
 * One line of the attendance ledger. The ledger is append-only: an entry is never edited or deleted.
 * A correction is a new entry of kind "correction" that names the punch it replaces (target) and
 * the earlier entry it answers (correctsEntryId), with a justification and the acting officer.
 */
export interface ScanLedgerEntry {
  id: string;
  seminarId: string;
  studentId: string;
  kind: LedgerKind;
  /** The time the entry records, ISO 8601. For a correction, the corrected time. */
  at: string;
  method: ScanMethod;
  /** Required for a manual entry and for a correction. */
  reason?: string;
  /** Set only when kind is "correction". */
  target?: 'time_in' | 'time_out';
  correctsEntryId?: string;
  officerId: string;
  officerName: string;
  /** Optional client-reported submission time for audit context; never used as attendance time. */
  clientTimestamp?: string;
}

// ---- Certificates ----------------------------------------------------------------

export const CERTIFICATE_CANVAS_WIDTH = 1920;
export const CERTIFICATE_CANVAS_HEIGHT = 1080;

export type NameBoxAlign = 'left' | 'center' | 'right';
export type NameTextTransform = 'sentence' | 'lowercase' | 'uppercase' | 'capitalize';

/** Position and size are pixels on a 1920 by 1080 canvas. */
export interface NameBox {
  x: number;
  y: number;
  width: number;
  height: number;
  fontFamily: string;
  fontSize: number;
    /** Optional line height in canvas pixels. */
    lineHeight?: number;
  fontWeight: 400 | 700;
  italic?: boolean;
  underline?: boolean;
  opacity?: number;
  textTransform?: NameTextTransform;
  align: NameBoxAlign;
  /** Six digit hex with a leading hash, for example #1B365D. */
  color: string;
}

export interface CertificateTemplate {
  /** Address of the background image. */
  backgroundUrl: string;
  nameBox: NameBox;
  /** Custom pixel dimensions for the certificate canvas. */
  canvasWidth?: number;
  canvasHeight?: number;
  /** Optional, movable certificate QR code placement. */
  qrCodeBox?: Pick<NameBox, 'x' | 'y' | 'width' | 'height'>;
  updatedAt: string;
}

export type CertificateState = 'waiting' | 'blocked' | 'issued';

/** What the officer sees for one student. The state comes from the eligibility rule, with the reason. */
export interface CertificateRecord {
  id: string;
  seminarId: string;
  studentId: string;
  state: CertificateState;
  reason: string;
  issuedAt?: string;
  serial?: string;
}

export type OverrideStatus = 'pending' | 'approved' | 'rejected';

/** Officers cannot override eligibility. They ask, and an adviser decides. */
export interface OverrideRequest {
  id: string;
  seminarId: string;
  studentId: string;
  requestedByOfficerId: string;
  requestedByName: string;
  directiveReference: string;
  reason: string;
  requestedAt: string;
  status: OverrideStatus;
  decidedByAdviserId?: string;
  decidedAt?: string;
  decisionNote?: string;
}

// ---- Evaluation authoring and results --------------------------------------------

/**
 * Extends the student survey question types with checkbox choice. A checkbox answer is stored in the
 * existing string answer as a JSON array of option values. The student evaluation form cannot show this
 * type yet; the builder phase adds that.
 */
export interface CheckboxQuestion {
  id: string;
  type: 'checkbox';
  prompt: string;
  help?: string;
  required: boolean;
  columns: 1 | 2;
  options: SurveyOption[];
}

export type AuthoredQuestion = SurveyQuestion | CheckboxQuestion;

/** A section is a titled group of questions. Adding a section in the builder adds an item here. */
export interface AuthoredSection {
  id: string;
  title: string;
  description?: string;
  questions: AuthoredQuestion[];
}

export interface AuthoredSurvey {
  id: string;
  /** Changes whenever the questions change, so saved student drafts for an older survey are dropped. */
  version: number;
  seminarId: string;
  title: string;
  instructions: string;
  sections: AuthoredSection[];
}

/** Organization response reads omit timing and identity clues; the opaque ID is used only for paging. */
export interface SurveyResponse {
  id: string;
  seminarId: string;
  surveyId: string;
  surveyVersion: number;
  answers: EvaluationAnswers;
}

export interface OptionCount {
  value: string;
  label: string;
  count: number;
  /** 0 to 100, rounded. */
  percent: number;
}

export interface QuestionAggregate {
  questionId: string;
  prompt: string;
  type: AuthoredQuestion['type'];
  responseCount: number;
  /** Present for scale and rating questions. */
  mean?: number;
  /** Present for choice, checkbox, scale, and rating questions. */
  distribution?: OptionCount[];
  /** Present for paragraph questions. */
  comments?: string[];
}

export interface SurveyAggregate {
  seminarId: string;
  surveyId: string;
  surveyVersion: number;
  responseCount: number;
  /** Students who attended and were asked to respond. */
  eligibleCount: number;
  /** 0 to 100, rounded. */
  completionRate: number;
  questions: QuestionAggregate[];
}

/** Read model used by the seminar details dashboard. */
export interface OrgSeminarEvaluationData {
  survey: AuthoredSurvey | null;
  surveyVersions: AuthoredSurvey[];
  aggregates: SurveyAggregate[];
  responses: CursorPage<SurveyResponse>;
}

/** Read model used by the seminar certificate dashboard. */
export interface OrgSeminarCertificateData {
  template: CertificateTemplate | null;
  records: CertificateRecord[];
  overrideRequests: OverrideRequest[];
}

// ---- Listings --------------------------------------------------------------------

/** Everything the org lists show: published seminars and unpublished drafts of the officer's organization. */
export interface OrgSeminarListing {
  seminars: OrgSeminar[];
  drafts: SeminarDraft[];
}

/** Separate cursors keep published seminars and drafts independently pageable. */
export interface OrgSeminarListingRequest {
  seminars?: CursorPageRequest;
  drafts?: CursorPageRequest;
}

/** Organization listing pages preserve the published and draft collections as separate read models. */
export interface OrgSeminarListingPage {
  seminars: CursorPage<OrgSeminar>;
  drafts: CursorPage<SeminarDraft>;
}

// ---- Adviser oversight read models -----------------------------------------------

export interface AdviserSeminarMetrics {
  registrationCount: number;
  confirmedCount: number;
  timeInCount: number;
  completedCount: number;
  evaluationCount: number;
  issuedCertificateCount: number;
  attendanceRate: number | null;
}

export interface AdviserSeminarDashboardItem {
  seminar: OrgSeminar;
  metrics: AdviserSeminarMetrics;
}

export type AdviserAuditActionKey =
  | 'request'
  | 'approved'
  | 'rejected'
  | 'appointed'
  | 'draft'
  | 'corrected'
  | 'cert_regenerated'
  | 'cancelled';

export interface AdviserAuditEvent {
  id: string;
  at: string;
  actionKey: AdviserAuditActionKey;
  action: string;
  actor: string;
  role: string;
  target: string;
  targetId: string;
  context: string;
  reason: string;
}

export interface AdviserAuditEventsRequest extends CursorPageRequest {
  actionKey?: string;
  from?: string;
  through?: string;
}
