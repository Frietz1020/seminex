import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, type OrgSeminar, type SeminarDraft } from '../../../api/client';
import { PageContainer } from '../../../components/shell/PageContainer';
import { orgActionPrimary as actionPrimary, orgActionTonal as actionTonal } from '../orgActionStyles';
import { Dialog } from '../../../components/ui/Dialog';
import { Icon } from '../../../components/ui/Icon';
import { SelectMenu } from '../../../components/ui/SelectMenu';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useNow } from '../../../hooks/useNow';
import { useResource } from '../../../hooks/useResource';
import { canOrgMemberWrite } from '../../../data/positions';
import { useOptionalOrgIdentity } from '../../../session/OrgIdentityProvider';
import { getDraftReadiness } from '../readiness';
import { getOrgLifecycle } from '../seminarStatus';
import { OrgStatusBadge } from '../components/OrgStatusBadge';
import { ProgressBar } from '../../../components/ui/ProgressBar';

type View = 'all' | 'ongoing' | 'upcoming' | 'drafts';
type Sort = 'nearest' | 'az' | 'registrants';
type ExtraPages = {
  query: string;
  seminars: OrgSeminar[];
  drafts: SeminarDraft[];
  seminarCursor: string | null;
  draftCursor: string | null;
  seminarsExhausted: boolean;
  draftsExhausted: boolean;
  loadingSeminars: boolean;
  loadingDrafts: boolean;
  error: boolean;
};
const emptyExtraPages = (query: string): ExtraPages => ({
  query, seminars: [], drafts: [], seminarCursor: null, draftCursor: null,
  seminarsExhausted: false, draftsExhausted: false,
  loadingSeminars: false, loadingDrafts: false, error: false,
});
const FILTERS: Array<{ value: View; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'drafts', label: 'Drafts' },
];

function dateTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function matchesQuery(seminar: OrgSeminar, query: string) {
  return `${seminar.title} ${seminar.speaker.name} ${seminar.venue} ${seminar.reference} ${seminar.department}`.toLowerCase().includes(query.trim().toLowerCase());
}

function LiveAttendanceWidget({ seminar }: { seminar: OrgSeminar }) {
  const ledger = useResource(() => api.listLedger(seminar.id), `org-seminar-live-${seminar.id}`, (items) => items.length === 0);
  const entries = ledger.state.status === 'success' ? ledger.state.data : [];
  const ledgerAvailable = ledger.state.status === 'success' || ledger.state.status === 'empty';
  const timeIn = new Set(entries.filter((entry) => entry.kind === 'time_in').map((entry) => entry.studentId)).size;
  const timeOut = new Set(entries.filter((entry) => entry.kind === 'time_out').map((entry) => entry.studentId)).size;
  const percentage = seminar.registeredCount > 0 ? Math.min(100, Math.round(timeIn / seminar.registeredCount * 100)) : 0;
  const circumference = 2 * Math.PI * 19;

  return (
    <aside
      aria-label="Live attendance summary"
      className="flex shrink-0 items-center gap-space-md rounded-xl bg-surface-container-low p-space-md lg:w-56 lg:flex-col lg:items-center lg:justify-center"
    >
      <div
        className="relative h-16 w-16 shrink-0"
        role="img"
        aria-label={ledgerAvailable ? `${percentage}% of registered students have checked in` : 'Attendance summary unavailable'}
      >
        <svg viewBox="0 0 48 48" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="5" className="text-surface-container-highest" />
          <circle
            cx="24"
            cy="24"
            r="19"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - percentage / 100)}
            className="text-primary-container transition-[stroke-dashoffset]"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-body-sm-medium text-body-sm-medium tabular-nums text-primary">
          {ledgerAvailable ? `${percentage}%` : '-'}
        </span>
      </div>
      <div className="min-w-0 flex-1 lg:text-center">
        <p className="font-label-sm text-label-sm text-text-secondary">Live attendance</p>
        {ledger.state.status === 'loading' ? (
          <p className="mt-1 font-caption text-caption text-text-secondary">Loading scan totals…</p>
        ) : ledger.state.status === 'error' ? (
          <button type="button" onClick={ledger.reload} className="mt-1 inline-flex min-h-11 items-center font-caption text-caption text-primary underline">
            Retry attendance summary
          </button>
        ) : (
          <div className="mt-1 flex flex-wrap gap-x-space-md gap-y-1 font-caption text-caption tabular-nums text-text-secondary lg:justify-center">
            <span>{timeIn} checked in</span>
            <span>{timeOut} checked out</span>
          </div>
        )}
      </div>
    </aside>
  );
}

