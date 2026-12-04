import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/shell/BrandMark';
import { Icon } from '../components/ui/Icon';
import { useSession } from '../session/useSession';

function destinationForRole(role: string | undefined): { to: string; label: string } {
  switch (role) {
    case 'participant':
      return { to: '/home', label: 'Go to home' };
    case 'org_member':
      return { to: '/org', label: 'Go to organization portal' };
    case 'adviser':
      return { to: '/org/adviser/requests', label: 'Go to adviser portal' };
    default:
      return { to: '/', label: 'Back to portals' };
  }
}

export function NotFoundPage() {
  const session = useSession();
  const primary = destinationForRole(session?.role);

  useEffect(() => {
    document.title = 'Page not found - Seminex';
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-container-low px-gutter py-space-xl text-on-surface">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-card p-space-xl text-center shadow-card">
        <div className="mx-auto flex justify-center">
          <BrandMark size={44} />
        </div>
        <p className="mt-space-md font-label-sm text-label-sm font-semibold text-primary">404</p>
        <h1 className="mt-1 font-headline-md text-headline-md text-on-surface">Page not found</h1>
        <p className="mt-space-sm font-body-sm text-body-sm leading-relaxed text-text-secondary">
          The page you tried to open does not exist or may have moved.
        </p>

        <div className="mt-space-lg flex flex-wrap items-center justify-center gap-space-sm">
          <Link
            to={primary.to}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary-container px-5 font-body-sm-medium text-body-sm-medium text-on-primary shadow-card transition-[background-color,transform] duration-150 ease-out hover:bg-maroon-dark motion-safe:active:scale-[0.97]"
          >
            <Icon name="home" size={18} />
            <span>{primary.label}</span>
          </Link>
          {!session && (
            <Link
              to="/sign-in"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-surface-container px-5 font-body-sm-medium text-body-sm-medium text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
