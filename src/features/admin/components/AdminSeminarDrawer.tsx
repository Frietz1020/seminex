import { useEffect, useRef } from 'react';
import { api } from '../../../api/client';
import { Icon } from '../../../components/ui/Icon';
import { LoadingRegion, RetryButton, Skeleton } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';
import { getOrgLifecycle } from '../../org/seminarStatus';
import {
  attendanceStatus,
  attendanceThreshold,
} from '../attendanceStatus';
import {
  attendanceRate,
  fmtDateTime,
  statusClass,
  statusText,
  type SeminarRecord,
} from '../seminarDashboard';

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="font-label-sm text-label-sm text-text-secondary">{label}</p>
      <p className="mt-0.5 break-words font-body-sm-medium text-body-sm-medium text-on-surface">
        {value}
      </p>
    </div>
  );
}

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function AdminSeminarDrawer({
  record,
  now,
  onClose,
}: {
  record: SeminarRecord;
  now: number;
  onClose: () => void;
}) {
  const rate = attendanceRate(record);
  const threshold = attendanceThreshold(record.seminar.requiredAttendancePercent);
  const drawerRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const drawer = drawerRef.current;
      if (!drawer) return;
      const focusable = Array.from(drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el.getClientRects().length > 0,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey) {
        if (document.activeElement === first || !drawer.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !drawer.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, []);

  const ledger = useResource(
    () => api.listLedger(record.seminar.id),
    `admin-drawer-ledger-${record.seminar.id}`,
    (entries) => entries.length === 0,
  );

  return (
    <div
      className="fixed inset-0 z-[60] bg-inverse-surface/40 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="seminar-drawer-title"
        className="fixed inset-y-0 right-0 flex w-full max-w-xl flex-col overflow-y-auto overscroll-contain bg-surface-card shadow-overlay"
      >
        <header className="flex items-start justify-between gap-space-md bg-surface-container-low p-space-lg">
          <div>
            <div className="mb-1 flex items-center gap-space-sm">
              <span
                className={`rounded-full px-2 py-0.5 font-label-sm text-label-sm ${
                  statusClass[getOrgLifecycle(record.seminar, now)]
                }`}
              >
                {statusText[getOrgLifecycle(record.seminar, now)]}
              </span>
              <span className="font-label-sm text-label-sm tabular-nums text-text-secondary">
                {record.seminar.reference}
              </span>
            </div>
            <h2
              id="seminar-drawer-title"
              className="font-headline-lg text-headline-lg text-primary"
            >
              {record.seminar.title}
            </h2>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close seminar overview"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-text-secondary hover:bg-surface-container"
          >
            <Icon name="close" size={22} />
          </button>
        </header>

        <div className="flex-1 space-y-space-lg p-space-lg tabular-nums">
          <section className="grid grid-cols-2 gap-space-sm rounded-xl bg-surface-container-low p-space-md">
            <Fact label="Date" value={fmtDateTime(record.seminar.startsAt)} />
            <Fact label="Venue" value={record.seminar.venue} />
            <Fact label="Speaker" value={record.seminar.speaker.name} />
            <Fact
              label="Registrations"
              value={`${record.metrics.registrationCount} / ${record.seminar.capacity}`}
            />
          </section>

          <section>
            <div className="mb-space-sm flex items-center justify-between">
              <h3 className="font-title-sm text-title-sm text-on-surface">
                Oversight status brief
              </h3>
              <span className="font-caption text-caption text-text-secondary">Read only</span>
            </div>
            <p className="rounded-xl bg-surface-container-low p-space-md font-body-sm text-body-sm text-text-secondary">
              {record.seminar.description || 'No seminar description was provided.'}
            </p>
            <div className="mt-space-sm flex flex-wrap gap-space-sm">
              <span className="rounded-lg bg-surface-container px-3 py-2 font-caption text-caption">
                Attendance: {rate === null ? 'No data' : `${rate}%`} · Required: {threshold}% (
                {attendanceStatus(rate, threshold)})
              </span>
              <span className="rounded-lg bg-surface-container px-3 py-2 font-caption text-caption">
                Certificates issued: {record.metrics.issuedCertificateCount}
              </span>
            </div>
          </section>

          <section>
            <h3 className="font-title-sm text-title-sm text-on-surface">
              Attendance scanner audit stream
            </h3>
            <p className="mb-space-sm font-caption text-caption text-text-secondary">
              Recorded scan events are shown as stored by the seminar system.
            </p>
            {ledger.state.status === 'loading' ? (
              <LoadingRegion label="Loading attendance scan records">
                <Skeleton className="h-24 rounded-xl" />
              </LoadingRegion>
            ) : ledger.state.status === 'error' ? (
              <div className="flex items-center justify-between gap-space-sm rounded-xl bg-surface-container-low p-space-md">
                <p className="font-body-sm text-body-sm text-text-secondary">
                  Attendance scan records could not be loaded.
                </p>
                <RetryButton onClick={ledger.reload} />
              </div>
            ) : ledger.state.status !== 'success' || ledger.state.data.length === 0 ? (
              <p className="rounded-xl bg-surface-container-low p-space-md font-body-sm text-body-sm text-text-secondary">
                No attendance scan records are available for this seminar.
              </p>
            ) : (
              <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
                {[...ledger.state.data]
                  .sort((a, b) =>
                    (b.clientTimestamp ?? b.at).localeCompare(a.clientTimestamp ?? a.at),
                  )
                  .map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-start justify-between gap-space-sm px-space-md py-space-sm"
                    >
                      <div>
                        <p className="font-body-sm-medium text-body-sm-medium text-on-surface">
                          {entry.kind.replace('_', ' ')} · {entry.studentId}
                        </p>
                        <p className="font-caption text-caption text-text-secondary">
                          {entry.officerName} · {entry.method.toUpperCase()}
                        </p>
                        {entry.reason && (
                          <p className="mt-1 font-caption text-caption text-text-secondary">
                            {entry.reason}
                          </p>
                        )}
                      </div>
                      <time className="shrink-0 font-caption text-caption text-text-secondary">
                        {fmtDateTime(entry.clientTimestamp ?? entry.at)}
                      </time>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        </div>

        <footer className="border-t border-border-subtle p-space-lg">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-surface-container py-2.5 font-body-sm-medium text-body-sm-medium text-on-surface hover:bg-surface-container-high"
          >
            Close overview
          </button>
        </footer>
      </aside>
    </div>
  );
}
