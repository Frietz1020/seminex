import type { OrgRegistration, ScanLedgerEntry } from '../../../api/client';
import { Icon } from '../../../components/ui/Icon';
import { registrationDate } from '../seminarDetailsHelpers';

export function RegistrationRows({ rows, ledger }: { rows: OrgRegistration[]; ledger: ScanLedgerEntry[] }) {
  const registrationLabel = (row: OrgRegistration) =>
    row.removal ? 'Removed' : row.status === 'released' ? 'Released' : row.status === 'confirmed' || row.confirmedAt ? 'Confirmed' : 'Unconfirmed';
  const attendanceLabel = (studentId: string) => {
    const latest = ledger
      .filter((entry) => entry.studentId === studentId && entry.kind !== 'correction')
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    return latest?.kind === 'time_out' ? 'Time-out recorded' : latest?.kind === 'time_in' ? 'Time-in recorded' : 'No scan yet';
  };
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-border-subtle md:block">
        <table className="w-full border-collapse text-left">
          <thead className="bg-surface-container-low font-caption text-caption text-text-secondary">
            <tr>
              <th className="px-space-md py-space-md font-semibold">Student</th>
              <th className="px-space-md py-space-md font-semibold">Student ID</th>
              <th className="px-space-md py-space-md font-semibold">Program &amp; block</th>
              <th className="px-space-md py-space-md font-semibold">Registered</th>
              <th className="px-space-md py-space-md font-semibold">Attendance</th>
              <th className="px-space-md py-space-md font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {rows.map((row) => {
              const name = `${row.firstName} ${row.middleInitial ? `${row.middleInitial}. ` : ''}${row.lastName}`;
              const scanStatus = attendanceLabel(row.studentId);
              const registrationStatus = registrationLabel(row);
              return (
                <tr key={row.id} className="font-body-sm text-body-sm text-on-surface hover:bg-surface-container-low/60">
                  <td className="px-space-md py-space-md">
                    <span className="block font-body-sm-medium text-body-sm-medium">{name}</span>
                    <span className="block font-caption text-caption text-text-secondary">{row.email}</span>
                  </td>
                  <td className="px-space-md py-space-md font-mono tabular-nums">{row.studentId}</td>
                  <td className="px-space-md py-space-md">
                    {row.program ?? 'Program not provided'} · {row.yearLevel ?? 'Year not provided'}-{row.block ?? 'Block not provided'}
                  </td>
                  <td className="px-space-md py-space-md tabular-nums">{registrationDate(row.registeredAt)}</td>
                  <td className="px-space-md py-space-md">
                    <span
                      className={`inline-flex items-center gap-1.5 font-label-sm text-label-sm ${
                        scanStatus === 'No scan yet' ? 'text-text-secondary' : 'text-status-available'
                      }`}
                    >
                      <Icon name={scanStatus === 'No scan yet' ? 'schedule' : 'verified'} size={16} />
                      {scanStatus}
                    </span>
                  </td>
                  <td className="px-space-md py-space-md">
                    <span
                      className={`rounded-md px-2.5 py-1 font-label-sm text-label-sm ${
                        registrationStatus === 'Released' || registrationStatus === 'Removed'
                          ? 'bg-danger-surface text-danger'
                          : 'bg-status-available-container text-status-available'
                      }`}
                    >
                      {registrationStatus}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-col gap-space-sm md:hidden">
        {rows.map((row) => {
          const name = `${row.firstName} ${row.middleInitial ? `${row.middleInitial}. ` : ''}${row.lastName}`;
          const initials = `${row.firstName[0] ?? ''}${row.lastName[0] ?? ''}`.toUpperCase();
          const scanStatus = attendanceLabel(row.studentId);
          const registrationStatus = registrationLabel(row);
          return (
            <article key={row.id} className="flex flex-col gap-space-sm rounded-xl bg-surface-container-low p-space-md">
              <div className="flex items-start justify-between gap-space-sm">
                <div className="flex min-w-0 items-center gap-space-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container font-body-sm-medium text-body-sm-medium text-on-primary">
                    {initials}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate font-body-sm-medium text-body-sm-medium text-on-surface">{name}</h3>
                    <p className="truncate font-caption text-caption tabular-nums text-text-secondary">
                      {row.studentId} · {row.email}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-1 font-label-sm text-label-sm ${
                    registrationStatus === 'Released' || registrationStatus === 'Removed'
                      ? 'bg-danger-surface text-danger'
                      : 'bg-status-available-container text-status-available'
                  }`}
                >
                  {registrationStatus}
                </span>
              </div>
              <dl className="grid grid-cols-2 gap-x-space-md gap-y-space-sm border-t border-border-subtle pt-space-sm">
                <div>
                  <dt className="font-caption text-caption text-text-secondary">Program &amp; block</dt>
                  <dd className="font-body-sm-medium text-body-sm-medium text-on-surface">
                    {row.program ?? 'Program not provided'} · {row.yearLevel ?? 'Year not provided'}-{row.block ?? 'Block not provided'}
                  </dd>
                </div>
                <div>
                  <dt className="font-caption text-caption text-text-secondary">Registered</dt>
                  <dd className="font-body-sm-medium text-body-sm-medium tabular-nums text-on-surface">
                    {registrationDate(row.registeredAt)}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-caption text-caption text-text-secondary">Attendance</dt>
                  <dd
                    className={`inline-flex items-center gap-1.5 font-body-sm-medium text-body-sm-medium ${
                      scanStatus === 'No scan yet' ? 'text-text-secondary' : 'text-status-available'
                    }`}
                  >
                    <Icon name={scanStatus === 'No scan yet' ? 'schedule' : 'verified'} size={16} />
                    {scanStatus}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>
    </>
  );
}
