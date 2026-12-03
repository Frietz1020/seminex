import { api } from '../../api/client';
import type {
  ApiResult,
  CertificateRecord,
  OrgRegistration,
  OrgSeminar,
  ScanLedgerEntry,
} from '../../api/client';
import type { OrgLifecycle } from '../org/seminarStatus';
import { isEligibleOrgRegistration } from './attendanceStatus';

export type SeminarRecord = {
  seminar: OrgSeminar;
  roster: OrgRegistration[];
  ledger: ScanLedgerEntry[];
  certificates: CertificateRecord[];
};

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
  const listing = await api.listOrgSeminars({ seminars: { pageSize: 999 } });
  if (!listing.ok) return listing;
  const loaded = await Promise.all(
    listing.data.seminars.items.map(async (seminar) => {
      const [roster, ledger, certificates] = await Promise.all([
        api.listOrgRoster(seminar.id),
        api.listLedger(seminar.id),
        api.getOrgSeminarCertificates(seminar.id),
      ]);
      if (!roster.ok) return roster;
      if (!ledger.ok) return ledger;
      if (!certificates.ok) return certificates;
      return {
        ok: true as const,
        data: {
          seminar,
          roster: roster.data,
          ledger: ledger.data,
          certificates: certificates.data.records,
        },
      };
    }),
  );
  const failed = loaded.find((result) => !result.ok);
  if (failed && !failed.ok) return failed;
  return {
    ok: true,
    data: {
      records: loaded
        .filter((result): result is Extract<typeof result, { ok: true }> => result.ok)
        .map((result) => result.data),
    },
    fromCache: listing.fromCache,
  };
}

export function attendanceRate(record: SeminarRecord) {
  const registered = record.roster.filter((row) =>
    isEligibleOrgRegistration(row.status, Boolean(row.removal)),
  );
  if (!registered.length) return null;
  const present = new Set(
    record.ledger
      .filter((entry) => entry.kind === 'time_in')
      .map((entry) => entry.studentId),
  ).size;
  return Math.min(100, Math.round((present / registered.length) * 100));
}
