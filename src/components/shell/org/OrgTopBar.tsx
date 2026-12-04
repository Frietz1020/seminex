import { Link } from 'react-router-dom';
import type { OrgIdentity } from '../../../api/client';
import type { ResourceState } from '../../../hooks/useResource';
import { Avatar } from '../../ui/Avatar';
import { BrandMark } from '../BrandMark';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

/**
 * Desktop: name with Student ID and position, then avatar. Below lg there is no sidebar,
 * so the logo and workspace button sit on the left.
 */
export function OrgTopBar({
  state,
  sidebarCollapsed = false,
}: {
  state: ResourceState<OrgIdentity>;
  sidebarCollapsed?: boolean;
}) {
  const identity = state.status === 'success' ? state.data : null;

  const detail = identity
    ? [identity.studentId, identity.position].filter(Boolean).join(', ')
    : '';
  const desktopLeftOffset = sidebarCollapsed
    ? 'lg:left-[72px]'
    : identity?.role === 'adviser'
      ? 'lg:left-72'
      : 'lg:left-64';

  return (
    <header className={`fixed inset-x-0 top-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-space-sm border-b border-border-subtle bg-surface-card/95 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur-md ${desktopLeftOffset} lg:h-16 lg:pl-space-xl lg:pr-space-xl lg:pt-0`}>
      <div className="flex min-w-0 items-center gap-space-md">
        <Link to="/org" aria-label="Seminex organization home" className="flex min-h-11 items-center rounded-lg lg:hidden">
          <BrandMark />
        </Link>
        <div className="min-w-0 lg:hidden">
          <WorkspaceSwitcher identity={identity} variant="sheet" />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-space-sm" aria-busy={state.status === 'loading'}>
        <div className="hidden flex-col text-right sm:flex">
          {identity ? (
            <>
              <span className="font-body-sm-medium text-body-sm-medium leading-tight text-on-surface">
                {identity.firstName} {identity.lastName}
              </span>
              <span className="font-caption text-caption text-text-subtle">{detail}</span>
            </>
          ) : state.status === 'loading' ? (
            <span aria-hidden="true" className="flex flex-col items-end gap-1">
              <span className="h-3.5 w-28 rounded bg-surface-container-high motion-safe:animate-pulse" />
              <span className="h-3 w-20 rounded bg-surface-container-high motion-safe:animate-pulse" />
            </span>
          ) : null}
        </div>
        {identity && <span className="sr-only sm:hidden">{`${identity.firstName} ${identity.lastName}`}</span>}
        <Avatar src={identity?.avatarUrl} firstName={identity?.firstName ?? ''} lastName={identity?.lastName ?? ''} size="sm" />
      </div>
    </header>
  );
}
