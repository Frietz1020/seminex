import { Link } from 'react-router-dom';
import { api } from '../../../api/client';
import type { OrgSeminar } from '../../../api/client';
import { Icon } from '../../../components/ui/Icon';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';
import { WebinarProofReview } from '../components/WebinarProofReview';
import { orgActionPrimary as actionPrimary, orgActionTonal as actionTonal } from '../orgActionStyles';
import { dateTime, getAttendance } from '../seminarDetailsHelpers';

interface OrgAttendanceTabProps {
  seminar: OrgSeminar;
  now: number;
  canWrite?: boolean;
}

export function OrgAttendanceTab({ seminar, now, canWrite = true }: OrgAttendanceTabProps) {
  const roster = useResource(() => api.listOrgRoster(seminar.id), `org-roster-${seminar.id}`, (items) => items.length === 0);
  const ledger = useResource(() => api.listLedger(seminar.id), `org-ledger-${seminar.id}`, (items) => items.length === 0);

  const attendees = roster.state.status === 'success' ? roster.state.data : [];
  const ledgerEntries = ledger.state.status === 'success' ? ledger.state.data : [];
  const attendance = getAttendance(attendees, ledgerEntries, seminar, now);

  return (
    <div id="panel-attendance" role="tabpanel" aria-labelledby="tab-attendance" className="flex flex-col gap-space-lg">
      <section
        className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg"
        aria-labelledby="attendance-summary"
      >
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          <div>
            <h2 id="attendance-summary" className="font-headline-sm text-headline-sm text-on-surface">
              Attendance &amp; scanner
            </h2>
          </div>
          {canWrite && seminar.seminarType !== 'webinar' && (
            <Link to={`/org/my-seminars/${seminar.id}/scanner`} className={actionPrimary}>
              <Icon name="qr_code_scanner" size={18} />
              Open scanner
            </Link>
          )}
        </div>
        <div className="grid divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-card tabular-nums sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
          <article className="p-space-md">
            <p className="font-caption text-caption text-text-secondary">Timed in</p>
            <p className="mt-1 font-headline-md text-headline-md text-on-surface">
              {attendance.timeIn}
              <span className="font-body-sm text-body-sm text-text-secondary"> / {attendance.registered}</span>
            </p>
            <p className="font-caption text-caption text-text-secondary">
              {attendance.registered ? Math.round((attendance.timeIn / attendance.registered) * 100) : 0}% of registered
            </p>
          </article>
          <article className="p-space-md">
            <p className="font-caption text-caption text-text-secondary">Timed out</p>
            <p className="mt-1 font-headline-md text-headline-md text-on-surface">{attendance.completed}</p>
            <p className="font-caption text-caption text-text-secondary">Recorded check-outs</p>
          </article>
          <article className="p-space-md">
            <p className="font-caption text-caption text-status-available">Meets minimum attendance</p>
            <p className="mt-1 font-headline-md text-headline-md text-status-available">{attendance.meets} students</p>
            <p className="font-caption text-caption text-text-secondary">
              Requirement: {seminar.requiredAttendancePercent}% ({attendance.required} minutes)
            </p>
          </article>
        </div>
        <ProgressBar
          value={attendance.timeIn}
          max={attendance.registered}
          label={`${attendance.timeIn} of ${attendance.registered} registered students have a time-in record`}
        />
      </section>

      {seminar.seminarType === 'webinar' && (
        <WebinarProofReview seminarId={seminar.id} roster={attendees} readOnly={!canWrite} onReviewed={() => ledger.reload()} />
      )}

      <div className="grid grid-cols-1 items-start gap-space-lg xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section
          className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg"
          aria-labelledby="attendance-roster-heading"
        >
          <div className="flex flex-wrap items-end justify-between gap-space-sm">
            <div>
              <h2 id="attendance-roster-heading" className="font-headline-sm text-headline-sm text-on-surface">
                Attendance verification
              </h2>
              <p className="mt-1 font-body-sm text-body-sm text-text-secondary">
                Attendance time is calculated from saved time-in and time-out ledger entries.
              </p>
            </div>
            <span className="rounded-lg bg-surface-container-low px-3 py-1 font-label-sm text-label-sm tabular-nums text-text-secondary">
              Minimum: {seminar.requiredAttendancePercent}%
            </span>
          </div>
          {roster.state.status === 'success' && roster.state.data.filter((student) => !student.removal).length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-border-subtle">
              <table className="w-full border-collapse text-left">
                <thead className="bg-surface-container-low font-caption text-caption text-text-secondary">
                  <tr>
                    <th className="px-space-md py-space-md">Participant</th>
                    <th className="px-space-md py-space-md">Time-in/out</th>
                    <th className="px-space-md py-space-md">Attendance time</th>
                    <th className="px-space-md py-space-md">Requirement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {attendance.rows.slice(0, 100).map(({ student, minutes }) => {
                    const duration = Math.max(1, (Date.parse(seminar.endsAt) - Date.parse(seminar.startsAt)) / 60000);
                    const percent = Math.min(100, Math.round((minutes / duration) * 100));
                    const last = ledgerEntries
                      .filter((entry) => entry.studentId === student.studentId && entry.kind !== 'correction')
                      .sort((a, b) => b.at.localeCompare(a.at))[0];
                    const qualifies = minutes >= attendance.required;
                    return (
                      <tr key={student.id}>
                        <td className="px-space-md py-space-md">
                          <p className="font-body-sm-medium text-body-sm-medium text-on-surface">
                            {student.firstName} {student.lastName}
                          </p>
                          <p className="font-caption text-caption tabular-nums text-text-secondary">{student.studentId}</p>
                        </td>
                        <td className="px-space-md py-space-md">
                          <span
                            className={`inline-flex items-center gap-1.5 font-label-sm text-label-sm ${
                              last ? 'text-status-available' : 'text-text-secondary'
                            }`}
                          >
                            <Icon name={last?.kind === 'time_out' ? 'check_circle' : 'schedule'} size={16} />
                            {last?.kind === 'time_out'
                              ? 'Time-out recorded'
                              : last?.kind === 'time_in'
                                ? 'Time-in recorded'
                                : 'No scan yet'}
                          </span>
                        </td>
                        <td className="px-space-md py-space-md tabular-nums">
                          <p className="font-body-sm-medium text-body-sm-medium text-on-surface">
                            {Math.floor(minutes / 60)}h {minutes % 60}m
                          </p>
                          <div className="mt-1 w-40">
                            <ProgressBar
                              value={percent}
                              max={100}
                              label={`${percent}% attendance for ${student.firstName} ${student.lastName}`}
                            />
                          </div>
                        </td>
                        <td className="px-space-md py-space-md">
                          <span
                            className={`rounded-md px-2.5 py-1 font-label-sm text-label-sm ${
                              qualifies
                                ? 'bg-status-available-container text-status-available'
                                : 'bg-surface-container-high text-text-secondary'
                            }`}
                          >
                            {qualifies ? 'Attendance met' : 'Below threshold'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : roster.state.status === 'loading' ? (
            <LoadingRegion label="Loading attendance roster">
              <Skeleton className="h-40 rounded-lg" />
            </LoadingRegion>
          ) : (
            <StateMessage icon="group_off" title="No attendance roster available">
              Registered participants will appear here.
            </StateMessage>
          )}
        </section>

        <section
          className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg"
          aria-labelledby="ledger-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="ledger-heading" className="font-headline-sm text-headline-sm text-on-surface">
                Collegiate attendance ledger
              </h2>
              <p className="mt-1 font-body-sm text-body-sm text-text-secondary">
                Saved check-in, check-out, correction, and sync details for this seminar.
              </p>
            </div>
            {canWrite && seminar.seminarType !== 'webinar' && (
              <Link to={`/org/my-seminars/${seminar.id}/scanner`} className={actionTonal}>
                <Icon name="qr_code_scanner" size={18} />
                Launch scanner
              </Link>
            )}
          </div>
          {ledger.state.status === 'loading' && (
            <LoadingRegion label="Loading attendance ledger">
              <Skeleton className="h-36 rounded-lg" />
            </LoadingRegion>
          )}
          {ledger.state.status === 'error' && (
            <StateMessage
              role="alert"
              icon="sync_problem"
              title="Attendance ledger could not be loaded"
              action={<RetryButton onClick={ledger.reload} />}
            >
              Try again when connected.
            </StateMessage>
          )}
          {ledger.state.status === 'empty' && (
            <StateMessage icon="fact_check" title="No attendance scans recorded">
              Use the scanner to record student time-in and time-out events.
            </StateMessage>
          )}
          {ledger.state.status === 'success' && (
            <div className="flex flex-col gap-space-sm">
              {ledger.state.data.slice(0, 100).map((entry) => (
                <article
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-space-md rounded-xl bg-surface-container-low p-space-md"
                >
                  <div className="min-w-0">
                    <p className="font-body-sm-medium text-body-sm-medium tabular-nums text-on-surface">
                      {entry.studentId}, <span className="capitalize">{entry.kind.replace('_', ' ')}</span>
                    </p>
                    <p className="mt-1 font-caption text-caption tabular-nums text-text-secondary">
                      {dateTime(entry.at)}, {entry.method}
                      {entry.reason ? `, ${entry.reason}` : ''}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-label-sm text-label-sm text-status-available">
                    <Icon name="verified" size={16} />
                    Recorded
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
