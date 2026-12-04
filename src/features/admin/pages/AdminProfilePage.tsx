import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ApiResult, OrgIdentity } from '../../../api/client';
import { api } from '../../../api/client';
import { PageContainer } from '../../../components/shell/PageContainer';
import { Icon } from '../../../components/ui/Icon';
import type { IconName } from '../../../components/ui/icons';
import { SelectMenu } from '../../../components/ui/SelectMenu';
import { Skeleton } from '../../../components/ui/StateMessage';
import { useOnlineStatus } from '../../../hooks/useOnlineStatus';
import { useResource } from '../../../hooks/useResource';
import { useOrgIdentity } from '../../../session/OrgIdentityProvider';
import { useSession } from '../../../session/useSession';
import { safeExternalHref } from '../../../lib/safeUrl';

type ProfilePreferences = {
  displayName: string;
  department: string;
  office: string;
  extension: string;
  hours: string;
};

type OversightSummary = {
  seminarCount: number;
  activeMembers: number;
  decisions: number;
};

const prefKey = (id: string) => `seminex.adviser.profile.${id}`;

const inputClass =
  'h-11 w-full rounded-xl border border-border-subtle bg-surface-container-lowest px-space-md font-body-sm text-body-sm text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20';

function getPreferences(identity: OrgIdentity): ProfilePreferences {
  const initial: ProfilePreferences = {
    displayName: `${identity.adviser.title} ${identity.firstName} ${identity.lastName}`.trim(),
    department: identity.organization.department,
    office: '',
    extension: '',
    hours: '',
  };
  try {
    const value = localStorage.getItem(prefKey(identity.accountId));
    return value ? { ...initial, ...(JSON.parse(value) as Partial<ProfilePreferences>) } : initial;
  } catch {
    return initial;
  }
}

async function loadOversightSummary(): Promise<ApiResult<OversightSummary>> {
  const [seminars, members, requests] = await Promise.all([
    api.listOrgSeminars(),
    api.listAdviserOrgMembers(),
    api.listAdviserOrgRequests(),
  ]);
  for (const result of [seminars, members, requests]) {
    if (!result.ok) return result;
  }
  if (!seminars.ok || !members.ok || !requests.ok) {
    return { ok: false, error: { code: 'network' } };
  }
  return {
    ok: true,
    data: {
      seminarCount: seminars.data.seminars.items.length,
      activeMembers: members.data.filter(
        (member) => member.category === 'member' && member.status === 'active',
      ).length,
      decisions: requests.data.filter(
        (request) => request.status === 'approved' || request.status === 'rejected',
      ).length,
    },
  };
}

export default function AdminProfilePage() {
  const { state, reload } = useOrgIdentity();
  const identity = state.status === 'success' ? state.data : null;
  const session = useSession();
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    document.title = 'Faculty adviser profile - Seminex';
  }, []);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    await api.signOut();
    navigate('/admin/sign-in', { replace: true });
  }

  return (
    <PageContainer width="full" className="admin-profile-page">
      <header className="mb-space-xl">
        <div className="mb-space-xs flex flex-wrap items-center gap-space-xs font-label-sm text-label-sm text-text-secondary">
          <span>Faculty adviser portal</span>
          <span>/</span>
          <span className="text-primary">Adviser profile &amp; governance</span>
        </div>
        <div className="flex flex-col justify-between gap-space-md lg:flex-row lg:items-start">
          <div>
            <h1 className="font-headline-xl text-headline-xl-mobile text-on-surface md:text-headline-xl">
              Faculty Adviser Profile &amp; Governance Credentials
            </h1>
            <p className="mt-1 max-w-4xl font-body-base text-body-base text-text-secondary">
              Manage your adviser identity, office contact information, and institutional portal
              preferences.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-space-sm rounded-xl bg-surface-container-low px-space-md py-space-sm">
            <Icon name="verified" size={20} className="text-primary" />
            <div>
              <span className="block font-label-sm text-label-sm text-text-secondary">
                Session status
              </span>
              <span className="font-body-sm-medium text-body-sm-medium text-on-surface">
                {session ? 'Active adviser session' : 'Session unavailable'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {!online && (
        <div
          role="status"
          className="mb-space-lg flex flex-wrap items-center justify-between gap-space-md rounded-xl bg-tertiary px-space-lg py-space-sm text-on-tertiary"
        >
          <div className="flex items-center gap-space-md">
            <Icon name="cloud_off" size={22} className="text-secondary-fixed" />
            <div>
              <span className="block font-body-sm-medium text-body-sm-medium">
                Working in cached offline mode
              </span>
              <span className="font-caption text-caption text-tertiary-fixed-dim">
                Saved profile preferences stay on this device while offline.
              </span>
            </div>
          </div>
          <span className="rounded bg-surface-container-lowest/10 px-space-sm py-1 font-label-sm text-label-sm">
            Local preferences
          </span>
        </div>
      )}

      {state.status === 'loading' ? (
        <ProfileSkeleton />
      ) : state.status === 'error' ? (
        <ProfileError onRetry={reload} />
      ) : identity ? (
        <AdminProfileContent
          identity={identity}
          onSignOut={signOut}
          signingOut={signingOut}
        />
      ) : (
        <ProfileEmpty />
      )}
    </PageContainer>
  );
}