function SeminarCard({ seminar, now, ongoing = false, canWrite }: { seminar: OrgSeminar; now: number; ongoing?: boolean; canWrite: boolean }) {
  const status = getOrgLifecycle(seminar, now);
  const percent = seminar.capacity ? Math.min(100, Math.round(seminar.registeredCount / seminar.capacity * 100)) : 0;
  return (
    <article
      className={`group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-card transition-shadow duration-150 hover:shadow-card-hover ${ongoing ? 'lg:flex-row' : ''}`}
    >
      <div className={`relative flex aspect-video w-full items-center justify-center overflow-hidden bg-surface-container-low ${ongoing ? 'lg:w-5/12 lg:shrink-0' : ''}`}>
        {seminar.imageUrl ? (
          <img src={seminar.imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Icon name="school" size={32} className="text-primary/70" />
        )}
        <span className="absolute left-3 top-3">
          <OrgStatusBadge status={status} />
        </span>
      </div>
      <div className={`flex flex-1 flex-col justify-between gap-space-md p-space-lg ${ongoing ? 'lg:flex-row lg:items-center' : ''}`}>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-space-md">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-caption text-caption text-text-secondary">{seminar.department}</span>
              <span className="font-caption text-caption tabular-nums text-text-subtle">{seminar.reference}</span>
            </div>
            <h3 className="mt-1 font-title-md text-title-md text-on-surface group-hover:text-primary">{seminar.title}</h3>
            <div className="mt-space-sm flex flex-col gap-2 font-body-sm text-body-sm text-text-secondary">
              <p className="flex items-start gap-2 tabular-nums">
                <Icon name="schedule" size={16} className="mt-0.5 shrink-0" />
                {dateTime(seminar.startsAt)}
              </p>
              <p className="flex items-start gap-2">
                <Icon name="location_on" size={16} className="mt-0.5 shrink-0" />
                {seminar.venue}
              </p>
              <p className="flex items-start gap-2">
                <Icon name="record_voice_over" size={16} className="mt-0.5 shrink-0" />
                {seminar.speaker.name}
              </p>
            </div>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between gap-2 font-caption text-caption tabular-nums">
              <span className="text-text-secondary">Slots reserved</span>
              <span className="font-semibold text-primary">
                {seminar.registeredCount} of {seminar.capacity} ({percent}%)
              </span>
            </div>
            <ProgressBar
              value={seminar.registeredCount}
              max={seminar.capacity}
              label={`${seminar.title}: ${seminar.registeredCount} of ${seminar.capacity} seats reserved`}
            />
            <div className="mt-2 flex items-center justify-between gap-2 font-caption text-caption tabular-nums text-text-secondary">
              <span>{Math.max(0, seminar.capacity - seminar.registeredCount)} slots remaining</span>
              <span>Limit: {seminar.capacity}</span>
            </div>
          </div>
          <div className="flex gap-space-sm">
            <Link to={`/org/my-seminars/${seminar.id}`} className={`${ongoing ? actionPrimary : actionTonal} flex-1 justify-center`}>
              {ongoing ? 'Open live console' : 'Open seminar'}
              <Icon name="arrow_forward" size={16} />
            </Link>
            {canWrite && ongoing && (
              <Link to={`/org/my-seminars/${seminar.id}/scanner`} aria-label={`Open scanner for ${seminar.title}`} className={actionTonal}>
                <Icon name="qr_code_scanner" size={18} />
              </Link>
            )}
          </div>
        </div>
        {ongoing && <LiveAttendanceWidget seminar={seminar} />}
      </div>
    </article>
  );
}

function DraftCard({ draft, canWrite, onDelete }: { draft: SeminarDraft; canWrite: boolean; onDelete: (draft: SeminarDraft) => void }) {
  const readiness = getDraftReadiness(draft);
  return (
    <article className="flex flex-col justify-between gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg sm:flex-row sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-space-sm">
          <span className="rounded-md bg-surface-container-high px-2 py-1 font-label-sm text-label-sm text-text-secondary">
            Draft
          </span>
          <span className="font-caption text-caption tabular-nums text-text-secondary">
            {readiness.items.filter((item) => item.passed).length} of {readiness.items.length} setup steps complete
          </span>
        </div>
        <h3 className="mt-space-sm font-title-md text-title-md text-on-surface">
          {draft.details.title || 'Untitled seminar'}
        </h3>
        <p className="mt-1 font-body-sm text-body-sm text-text-secondary">
          {draft.deletionRequestedAt
            ? 'Draft deletion is in progress. Retry deletion to finish cover cleanup.'
            : readiness.firstBlockingReason || 'Review your seminar details before publishing.'}
        </p>
        {draft.details.startsAt && (
          <p className="mt-1 font-caption text-caption tabular-nums text-text-subtle">
            Proposed date: {dateTime(draft.details.startsAt)}
          </p>
        )}
      </div>
      {canWrite && (
        <div className="flex shrink-0 flex-col gap-space-sm sm:flex-row">
          {!draft.deletionRequestedAt && (
            <Link to={`/org/seminars/${draft.id}/edit`} className={actionTonal}>
              Continue editing
              <Icon name="edit" size={16} />
            </Link>
          )}
          <button
            type="button"
            onClick={() => onDelete(draft)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-danger/30 px-4 font-body-sm-medium text-body-sm-medium text-danger hover:bg-danger-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
          >
            <Icon name="delete" size={18} />
            {draft.deletionRequestedAt ? 'Retry deletion' : 'Delete draft'}
          </button>
        </div>
      )}
    </article>
  );
}

export default function OrgSeminarsPage() {
  useEffect(() => {
    document.title = 'Organization seminars - Seminex';
  }, []);

  const now = useNow();
  const navigate = useNavigate();
  const identity = useOptionalOrgIdentity();
  const canWrite = canOrgMemberWrite(identity?.position);
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<View>('all');
  const [sort, setSort] = useState<Sort>('nearest');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(false);
  const [pendingDraftDelete, setPendingDraftDelete] = useState<SeminarDraft | null>(null);
  const [deletingDraft, setDeletingDraft] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const keepDraftRef = useRef<HTMLButtonElement>(null);
  const query = params.get('q') ?? '';
  const listing = useResource(() => api.listOrgSeminars({
    seminars: { pageSize: 50, search: query },
    drafts: { pageSize: 50, search: query },
  }), `org-seminars:${query}`);
  const [extraPages, setExtraPages] = useState(() => emptyExtraPages(query));
  const pageState = useMemo(() => extraPages.query === query ? extraPages : emptyExtraPages(query), [extraPages, query]);
  const seminarPage = listing.state.status === 'success' ? listing.state.data.seminars : null;
  const draftPage = listing.state.status === 'success' ? listing.state.data.drafts : null;
  const items = useMemo(() => seminarPage ? [...seminarPage.items, ...pageState.seminars] : [], [seminarPage, pageState.seminars]);
  const drafts = useMemo(() => draftPage ? [...draftPage.items, ...pageState.drafts] : [], [draftPage, pageState.drafts]);
  const searched = useMemo(() => items.filter((item) => item.publicationStatus !== 'archived' && matchesQuery(item, query)), [items, query]);
  const ongoing = now === null ? [] : searched.filter((item) => getOrgLifecycle(item, now) === 'ongoing').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const upcoming = useMemo(
    () => (now === null ? [] : searched.filter((item) => getOrgLifecycle(item, now) === 'upcoming').sort((a, b) => a.startsAt.localeCompare(b.startsAt))),
    [now, searched],
  );
  const cancelled = now === null ? [] : searched.filter((item) => getOrgLifecycle(item, now) === 'cancelled');
  const visibleDrafts = drafts.filter((draft) => `${draft.details.title ?? ''} ${draft.details.venue ?? ''} ${draft.details.speakerName ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const total = ongoing.length + upcoming.length + cancelled.length + visibleDrafts.length;

  const orderedUpcoming = useMemo(() => {
    const sorted = [...upcoming];
    if (sort === 'az') sorted.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === 'registrants') sorted.sort((a, b) => b.registeredCount - a.registeredCount);
    return sorted;
  }, [upcoming, sort]);

  if (now === null) {
    return (
      <PageContainer>
        <LoadingRegion label="Loading current seminar times…" className="flex flex-col gap-space-xl">
          <div className="flex flex-col justify-between gap-space-md md:flex-row md:items-center">
            <Skeleton className="h-10 w-52 max-w-full" />
            <Skeleton className="h-11 w-40 rounded-lg" />
          </div>
          <Skeleton className="h-36 rounded-xl" />
          <div className="grid gap-space-md md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-80 rounded-xl" />
            ))}
          </div>
        </LoadingRegion>
      </PageContainer>
    );
  }

  async function loadMoreSeminars() {
    const cursor = pageState.seminarCursor ?? seminarPage?.nextCursor;
    if (!cursor || pageState.loadingSeminars || pageState.seminarsExhausted) return;
    setExtraPages((current) => ({ ...(current.query === query ? current : emptyExtraPages(query)), loadingSeminars: true, error: false }));
    const result = await api.listOrgSeminars({
      seminars: { cursor, pageSize: 50, search: query },
      drafts: { pageSize: 1 },
    });
    if (!result.ok) {
      setExtraPages((current) => ({ ...(current.query === query ? current : emptyExtraPages(query)), loadingSeminars: false, error: true }));
      return;
    }
    setExtraPages((current) => {
      const base = current.query === query ? current : emptyExtraPages(query);
      return {
        ...base,
        seminars: [...base.seminars, ...result.data.seminars.items],
        seminarCursor: result.data.seminars.nextCursor,
        seminarsExhausted: result.data.seminars.nextCursor === null,
        loadingSeminars: false,
        error: false,
      };
    });
  }

  async function loadMoreDrafts() {
    const cursor = pageState.draftCursor ?? draftPage?.nextCursor;
    if (!cursor || pageState.loadingDrafts || pageState.draftsExhausted) return;
    setExtraPages((current) => ({ ...(current.query === query ? current : emptyExtraPages(query)), loadingDrafts: true, error: false }));
    const result = await api.listOrgSeminars({
      seminars: { pageSize: 1 },
      drafts: { cursor, pageSize: 50, search: query },
    });
    if (!result.ok) {
      setExtraPages((current) => ({ ...(current.query === query ? current : emptyExtraPages(query)), loadingDrafts: false, error: true }));
      return;
    }
    setExtraPages((current) => {
      const base = current.query === query ? current : emptyExtraPages(query);
      return {
        ...base,
        drafts: [...base.drafts, ...result.data.drafts.items],
        draftCursor: result.data.drafts.nextCursor,
        draftsExhausted: result.data.drafts.nextCursor === null,
        loadingDrafts: false,
        error: false,
      };
    });
  }

  async function createDraft() {
    if (creating) return;
    setCreating(true);
    setCreateError(false);
    const result = await api.createOrgDraft();
    setCreating(false);
    if (!result.ok) { setCreateError(true); return; }
    navigate(`/org/seminars/${result.data.id}/edit`);
  }

  async function deleteDraft() {
    if (!pendingDraftDelete || deletingDraft) return;
    setDeletingDraft(true);
    setDeleteError(false);
    const result = await api.deleteOrgDraft(pendingDraftDelete.id);
    setDeletingDraft(false);
    if (!result.ok) { setDeleteError(true); listing.reload(); return; }
    setPendingDraftDelete(null);
    listing.reload();
  }

  return (
    <PageContainer>
      <header className="flex flex-col justify-between gap-space-md md:flex-row md:items-center">
        <div className="max-w-3xl">
          <h1 className="font-headline-xl text-headline-xl-mobile text-on-surface md:text-headline-xl">My seminars</h1>
        </div>
        {canWrite && (
          <button type="button" onClick={() => void createDraft()} disabled={creating} className={actionPrimary}>
            <Icon name="add" size={20} />
            {creating ? 'Creating draft…' : 'Create seminar'}
          </button>
        )}
      </header>

      {!canWrite && (
        <aside
          role="status"
          className="flex items-start gap-space-sm rounded-xl border border-border-subtle bg-surface-container-low p-space-md"
        >
          <Icon name="lock" size={20} className="mt-0.5 shrink-0 text-primary" />
          <p className="font-body-sm text-body-sm text-text-secondary">
            Your officer position has read-only access. Creating, editing, or deleting seminars is disabled.
          </p>
        </aside>
      )}

      {createError && (
        <p role="alert" className="rounded-lg border border-danger-soft bg-danger-surface p-space-md text-danger-ink">
          Could not create a seminar draft. Please try again.
        </p>
      )}
      {deleteError && (
        <p role="alert" className="rounded-lg border border-danger-soft bg-danger-surface p-space-md text-danger-ink">
          Draft deletion could not finish. Retry deletion to complete cover cleanup, or check your connection and try again.
        </p>
      )}

      <section
        aria-label="Seminar search and filters"
        className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-md"
      >
        <div className="flex flex-col gap-space-md lg:flex-row lg:items-center lg:justify-between">
          <form role="search" onSubmit={(event) => event.preventDefault()} className="relative min-w-0 flex-1">
            <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              aria-label="Search seminars by title, speaker, or venue"
              type="search"
              value={query}
              onChange={(event) => {
                const value = event.target.value;
                setParams(
                  (previous) => {
                    const next = new URLSearchParams(previous);
                    if (value) next.set('q', value);
                    else next.delete('q');
                    return next;
                  },
                  { replace: true },
                );
              }}
              placeholder="Search seminar title, speaker, or venue…"
              className="h-12 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest pl-10 pr-3 font-body-sm text-base transition-[border-color,box-shadow] duration-150 focus:border-primary focus:ring-2 focus:ring-primary/20 md:text-body-sm"
            />
          </form>
          <div className="flex flex-wrap items-center gap-space-sm">
            <SelectMenu
              id="seminar-sort"
              ariaLabel="Sort seminars"
              leadingIcon="swap_vert"
              size="lg"
              value={sort}
              onChange={(value) => setSort(value as Sort)}
              options={[
                { value: 'nearest', label: 'Nearest date' },
                { value: 'az', label: 'Title (A–Z)' },
                { value: 'registrants', label: 'Most registrants' },
              ]}
              className="min-w-[180px]"
            />
            <span className="rounded-lg bg-surface-container-low px-3 py-2 font-label-sm text-label-sm tabular-nums text-text-secondary">
              {total} total
            </span>
          </div>
        </div>
        <div
          className="flex items-center gap-1 overflow-x-auto rounded-xl bg-surface-container-high p-1"
          role="group"
          aria-label="Filter seminars"
        >
          {FILTERS.map((item) => {
            const count =
              item.value === 'all'
                ? total
                : item.value === 'ongoing'
                  ? ongoing.length
                  : item.value === 'upcoming'
                    ? upcoming.length
                    : visibleDrafts.length;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={filter === item.value}
                onClick={() => setFilter(item.value)}
                className={`min-h-11 shrink-0 rounded-lg px-space-md font-body-sm-medium text-body-sm-medium tabular-nums transition-colors duration-150 ${
                  filter === item.value
                    ? 'bg-surface-container-lowest text-primary shadow-card'
                    : 'text-text-secondary hover:bg-surface-container-highest'
                }`}
              >
                {item.label} ({count})
              </button>
            );
          })}
        </div>
      </section>

      {listing.state.status === 'loading' && (
        <LoadingRegion label="Loading organization seminars" className="flex flex-col gap-space-xl">
          <Skeleton className="h-36 rounded-xl" />
          <div className="grid gap-space-md md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-80 rounded-xl" />
            ))}
          </div>
        </LoadingRegion>
      )}
      {listing.state.status === 'error' && (
        <StateMessage
          role="alert"
          icon="info"
          title="Seminars could not be loaded"
          action={<RetryButton onClick={listing.reload} />}
        >
          Check your connection and try again.
        </StateMessage>
      )}
      {pageState.error && (
        <p role="alert" className="rounded-lg border border-danger-soft bg-danger-surface p-space-md text-danger-ink">
          More results could not be loaded. Please try again.
        </p>
      )}
      {listing.state.status === 'empty' && (
        <StateMessage
          icon="event_note"
          title="No seminars or drafts yet"
          action={
            canWrite ? (
              <button type="button" onClick={() => void createDraft()} className={actionPrimary}>
                <Icon name="add" size={18} />
                Create a seminar
              </button>
            ) : undefined
          }
        >
          {canWrite
            ? 'Start a seminar draft to add its details, certificate, and evaluation.'
            : 'Published seminars and drafts from your organization will appear here.'}
        </StateMessage>
      )}

      {listing.state.status === 'success' && (
        <div className="flex flex-col gap-space-xl">
          {(filter === 'all' || filter === 'ongoing') && (
            <section className="flex flex-col gap-space-md" aria-labelledby="ongoing-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-space-sm">
                  <span aria-hidden="true" className="h-3 w-3 rounded-full bg-secondary" />
                  <h2 id="ongoing-heading" className="font-headline-sm text-headline-sm text-on-surface">
                    Ongoing today
                  </h2>
                  <span className="rounded-full bg-secondary-fixed px-3 py-1 font-caption text-caption tabular-nums text-on-secondary-fixed">
                    {ongoing.length} active
                  </span>
                </div>
                <span className="font-caption text-caption text-text-secondary">Live check-in available</span>
              </div>
              {ongoing.length ? (
                <div className="grid gap-space-md">
                  {ongoing.map((seminar) => (
                    <SeminarCard key={seminar.id} seminar={seminar} now={now} ongoing canWrite={canWrite} />
                  ))}
                </div>
              ) : (
                <StateMessage icon="event_busy" title="No seminars are ongoing right now">
                  Upcoming sessions will appear below.
                </StateMessage>
              )}
            </section>
          )}

          {(filter === 'all' || filter === 'upcoming') && (
            <section className="flex flex-col gap-space-md" aria-labelledby="upcoming-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-space-sm">
                  <h2 id="upcoming-heading" className="font-headline-sm text-headline-sm text-on-surface">
                    Upcoming seminars
                  </h2>
                  <span className="rounded-full bg-surface-container-high px-3 py-1 font-caption text-caption tabular-nums text-text-secondary">
                    {upcoming.length} scheduled
                  </span>
                </div>
              </div>
              {orderedUpcoming.length ? (
                <div className="grid gap-space-md md:grid-cols-2 xl:grid-cols-3">
                  {orderedUpcoming.map((seminar) => (
                    <SeminarCard key={seminar.id} seminar={seminar} now={now} canWrite={canWrite} />
                  ))}
                </div>
              ) : (
                <StateMessage icon="event_busy" title="No upcoming seminars">
                  Create a draft when you are ready to plan your next session.
                </StateMessage>
              )}
            </section>
          )}

          {(filter === 'all' || filter === 'drafts') && (
            <section className="flex flex-col gap-space-md" aria-labelledby="drafts-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-space-sm">
                  <h2 id="drafts-heading" className="font-headline-sm text-headline-sm text-on-surface">
                    Drafts
                  </h2>
                  <span className="rounded-full bg-surface-container-high px-3 py-1 font-caption text-caption tabular-nums text-text-secondary">
                    {visibleDrafts.length} in preparation
                  </span>
                </div>
                <span className="font-caption text-caption text-text-secondary">Not published to the participant catalog</span>
              </div>
              {visibleDrafts.length ? (
                <div className="grid gap-space-md">
                  {visibleDrafts.map((draft) => (
                    <DraftCard key={draft.id} draft={draft} canWrite={canWrite} onDelete={setPendingDraftDelete} />
                  ))}
                </div>
              ) : (
                <StateMessage icon="draft" title="No drafts match your search">
                  Create a seminar to begin a new draft.
                </StateMessage>
              )}
              {!pageState.draftsExhausted && (pageState.draftCursor ?? draftPage?.nextCursor) && (
                <button type="button" onClick={() => void loadMoreDrafts()} disabled={pageState.loadingDrafts} className={actionTonal}>
                  {pageState.loadingDrafts ? 'Loading drafts…' : 'Load more drafts'}
                </button>
              )}
            </section>
          )}

          {filter === 'all' && cancelled.length > 0 && (
            <section className="flex flex-col gap-space-md" aria-labelledby="cancelled-heading">
              <h2 id="cancelled-heading" className="font-headline-sm text-headline-sm text-on-surface">
                Cancelled seminars
              </h2>
              <div className="grid gap-space-md md:grid-cols-2 xl:grid-cols-3">
                {cancelled.map((seminar) => (
                  <SeminarCard key={seminar.id} seminar={seminar} now={now} canWrite={canWrite} />
                ))}
              </div>
            </section>
          )}

          {(filter === 'all' || filter === 'ongoing' || filter === 'upcoming') &&
            !pageState.seminarsExhausted &&
            (pageState.seminarCursor ?? seminarPage?.nextCursor) && (
              <button type="button" onClick={() => void loadMoreSeminars()} disabled={pageState.loadingSeminars} className={actionTonal}>
                {pageState.loadingSeminars ? 'Loading seminars…' : 'Load more seminars'}
              </button>
            )}
        </div>
      )}

      <Dialog
        open={Boolean(pendingDraftDelete)}
        onClose={() => {
          if (!deletingDraft) setPendingDraftDelete(null);
        }}
        preventClose={deletingDraft}
        title={`Delete ${pendingDraftDelete?.details.title || 'Untitled seminar'}?`}
        role="alertdialog"
        ariaDescribedBy="delete-draft-copy"
        hideCloseButton
        initialFocusRef={keepDraftRef}
        className="max-w-md rounded-2xl"
      >
        <p id="delete-draft-copy" className="mt-space-sm font-body-sm text-body-sm text-text-secondary">
          This permanently removes the unpublished draft and its cover images. It does not affect published seminar records.
        </p>
        <div className="mt-space-lg flex justify-end gap-space-sm">
          <button
            ref={keepDraftRef}
            type="button"
            disabled={deletingDraft}
            onClick={() => setPendingDraftDelete(null)}
            className={actionTonal}
          >
            Keep draft
          </button>
          <button
            type="button"
            disabled={deletingDraft}
            onClick={() => void deleteDraft()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-danger px-4 font-body-sm-medium text-body-sm-medium text-on-error disabled:opacity-60"
          >
            {deletingDraft ? 'Deleting…' : 'Delete draft'}
          </button>
        </div>
      </Dialog>
    </PageContainer>
  );
}
