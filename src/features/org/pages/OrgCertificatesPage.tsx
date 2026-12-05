import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type OrgSeminar, type OrgSeminarCertificateData } from '../../../api/client';
import { PageContainer } from '../../../components/shell/PageContainer';
import { Icon } from '../../../components/ui/Icon';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';

type DirectoryItem = { seminar: OrgSeminar; certificates: OrgSeminarCertificateData | null };
type SummaryState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: OrgSeminarCertificateData };
type FilterKey = 'all' | 'inspection' | 'waiting' | 'issued';
type SortKey = 'recent' | 'pending' | 'count';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'inspection', label: 'Needs attention' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'issued', label: 'Issued' },
];

function counts(data: OrgSeminarCertificateData) {
  return {
    total: data.records.length,
    issued: data.records.filter((record) => record.state === 'issued').length,
    waiting: data.records.filter((record) => record.state === 'waiting').length,
    blocked: data.records.filter((record) => record.state === 'blocked').length,
  };
}

function statusFor(item: DirectoryItem | undefined, state?: SummaryState) {
  if (state?.status === 'loading' || !item) return { label: 'Loading certificates', icon: 'schedule' as const, className: 'bg-surface-container-high text-text-secondary' };
  if (state?.status === 'error') return { label: 'Could not load', icon: 'info' as const, className: 'bg-danger-surface text-danger' };
  const data = state?.status === 'ready' ? state.data : item.certificates;
  const summary = counts(data ?? { template: null, records: [], overrideRequests: [] });
  if (summary.blocked > 0) return { label: 'Eligibility needs attention', icon: 'warning' as const, className: 'border border-[#EEDB9F] bg-[#FEF7E6] text-[#735C12]' };
  if (summary.waiting > 0) return { label: 'Waiting', icon: 'pending_actions' as const, className: 'bg-secondary-container text-on-secondary-container' };
  if (summary.issued > 0) return { label: 'Issued', icon: 'check_circle' as const, className: 'bg-status-available-container text-status-available' };
  return { label: 'No certificates yet', icon: 'workspace_premium' as const, className: 'bg-surface-container-high text-text-secondary' };
}

