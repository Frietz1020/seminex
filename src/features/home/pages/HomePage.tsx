import { useEffect } from 'react';
import { api } from '../../../api/client';
import { PageContainer } from '../../../components/shell/PageContainer';
import { LoadingRegion, Skeleton } from '../../../components/ui/StateMessage';
import { useNow } from '../../../hooks/useNow';
import { useResource } from '../../../hooks/useResource';
import { useRegistration } from '../../seminars/useRegistration';
import { EvaluationBanner } from '../components/EvaluationBanner';
import { GreetingHeader } from '../components/GreetingHeader';
import { HistoryLinkCard } from '../components/HistoryLinkCard';
import { OngoingSection } from '../components/OngoingSection';
import { getStudentSeminarPlacement } from '../../../lib/seminarStatus';

export default function HomePage() {
  const now = useNow();
  const seminars = useResource(() => api.listMySeminars({ pageSize: 999 }), 'home-seminars', (page) => page.items.length === 0);
  const evaluations = useResource(
    () => api.listEvaluationsDue(),
    'home-evaluations',
    (due) => due.length === 0,
  );

  const baseItems = seminars.state.status === 'success' ? seminars.state.data.items : null;
  const registration = useRegistration(baseItems);
  const ongoingItems = now === null
    ? []
    : (registration.items ?? []).filter((item) => item.registration !== null && getStudentSeminarPlacement(item.seminar, now) === 'home');
  const isEmptyState = seminars.state.status !== 'loading' && seminars.state.status !== 'error' && ongoingItems.length === 0;
  const historyItems = now === null ? null : registration.items?.filter((item) => getStudentSeminarPlacement(item.seminar, now) === 'history') ?? null;
  const sectionState = seminars.state.status === 'success'
    ? { ...seminars.state, data: seminars.state.data.items }
    : seminars.state;

  useEffect(() => {
    document.title = 'Home - Seminex';
  }, []);

  if (now === null) {
    return (
      <PageContainer>
        <LoadingRegion label="Loading current seminar times…" className="flex flex-col gap-space-xl">
          <div className="flex flex-col gap-2 border-b border-border-subtle pb-space-lg">
            <Skeleton className="h-10 w-64 max-w-full" />
            <Skeleton className="h-5 w-80 max-w-full" />
          </div>
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </LoadingRegion>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <GreetingHeader showActions={!isEmptyState} />
      <HistoryLinkCard
        state={sectionState}
        items={historyItems}
        now={now}
        onRetry={seminars.reload}
      />
      <EvaluationBanner state={evaluations.state} onRetry={evaluations.reload} />
      <OngoingSection
        state={sectionState}
        items={registration.items}
        now={now}
        onRetry={seminars.reload}
      />
    </PageContainer>
  );
}
