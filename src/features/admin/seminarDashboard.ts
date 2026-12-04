import { api } from '../../api/client';
import type {
  AdviserSeminarDashboardItem,
  ApiResult,
} from '../../api/client';
import type { OrgLifecycle } from '../org/seminarStatus';

export type SeminarRecord = AdviserSeminarDashboardItem;

export type SeminarDashboard = { records: SeminarRecord[] };

export const statusText: Record<OrgLifecycle, string> = {
  upcoming: 'Upcoming',
  ongoing: 'Ongoing',
  finished: 'Finished',
  cancelled: 'Cancelled',
};

export const statusClass: Record<OrgLifecycle, string> = {
  upcoming: 'bg-status-available-container text-status-available',
  ongoing: 'bg-secondary-container text-on-secondary-container',
  finished: 'bg-surface-container-high text-text-secondary',
  cancelled: 'bg-danger-surface text-danger-ink',
};

export const fmtDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));

export const fmtDateTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );

export async function loadSeminarDashboard(): Promise<ApiResult<SeminarDashboard>> {
  const result = await api.getAdviserSeminarDashboard();
  if (!result.ok) return result;
  return {
    ok: true,
    data: { records: result.data.items },
    fromCache: result.fromCache,
  };
}

export function attendanceRate(record: SeminarRecord) {
  return record.metrics.attendanceRate;
}
