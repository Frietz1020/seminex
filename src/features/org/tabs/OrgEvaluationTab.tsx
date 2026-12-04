import { useState } from 'react';
import { api } from '../../../api/client';
import type { OrgSeminar, OrgSeminarEvaluationData, SurveyResponse } from '../../../api/client';
import { ExportMenu } from '../../../components/ui/ExportMenu';
import { Icon } from '../../../components/ui/Icon';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';
import { FormattedText } from '../../evaluation/components/FormattedText';
import { orgActionPrimary as actionPrimary, orgActionTonal as actionTonal } from '../orgActionStyles';
import { exportEvaluationResponses } from '../seminarDetailsHelpers';
import type { getOrgLifecycle } from '../seminarStatus';

interface OrgEvaluationTabProps {
  seminar: OrgSeminar;
  status: ReturnType<typeof getOrgLifecycle>;
  canWrite?: boolean;
  editing: boolean;
  onOpenEditor: () => Promise<void>;
}

export function OrgEvaluationTab({ seminar, status, canWrite = true, editing, onOpenEditor }: OrgEvaluationTabProps) {
  const id = seminar.id;
  const [evaluationView, setEvaluationView] = useState<'overview' | 'responses'>('overview');
  const [additionalEvaluationResponses, setAdditionalEvaluationResponses] = useState<{
    seminarId: string;
    items: SurveyResponse[];
    nextCursor: string | null;
    error: boolean;
  } | null>(null);
  const [loadingMoreEvaluationResponses, setLoadingMoreEvaluationResponses] = useState(false);
  const [evaluationExportError, setEvaluationExportError] = useState(false);

  const evaluationData = useResource<OrgSeminarEvaluationData>(
    () => api.getOrgSeminarEvaluation(id),
    `org-evaluation-${id}`,
  );

  const evaluationPayload: OrgSeminarEvaluationData =
    evaluationData.state.status === 'success'
      ? evaluationData.state.data
      : { survey: null, surveyVersions: [], aggregates: [], responses: { items: [], nextCursor: null } };
  const extraEvaluationResponses = additionalEvaluationResponses?.seminarId === id ? additionalEvaluationResponses : null;
  const evaluationResponses = [...evaluationPayload.responses.items, ...(extraEvaluationResponses?.items ?? [])];
  const evaluationCursor = extraEvaluationResponses ? extraEvaluationResponses.nextCursor : evaluationPayload.responses.nextCursor;
  const evaluationTotalCount = evaluationPayload.aggregates.reduce((total, aggregate) => total + aggregate.responseCount, 0);
  const currentEvaluationAggregate = evaluationPayload.survey
    ? evaluationPayload.aggregates.find(
        (aggregate) =>
          aggregate.surveyId === evaluationPayload.survey?.id && aggregate.surveyVersion === evaluationPayload.survey?.version,
      )
    : undefined;

  async function loadMoreEvaluationResponses() {
    if (!id || !evaluationCursor || loadingMoreEvaluationResponses) return;
    setLoadingMoreEvaluationResponses(true);
    setAdditionalEvaluationResponses((current) => (current?.seminarId === id ? { ...current, error: false } : current));
    const result = await api.getOrgSeminarEvaluation(id, { cursor: evaluationCursor, pageSize: 20 });
    setLoadingMoreEvaluationResponses(false);
    if (!result.ok) {
      setAdditionalEvaluationResponses((current) => ({
        seminarId: id,
        items: current?.seminarId === id ? current.items : [],
        nextCursor: evaluationCursor,
        error: true,
      }));
      return;
    }
    setAdditionalEvaluationResponses((current) => ({
      seminarId: id,
      items: [...(current?.seminarId === id ? current.items : []), ...result.data.responses.items],
      nextCursor: result.data.responses.nextCursor,
      error: false,
    }));
  }

  return (
    <div id="panel-evaluation" role="tabpanel" aria-labelledby="tab-evaluation" className="flex flex-col gap-space-lg">
      <section className="flex flex-col gap-space-md rounded-2xl border border-border-subtle bg-surface-card p-space-lg">
        <div className="flex flex-wrap items-end justify-between gap-space-md">
          <div>
            <h2 className="font-headline-sm text-headline-sm text-on-surface">Evaluation overview</h2>
            <p className="mt-1 max-w-2xl font-body-sm text-body-sm text-text-secondary">
              Anonymous responses and question summaries for this seminar.
            </p>
          </div>
          <div className="flex gap-space-sm">
            <ExportMenu
              label="Export responses"
              disabled={evaluationData.state.status !== 'success' || !evaluationTotalCount}
              onExport={(format) => {
                if (evaluationData.state.status !== 'success') return;
                setEvaluationExportError(false);
                void exportEvaluationResponses(seminar, id, format).then((result) => {
                  if (!result.ok) setEvaluationExportError(true);
                });
              }}
            />
            {canWrite && (
              <button
                type="button"
                disabled={editing || status === 'finished' || status === 'cancelled'}
                onClick={() => void onOpenEditor()}
                className={actionPrimary}
              >
                <Icon name="edit" size={18} />
                Edit evaluation
              </button>
            )}
          </div>
        </div>
        {evaluationExportError && (
          <p role="alert" className="rounded-lg border border-danger-soft bg-danger-surface px-space-md py-space-sm font-body-sm text-body-sm text-danger-ink">
            Could not export all evaluation responses. Please try again.
          </p>
        )}
        {evaluationData.state.status === 'loading' && (
          <LoadingRegion label="Loading evaluation data">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-52 rounded-xl" />
          </LoadingRegion>
        )}
        {evaluationData.state.status === 'error' && (
          <StateMessage
            role="alert"
            icon="sync_problem"
            title="Evaluation data could not be loaded"
            action={<RetryButton onClick={evaluationData.reload} />}
          >
            Reconnect and try again.
          </StateMessage>
        )}
        {evaluationData.state.status === 'success' && (
          <>
            <div className="grid divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-card tabular-nums sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
              <article className="p-space-md">
                <p className="font-caption text-caption text-text-secondary">Responses submitted</p>
                <p className="mt-1 font-headline-md text-headline-md text-primary">{evaluationTotalCount}</p>
              </article>
              <article className="p-space-md">
                <p className="font-caption text-caption text-text-secondary">Questions configured</p>
                <p className="mt-1 font-headline-md text-headline-md text-on-surface">
                  {evaluationPayload.survey?.sections.reduce((sum, section) => sum + section.questions.length, 0) ?? 0}
                </p>
              </article>
              <article className="p-space-md">
                <p className="font-caption text-caption text-text-secondary">Completion rate</p>
                <p className="mt-1 font-headline-md text-headline-md text-on-surface">
                  {currentEvaluationAggregate?.completionRate ?? 0}%
                </p>
                <p className="font-caption text-caption text-text-secondary">
                  {currentEvaluationAggregate?.responseCount ?? 0} responses from {currentEvaluationAggregate?.eligibleCount ?? 0} eligible participants
                </p>
              </article>
            </div>
            <div className="flex w-fit gap-1 rounded-xl bg-surface-container-high p-1.5" role="group" aria-label="Evaluation views">
              <button
                type="button"
                aria-pressed={evaluationView === 'overview'}
                onClick={() => setEvaluationView('overview')}
                className={`min-h-10 rounded-lg px-space-md font-body-sm-medium text-body-sm-medium ${
                  evaluationView === 'overview' ? 'bg-surface-container-lowest text-primary shadow-card' : 'text-text-secondary'
                }`}
              >
                Analytics overview
              </button>
              <button
                type="button"
                aria-pressed={evaluationView === 'responses'}
                onClick={() => setEvaluationView('responses')}
                className={`min-h-10 rounded-lg px-space-md font-body-sm-medium text-body-sm-medium tabular-nums ${
                  evaluationView === 'responses' ? 'bg-surface-container-lowest text-primary shadow-card' : 'text-text-secondary'
                }`}
              >
                Submission list ({evaluationTotalCount})
              </button>
            </div>
            {!evaluationPayload.survey ? (
              <StateMessage icon="rate_review" title="No evaluation form configured">
                Use Edit evaluation to add a survey in the seminar editor.
              </StateMessage>
            ) : evaluationView === 'overview' ? (
              <div className="grid gap-space-md xl:grid-cols-2">
                <article className="flex flex-col gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-lg">
                  <div>
                    <h3 className="font-title-md text-title-md text-on-surface">{evaluationPayload.survey.title}</h3>
                    <p className="mt-1 font-body-sm text-body-sm text-text-secondary">
                      {evaluationPayload.survey.instructions || 'No additional instructions.'}
                    </p>
                  </div>
                  {evaluationPayload.survey.sections.map((section) => (
                    <div key={section.id} className="border-t border-border-subtle pt-space-md">
                      <h4 className="font-body-sm-medium text-body-sm-medium text-on-surface">{section.title}</h4>
                      <ol className="mt-space-sm flex flex-col gap-space-sm">
                        {section.questions.map((question, index) => {
                          const questionAggregate = currentEvaluationAggregate?.questions.find(
                            (item) => item.questionId === question.id,
                          );
                          const answerCount = questionAggregate?.responseCount ?? 0;
                          const average = questionAggregate?.mean ?? null;
                          const options = 'options' in question ? question.options : [];
                          const distribution = questionAggregate?.distribution ?? [];
                          const comments = questionAggregate?.comments ?? [];
                          return (
                            <li key={question.id} className="rounded-xl bg-surface-container-low p-space-md">
                              <div className="flex items-start justify-between gap-space-sm">
                                <div>
                                  <p className="font-body-sm-medium text-body-sm-medium text-on-surface">
                                    {index + 1}. <FormattedText text={question.prompt} />
                                  </p>
                                  <p className="mt-1 font-caption text-caption tabular-nums text-text-secondary">
                                    {question.type}, {answerCount} responses
                                  </p>
                                </div>
                                {average !== null && (
                                  <span className="rounded-lg bg-surface-card px-2.5 py-1 font-label-sm text-label-sm tabular-nums text-primary">
                                    Average {average.toFixed(1)}
                                  </span>
                                )}
                              </div>
                              {options.length > 0 && (
                                <div className="mt-space-sm flex flex-col gap-2">
                                  {distribution.map((option) => {
                                    const count = option.count;
                                    const percent = option.percent;
                                    return (
                                      <div key={option.value}>
                                        <div className="mb-1 flex justify-between gap-2 font-caption text-caption tabular-nums text-text-secondary">
                                          <span>{option.label}</span>
                                          <span>
                                            {count} ({percent}%)
                                          </span>
                                        </div>
                                        <ProgressBar
                                          value={count}
                                          max={Math.max(answerCount, 1)}
                                          label={`${option.label}: ${count} responses`}
                                        />
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                              {question.type === 'paragraph' && comments.length > 0 && (
                                <ul className="mt-space-sm flex flex-col gap-2">
                                  {comments.map((answer, i) => (
                                    <li
                                      key={`${question.id}-${i}`}
                                      className="rounded-lg bg-surface-card p-space-sm font-caption text-caption text-text-secondary"
                                    >
                                      {answer}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ))}
                </article>
                <aside className="flex flex-col gap-space-md">
                  <div className="rounded-xl border border-border-subtle bg-surface-card p-space-lg">
                    <div className="flex items-center gap-space-sm">
                      <Icon name="rate_review" size={22} className="text-primary" />
                      <div>
                        <h3 className="font-title-md text-title-md text-on-surface">Response status</h3>
                        <p className="font-caption text-caption text-text-secondary">
                          Survey submissions are anonymous in this view.
                        </p>
                      </div>
                    </div>
                    <p className="mt-space-md font-headline-lg text-headline-lg tabular-nums text-primary">
                      {evaluationTotalCount}
                    </p>
                    <p className="font-body-sm text-body-sm text-text-secondary">responses received</p>
                  </div>
                </aside>
              </div>
            ) : (
              <section className="flex flex-col gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-lg">
                <h3 className="font-title-md text-title-md text-on-surface">Anonymous submissions</h3>
                {evaluationTotalCount === 0 ? (
                  <StateMessage icon="rate_review" title="No responses received">
                    Submitted evaluations will appear here.
                  </StateMessage>
                ) : (
                  evaluationResponses.map((response) => {
                    const responseSurvey = evaluationPayload.surveyVersions.find(
                      (survey) => survey.id === response.surveyId && survey.version === response.surveyVersion,
                    );
                    const questions = responseSurvey?.sections.flatMap((section) => section.questions) ?? [];
                    return (
                      <article key={response.id} className="rounded-xl bg-surface-container-low p-space-md">
                        <div className="mb-space-sm">
                          <span className="rounded-md bg-surface-card px-2.5 py-1 font-label-sm text-label-sm text-text-secondary">
                            Anonymous response
                          </span>
                        </div>
                        <dl className="grid gap-space-sm sm:grid-cols-2">
                          {questions.map((question) => (
                            <div key={question.id} className="rounded-lg bg-surface-card p-space-sm">
                              <dt className="font-caption text-caption text-text-secondary">
                                <FormattedText text={question.prompt} />
                              </dt>
                              <dd className="mt-1 font-body-sm text-body-sm text-on-surface">
                                {response.answers[question.id] || 'No response'}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </article>
                    );
                  })
                )}
                <p role="status" aria-live="polite" className="font-caption text-caption tabular-nums text-text-secondary">
                  Showing {evaluationResponses.length} of {evaluationTotalCount} responses.
                </p>
                {extraEvaluationResponses?.error && (
                  <p role="alert" className="font-body-sm text-body-sm text-danger">
                    Responses could not be loaded. Try again.
                  </p>
                )}
                {evaluationCursor && (
                  <button
                    type="button"
                    disabled={loadingMoreEvaluationResponses}
                    onClick={() => void loadMoreEvaluationResponses()}
                    className={actionTonal}
                  >
                    {loadingMoreEvaluationResponses ? 'Loading responses...' : 'Load more responses'}
                  </button>
                )}
              </section>
            )}
          </>
        )}
      </section>
    </div>
  );
}
