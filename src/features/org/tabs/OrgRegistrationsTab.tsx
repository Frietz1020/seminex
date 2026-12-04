import { useState } from 'react';
import { api } from '../../../api/client';
import type { OrgSeminar } from '../../../api/client';
import { ExportMenu } from '../../../components/ui/ExportMenu';
import { Icon } from '../../../components/ui/Icon';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';
import { RegistrationRows } from '../components/RegistrationRows';
import { exportRegistrations, getAttendance } from '../seminarDetailsHelpers';

type RegistrationFilter = 'all' | 'registered' | 'removed';

const REGISTRATION_FILTERS: Array<{ value: RegistrationFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'registered', label: 'Registered' },
  { value: 'removed', label: 'Removed' },
];

interface OrgRegistrationsTabProps {
  seminar: OrgSeminar;
  now: number;
}

export function OrgRegistrationsTab({ seminar, now }: OrgRegistrationsTabProps) {
  const [rosterQuery, setRosterQuery] = useState('');
  const [registrationFilter, setRegistrationFilter] = useState<RegistrationFilter>('all');
  const roster = useResource(() => api.listOrgRoster(seminar.id), `org-roster-${seminar.id}`, (items) => items.length === 0);
  const ledger = useResource(() => api.listLedger(seminar.id), `org-ledger-${seminar.id}`, (items) => items.length === 0);

  const activeRows = roster.state.status === 'success' ? roster.state.data : [];
  const ledgerEntries = ledger.state.status === 'success' ? ledger.state.data : [];
  const attendance = getAttendance(activeRows, ledgerEntries, seminar, now);
  const filteredRows = activeRows.filter((row) => {
    const removed = Boolean(row.removal);
    const statusMatch = registrationFilter === 'all' || (registrationFilter === 'removed' ? removed : !removed);
    const textMatch = `${row.firstName} ${row.middleInitial} ${row.lastName} ${row.studentId} ${row.email} ${row.program} ${row.yearLevel} ${row.block}`
      .toLowerCase()
      .includes(rosterQuery.trim().toLowerCase());
    return statusMatch && textMatch;
  });
  const removedCount = activeRows.filter((row) => Boolean(row.removal)).length;
  const confirmedCount = activeRows.filter(
    (row) => !row.removal && (row.status === 'confirmed' || Boolean(row.confirmedAt) || row.status === undefined),
  ).length;
  const unconfirmedCount = activeRows.filter((row) => !row.removal && row.status === 'registered' && !row.confirmedAt).length;
  const releasedCount = activeRows.filter((row) => !row.removal && row.status === 'released').length;
  const registrationCounts: Record<RegistrationFilter, number> = {
    all: activeRows.length,
    registered: activeRows.length - removedCount,
    removed: removedCount,
  };

  return (
    <section
      id="panel-registrations"
      role="tabpanel"
      aria-labelledby="tab-registrations"
      className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg"
    >
      <div className="flex flex-wrap items-end justify-between gap-space-sm">
        <div>
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Registrations</h2>
          <p className="mt-1 font-body-sm text-body-sm tabular-nums text-text-secondary">
            {attendance.registered} active registrations · capacity {seminar.capacity}
          </p>
        </div>
        <ExportMenu
          label="Export visible"
          disabled={!filteredRows.length}
          onExport={(format) => exportRegistrations(seminar, filteredRows, format)}
        />
      </div>
      <div className="grid gap-space-sm rounded-xl bg-surface-container-low p-space-md tabular-nums sm:grid-cols-3">
        <div>
          <p className="font-caption text-caption text-text-secondary">Confirmed</p>
          <p className="mt-1 font-headline-md text-headline-md text-status-available">{confirmedCount}</p>
        </div>
        <div>
          <p className="font-caption text-caption text-text-secondary">Unconfirmed</p>
          <p className="mt-1 font-headline-md text-headline-md text-on-surface">{unconfirmedCount}</p>
        </div>
        <div>
          <p className="font-caption text-caption text-text-secondary">Released</p>
          <p className="mt-1 font-headline-md text-headline-md text-danger">{releasedCount}</p>
        </div>
      </div>
      <div className="grid gap-space-md rounded-xl bg-surface-container-low p-space-md tabular-nums sm:grid-cols-3">
        <div>
          <p className="font-caption text-caption text-text-secondary">Active registrations</p>
          <p className="mt-1 font-headline-md text-headline-md text-on-surface">{attendance.registered}</p>
        </div>
        <div>
          <p className="font-caption text-caption text-text-secondary">Removed</p>
          <p className="mt-1 font-headline-md text-headline-md text-on-surface">{removedCount}</p>
        </div>
        <div>
          <p className="font-caption text-caption text-text-secondary">Seats available</p>
          <p className="mt-1 font-headline-md text-headline-md text-primary">
            {Math.max(0, seminar.capacity - (seminar.registeredCount ?? 0))}
          </p>
        </div>
      </div>
      {seminar.registrationClosed && (
        <aside role="status" className="flex items-start gap-space-sm rounded-xl bg-surface-container-highest p-space-md">
          <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-secondary" />
          <p className="font-body-sm text-body-sm text-text-secondary">
            Registration for this seminar is closed. Existing records are still available for review.
          </p>
        </aside>
      )}
      <div className="flex flex-col gap-space-md lg:flex-row lg:items-center lg:justify-between">
        <form role="search" onSubmit={(event) => event.preventDefault()} className="relative min-w-0 flex-1 lg:max-w-md">
          <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            aria-label="Search registrations"
            type="search"
            value={rosterQuery}
            onChange={(event) => setRosterQuery(event.target.value)}
            placeholder="Search name, student ID, email, or program…"
            className="h-12 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest pl-10 pr-3 font-body-sm text-body-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </form>
        <div
          role="group"
          aria-label="Filter registrations"
          className="flex items-center gap-1 overflow-x-auto rounded-xl bg-surface-container-high p-1.5"
        >
          {REGISTRATION_FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={registrationFilter === item.value}
              onClick={() => setRegistrationFilter(item.value)}
              className={`min-h-11 shrink-0 rounded-xl px-space-md font-body-sm-medium text-body-sm-medium tabular-nums ${
                registrationFilter === item.value
                  ? 'bg-surface-container-lowest text-primary shadow-card'
                  : 'text-text-secondary hover:bg-surface-container-highest'
              }`}
            >
              {item.label} ({registrationCounts[item.value]})
            </button>
          ))}
        </div>
      </div>
      {roster.state.status === 'loading' && (
        <LoadingRegion label="Loading registered students">
          <Skeleton className="h-44 rounded-lg" />
        </LoadingRegion>
      )}
      {roster.state.status === 'error' && (
        <StateMessage role="alert" icon="info" title="Roster could not be loaded" action={<RetryButton onClick={roster.reload} />}>
          Registration details are temporarily unavailable.
        </StateMessage>
      )}
      {roster.state.status === 'empty' && (
        <StateMessage icon="group_off" title="No registrations yet">
          Student registrations will appear here.
        </StateMessage>
      )}
      {roster.state.status === 'success' &&
        (filteredRows.length ? (
          <>
            <p className="font-caption text-caption tabular-nums text-text-secondary">
              Showing {filteredRows.length} of {activeRows.length} registration records
            </p>
            <RegistrationRows rows={filteredRows} ledger={ledgerEntries} />
          </>
        ) : (
          <StateMessage icon="search_off" title="No registrations match these filters">
            Try a different search or status.
          </StateMessage>
        ))}
    </section>
  );
}