function AdminProfileContent({
  identity,
  onSignOut,
  signingOut,
}: {
  identity: OrgIdentity;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  const [preferences, setPreferences] = useState(() => getPreferences(identity));
  const [photo, setPhoto] = useState(identity.avatarUrl ?? '');
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState('');
  const summary = useResource(loadOversightSummary, `admin-profile-summary-${identity.accountId}`);
  const session = useSession();
  const fullName =
    preferences.displayName ||
    `${identity.adviser.title} ${identity.firstName} ${identity.lastName}`.trim();
  const initials = `${identity.firstName[0] ?? ''}${identity.lastName[0] ?? ''}`.toUpperCase();

  function update(key: keyof ProfilePreferences, value: string) {
    setPreferences((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function changePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFailure('Choose an image smaller than 5 MB.');
      event.target.value = '';
      return;
    }
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setFailure('Choose a PNG or JPG image.');
      event.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhoto(String(reader.result ?? ''));
      setFailure('');
      setSaved(false);
    };
    reader.readAsDataURL(file);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure('');
    try {
      localStorage.setItem(prefKey(identity.accountId), JSON.stringify(preferences));
      setSaved(true);
    } catch {
      setFailure(
        'These settings could not be saved in this browser. Check local storage availability and try again.',
      );
    }
  }

  function discard() {
    setPreferences(getPreferences(identity));
    setPhoto(identity.avatarUrl ?? '');
    setSaved(false);
    setFailure('');
  }

  const summaryData = summary.state.status === 'success' ? summary.state.data : null;
  const letterUrl: string | undefined = undefined;

  return (
    <div className="admin-profile-grid min-w-0 gap-space-lg">
      <div className="admin-profile-main flex min-w-0 flex-col gap-space-lg">
        <section className="flex flex-col rounded-xl border border-border-subtle bg-surface-card p-space-lg">
          <div className="-mx-space-lg -mt-space-lg mb-space-md flex flex-wrap items-center justify-between gap-space-sm rounded-t-xl bg-surface-container-low px-space-lg pb-space-md pt-space-lg">
            <div className="flex items-center gap-space-sm">
              <Icon name="badge" size={22} className="text-primary" />
              <h2 className="font-title-md text-title-md text-on-surface">
                Adviser Identity &amp; Accreditation
              </h2>
            </div>
            <span className="rounded-full bg-surface-container-highest px-space-sm py-1 font-label-sm text-label-sm font-semibold text-primary">
              Faculty account
            </span>
          </div>

          <div className="mb-space-lg flex flex-col gap-space-lg border-b border-border-subtle pb-space-lg sm:flex-row sm:items-start">
            <div className="relative h-28 w-28 shrink-0 overflow-visible">
              <div className="h-28 w-28 overflow-hidden rounded-2xl bg-surface-container">
                {photo ? (
                  <img src={photo} alt="Adviser profile" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-primary-container font-headline-md text-headline-md text-on-primary">
                    {initials}
                  </div>
                )}
              </div>
              <span className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-lg bg-primary-container text-on-primary">
                <Icon name="verified_user" size={16} />
              </span>
            </div>

            <div className="flex min-w-0 flex-1 flex-col justify-center">
              <span className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-md bg-secondary-fixed px-space-sm py-1 font-label-sm text-label-sm text-on-secondary-fixed-variant">
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-secondary" />
                Faculty adviser · Active session
              </span>
              <h3 className="font-headline-md text-headline-md font-bold leading-tight text-on-surface">
                {fullName}
              </h3>
              <p className="mt-0.5 font-body-sm text-body-sm text-text-secondary">
                Faculty adviser for {identity.organization.name}
              </p>
              <div className="mt-space-sm flex flex-wrap items-center gap-space-md pt-space-xs">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-space-xs rounded-lg border border-outline-variant/80 bg-surface-card px-space-md py-1.5 font-body-sm-medium text-body-sm-medium text-on-surface shadow-card transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out hover:border-outline hover:bg-surface-container-low focus-within:ring-2 focus-within:ring-primary/30 motion-safe:active:scale-[0.97]">
                  <Icon name="photo_camera" size={16} />
                  Change Photo
                  <input
                    className="sr-only"
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={changePhoto}
                  />
                </label>
                <span className="font-caption text-caption text-text-secondary">
                  PNG or JPG, up to 5 MB (preview only)
                </span>
              </div>
            </div>
          </div>

          <div className="mb-space-lg">
            <div className="mb-space-xs flex flex-wrap items-center justify-between gap-space-sm">
              <div className="flex items-center gap-1.5 text-text-secondary">
                <Icon name="lock" size={16} />
                <span className="font-label-sm text-label-sm font-semibold">
                  Read-only institutional credentials
                </span>
              </div>
              <span className="font-caption text-caption text-text-secondary">
                Provided by your signed-in adviser account
              </span>
            </div>
            <div className="grid gap-space-md rounded-xl bg-surface-container-low p-space-md md:grid-cols-3">
              <Credential
                label="Faculty employee number"
                value="Not provided"
                detail="No employee number is stored"
                icon="badge"
              />
              <Credential
                label="Institutional email"
                value={identity.email}
                detail="Signed-in account"
                icon="verified"
              />
              <Credential
                label="Collegiate affiliate"
                value={identity.organization.name}
                detail={identity.organization.department}
                icon="corporate_fare"
              />
            </div>
          </div>

          <form onSubmit={save}>
            <div className="mb-space-sm flex items-center gap-1.5 text-primary">
              <Icon name="edit" size={18} />
              <span className="font-label-sm text-label-sm font-semibold">
                Faculty contact &amp; office schedule
              </span>
            </div>
            <div className="grid gap-space-md md:grid-cols-2">
              <label className="flex flex-col gap-space-xs">
                <span className="font-label-sm text-label-sm text-text-secondary">
                  Salutation &amp; full academic name
                </span>
                <input
                  required
                  maxLength={100}
                  className={inputClass}
                  value={preferences.displayName}
                  onChange={(e) => update('displayName', e.target.value)}
                />
              </label>
              <div className="flex flex-col gap-space-xs">
                <label
                  htmlFor="admin-profile-department"
                  className="font-label-sm text-label-sm text-text-secondary"
                >
                  Academic department
                </label>
                <SelectMenu
                  id="admin-profile-department"
                  ariaLabel="Academic department"
                  value={preferences.department}
                  onChange={(value) => update('department', value)}
                  options={[{ value: identity.organization.department, label: identity.organization.department }]}
                />
              </div>
              <label className="flex flex-col gap-space-xs">
                <span className="font-label-sm text-label-sm text-text-secondary">
                  Campus consultation office
                </span>
                <input
                  maxLength={160}
                  className={inputClass}
                  placeholder="Add office location"
                  value={preferences.office}
                  onChange={(e) => update('office', e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-space-xs">
                <span className="font-label-sm text-label-sm text-text-secondary">
                  Office contact extension
                </span>
                <input
                  maxLength={80}
                  className={inputClass}
                  placeholder="Add contact extension"
                  value={preferences.extension}
                  onChange={(e) => update('extension', e.target.value)}
                />
              </label>
              <label className="col-span-1 flex flex-col gap-space-xs md:col-span-2">
                <span className="font-label-sm text-label-sm text-text-secondary">
                  Student council consultation hours
                </span>
                <input
                  maxLength={180}
                  className={inputClass}
                  placeholder="Add consultation days and hours"
                  value={preferences.hours}
                  onChange={(e) => update('hours', e.target.value)}
                />
                <span className="font-caption text-caption text-text-secondary">
                  These contact preferences are saved on this device; server-side adviser profile
                  updates are not available yet.
                </span>
              </label>
            </div>

            {failure && (
              <p
                role="alert"
                className="mt-space-md rounded-lg border border-danger-soft bg-danger-surface p-space-sm font-body-sm text-body-sm text-danger-ink"
              >
                {failure}
              </p>
            )}
            {saved && (
              <p
                role="status"
                className="mt-space-md rounded-lg bg-status-available-container p-space-sm font-body-sm text-body-sm text-status-available"
              >
                Profile preferences saved on this device.
              </p>
            )}

            <div className="-mx-space-lg -mb-space-lg mt-space-lg flex flex-wrap items-center justify-end gap-space-md rounded-b-xl bg-surface-container-low p-space-lg">
              <button
                type="button"
                onClick={discard}
                className="rounded-xl bg-surface px-space-lg py-2.5 font-body-sm-medium text-body-sm-medium text-on-surface transition-colors duration-150 hover:bg-surface-container"
              >
                Discard Changes
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-space-xs rounded-xl bg-primary-container px-space-xl py-2.5 font-body-sm-medium text-body-sm-medium text-on-primary transition-colors duration-150 hover:bg-primary"
              >
                <Icon name="save" size={18} />
                Save Profile Changes
              </button>
            </div>
          </form>
        </section>

        <section className="flex flex-col gap-space-md">
          <div className="flex flex-wrap items-center justify-between gap-space-sm">
            <div className="flex items-center gap-space-sm">
              <Icon name="fact_check" size={22} className="text-primary" />
              <h2 className="font-title-md text-title-md text-on-surface">
                Advisory Term Oversight Summary
              </h2>
            </div>
            <span className="font-label-sm text-label-sm text-text-secondary">
              Current organization
            </span>
          </div>

          {summary.state.status === 'loading' ? (
            <div className="grid gap-space-md md:grid-cols-3">
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-32 rounded-xl" />
            </div>
          ) : summaryData ? (
            <div className="grid divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-card tabular-nums md:grid-cols-3 md:divide-x md:divide-y-0">
              <SummaryMetric
                icon="school"
                label="Supervised seminars"
                value={summaryData.seminarCount}
                detail="Published seminars in your organization"
              />
              <SummaryMetric
                icon="group"
                label="Active council roster"
                value={summaryData.activeMembers}
                detail="Active members and officers"
              />
              <SummaryMetric
                icon="verified"
                label="Access decisions"
                value={summaryData.decisions}
                detail="Approved or rejected requests"
              />
            </div>
          ) : (
            <div className="rounded-xl bg-surface-container-low p-space-md font-body-sm text-body-sm text-text-secondary">
              Oversight metrics are unavailable right now.{' '}
              <button
                type="button"
                onClick={summary.reload}
                className="font-body-sm-medium text-body-sm-medium text-primary underline"
              >
                Retry
              </button>
            </div>
          )}

          <div className="flex items-center gap-space-md rounded-xl bg-surface-container-low p-space-md">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary">
              <Icon name="verified_user" size={20} />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="font-body-sm-medium text-body-sm-medium text-primary">
                Adviser session active
              </span>
              <p className="font-caption text-caption text-text-secondary">
                Your access is based on the signed-in faculty account and organization assignment.
              </p>
            </div>
          </div>
        </section>
      </div>

      <div className="admin-profile-aside flex min-w-0 flex-col gap-space-lg">
        <section className="flex flex-col rounded-xl border border-border-subtle bg-surface-card p-space-lg">
          <div className="appointment-charter-header mb-space-md flex flex-nowrap items-center justify-between gap-space-sm">
            <div className="flex min-w-0 items-center gap-space-md">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary">
                <Icon name="verified_user" size={18} />
              </span>
              <h2 className="whitespace-nowrap font-title-md text-title-md font-semibold text-on-surface">
                Appointment Charter
              </h2>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm font-semibold leading-4 text-text-secondary">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-text-subtle" />
              Record status
            </span>
          </div>

          <div className="mb-space-md flex flex-col gap-space-sm rounded-xl bg-surface-container-low p-space-md">
            <CharterFact label="Governed entity" value={identity.organization.name} />
            <CharterFact
              label="Designated capacity"
              value={identity.position || 'Faculty adviser'}
            />
            <div className="grid grid-cols-2 gap-space-sm pt-space-xs">
              <CharterFact label="Appointment date" value="Not provided" />
              <CharterFact label="Mandate cycle" value="Not provided" />
            </div>
            <CharterFact label="Organization adviser record" value={identity.adviser.id} />
          </div>

          <p className="mb-space-md font-body-sm text-body-sm leading-relaxed text-text-secondary">
            The current account record identifies you as the faculty adviser for this organization.
            Appointment dates and charter documents are not included in the available profile data.
          </p>

          {safeExternalHref(letterUrl) ? (
            <a
              href={safeExternalHref(letterUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl bg-surface-container p-space-md text-on-surface transition-colors duration-150 hover:bg-surface-container-high"
            >
              <span className="flex items-center gap-space-sm">
                <Icon name="description" size={22} className="text-primary" />
                <span className="font-body-sm-medium text-body-sm-medium">
                  Official Appointment Letter
                </span>
              </span>
              <Icon name="arrow_forward" size={18} />
            </a>
          ) : (
            <div className="flex items-center justify-between rounded-xl bg-surface-container p-space-md text-text-secondary">
              <span className="flex items-center gap-space-sm">
                <Icon name="description" size={22} />
                <span>
                  <span className="block font-body-sm-medium text-body-sm-medium">
                    Official Appointment Letter
                  </span>
                  <span className="font-caption text-caption">
                    No document is attached to this account
                  </span>
                </span>
              </span>
              <Icon name="lock" size={18} />
            </div>
          )}
        </section>

        <section className="flex flex-col rounded-xl border border-border-subtle bg-surface-card p-space-lg">
          <div className="mb-space-md flex items-center justify-between">
            <div className="flex items-center gap-space-xs">
              <Icon name="event_note" size={20} className="text-primary" />
              <h2 className="font-title-md text-title-md text-on-surface">Workspace Access</h2>
            </div>
            <span className="font-label-sm text-label-sm text-text-secondary">Portals</span>
          </div>

          <div className="mb-space-md flex flex-col gap-space-sm">
            <WorkspaceOption
              current
              label="Faculty Adviser Portal"
              detail="Member requests, seminars, and audit oversight."
            />
            <WorkspaceOption
              label="Participant Portal"
              detail="Not available for adviser accounts."
              disabled
            />
            <WorkspaceOption
              label="Organization Portal"
              detail="Requires an active organization officer account."
              disabled
            />
          </div>

          <button
            type="button"
            disabled
            className="inline-flex w-full items-center justify-center gap-space-xs rounded-xl bg-surface-container py-2.5 font-body-sm-medium text-body-sm-medium text-text-secondary disabled:cursor-not-allowed"
          >
            <Icon name="swap_horiz" size={18} />
            Faculty adviser workspace active
          </button>
        </section>

        <section className="flex flex-col rounded-xl border border-border-subtle bg-surface-card p-space-lg">
          <div className="mb-space-sm flex items-center gap-space-xs text-primary">
            <Icon name="lock" size={18} />
            <span className="font-label-sm text-label-sm font-semibold">
              Security &amp; Session
            </span>
          </div>

          <div className="mb-space-md rounded-xl bg-surface-container-low p-space-md">
            <div className="mb-1 flex items-center gap-space-sm">
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${session ? 'bg-status-available' : 'bg-danger-ink'}`}
              />
              <span className="font-body-sm-medium text-body-sm-medium text-on-surface">
                Faculty email sign-in
              </span>
            </div>
            <p className="break-all font-caption text-caption text-text-secondary">
              {identity.email}
            </p>
            <p className="mt-1 font-caption text-caption tabular-nums text-text-secondary">
              {session
                ? `This adviser session is active${
                    session.expiresAt
                      ? ` until ${new Intl.DateTimeFormat(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        }).format(session.expiresAt)}`
                      : ''
                  }.`
                : 'No active session is available.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            disabled={signingOut}
            className="flex w-full items-center justify-center gap-space-xs rounded-xl border border-danger-soft bg-transparent py-2.5 font-body-sm-medium text-body-sm-medium text-danger-ink transition-colors duration-150 hover:bg-danger-surface disabled:opacity-60"
          >
            <Icon name="logout" size={18} />
            {signingOut ? 'Signing out…' : 'Sign out of faculty adviser portal'}
          </button>
          <span className="mt-space-xs text-center font-caption text-caption text-text-secondary">
            Signing out ends this adviser session on this device.
          </span>
        </section>
      </div>
    </div>
  );
}

function Credential({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: IconName;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="font-label-sm text-label-sm text-text-secondary">{label}</span>
      <span
        className="mt-0.5 truncate font-body-sm-medium text-body-sm-medium text-on-surface"
        title={value}
      >
        {value}
      </span>
      <span className="mt-0.5 flex items-center gap-1 font-caption text-caption text-text-secondary">
        <Icon name={icon} size={14} className="text-primary" />
        {detail}
      </span>
    </div>
  );
}

function SummaryMetric({
  icon,
  label,
  value,
  detail,
}: {
  icon: IconName;
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <article className="flex flex-col p-space-md">
      <div className="mb-space-xs flex items-center justify-between gap-2">
        <span className="font-label-sm text-label-sm text-text-secondary">{label}</span>
        <Icon name={icon} size={18} className="text-primary" />
      </div>
      <div className="flex items-baseline gap-space-xs">
        <span className="font-display text-display font-bold leading-none text-on-surface">
          {value.toLocaleString()}
        </span>
        <span className="font-label-sm text-label-sm text-text-secondary">records</span>
      </div>
      <p className="mt-space-xs font-caption text-caption text-text-secondary">{detail}</p>
    </article>
  );
}

function CharterFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="font-label-sm text-label-sm text-text-secondary">{label}</span>
      <span className="break-words font-body-sm-medium text-body-sm-medium text-on-surface">
        {value}
      </span>
    </div>
  );
}

function WorkspaceOption({
  current = false,
  label,
  detail,
  disabled = false,
}: {
  current?: boolean;
  label: string;
  detail: string;
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex items-start gap-space-sm rounded-xl p-space-md ${
        current
          ? 'bg-primary-container text-on-primary'
          : 'bg-surface-container-low text-on-surface'
      } ${disabled ? 'opacity-75' : ''}`}
    >
      <Icon
        name={current ? 'check_circle' : 'lock'}
        size={18}
        className="mt-0.5 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2">
          <span className="font-body-sm-medium text-body-sm-medium">{label}</span>
          {current && (
            <span className="rounded bg-surface-container-lowest/20 px-space-xs py-0.5 font-label-sm text-label-sm">
              Current
            </span>
          )}
        </div>
        <p
          className={`mt-1 font-caption text-caption ${
            current ? 'text-on-primary/80' : 'text-text-secondary'
          }`}
        >
          {detail}
        </p>
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-space-lg xl:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-space-lg">
        <Skeleton className="h-[34rem] rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
      <div className="flex flex-col gap-space-lg">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    </div>
  );
}

function ProfileEmpty() {
  return (
    <section className="my-space-lg flex min-h-96 flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-card p-space-xl text-center">
      <span className="mb-space-md flex h-16 w-16 items-center justify-center rounded-full bg-surface-container text-text-secondary">
        <Icon name="group_off" size={32} />
      </span>
      <h2 className="mb-space-xs font-headline-md text-headline-md text-on-surface">
        Adviser record unavailable
      </h2>
      <p className="max-w-md font-body-sm text-body-sm text-text-secondary">
        No faculty adviser credentials are available for this session. Return to faculty adviser
        sign in and verify the faculty account.
      </p>
    </section>
  );
}

function ProfileError({ onRetry }: { onRetry: () => void }) {
  return (
    <section
      role="alert"
      className="my-space-lg flex min-h-96 flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-card p-space-xl text-center"
    >
      <span className="mb-space-md flex h-16 w-16 items-center justify-center rounded-full bg-danger-surface text-danger-ink">
        <Icon name="error" size={32} />
      </span>
      <h2 className="mb-space-xs font-headline-md text-headline-md text-on-surface">
        Adviser profile unavailable
      </h2>
      <p className="mb-space-lg max-w-md font-body-sm text-body-sm text-text-secondary">
        We could not validate the adviser account. Check the connection and retry.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 items-center gap-space-xs rounded-xl bg-primary-container px-space-lg font-body-sm-medium text-body-sm-medium text-on-primary"
      >
        <Icon name="refresh" size={18} />
        Retry
      </button>
    </section>
  );
}
