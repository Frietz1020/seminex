import type { OrgSeminar } from '../../../api/client';
import { Icon } from '../../../components/ui/Icon';
import { orgActionTonal as actionTonal } from '../orgActionStyles';

export type SeminarTab = 'details' | 'registrations' | 'attendance' | 'evaluation' | 'certificates';

interface OrgDetailsTabProps {
  seminar: OrgSeminar;
  onSelectTab: (tab: SeminarTab) => void;
}

export function OrgDetailsTab({ seminar, onSelectTab }: OrgDetailsTabProps) {
  return (
    <div
      id="panel-details"
      role="tabpanel"
      aria-labelledby="tab-details"
      className="grid items-start gap-space-lg lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]"
    >
      <section
        className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg"
        aria-labelledby="description-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="description-heading" className="font-headline-sm text-headline-sm text-on-surface">
            Collegiate syllabus &amp; description
          </h2>
          <span className="rounded-md bg-surface-container-low px-2.5 py-1 font-caption text-caption tabular-nums text-text-secondary">
            {seminar.reference}
          </span>
        </div>
        <p className="whitespace-pre-wrap font-body-base text-body-base leading-relaxed text-text-secondary">
          {seminar.overview || seminar.description}
        </p>
        {seminar.objectives && seminar.objectives.length > 0 && (
          <div className="border-t border-border-subtle pt-space-md">
            <h3 className="font-body-sm-medium text-body-sm-medium text-on-surface">Learning objectives</h3>
            <ul className="mt-space-sm flex flex-col gap-space-sm">
              {seminar.objectives.map((objective, index) => (
                <li key={`${index}-${objective}`} className="flex items-start gap-space-sm font-body-sm text-body-sm text-text-secondary">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-container-low font-label-sm text-label-sm tabular-nums text-primary">
                    {index + 1}
                  </span>
                  {objective}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid gap-space-sm border-t border-border-subtle pt-space-md tabular-nums sm:grid-cols-2">
          {[
            { label: 'Target participants', value: 'Not specified in seminar data' },
            { label: 'Attendance requirement', value: `${seminar.requiredAttendancePercent}% minimum` },
          ].map((item) => (
            <div key={item.label} className="flex flex-col gap-1 rounded-xl bg-surface-container-low p-space-md">
              <span className="font-caption text-caption text-text-secondary">{item.label}</span>
              <span className="font-body-sm-medium text-body-sm-medium text-on-surface">{item.value}</span>
            </div>
          ))}
        </div>
        <div className="grid gap-space-sm sm:grid-cols-2">
          <div className="flex items-start gap-space-sm rounded-xl bg-surface-container-low p-space-md">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-primary">
              <Icon name="record_voice_over" size={22} />
            </span>
            <div className="min-w-0">
              <h3 className="font-body-sm-medium text-body-sm-medium text-on-surface">Resource speaker</h3>
              <p className="mt-1 font-body-sm-medium text-body-sm-medium text-on-surface">{seminar.speaker.name}</p>
              {seminar.speaker.role && (
                <p className="font-caption text-caption text-text-secondary">{seminar.speaker.role}</p>
              )}
              {seminar.speaker.bio && (
                <p className="mt-1 font-caption text-caption text-text-secondary">{seminar.speaker.bio}</p>
              )}
            </div>
          </div>
          <div className="flex items-start gap-space-sm rounded-xl bg-surface-container-low p-space-md">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-primary">
              <Icon name="assignment_turned_in" size={22} />
            </span>
            <div className="flex flex-col gap-2">
              <h3 className="font-body-sm-medium text-body-sm-medium text-on-surface">Evaluation framework</h3>
              <p className="font-body-sm text-body-sm text-text-secondary">
                Open the Evaluation tab to view configured questions and submitted responses.
              </p>
              <div>
                <button type="button" onClick={() => onSelectTab('evaluation')} className={actionTonal}>
                  <Icon name="rate_review" size={16} />
                  Open Evaluation
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-space-lg">
        <section
          className="flex flex-col gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-lg"
          aria-labelledby="requirements-heading"
        >
          <div className="flex items-center gap-space-sm">
            <Icon name="verified_user" size={20} className="text-primary" />
            <h2 id="requirements-heading" className="font-title-md text-title-md text-on-surface">
              Attendance &amp; certificate requirements
            </h2>
          </div>
          <p className="font-body-sm text-body-sm text-text-secondary">
            Participants must meet the attendance threshold and have their time-in and time-out recorded.
          </p>
          <div className="rounded-xl bg-surface-container-low p-space-md">
            <p className="font-caption text-caption text-text-secondary">Required attendance</p>
            <p className="mt-1 font-headline-sm text-headline-sm tabular-nums text-primary">
              {seminar.requiredAttendancePercent}% of seminar duration
            </p>
          </div>
          {seminar.certificateEligibility && (
            <p className="font-caption text-caption text-text-secondary">{seminar.certificateEligibility}</p>
          )}
        </section>

        {seminar.venueGuidelines && (
          <section
            className="flex flex-col gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-lg"
            aria-labelledby="venue-guidelines-heading"
          >
            <div className="flex items-center gap-space-sm">
              <Icon name="location_on" size={20} className="text-primary" />
              <h2 id="venue-guidelines-heading" className="font-title-md text-title-md text-on-surface">
                Venue guidelines
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-text-secondary">{seminar.venueGuidelines}</p>
          </section>
        )}

        <section
          className="flex flex-col gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-lg"
          aria-labelledby="credential-preview-heading"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="credential-preview-heading" className="font-title-md text-title-md text-on-surface">
              Certificate preview
            </h2>
            <Icon name="workspace_premium" size={22} className="text-primary" />
          </div>
          <p className="font-body-sm text-body-sm text-text-secondary">
            Certificate template preview and issue status are available in the Certificates tab.
          </p>
          <div>
            <button type="button" onClick={() => onSelectTab('certificates')} className={actionTonal}>
              <Icon name="workspace_premium" size={16} />
              Open Certificates
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
