import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { OrgSeminar } from '../../../api/client';
import { Dialog } from '../../../components/ui/Dialog';
import { Icon } from '../../../components/ui/Icon';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { orgActionPrimary as actionPrimary, orgActionTonal as actionTonal } from '../orgActionStyles';
import type { getOrgLifecycle } from '../seminarStatus';
import { OrgStatusBadge } from './OrgStatusBadge';

interface OrgSeminarHeaderProps {
  seminar: OrgSeminar;
  status: ReturnType<typeof getOrgLifecycle>;
  canWrite?: boolean;
  editing: boolean;
  editError: boolean;
  archiving: boolean;
  archiveError: boolean;
  onOpenEditor: () => Promise<void>;
  onArchiveSeminar: () => Promise<void>;
  onClearArchiveError: () => void;
}

export function OrgSeminarHeader({
  seminar,
  status,
  canWrite = true,
  editing,
  editError,
  archiving,
  archiveError,
  onOpenEditor,
  onArchiveSeminar,
  onClearArchiveError,
}: OrgSeminarHeaderProps) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);
  const keepSeminarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!actionsOpen) return;
    function handlePointerDown(event: MouseEvent) {
      if (!menuContainerRef.current?.contains(event.target as Node)) {
        setActionsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setActionsOpen(false);
        actionsButtonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionsOpen]);

  return (
    <>
      {archiveError && (
        <p role="alert" className="mb-space-md rounded-lg border border-danger-soft bg-danger-surface p-space-md text-danger-ink">
          Seminar could not be archived. Your participant and certificate records are unchanged.
        </p>
      )}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 font-caption text-caption text-text-secondary">
        <Link to="/org/my-seminars" className="inline-flex min-h-11 items-center hover:text-primary">
          My Seminars
        </Link>
        <Icon name="chevron_right" size={16} />
        <span className="tabular-nums">{seminar.reference}</span>
      </nav>

      <header className="flex flex-col gap-space-md sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-headline-xl text-headline-xl-mobile text-primary md:text-headline-xl">{seminar.title}</h1>
        </div>
        {canWrite && (
          <div ref={menuContainerRef} className="relative">
            <button
              ref={actionsButtonRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={actionsOpen}
              onClick={() => setActionsOpen((open) => !open)}
              className={actionTonal}
            >
              <Icon name="more_vert" size={18} />
              Actions
              <Icon name="unfold_more" size={16} />
            </button>
            {actionsOpen && (
              <div
                role="menu"
                className="absolute right-0 z-20 mt-2 flex w-60 flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-card p-1 shadow-overlay"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={editing || status === 'finished' || status === 'cancelled' || seminar.publicationStatus === 'archived'}
                  onClick={() => {
                    setActionsOpen(false);
                    void onOpenEditor();
                  }}
                  className="flex min-h-11 items-center gap-2 rounded-lg px-space-md text-left font-body-sm-medium text-body-sm-medium text-on-surface hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Icon name="edit" size={18} />
                  {editing ? 'Opening editor…' : 'Edit seminar'}
                </button>
                {seminar.publicationStatus === 'published' && (
                  <>
                    <div className="my-1 border-t border-border-subtle" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsOpen(false);
                        setConfirmArchive(true);
                        onClearArchiveError();
                      }}
                      className="flex min-h-11 items-center gap-2 rounded-lg px-space-md text-left font-body-sm-medium text-body-sm-medium text-danger hover:bg-danger-surface"
                    >
                      <Icon name="history" size={18} />
                      Archive seminar
                    </button>
                  </>
                )}
                <div className="my-1 border-t border-border-subtle" />
                {[
                  { icon: 'event' as const, label: 'Duplicate seminar' },
                  { icon: 'lock' as const, label: 'Close registration' },
                  { icon: 'event_busy' as const, label: 'End seminar now' },
                  { icon: 'close' as const, label: 'Cancel seminar' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled
                    title="This action will be available when the organization backend supports it."
                    className="flex min-h-11 items-center gap-2 rounded-lg px-space-md text-left font-body-sm text-body-sm text-text-subtle disabled:cursor-not-allowed"
                  >
                    <Icon name={item.icon} size={18} />
                    {item.label}
                    <span className="ml-auto font-caption text-caption">Unavailable</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </header>
      {editError && (
        <p role="alert" className="rounded-xl border border-danger-soft bg-danger-surface p-space-md font-body-sm text-body-sm text-danger-ink">
          The seminar editor could not be opened. Try again.
        </p>
      )}

      <section
        aria-label="Seminar cover"
        className="grid grid-cols-1 overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)]"
      >
        <div className="relative aspect-video w-full overflow-hidden bg-inverse-surface">
          {seminar.imageUrl ? (
            <img src={seminar.imageUrl} alt={seminar.title} className="h-full w-full object-cover" />
          ) : (
            <div aria-hidden="true" className="flex h-full w-full items-center justify-center">
              <Icon name="event_available" size={56} className="text-white/25" />
            </div>
          )}
        </div>
        <div className="flex flex-col justify-between gap-space-md p-space-lg md:p-space-xl">
          <div className="flex flex-col gap-space-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <OrgStatusBadge status={status} />
              <span className="rounded-md bg-surface-container-low px-2.5 py-1 font-caption text-caption tabular-nums text-text-secondary">
                {seminar.reference}
              </span>
            </div>
            <h2 className="font-headline-lg text-headline-lg text-on-surface">{seminar.title}</h2>
            <p className="font-body-sm text-body-sm text-text-secondary">
              {seminar.speaker.role ? `${seminar.speaker.name}, ${seminar.speaker.role}` : seminar.speaker.name}
            </p>
            {(seminar.department || seminar.topics.length > 0) && (
              <div className="mt-1 flex flex-wrap gap-2">
                {seminar.department && (
                  <span className="rounded-md bg-surface-container-low px-2.5 py-1 font-label-sm text-label-sm text-text-secondary">
                    {seminar.department}
                  </span>
                )}
                {seminar.topics.slice(0, 3).map((topic) => (
                  <span key={topic} className="rounded-md bg-surface-container-low px-2.5 py-1 font-label-sm text-label-sm text-text-secondary">
                    {topic}
                  </span>
                ))}
              </div>
            )}
          </div>
          {canWrite && seminar.seminarType !== 'webinar' && (
            <div className="flex flex-wrap items-center gap-space-sm pt-2">
              <Link to={`/org/my-seminars/${seminar.id}/scanner`} className={actionPrimary}>
                <Icon name="qr_code_scanner" size={20} />
                Launch check-in scanner
              </Link>
            </div>
          )}
        </div>
      </section>

      <section aria-label="Seminar summary" className="grid gap-space-sm tabular-nums sm:grid-cols-2 xl:grid-cols-4">
        <article className="flex items-center gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-primary">
            <Icon name="calendar_today" size={20} />
          </span>
          <div className="min-w-0">
            <p className="font-caption text-caption text-text-secondary">Date</p>
            <p className="font-body-sm-medium text-body-sm-medium text-on-surface">
              {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(seminar.startsAt))}
            </p>
          </div>
        </article>
        <article className="flex items-center gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-primary">
            <Icon name="schedule" size={20} />
          </span>
          <div className="min-w-0">
            <p className="font-caption text-caption text-text-secondary">Time</p>
            <p className="font-body-sm-medium text-body-sm-medium text-on-surface">
              {new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(seminar.startsAt))} –{' '}
              {new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(seminar.endsAt))}
            </p>
          </div>
        </article>
        <article className="flex items-center gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-primary">
            <Icon name="meeting_room" size={20} />
          </span>
          <div className="min-w-0">
            <p className="font-caption text-caption text-text-secondary">Venue</p>
            <p className="truncate font-body-sm-medium text-body-sm-medium text-on-surface">{seminar.venue}</p>
          </div>
        </article>
        <article className="flex flex-col justify-center gap-1 rounded-xl border border-border-subtle bg-surface-card p-space-md">
          <div className="flex items-center justify-between gap-2">
            <p className="font-caption text-caption text-text-secondary">Registrations</p>
            <p className="font-body-sm-medium text-body-sm-medium text-primary">
              {seminar.registeredCount ?? 0} of {seminar.capacity}{' '}
              <span className="text-text-secondary">
                ({seminar.capacity ? Math.round(((seminar.registeredCount ?? 0) / seminar.capacity) * 100) : 0}%)
              </span>
            </p>
          </div>
          <ProgressBar
            value={seminar.registeredCount ?? 0}
            max={seminar.capacity}
            label={`${seminar.title}: ${seminar.registeredCount ?? 0} of ${seminar.capacity} registrations`}
          />
          <div className="flex justify-between gap-2 font-caption text-caption text-text-secondary">
            <span>{Math.max(0, seminar.capacity - (seminar.registeredCount ?? 0))} slots remaining</span>
          </div>
        </article>
      </section>

      <Dialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title={`Archive ${seminar.title}?`}
        role="alertdialog"
        ariaDescribedBy="archive-seminar-copy"
        hideCloseButton
        preventClose={archiving}
        initialFocusRef={keepSeminarRef}
        className="max-w-md"
      >
        <p id="archive-seminar-copy" className="mt-space-sm font-body-sm text-body-sm text-text-secondary">
          This removes the seminar from the participant catalog and your active seminar list. Registrations, attendance, evaluation responses, certificate serials, and issued PDFs remain available in History.
        </p>
        <div className="mt-space-lg flex justify-end gap-space-sm">
          <button
            ref={keepSeminarRef}
            type="button"
            disabled={archiving}
            onClick={() => setConfirmArchive(false)}
            className={actionTonal}
          >
            Keep seminar
          </button>
          <button
            type="button"
            disabled={archiving}
            onClick={() => void onArchiveSeminar()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-danger px-4 font-body-sm-medium text-body-sm-medium text-on-error disabled:opacity-60"
          >
            {archiving ? 'Archiving…' : 'Archive seminar'}
          </button>
        </div>
      </Dialog>
    </>
  );
}