function matches(seminar: OrgSeminar, query: string) {
  return `${seminar.title} ${seminar.speaker.name} ${seminar.speaker.role} ${seminar.department} ${seminar.venue} ${seminar.reference} ${seminar.topics.join(' ')}`
    .toLocaleLowerCase()
    .includes(query.trim().toLocaleLowerCase());
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

export default function OrgCertificatesPage() {
  const listing = useResource(
    () => api.listOrgSeminars({ seminars: { pageSize: 20 }, drafts: { pageSize: 1 } }),
    'org-certificate-directory',
  );
  const [additionalItems, setAdditionalItems] = useState<DirectoryItem[]>([]);
  const [additionalCursor, setAdditionalCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState(false);
  const [summaries, setSummaries] = useState<Record<string, SummaryState>>({});
  const startedRef = useRef(new Set<string>());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const seminars = useMemo(() => {
    const firstPage = listing.state.status === 'success' ? listing.state.data.seminars.items : [];
    return [...firstPage.map((seminar) => ({ seminar, certificates: null })), ...additionalItems];
  }, [listing.state, additionalItems]);

  useEffect(() => {
    const pending = seminars.filter(({ seminar }) => !startedRef.current.has(seminar.id));
    if (!pending.length) return;
    pending.forEach(({ seminar }) => {
      startedRef.current.add(seminar.id);
    });
    setSummaries((current) => ({
      ...current,
      ...Object.fromEntries(pending.map(({ seminar }) => [seminar.id, { status: 'loading' as const }])),
    }));

    let nextIndex = 0;
    const workers = Array.from({ length: Math.min(4, pending.length) }, async () => {
      while (nextIndex < pending.length) {
        const item = pending[nextIndex++];
        const result = await api.getOrgSeminarCertificates(item.seminar.id);
        setSummaries((current) => ({
          ...current,
          [item.seminar.id]: result.ok ? { status: 'ready', data: result.data } : { status: 'error' },
        }));
      }
    });
    void Promise.all(workers);
  }, [seminars]);

  const visibleItems = useMemo(() => {
    const filtered = seminars.filter(({ seminar }) => matches(seminar, query));
    const selected = filtered.filter((item) => {
      if (filter === 'all') return true;
      const summaryState = summaries[item.seminar.id];
      if (!summaryState || summaryState.status === 'loading') return true;
      if (summaryState.status === 'error') return false;
      const summary = counts(summaryState.data);
      if (filter === 'inspection') return summary.blocked > 0;
      if (filter === 'waiting') return summary.waiting > 0;
      return summary.total > 0 && summary.issued === summary.total;
    });
    if (sort === 'pending') {
      return selected.sort((a, b) => {
        const left = summaries[a.seminar.id];
        const right = summaries[b.seminar.id];
        const leftCount = left?.status === 'ready' ? counts(left.data).blocked + counts(left.data).waiting : Number.MAX_SAFE_INTEGER;
        const rightCount = right?.status === 'ready' ? counts(right.data).blocked + counts(right.data).waiting : Number.MAX_SAFE_INTEGER;
        return rightCount - leftCount || Date.parse(b.seminar.startsAt) - Date.parse(a.seminar.startsAt);
      });
    }
    if (sort === 'count') {
      return selected.sort((a, b) => {
        const left = summaries[a.seminar.id];
        const right = summaries[b.seminar.id];
        const leftCount = left?.status === 'ready' ? left.data.records.length : -1;
        const rightCount = right?.status === 'ready' ? right.data.records.length : -1;
        return rightCount - leftCount;
      });
    }
    return selected.sort((a, b) => Date.parse(b.seminar.startsAt) - Date.parse(a.seminar.startsAt));
  }, [seminars, query, filter, sort, summaries]);

  const loadedSummaries = seminars.flatMap(({ seminar }) => {
    const summary = summaries[seminar.id];
    return summary?.status === 'ready' ? [counts(summary.data)] : [];
  });
  const filterCounts: Record<FilterKey, number> = {
    all: seminars.length,
    inspection: loadedSummaries.filter((summary) => summary.blocked > 0).length,
    waiting: loadedSummaries.filter((summary) => summary.waiting > 0).length,
    issued: loadedSummaries.filter((summary) => summary.total > 0 && summary.issued === summary.total).length,
  };

  async function loadMore() {
    const firstCursor = listing.state.status === 'success' ? listing.state.data.seminars.nextCursor : null;
    const cursor = additionalCursor ?? firstCursor;
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(false);
    const result = await api.listOrgSeminars({ seminars: { cursor, pageSize: 20 }, drafts: { pageSize: 1 } });
    setLoadingMore(false);
    if (!result.ok) {
      setLoadMoreError(true);
      return;
    }
    setAdditionalCursor(result.data.seminars.nextCursor);
    setAdditionalItems((current) => [
      ...current,
      ...result.data.seminars.items.map((seminar) => ({ seminar, certificates: null })),
    ]);
  }

  useEffect(() => {
    document.title = 'Certificates - Seminex';
  }, []);

  if (listing.state.status === 'loading') {
    return (
      <PageContainer>
        <h1 className="mb-space-lg font-headline-xl text-headline-xl-mobile text-on-surface md:text-headline-xl">Certificates</h1>
        <LoadingRegion label="Loading certificate directory" className="flex flex-col gap-space-md">
          {[0, 1, 2].map((key) => <Skeleton key={key} className="h-48 rounded-xl" />)}
        </LoadingRegion>
      </PageContainer>
    );
  }

  if (listing.state.status === 'error') {
    return (
      <PageContainer>
        <h1 className="mb-space-lg font-headline-xl text-headline-xl-mobile text-on-surface md:text-headline-xl">Certificates</h1>
        <StateMessage role="alert" icon="workspace_premium" title="Certificate seminars could not be loaded" action={<RetryButton onClick={listing.reload} />}>
          Reconnect and try again. Your generated certificate records are unchanged.
        </StateMessage>
      </PageContainer>
    );
  }

  if (listing.state.status === 'empty') {
    return (
      <PageContainer>
        <h1 className="mb-space-lg font-headline-xl text-headline-xl-mobile text-on-surface md:text-headline-xl">Certificates</h1>
        <StateMessage icon="workspace_premium" title="No certificate seminars yet">
          Generated certificates will appear here after your organization creates a seminar.
        </StateMessage>
      </PageContainer>
    );
  }

  const hasMore = additionalCursor !== null || (additionalItems.length === 0 && listing.state.data.seminars.nextCursor !== null);

  return (
    <PageContainer width="full">
      <h1 className="mb-space-lg font-headline-xl text-headline-xl-mobile text-on-surface md:text-headline-xl">Certificates</h1>

      <section aria-label="Certificate directory filters" className="mb-space-lg flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-md shadow-sm">
        <div className="flex flex-col items-stretch justify-between gap-space-md lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search certificate seminars</span>
            <Icon name="search" size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search seminars by title, speaker, topic, or seminar code..."
              className="h-11 w-full rounded-xl bg-surface-container-low pl-10 pr-4 font-body-sm text-body-sm text-on-surface placeholder:text-text-subtle outline-none transition-colors focus:bg-surface-card focus:ring-2 focus:ring-primary/20"
            />
          </label>
          <label className="flex min-h-11 items-center gap-space-sm rounded-xl bg-surface-container-low px-space-md">
            <Icon name="swap_vert" size={18} className="text-text-secondary" />
            <span className="sr-only">Sort certificate seminars</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)} className="min-h-11 bg-transparent font-body-sm-medium text-body-sm-medium text-on-surface outline-none">
              <option value="recent">Sort: Most recent</option>
              <option value="pending">Sort: Needs attention first</option>
              <option value="count">Sort: Certificate count</option>
            </select>
          </label>
        </div>
        <div className="flex items-center gap-space-sm overflow-x-auto border-t border-border-subtle pt-space-md">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`min-h-9 shrink-0 rounded-lg px-space-md font-body-sm-medium text-body-sm-medium transition-colors ${filter === key ? 'bg-primary-container text-on-primary shadow-sm' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'}`}
            >
              {label} <span className="ml-1 tabular-nums">({filterCounts[key]})</span>
            </button>
          ))}
          <span className="ml-auto hidden shrink-0 items-center gap-1.5 font-label-sm text-label-sm text-text-secondary xl:flex">
            <Icon name="workspace_premium" size={16} />Generated certificates for your organization
          </span>
        </div>
      </section>

      {visibleItems.length ? (
        <section aria-label="Seminars with certificate records" className="flex flex-col gap-space-md">
          {visibleItems.map(({ seminar }) => {
            const summaryState = summaries[seminar.id];
            const certificates = summaryState?.status === 'ready' ? summaryState.data : null;
            const total = certificates?.records.length ?? 0;
            const issued = certificates ? counts(certificates).issued : 0;
            const blocked = certificates ? counts(certificates).blocked : 0;
            const waiting = certificates ? counts(certificates).waiting : 0;
            const status = statusFor({ seminar, certificates }, summaryState);
            const detailsHref = `/org/my-seminars/${seminar.id}#certificates`;
            return (
              <Link
                key={seminar.id}
                to={detailsHref}
                aria-label={`Inspect certificates for ${seminar.title}`}
                className="group flex flex-col justify-between gap-space-lg rounded-xl border border-transparent bg-surface-container-lowest p-space-lg shadow-sm transition-[border-color,box-shadow] hover:border-outline-variant/60 hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:flex-row lg:items-center"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-space-sm">
                  <div className="flex flex-wrap items-center gap-space-sm">
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-label-sm text-label-sm ${status.className}`}>
                      <Icon name={status.icon} size={14} />{status.label}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-body-sm text-body-sm text-text-secondary"><Icon name="event" size={16} />{dateLabel(seminar.startsAt)}</span>
                    <span aria-hidden="true" className="text-outline">·</span>
                    <span className="inline-flex items-center gap-1.5 font-body-sm text-body-sm text-text-secondary"><Icon name="location_on" size={16} />{seminar.venue || 'Venue not listed'}</span>
                    <span aria-hidden="true" className="text-outline">·</span>
                    <span className="font-label-sm text-label-sm text-text-subtle">{seminar.reference}</span>
                  </div>
                  <div>
                    <h2 className="font-headline-sm text-headline-sm text-on-surface transition-colors group-hover:text-primary">{seminar.title}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 font-body-sm text-body-sm text-text-secondary">
                      <Icon name="person" size={16} className="text-primary" />{seminar.speaker.name}<span aria-hidden="true" className="text-outline">/</span>{seminar.department}
                    </p>
                  </div>
                  <div className="flex flex-col justify-between gap-space-md rounded-xl border border-border-subtle bg-surface-container-low p-space-md md:flex-row md:items-center">
                    <div className="flex min-w-0 items-center gap-space-sm">
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${blocked ? 'bg-[#FEF7E6] text-[#735C12]' : 'bg-status-available-container text-status-available'}`}>
                        <Icon name={blocked ? 'warning' : 'verified_user'} size={18} />
                      </span>
                      <div className="min-w-0">
                        <p className="font-body-sm-medium text-body-sm-medium text-on-surface">
                          {summaryState?.status === 'loading' ? 'Loading certificate inspection status…' : summaryState?.status === 'error' ? 'Certificate status is unavailable' : blocked ? `${blocked} participant${blocked === 1 ? '' : 's'} have attendance or eligibility blockers` : waiting ? `${waiting} certificate${waiting === 1 ? '' : 's'} waiting on a requirement or issuance` : total ? 'All generated certificates have been issued' : 'No certificates have been generated yet'}
                        </p>
                        <p className="font-caption text-caption text-text-secondary">{certificates?.template ? 'Certificate template configured' : 'No certificate template available'}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-space-md md:justify-end">
                      <div className="text-left md:text-right">
                        <span className="block font-body-sm-medium text-body-sm-medium tabular-nums text-on-surface">{summaryState?.status === 'ready' ? `${issued} / ${total}` : '—'}</span>
                        <span className="font-label-sm text-label-sm text-text-secondary">Certificates issued</span>
                      </div>
                      <div className="w-20">
                        <ProgressBar value={issued} max={Math.max(1, total)} label={`${issued} of ${total} certificates issued for ${seminar.title}`} />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center justify-between gap-space-md border-t border-border-subtle pt-space-md lg:flex-col lg:items-end lg:justify-center lg:border-0 lg:pt-0">
                  <span className="font-label-sm text-label-sm text-text-secondary">{total ? `${total} attendee record${total === 1 ? '' : 's'}` : 'Certificate collection'}</span>
                  <span className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary-container px-5 font-body-sm-medium text-body-sm-medium text-on-primary shadow-sm transition-colors group-hover:bg-maroon-dark">
                    {total ? `Inspect certificates (${total})` : 'Open collection'}<Icon name="arrow_forward" size={18} />
                  </span>
                </div>
              </Link>
            );
          })}
        </section>
      ) : (
        <StateMessage icon="search_off" title={query || filter !== 'all' ? 'No seminars match these filters' : 'No seminars to review'}>
          {query || filter !== 'all' ? 'Try another search or certificate status.' : 'Generated certificates will appear here when your seminars have attendee records.'}
        </StateMessage>
      )}

      {loadMoreError && <p role="alert" className="mt-space-md font-body-sm text-body-sm text-danger">More certificate seminars could not be loaded. Try again.</p>}
      {hasMore && (
        <div className="mt-space-lg flex justify-center">
          <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-outline-variant px-space-lg font-body-sm-medium text-body-sm-medium text-on-surface transition-colors hover:bg-surface-container-low disabled:opacity-60">
            <Icon name={loadingMore ? 'schedule' : 'keyboard_arrow_down'} size={18} />{loadingMore ? 'Loading seminars…' : 'Load more seminars'}
          </button>
        </div>
      )}

      <aside className="mt-space-xl flex items-start gap-space-md rounded-xl bg-surface-container-low p-space-lg shadow-sm">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary"><Icon name="info" size={22} /></span>
        <div>
          <h2 className="font-title-md text-title-md text-on-surface">Certificate inspection</h2>
          <p className="mt-1 font-body-sm text-body-sm text-text-secondary">Open a seminar collection to review attendee eligibility and inspect issued certificate files. If a certificate needs to be replaced, use its regenerate action in the collection.</p>
        </div>
      </aside>
    </PageContainer>
  );
}
