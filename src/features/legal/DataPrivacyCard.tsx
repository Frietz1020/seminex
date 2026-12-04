import { Link } from 'react-router-dom';
import { Icon } from '../../components/ui/Icon';
import { CCS_SUPPORT_EMAIL, CCS_SUPPORT_MAILTO } from './PolicyPage';

export function DataPrivacyCard({ headingId = 'data-privacy-heading' }: { headingId?: string }) {
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-space-sm rounded-xl border border-border-subtle bg-surface-card p-space-lg"
    >
      <div className="flex items-center gap-space-xs">
        <Icon name="lock" size={18} className="text-primary" />
        <h2 id={headingId} className="font-body-sm-medium text-body-sm-medium text-on-surface">
          Data and privacy
        </h2>
      </div>
      <p className="font-caption text-caption leading-relaxed text-text-secondary">
        Seminar registrations, attendance logs, and issued certificate records are retained by the College of Computer
        Studies for institutional verification. Local offline caches on this device are cleared when you sign out.
      </p>
      <p className="font-caption text-caption leading-relaxed text-text-secondary">
        To request account removal, data export, or correction of locked institutional fields, email{' '}
        <a
          href={`${CCS_SUPPORT_MAILTO}?subject=Seminex%20Account%20or%20Data%20Request`}
          className="font-medium text-primary underline underline-offset-2 hover:text-maroon-dark"
        >
          {CCS_SUPPORT_EMAIL}
        </a>{' '}
        from your institutional address.
      </p>
      <div className="flex flex-wrap items-center gap-x-space-md gap-y-1 pt-1">
        <Link
          to="/privacy"
          className="inline-flex min-h-11 items-center gap-1.5 font-body-sm-medium text-body-sm-medium text-primary hover:underline"
        >
          <span>Read Privacy Policy</span>
          <Icon name="arrow_forward" size={16} />
        </Link>
      </div>
    </section>
  );
}
