import { api } from '../../api/client';
import type {
  ApiResult,
  AuthoredSurvey,
  OrgRegistration,
  OrgSeminar,
  OrgSeminarCertificateData,
  ScanLedgerEntry,
} from '../../api/client';
import { exportTable, type ExportFormat } from '../../shared/exportTable';
import { richTextToPlainText } from '../evaluation/richText';

export const dateTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(value));

export const registrationDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));

export function getAttendance(roster: OrgRegistration[], ledger: ScanLedgerEntry[], seminar: OrgSeminar, now: number) {
  const minutes = (studentId: string) => {
    const entries = ledger
      .filter((entry) => entry.studentId === studentId && entry.kind !== 'correction')
      .sort((a, b) => a.at.localeCompare(b.at));
    let lastIn: number | null = null;
    let total = 0;
    for (const entry of entries) {
      if (entry.kind === 'time_in') lastIn = Date.parse(entry.at);
      if (entry.kind === 'time_out' && lastIn !== null) {
        total += Math.max(0, Date.parse(entry.at) - lastIn);
        lastIn = null;
      }
    }
    if (lastIn !== null) total += Math.max(0, Math.min(now, Date.parse(seminar.endsAt)) - lastIn);
    return Math.floor(total / 60_000);
  };
  const valid = roster.filter((student) => !student.removal && student.status !== 'released' && student.status !== 'cancelled');
  const activeStudentIds = new Set(valid.map((student) => student.studentId));
  const rows = valid.map((student) => ({ student, minutes: minutes(student.studentId) }));
  const timeIn = new Set(
    ledger
      .filter((entry) => entry.kind === 'time_in' && activeStudentIds.has(entry.studentId))
      .map((entry) => entry.studentId),
  ).size;
  const completed = new Set(
    ledger
      .filter((entry) => entry.kind === 'time_out' && activeStudentIds.has(entry.studentId))
      .map((entry) => entry.studentId),
  ).size;
  const duration = Math.max(1, (Date.parse(seminar.endsAt) - Date.parse(seminar.startsAt)) / 60_000);
  const required = Math.ceil((duration * seminar.requiredAttendancePercent) / 100);
  return {
    rows,
    registered: valid.length,
    timeIn,
    completed,
    meets: rows.filter((row) => row.minutes >= required).length,
    required,
  };
}

export function exportRegistrations(seminar: OrgSeminar, rows: OrgRegistration[], format: ExportFormat) {
  exportTable(
    `${seminar.reference}-registrations`,
    [
      ['Student name', 'Student ID', 'Email', 'Program', 'Year level', 'Block', 'Registered on', 'Status'],
      ...rows.map((row) => [
        `${row.firstName} ${row.middleInitial ? `${row.middleInitial}. ` : ''}${row.lastName}`,
        row.studentId,
        row.email,
        row.program,
        row.yearLevel,
        row.block,
        row.registeredAt,
        row.removal ? 'Removed' : 'Registered',
      ]),
    ],
    format,
    'Registrations',
  );
}

export async function exportEvaluationResponses(
  seminar: OrgSeminar,
  seminarId: string,
  format: ExportFormat,
): Promise<ApiResult<void>> {
  const firstPage = await api.getOrgSeminarEvaluation(seminarId, { pageSize: 100 });
  if (!firstPage.ok) return firstPage;
  const data = firstPage.data;
  const responses = [...data.responses.items];
  let cursor = data.responses.nextCursor;
  while (cursor) {
    const result = await api.getOrgSeminarEvaluation(seminarId, { cursor, pageSize: 100 });
    if (!result.ok) return result;
    responses.push(...result.data.responses.items);
    cursor = result.data.responses.nextCursor;
  }
  const questions = data.surveyVersions.flatMap((survey) =>
    survey.sections.flatMap((section) => section.questions.map((question) => ({ survey, question }))),
  );
  const questionLabel = (survey: AuthoredSurvey, question: { id: string; prompt: string }) =>
    `v${survey.version}: ${richTextToPlainText(question.prompt)}`;
  exportTable(
    `${seminar.reference}-evaluation-responses`,
    [
      ['Response', ...questions.map(({ survey, question }) => questionLabel(survey, question))],
      ...responses.map((response) => [
        'Anonymous response',
        ...questions.map(({ survey, question }) =>
          survey.id === response.surveyId && survey.version === response.surveyVersion ? response.answers[question.id] ?? '' : '',
        ),
      ]),
    ],
    format,
    'Evaluation Responses',
  );
  return { ok: true, data: undefined };
}

export function exportCertificateRecords(
  seminar: OrgSeminar,
  records: OrgSeminarCertificateData,
  roster: OrgRegistration[],
  format: ExportFormat,
) {
  const names = new Map(roster.map((student) => [student.studentId, `${student.firstName} ${student.lastName}`]));
  exportTable(
    `${seminar.reference}-certificate-eligibility`,
    [
      ['Student name', 'Student ID', 'Eligibility', 'Reason', 'Certificate serial', 'Issued on'],
      ...records.records.map((record) => [
        names.get(record.studentId) ?? 'Participant',
        record.studentId,
        record.state,
        record.reason,
        record.serial ?? '',
        record.issuedAt ?? '',
      ]),
    ],
    format,
    'Certificates',
  );
}
