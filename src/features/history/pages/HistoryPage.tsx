import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../api/client';
import { PageContainer } from '../../../components/shell/PageContainer';
import { PageHeader } from '../../../components/shell/PageHeader';
import { actionPrimary, actionTonal } from '../../../components/ui/actionStyles';
import { errorText } from '../../../components/ui/errorText';
import { Icon } from '../../../components/ui/Icon';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useNow } from '../../../hooks/useNow';
import { useResource } from '../../../hooks/useResource';
import { HistoryToolbar } from '../components/HistoryToolbar';
import { RecordCard } from '../components/RecordCard';
import { countByFilter, viewRecords, type HistoryFilter, type HistorySort } from '../historyView';
import { buildHistoryRecords, summarizeHistory } from '../records';
import { getStudentSeminarPlacement } from '../../../lib/seminarStatus';

export default function HistoryPage() {
  const now = useNow();
  const history = useResource(() => api.listHistory({ pageSize: 999 }), 'history');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [sort, setSort] = useState<HistorySort>('recent');

  useEffect(() => {
    document.title = 'History - Seminex';
  }, []);

  const state = history.state;
  const items = state.status === 'success' ? state.data.items : null;
  const records = useMemo(() => items && now !== null
    ? buildHistoryRecords(items.filter((item) => getStudentSeminarPlacement(item.seminar, now) === 'history'), now)
    : [], [items, now]);
  const summary = useMemo(() => summarizeHistory(records), [records]);
  const counts = useMemo(() => countByFilter(records), [records]);
  const visible = useMemo(() => viewRecords(records, filter, query, sort), [records, filter, query, sort]);

  if (now === null) {
    return (
      <PageContainer>
        <LoadingRegion label="Loading current seminar times…" className="flex flex-col gap-space-xl">
          <div className="flex flex-col gap-2 border-b border-border-subtle pb-space-lg">
            <Skeleton className="h-10 w-44 max-w-full" />
            <Skeleton className="h-5 w-96 max-w-full" />
          </div>
          <div className="flex flex-col gap-space-md">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
        </LoadingRegion>
      </PageContainer>
    );
  }

  const isEmpty = state.status === 'success' && records.length === 0;
  const hasRecords = state.status === 'success' && records.length > 0;

  return (
    <PageContainer>
      <PageHeader
        title="History"
        subtitle="Review completed seminars, attendance records, and issued certificates."
        meta={
          hasRecords ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-maroon-container px-3 py-1 font-label-sm text-label-sm tabular-nums text-primary">
              <Icon name="workspace_premium" size={14} />
              {summary.ready} / {summary.completed} certificates ready
            </span>
          ) : null
        }
      />

      {state.status === 'loading' && (
        <LoadingRegion label="Loading your history" className="flex flex-col gap-space-md">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </LoadingRegion>
      )}

      {state.status === 'error' && (
        <StateMessage
          role="alert"
          icon="info"
          title="Your history could not be loaded"
          action={<RetryButton onClick={history.reload} />}
        >
          {errorText(state.code)}
        </StateMessage>
      )}

      {isEmpty && (
        <StateMessage
          role="status"
          icon="history"
          title="No finished seminars yet"
          action={
            <Link to="/seminars" className={actionPrimary}>
              Browse available seminars
            </Link>
          }
        >
          Seminars you register for appear here after they finish, with your attendance and certificates.
        </StateMessage>
      )}

      {hasRecords && (
        <>
          {state.status === 'success' && state.fromCache && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-lg bg-surface-container-low px-space-md py-space-sm font-body-sm text-body-sm text-text-secondary"
            >
              <Icon name="info" size={18} />
              You are offline. Showing the history saved on this device.
            </p>
          )}

          <HistoryToolbar
            query={query}
            onQueryChange={setQuery}
            filter={filter}
            onFilterChange={setFilter}
            counts={counts}
            sort={sort}
            onSortChange={setSort}
          />

          <p role="status" className="sr-only">
            Showing {visible.length} of {records.length} seminars
          </p>

          {visible.length > 0 ? (
            <ul className="flex flex-col gap-space-md">
              {visible.map((record) => (
                <li key={record.seminar.id}>
                  <RecordCard record={record} />
                </li>
              ))}
            </ul>
          ) : (
            <StateMessage
              icon="event_busy"
              title={query.trim() ? 'No seminars match your search' : 'No seminars in this view'}
              action={
                query.trim() ? (
                  <button type="button" onClick={() => setQuery('')} className={actionTonal}>Clear search</button>
                ) : (
                  <button type="button" onClick={() => setFilter('all')} className={actionTonal}>Show all completed</button>
                )
              }
            >
              {query.trim()
                ? 'Check the spelling, or search by a different title, speaker, or venue.'
                : 'None of your finished seminars fit this filter.'}
            </StateMessage>
          )}
        </>
      )}
    </PageContainer>
  );
}
