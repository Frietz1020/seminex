import { Icon } from '../../../components/ui/Icon';
import type { IconName } from '../../../components/ui/icons';

export function AdminMetricCard({
  icon,
  label,
  value,
  detail,
  foot,
  note,
  ring,
}: {
  icon: IconName;
  label: string;
  value: string;
  detail: string;
  foot: string;
  note: string;
  ring?: number;
}) {
  return (
    <article className="relative flex min-h-44 flex-col justify-between overflow-hidden rounded-xl border border-border-subtle bg-surface-card p-space-lg">
      <div className="mb-space-sm flex items-center justify-between">
        <span className="font-label-sm text-label-sm font-semibold text-text-secondary">
          {label}
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container text-primary">
          <Icon name={icon} size={18} />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="font-display text-display leading-none text-primary">{value}</span>
          <p className="mt-1 font-caption text-caption text-text-secondary">{detail}</p>
        </div>
        {ring !== undefined && (
          <svg
            className="h-14 w-14 shrink-0 -rotate-90"
            viewBox="0 0 36 36"
            aria-label={`${ring}% attendance`}
          >
            <path
              className="text-surface-container"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.5"
            />
            <path
              className="text-primary"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              fill="none"
              stroke="currentColor"
              strokeDasharray={`${ring}, 100`}
              strokeLinecap="round"
              strokeWidth="3.5"
            />
          </svg>
        )}
      </div>
      <div className="mt-space-md flex items-center justify-between gap-2 border-t border-border-subtle pt-space-sm font-caption text-caption text-text-secondary">
        <span>{foot}</span>
        <span className="text-right font-body-sm-medium text-body-sm-medium text-primary">
          {note}
        </span>
      </div>
    </article>
  );
}
