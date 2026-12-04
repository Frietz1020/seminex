import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type OrgSeminar, type SeminarDraft } from '../../../api/client';
import { PageContainer } from '../../../components/shell/PageContainer';
import { orgActionPrimary as actionPrimary, orgActionTonal as actionTonal } from '../orgActionStyles';
import { Icon } from '../../../components/ui/Icon';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useNow } from '../../../hooks/useNow';
import { useResource } from '../../../hooks/useResource';
import { formatMediumDateTime } from '../../../shared/format';
import { useOrgIdentity } from '../../../session/OrgIdentityProvider';
import { canOrgMemberWrite } from '../../../data/positions';
import { OrgStatusBadge } from '../components/OrgStatusBadge';
import { getDraftReadiness } from '../readiness';
import { getOrgLifecycle, isOrgRecentlyFinished } from '../seminarStatus';

function SeminarCard({ seminar, now, canWrite }: { seminar: OrgSeminar; now: number; canWrite: boolean }) {
  const status = getOrgLifecycle(seminar, now);
  const remaining = Math.max(0, seminar.capacity - seminar.registeredCount);
  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-card transition-shadow duration-150 hover:shadow-card-hover">
      <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-surface-container-low">
        {seminar.imageUrl ? (
          <img src={seminar.imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Icon name="school" size={32} className="text-primary/70" />
        )}
        <span className="absolute left-3 top-3">
          <OrgStatusBadge status={status} />
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-space-md p-space-lg">
        <div className="flex-1">
          <p className="font-caption text-caption text-text-secondary">{seminar.department}</p>
          <h3 className="mt-1 font-title-md text-title-md text-on-surface group-hover:text-primary">{seminar.title}</h3>
          <div className="mt-space-sm flex flex-col gap-1.5 font-body-sm text-body-sm text-text-secondary">
            <p className="flex items-start gap-2 tabular-nums">
              <Icon name="schedule" size={16} className="mt-0.5 shrink-0" />
              {formatMediumDateTime(seminar.startsAt)}
            </p>
            <p className="flex items-start gap-2">
              <Icon name="location_on" size={16} className="mt-0.5 shrink-0" />
              {seminar.venue}
            </p>
          </div>
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2 font-caption text-caption tabular-nums">
            <span className="text-text-secondary">Slots reserved</span>
            <span className="font-semibold text-primary">
              {seminar.registeredCount} of {seminar.capacity}
            </span>
          </div>
          <ProgressBar
            value={seminar.registeredCount}
            max={seminar.capacity}
            label={`${seminar.title}: ${seminar.registeredCount} of ${seminar.capacity} seats reserved`}
          />
          <div className="mt-1.5 flex items-center justify-between gap-2 font-caption text-caption text-text-secondary tabular-nums">
            <span>
              {remaining} {remaining === 1 ? 'slot' : 'slots'} remaining
            </span>
            <span>Limit: {seminar.capacity}</span>
          </div>
        </div>
        <div className="flex gap-space-sm">
          <Link to={`/org/my-seminars/${seminar.id}`} className={`${actionTonal} flex-1 justify-center`}>
            Open seminar
            <Icon name="arrow_forward" size={16} />
          </Link>
          {canWrite && status === 'ongoing' && (
            <Link
              aria-label={`Open scanner for ${seminar.title}`}
              to={`/org/my-seminars/${seminar.id}/scanner`}
              className={actionPrimary}
            >
              <Icon name="qr_code_scanner" size={18} />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

function AttentionDraft({ draft, canWrite }: { draft: SeminarDraft; canWrite: boolean }) {
  const readiness = getDraftReadiness(draft);
  const content = (
    <>
      <div className="flex min-w-0 items-start gap-space-md">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-primary">
          <Icon name={readiness.ready ? 'publish' : 'edit'} size={20} />
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm text-text-secondary">
              Draft
            </span>
            <span className="font-body-sm-medium text-body-sm-medium text-on-surface">
              {draft.details.title || 'Untitled seminar'}
            </span>
          </span>
          <span className="mt-1 block font-body-sm text-body-sm text-text-secondary">
            {readiness.firstBlockingReason || 'Setup is complete. Review and publish this seminar.'}
          </span>
        </span>
      </div>
      {canWrite && (
        <span className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-surface-container-low px-4 font-body-sm-medium text-body-sm-medium text-primary">
          {readiness.ready ? 'Review draft' : 'Continue editing'}
          <Icon name="arrow_forward" size={16} />
        </span>
      )}
    </>
  );
  if (!canWrite) {
    return (
      <div className="flex flex-col justify-between gap-space-md px-space-lg py-space-md sm:flex-row sm:items-center">
        {content}
      </div>
    );
  }
  return (
    <Link
      to={`/org/seminars/${draft.id}/edit`}
      className="flex flex-col justify-between gap-space-md px-space-lg py-space-md transition-colors duration-150 hover:bg-surface-container-low sm:flex-row sm:items-center"
    >
      {content}
    </Link>
  );
}

export default function OrgHomePage() {
  useEffect(() => {
    document.title = 'Organization home - Seminex';
  }, []);

  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(false);
  const now = useNow();
  const { state: identity } = useOrgIdentity();
  const canWrite = identity.status === 'success' ? canOrgMemberWrite(identity.data.position) : true;
  const listing = useResource(() => api.listOrgSeminars({ seminars: { pageSize: 999 }, drafts: { pageSize: 999 } }), 'org-home');
  if (now === null) {
    return (
      <PageContainer>
        <LoadingRegion label="Loading current seminar times…" className="flex flex-col gap-space-xl">
          <div className="flex flex-col justify-between gap-space-lg md:flex-row md:items-end">
            <Skeleton className="h-10 w-64 max-w-full" />
            <Skeleton className="h-11 w-40 rounded-lg" />
          </div>
          <div className="grid gap-space-md sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} className="h-32 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </LoadingRegion>
      </PageContainer>
    );
  }
  const seminars = listing.state.status === 'success' ? listing.state.data.seminars.items : [];
  const drafts = listing.state.status === 'success' ? listing.state.data.drafts.items : [];
  const active = seminars
    .filter((item) => ['upcoming', 'ongoing'].includes(getOrgLifecycle(item, now)))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const ongoing = active.filter((item) => getOrgLifecycle(item, now) === 'ongoing');
  const recentlyFinished = seminars
    .filter((item) => isOrgRecentlyFinished(item, now))
    .sort((a, b) => b.endsAt.localeCompare(a.endsAt));
  const registered = active.reduce((total, item) => total + item.registeredCount, 0);
  const metrics = [
    { label: 'Active seminars', value: active.length, detail: `${ongoing.length} ongoing now`, to: '/org/my-seminars' },
    { label: 'Registered', value: registered, detail: 'Across active seminars', to: '/org/my-seminars' },
    { label: 'Drafts', value: drafts.length, detail: 'Not published yet', to: '/org/my-seminars' },
    { label: 'Recently finished', value: recentlyFinished.length, detail: 'Ready for attendance review', to: '/org/history' },
  ] as const;

  async function createSeminar() {
    if (creating) return;
    setCreating(true);
    setCreateError(false);
    const result = await api.createOrgDraft();
    setCreating(false);
    if (result.ok) navigate(`/org/seminars/${result.data.id}/edit`);
    else setCreateError(true);
  }

  return (
    <PageContainer>
      <header className="flex flex-col justify-between gap-space-lg md:flex-row md:items-end">
        <div>
          <h1 className="font-headline-xl text-headline-xl-mobile text-on-surface md:text-headline-xl">
            Welcome back{identity.status === 'success' ? `, ${identity.data.firstName}` : ''}
          </h1>
        </div>
        {canWrite && (
          <button type="button" onClick={() => void createSeminar()} disabled={creating} className={actionPrimary}>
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
            Your officer position has read-only access to organization seminars and attendance records.
          </p>
        </aside>
      )}

      {createError && (
        <p role="alert" className="rounded-lg border border-danger-soft bg-danger-surface p-space-md text-danger-ink">
          Could not create a seminar draft. Please try again.
        </p>
      )}

      {listing.state.status === 'loading' && (
        <LoadingRegion label="Loading organization dashboard" className="grid gap-space-md sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-32 rounded-xl" />
          ))}
        </LoadingRegion>
      )}
      {listing.state.status === 'error' && (
        <StateMessage
          role="alert"
          icon="info"
          title="Organization seminars could not be loaded"
          action={<RetryButton onClick={listing.reload} />}
        >
          Check your connection and try again.
        </StateMessage>
      )}
      {listing.state.status === 'empty' && (
        <StateMessage
          icon="event_note"
          title="Your organization workspace is ready"
          action={
            canWrite ? (
              <button type="button" onClick={() => void createSeminar()} className={actionPrimary}>
                <Icon name="add" size={18} />
                Create your first seminar
              </button>
            ) : undefined
          }
        >
          {canWrite
            ? 'Create a seminar to start managing registrations and attendance.'
            : 'Published seminars and drafts from your organization will appear here.'}
        </StateMessage>
      )}

      {listing.state.status === 'success' && (
        <>
          <section
            aria-label="Organization metrics"
            className="grid divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-card sm:grid-cols-2 sm:divide-y-0 sm:divide-x xl:grid-cols-4"
          >
            {metrics.map((metric) => (
              <Link
                key={metric.label}
                to={metric.to}
                className="group flex flex-col justify-between gap-space-sm p-space-lg transition-colors duration-150 hover:bg-surface-container-low"
              >
                <span className="font-body-sm-medium text-body-sm-medium text-text-secondary group-hover:text-primary">
                  {metric.label}
                </span>
                <span className="font-headline-xl text-headline-xl tabular-nums text-on-surface">{metric.value}</span>
                <span className="font-caption text-caption tabular-nums text-text-secondary">{metric.detail}</span>
              </Link>
            ))}
          </section>

          {drafts.length > 0 && (
            <section
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface-card"
              aria-labelledby="attention-heading"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-space-lg py-space-md">
                <div className="flex items-center gap-space-sm">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-secondary" />
                  <h2 id="attention-heading" className="font-headline-sm text-headline-sm text-on-surface">
                    Drafts needing attention
                  </h2>
                  <span className="rounded-full bg-secondary-fixed px-2.5 py-1 font-caption text-caption tabular-nums text-on-secondary-fixed">
                    {drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'}
                  </span>
                </div>
                <span className="font-caption text-caption text-text-secondary">Unpublished drafts</span>
              </div>
              <div className="divide-y divide-border-subtle">
                {drafts.map((draft) => (
                  <AttentionDraft key={draft.id} draft={draft} canWrite={canWrite} />
                ))}
              </div>
            </section>
          )}

          {ongoing.length > 0 && (
            <section
              className="overflow-hidden rounded-xl border border-border-subtle bg-surface-card"
              aria-labelledby="checkin-heading"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-space-lg py-space-sm">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-status-available" aria-hidden="true" />
                  <h2 id="checkin-heading" className="font-title-sm text-title-sm text-on-surface">
                    Live attendance check-in
                  </h2>
                </div>
                <span className="font-caption text-caption tabular-nums text-text-secondary">
                  {ongoing.length} ongoing
                </span>
              </div>
              <div className="divide-y divide-border-subtle">
                {ongoing.map((seminar) => (
                  <article
                    key={seminar.id}
                    className="flex flex-col justify-between gap-space-md px-space-lg py-space-md sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <h3 className="truncate font-body-base-medium text-body-base-medium text-on-surface">
                        {seminar.title}
                      </h3>
                      <p className="mt-0.5 font-caption text-caption tabular-nums text-text-secondary">
                        {seminar.registeredCount} of {seminar.capacity} registered, {seminar.venue}
                      </p>
                    </div>
                    {canWrite ? (
                      <Link
                        to={`/org/my-seminars/${seminar.id}/scanner`}
                        className={actionPrimary}
                      >
                        <Icon name="qr_code_scanner" size={18} />
                        <span>Open scanner</span>
                      </Link>
                    ) : (
                      <Link
                        to={`/org/my-seminars/${seminar.id}`}
                        className={actionTonal}
                      >
                        <span>View seminar</span>
                        <Icon name="arrow_forward" size={16} />
                      </Link>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-space-md" aria-labelledby="active-seminars-heading">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="active-seminars-heading" className="font-headline-sm text-headline-sm text-on-surface">
                  Active &amp; upcoming seminars
                </h2>
                <p className="mt-1 font-body-sm text-body-sm text-text-secondary">
                  Your scheduled academic sessions and live events.
                </p>
              </div>
              <Link to="/org/my-seminars" className={actionTonal}>
                View all
                <Icon name="arrow_forward" size={16} />
              </Link>
            </div>
            {active.length ? (
              <div className="grid gap-space-md sm:grid-cols-2 xl:grid-cols-3">
                {active.slice(0, 3).map((seminar) => (
                  <SeminarCard key={seminar.id} seminar={seminar} now={now} canWrite={canWrite} />
                ))}
              </div>
            ) : (
              <StateMessage icon="event_busy" title="No active seminars">
                Create a draft seminar to plan your next session.
              </StateMessage>
            )}
          </section>

          {recentlyFinished.length > 0 && (
            <section className="flex flex-col gap-space-md" aria-labelledby="recent-heading">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 id="recent-heading" className="font-headline-sm text-headline-sm text-on-surface">
                    Recently finished
                  </h2>
                  <p className="mt-1 font-body-sm text-body-sm text-text-secondary">
                    Review attendance and seminar details.
                  </p>
                </div>
                <Link to="/org/history" className={actionTonal}>
                  Open history
                  <Icon name="arrow_forward" size={16} />
                </Link>
              </div>
              <div className="grid gap-space-sm md:grid-cols-2">
                {recentlyFinished.map((seminar) => (
                  <Link
                    key={seminar.id}
                    to={`/org/my-seminars/${seminar.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-card p-space-md transition-[border-color,box-shadow] duration-150 hover:border-primary hover:shadow-card-hover"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-body-sm-medium text-body-sm-medium text-on-surface">
                        {seminar.title}
                      </span>
                      <span className="mt-1 block font-caption text-caption tabular-nums text-text-secondary">
                        Finished {formatMediumDateTime(seminar.endsAt)}
                      </span>
                    </span>
                    <Icon name="arrow_forward" size={18} className="shrink-0 text-primary" />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </PageContainer>
  );
}
