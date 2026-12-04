import { Link } from 'react-router-dom';
import type { OrgIdentity } from '../../api/client';
import { useProfile } from '../../session/ProfileProvider';
import { Avatar } from '../ui/Avatar';
import { formatStudentLine } from '../../features/seminars/format';
import { BrandMark } from './BrandMark';
import { WorkspaceSwitcher } from './org/WorkspaceSwitcher';

/**
 * Desktop: name with student number and program, avatar (the logo lives only in the
 * sidebar). Below lg, where there is no sidebar: logo, avatar, and the name block from sm up.
 */
export function TopBar({
  workspaceIdentity,
  sidebarCollapsed = false,
}: {
  workspaceIdentity: OrgIdentity | null;
  sidebarCollapsed?: boolean;
}) {
  const { state } = useProfile();

  const profile = state.status === 'success' ? state.data : null;
  const fullName = profile ? `${profile.firstName} ${profile.lastName}` : '';

  return (
    <header
      className={`fixed inset-x-0 top-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between border-b border-border-subtle bg-surface-card/95 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur-md ${sidebarCollapsed ? 'lg:left-[72px]' : 'lg:left-64'} lg:h-16 lg:pl-space-xl lg:pr-space-xl lg:pt-0`}
    >
      <div className="flex items-center gap-space-md">
        <Link to="/home" aria-label="Seminex home" className="flex min-h-11 items-center rounded-lg lg:hidden">
          <BrandMark />
        </Link>
        {workspaceIdentity?.role === 'org_member' && (
          <div className="min-w-0 lg:hidden">
            <WorkspaceSwitcher identity={workspaceIdentity} variant="sheet" />
          </div>
        )}
      </div>

      <div className="flex items-center gap-space-md lg:gap-space-lg">
        <div className="flex items-center gap-space-sm">
          <div className="hidden flex-col text-right sm:flex" aria-busy={state.status === 'loading'}>
            {profile ? (
              <>
                <span className="font-body-sm-medium text-body-sm-medium leading-tight text-on-surface">
                  {fullName}
                </span>
                <span className="font-caption text-caption text-text-subtle">{formatStudentLine(profile)}</span>
              </>
            ) : state.status === 'loading' ? (
              <span aria-hidden="true" className="flex flex-col items-end gap-1">
                <span className="h-3.5 w-28 rounded bg-surface-container-high motion-safe:animate-pulse" />
                <span className="h-3 w-20 rounded bg-surface-container-high motion-safe:animate-pulse" />
              </span>
            ) : null}
          </div>
          <span className="sr-only sm:hidden">{fullName}</span>
          <Avatar
            src={profile?.avatarUrl}
            firstName={profile?.firstName ?? ''}
            lastName={profile?.lastName ?? ''}
            size="sm"
          />
        </div>
      </div>
    </header>
  );
}
