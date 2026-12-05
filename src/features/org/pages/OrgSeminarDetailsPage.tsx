import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../../api/client';
import { PageContainer } from '../../../components/shell/PageContainer';
import { Icon } from '../../../components/ui/Icon';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useNow } from '../../../hooks/useNow';
import { useResource } from '../../../hooks/useResource';
import { canOrgMemberWrite } from '../../../data/positions';
import { useOptionalOrgIdentity } from '../../../session/OrgIdentityProvider';
import { OrgSeminarHeader } from '../components/OrgSeminarHeader';
import { orgActionPrimary as actionPrimary } from '../orgActionStyles';
import { getOrgLifecycle } from '../seminarStatus';
import { OrgAttendanceTab } from '../tabs/OrgAttendanceTab';
import { OrgCertificatesTab } from '../tabs/OrgCertificatesTab';
import { OrgDetailsTab, type SeminarTab } from '../tabs/OrgDetailsTab';
import { OrgEvaluationTab } from '../tabs/OrgEvaluationTab';
import { OrgRegistrationsTab } from '../tabs/OrgRegistrationsTab';

function initialTab(): SeminarTab {
  if (typeof window === 'undefined') return 'details';
  const tab = window.location.hash.slice(1);
  return tab === 'registrations' || tab === 'attendance' || tab === 'evaluation' || tab === 'certificates' ? tab : 'details';
}

export default function OrgSeminarDetailsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const identity = useOptionalOrgIdentity();
  const canWrite = canOrgMemberWrite(identity?.position);
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState(false);
  const [activeTab, setActiveTab] = useState<SeminarTab>(initialTab);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState(false);
  const now = useNow();
  const listing = useResource(() => api.listOrgSeminars({ seminars: { pageSize: 999 }, drafts: { pageSize: 1 } }), `org-seminar-${id}`);
  const seminar = listing.state.status === 'success' ? listing.state.data.seminars.items.find((item) => item.id === id) : null;

  useEffect(() => {
    document.title = seminar ? `${seminar.title} - Seminex` : 'Seminar details - Seminex';
  }, [seminar]);

  if (listing.state.status === 'loading') {
    return (
      <PageContainer>
        <LoadingRegion label="Loading seminar details">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </LoadingRegion>
      </PageContainer>
    );
  }
  if (listing.state.status === 'error') {
    return (
      <PageContainer>
        <StateMessage
          role="alert"
          icon="info"
          title="Seminar details could not be loaded"
          action={<RetryButton onClick={listing.reload} />}
        >
          Try again when your connection is available.
        </StateMessage>
      </PageContainer>
    );
  }
  if (!seminar) {
    return (
      <PageContainer>
        <StateMessage
          role="status"
          icon="event_busy"
          title="Seminar not found"
          action={
            <Link to="/org/my-seminars" className={actionPrimary}>
              Back to My Seminars
            </Link>
          }
        >
          This seminar is not available in your organization workspace.
        </StateMessage>
      </PageContainer>
    );
  }
  if (now === null) {
    return (
      <PageContainer>
        <LoadingRegion label="Loading current seminar times…" className="flex flex-col gap-space-lg">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </LoadingRegion>
      </PageContainer>
    );
  }

  const status = getOrgLifecycle(seminar, now);

  async function openEditor() {
    if (editing || status === 'finished' || status === 'cancelled' || seminar?.publicationStatus === 'archived') return;
    setEditing(true);
    setEditError(false);
    const result = await api.createOrgEditDraft(seminar!.id);
    setEditing(false);
    if (result.ok) navigate(`/org/seminars/${result.data.id}/edit`);
    else setEditError(true);
  }

  async function archiveSeminar() {
    if (archiving || !seminar || seminar.publicationStatus !== 'published') return;
    setArchiving(true);
    setArchiveError(false);
    const result = await api.archiveOrgSeminar(seminar.id);
    setArchiving(false);
    if (!result.ok) {
      setArchiveError(true);
      return;
    }
    navigate('/org/my-seminars', { replace: true });
  }

  function selectTab(tab: SeminarTab) {
    setActiveTab(tab);
    window.history.replaceState(null, '', `#${tab}`);
  }

  return (
    <PageContainer>
      <OrgSeminarHeader
        seminar={seminar}
        status={status}
        canWrite={canWrite}
        editing={editing}
        editError={editError}
        archiving={archiving}
        archiveError={archiveError}
        onOpenEditor={openEditor}
        onArchiveSeminar={archiveSeminar}
        onClearArchiveError={() => setArchiveError(false)}
      />

      <div
        role="tablist"
        aria-label="Seminar sections"
        className="flex w-full items-center gap-1 overflow-x-auto rounded-xl bg-surface-container-high p-1.5"
      >
        {(
          [
            { value: 'details', label: 'Details', icon: 'info' },
            { value: 'registrations', label: `Registrations (${seminar.registeredCount ?? 0})`, icon: 'group' },
            {
              value: 'attendance',
              label: seminar.seminarType === 'webinar' ? 'Attendance & proof' : 'Attendance & scanner',
              icon: seminar.seminarType === 'webinar' ? 'fact_check' : 'qr_code_scanner',
            },
            { value: 'evaluation', label: 'Evaluation', icon: 'rate_review' },
            { value: 'certificates', label: 'Certificates', icon: 'workspace_premium' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={`tab-${tab.value}`}
            aria-selected={activeTab === tab.value}
            aria-controls={`panel-${tab.value}`}
            onClick={() => selectTab(tab.value)}
            className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-space-md font-body-sm-medium text-body-sm-medium tabular-nums transition-colors duration-150 ${
              activeTab === tab.value
                ? 'bg-surface-container-lowest text-primary shadow-card'
                : 'text-text-secondary hover:bg-surface-container-highest'
            }`}
          >
            <Icon name={tab.icon} size={18} />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'details' && <OrgDetailsTab seminar={seminar} onSelectTab={selectTab} />}
      {activeTab === 'registrations' && <OrgRegistrationsTab seminar={seminar} now={now} />}
      {activeTab === 'attendance' && <OrgAttendanceTab seminar={seminar} now={now} canWrite={canWrite} />}
      {activeTab === 'evaluation' && (
        <OrgEvaluationTab seminar={seminar} status={status} canWrite={canWrite} editing={editing} onOpenEditor={openEditor} />
      )}
      {activeTab === 'certificates' && (
        <OrgCertificatesTab
          seminar={seminar}
          now={now}
          canWrite={canWrite}
          canEditTemplate={canWrite && status !== 'finished' && status !== 'cancelled' && seminar.publicationStatus !== 'archived'}
          onOpenEditor={() => void openEditor()}
        />
      )}
    </PageContainer>
  );
}
