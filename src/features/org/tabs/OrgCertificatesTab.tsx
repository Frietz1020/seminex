import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../../../api/client';
import type { CertificateRecord, OrgSeminar, OrgSeminarCertificateData } from '../../../api/client';
import { CERTIFICATE_CANVAS_HEIGHT, CERTIFICATE_CANVAS_WIDTH } from '../../../api/orgTypes';
import { ExportMenu } from '../../../components/ui/ExportMenu';
import { Icon } from '../../../components/ui/Icon';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';
import { saveBlob } from '../../history/saveBlob';
import { loadCertificateFonts } from '../certificateFonts';
import { orgActionPrimary as actionPrimary, orgActionTonal as actionTonal } from '../orgActionStyles';
import { dateTime, exportCertificateRecords, getAttendance } from '../seminarDetailsHelpers';

interface OrgCertificatesTabProps {
  seminar: OrgSeminar;
  now: number;
}

export function OrgCertificatesTab({ seminar, now }: OrgCertificatesTabProps) {
  const id = seminar.id;
  const [downloadingCertificateId, setDownloadingCertificateId] = useState<string | null>(null);
  const [certificateDownloadError, setCertificateDownloadError] = useState(false);
  const [regenerationTarget, setRegenerationTarget] = useState<CertificateRecord | null>(null);
  const [regeneratingCertificateId, setRegeneratingCertificateId] = useState<string | null>(null);
  const [regenerationResult, setRegenerationResult] = useState<'success' | 'error' | null>(null);
  const regenerationTriggerRef = useRef<HTMLButtonElement | null>(null);

  const certificateData = useResource<OrgSeminarCertificateData>(
    () => api.getOrgSeminarCertificates(id),
    `org-certificates-${id}`,
  );
  const roster = useResource(() => api.listOrgRoster(id), `org-roster-${id}`, (items) => items.length === 0);
  const ledger = useResource(() => api.listLedger(id), `org-ledger-${id}`, (items) => items.length === 0);

  useEffect(() => {
    loadCertificateFonts();
  }, []);

  useEffect(() => {
    if (!regenerationTarget && !regenerationResult) regenerationTriggerRef.current?.focus();
  }, [regenerationTarget, regenerationResult]);

  const attendees = roster.state.status === 'success' ? roster.state.data : [];
  const ledgerEntries = ledger.state.status === 'success' ? ledger.state.data : [];
  const attendance = getAttendance(attendees, ledgerEntries, seminar, now);

  async function downloadCertificate(record: CertificateRecord) {
    if (record.state !== 'issued' || downloadingCertificateId) return;
    setCertificateDownloadError(false);
    setDownloadingCertificateId(record.id);
    try {
      const result = await api.getOrgCertificate(id, record.id);
      if (result.ok) {
        saveBlob(result.data, `${seminar.reference ?? id}-${record.serial ?? 'certificate'}.pdf`);
        return;
      }
      setCertificateDownloadError(true);
    } catch {
      setCertificateDownloadError(true);
    } finally {
      setDownloadingCertificateId(null);
    }
  }

  async function regenerateCertificate() {
    const target = regenerationTarget;
    if (!target || target.state !== 'issued' || regeneratingCertificateId) return;
    setRegenerationResult(null);
    setRegeneratingCertificateId(target.id);
    try {
      const result = await api.regenerateOrgCertificate(target.id);
      setRegenerationTarget(null);
      if (result.ok) {
        certificateData.reload();
        setRegenerationResult('success');
      } else {
        setRegenerationResult('error');
      }
    } catch {
      setRegenerationTarget(null);
      setRegenerationResult('error');
    } finally {
      setRegeneratingCertificateId(null);
    }
  }

  const tpl = certificateData.state.status === 'success' ? certificateData.state.data.template : null;

  return (
    <>
      <div id="panel-certificates" role="tabpanel" aria-labelledby="tab-certificates" className="flex flex-col gap-space-lg">
        <section className="flex flex-col gap-space-md rounded-2xl border border-border-subtle bg-surface-card p-space-lg">
          <div className="flex flex-wrap items-end justify-between gap-space-md">
            <div>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">Certificate eligibility &amp; issuance</h2>
              <p className="mt-1 max-w-2xl font-body-sm text-body-sm text-text-secondary">
                Eligibility records are based on the seminar’s attendance and evaluation requirements.
              </p>
            </div>
            <ExportMenu
              label="Export eligibility"
              disabled={
                certificateData.state.status !== 'success' ||
                !certificateData.state.data.records.length ||
                roster.state.status !== 'success'
              }
              onExport={(format) =>
                certificateData.state.status === 'success' &&
                roster.state.status === 'success' &&
                exportCertificateRecords(seminar, certificateData.state.data, roster.state.data, format)
              }
            />
          </div>
          {certificateData.state.status === 'loading' && (
            <LoadingRegion label="Loading certificate records">
              <Skeleton className="h-32 rounded-xl" />
              <Skeleton className="h-52 rounded-xl" />
            </LoadingRegion>
          )}
          {certificateData.state.status === 'error' && (
            <StateMessage
              role="alert"
              icon="sync_problem"
              title="Certificate records could not be loaded"
              action={<RetryButton onClick={certificateData.reload} />}
            >
              Reconnect and try again.
            </StateMessage>
          )}
          {certificateData.state.status === 'success' && (
            <>
              <div className="grid divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface-card tabular-nums sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
                <article className="p-space-md">
                  <p className="font-caption text-caption text-text-secondary">Issued</p>
                  <p className="mt-1 font-headline-md text-headline-md text-status-available">
                    {certificateData.state.data.records.filter((record) => record.state === 'issued').length}
                  </p>
                </article>
                <article className="p-space-md">
                  <p className="font-caption text-caption text-text-secondary">Waiting</p>
                  <p className="mt-1 font-headline-md text-headline-md text-secondary">
                    {certificateData.state.data.records.filter((record) => record.state === 'waiting').length}
                  </p>
                </article>
                <article className="p-space-md">
                  <p className="font-caption text-caption text-text-secondary">Blocked</p>
                  <p className="mt-1 font-headline-md text-headline-md text-danger">
                    {certificateData.state.data.records.filter((record) => record.state === 'blocked').length}
                  </p>
                </article>
              </div>
              {tpl && (() => {
                const cw = tpl.canvasWidth ?? CERTIFICATE_CANVAS_WIDTH;
                const ch = tpl.canvasHeight ?? CERTIFICATE_CANVAS_HEIGHT;
                const nb = tpl.nameBox;
                const sampleBase = 'Ana Cruz';
                const sampleName =
                  nb.textTransform === 'uppercase'
                    ? sampleBase.toLocaleUpperCase()
                    : nb.textTransform === 'lowercase'
                      ? sampleBase.toLocaleLowerCase()
                      : nb.textTransform === 'capitalize'
                        ? sampleBase.replace(/\b\p{L}/gu, (l) => l.toLocaleUpperCase())
                        : sampleBase;
                const lineHeightPx = nb.lineHeight ?? Math.round(nb.fontSize * 1.25);
                return (
                  <div className="grid items-center gap-space-md rounded-xl bg-surface-container-low p-space-md lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
                    <div className="flex flex-col gap-space-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-body-sm-medium text-body-sm-medium text-on-surface">Certificate template configured</p>
                        <span className="rounded-lg bg-status-available-container px-3 py-1 font-label-sm text-label-sm text-status-available">
                          Template ready
                        </span>
                      </div>
                      <p className="font-caption text-caption tabular-nums text-text-secondary">
                        Last updated{' '}
                        {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(tpl.updatedAt))}. The student
                        name uses the saved template position.
                      </p>
                    </div>
                    <div
                      className="relative w-full overflow-hidden rounded-xl border border-border-subtle bg-surface-card [container-type:inline-size]"
                      style={{
                        aspectRatio: `${cw} / ${ch}`,
                        backgroundImage: `url("${tpl.backgroundUrl}")`,
                        backgroundSize: '100% 100%',
                        backgroundPosition: 'center',
                      }}
                    >
                      <div
                        className="pointer-events-none absolute flex items-center justify-center"
                        style={{
                          left: `${(nb.x / cw) * 100}%`,
                          top: `${(nb.y / ch) * 100}%`,
                          width: `${(nb.width / cw) * 100}%`,
                          height: `${(nb.height / ch) * 100}%`,
                          fontFamily: `"${nb.fontFamily}", sans-serif`,
                          fontSize: `max(6px, ${(nb.fontSize / cw) * 100}cqw)`,
                          lineHeight: `${(lineHeightPx / cw) * 100}cqw`,
                          fontWeight: nb.fontWeight,
                          fontStyle: nb.italic ? 'italic' : 'normal',
                          textDecoration: nb.underline ? 'underline' : 'none',
                          textAlign: nb.align,
                          color: nb.color,
                        }}
                      >
                        <span className="w-full break-words px-1 tracking-tight" style={{ opacity: (nb.opacity ?? 100) / 100 }}>
                          {sampleName}
                        </span>
                      </div>
                      {tpl.qrCodeBox && (
                        <div
                          className="pointer-events-none absolute bg-white p-0.5"
                          style={{
                            left: `${(tpl.qrCodeBox.x / cw) * 100}%`,
                            top: `${(tpl.qrCodeBox.y / ch) * 100}%`,
                            width: `${(tpl.qrCodeBox.width / cw) * 100}%`,
                            height: `${(tpl.qrCodeBox.height / ch) * 100}%`,
                          }}
                        >
                          <QRCodeSVG
                            value={`Seminex certificate: ${seminar.reference}`}
                            size={Math.max(24, Math.round(Math.min(tpl.qrCodeBox.width, tpl.qrCodeBox.height)))}
                            level="M"
                            marginSize={2}
                            className="h-full w-full"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
              {certificateDownloadError && (
                <p role="alert" className="font-body-sm text-body-sm text-danger">
                  Certificate download failed. Reconnect and try again.
                </p>
              )}
              <div className="overflow-x-auto rounded-xl border border-border-subtle">
                <table className="w-full border-collapse text-left">
                  <thead className="bg-surface-container-low font-caption text-caption text-text-secondary">
                    <tr>
                      <th className="px-space-md py-space-md">Student</th>
                      <th className="px-space-md py-space-md">Attendance</th>
                      <th className="px-space-md py-space-md">Certificate status</th>
                      <th className="px-space-md py-space-md">Record details</th>
                      <th className="px-space-md py-space-md">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {certificateData.state.data.records.map((record) => {
                      const student = attendees.find((row) => row.studentId === record.studentId);
                      const name = student ? `${student.firstName} ${student.lastName}` : 'Participant';
                      const minutes = attendance.rows.find((row) => row.student.studentId === record.studentId)?.minutes ?? 0;
                      const duration = Math.max(1, (Date.parse(seminar.endsAt) - Date.parse(seminar.startsAt)) / 60000);
                      const percent = Math.min(100, Math.round((minutes / duration) * 100));
                      return (
                        <tr key={record.id}>
                          <td className="px-space-md py-space-md">
                            <p className="font-body-sm-medium text-body-sm-medium text-on-surface">{name}</p>
                            <p className="font-caption text-caption tabular-nums text-text-secondary">{record.studentId}</p>
                          </td>
                          <td className="px-space-md py-space-md">
                            <div className="w-36">
                              <p className="mb-1 font-caption text-caption tabular-nums text-text-secondary">
                                {percent}% / {seminar.requiredAttendancePercent}%
                              </p>
                              <ProgressBar value={percent} max={100} label={`${percent}% attendance for ${name}`} />
                            </div>
                          </td>
                          <td className="px-space-md py-space-md">
                            <span
                              className={`rounded-md px-2.5 py-1 font-label-sm text-label-sm ${
                                record.state === 'issued'
                                  ? 'bg-status-available-container text-status-available'
                                  : record.state === 'blocked'
                                    ? 'bg-danger-surface text-danger'
                                    : 'bg-surface-container-high text-text-secondary'
                              }`}
                            >
                              {record.state === 'issued' ? 'Issued' : record.state === 'blocked' ? 'Blocked' : 'Waiting'}
                            </span>
                          </td>
                          <td className="max-w-sm px-space-md py-space-md">
                            <p className="font-caption text-caption text-text-secondary">{record.reason}</p>
                            {record.serial && (
                              <p className="mt-1 font-mono text-caption tabular-nums text-text-secondary">{record.serial}</p>
                            )}
                            {record.issuedAt && (
                              <p className="mt-1 font-caption text-caption tabular-nums text-text-secondary">
                                {dateTime(record.issuedAt)}
                              </p>
                            )}
                          </td>
                          <td className="px-space-md py-space-md">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={
                                  record.state !== 'issued' ||
                                  downloadingCertificateId !== null ||
                                  regeneratingCertificateId !== null
                                }
                                onClick={() => void downloadCertificate(record)}
                                title={
                                  record.state === 'issued' ? 'Download this issued certificate' : 'Certificate is not issued yet.'
                                }
                                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-outline-variant/50 px-3 font-label-sm text-label-sm text-on-surface disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <Icon name="download" size={16} />
                                {downloadingCertificateId === record.id ? 'Downloading…' : 'Download certificate'}
                              </button>
                              {record.state === 'issued' && (
                                <button
                                  type="button"
                                  disabled={regeneratingCertificateId !== null || downloadingCertificateId !== null}
                                  onClick={(event) => {
                                    regenerationTriggerRef.current = event.currentTarget;
                                    setRegenerationResult(null);
                                    setRegenerationTarget(record);
                                  }}
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-outline-variant/50 px-3 font-label-sm text-label-sm text-on-surface disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <Icon name="refresh" size={16} />
                                  Regenerate certificate
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {certificateData.state.data.records.length === 0 && (
                <StateMessage icon="workspace_premium" title="No certificate records yet">
                  Eligibility and issue records will appear when this seminar reaches its certificate release stage.
                </StateMessage>
              )}
            </>
          )}
        </section>
      </div>

      {regenerationTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-space-md"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && regeneratingCertificateId === null) setRegenerationTarget(null);
            if (event.key === 'Tab') {
              const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
              const first = buttons[0];
              const last = buttons.at(-1);
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
              }
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="certificate-regeneration-heading"
            aria-describedby="certificate-regeneration-description"
            className="w-full max-w-lg rounded-2xl bg-surface-card p-space-lg shadow-overlay"
          >
            <h2 id="certificate-regeneration-heading" className="font-title-md text-title-md text-on-surface">
              Replace this issued certificate?
            </h2>
            <p id="certificate-regeneration-description" className="mt-space-sm font-body-sm text-body-sm text-text-secondary">
              A new PDF will be generated for student <span className="tabular-nums">{regenerationTarget.studentId}</span>. The certificate serial will stay the same.
            </p>
            <div className="mt-space-lg flex justify-end gap-space-sm">
              <button
                type="button"
                disabled={regeneratingCertificateId !== null}
                onClick={() => setRegenerationTarget(null)}
                className={actionTonal}
              >
                Cancel
              </button>
              <button
                type="button"
                autoFocus
                disabled={regeneratingCertificateId !== null}
                onClick={() => void regenerateCertificate()}
                className={actionPrimary}
              >
                {regeneratingCertificateId === regenerationTarget.id ? 'Regenerating…' : 'Replace certificate'}
              </button>
            </div>
          </section>
        </div>
      )}

      {regenerationResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-space-md">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="certificate-regeneration-result-heading"
            className="w-full max-w-lg rounded-2xl bg-surface-card p-space-lg shadow-overlay"
          >
            <h2 id="certificate-regeneration-result-heading" className="font-title-md text-title-md text-on-surface">
              {regenerationResult === 'success' ? 'Certificate replaced' : 'Certificate replacement failed'}
            </h2>
            <p className="mt-space-sm font-body-sm text-body-sm text-text-secondary">
              {regenerationResult === 'success'
                ? 'The new PDF is ready. The existing certificate serial is unchanged.'
                : 'The current certificate is still available. Reconnect and try again.'}
            </p>
            <div className="mt-space-lg flex justify-end">
              <button type="button" autoFocus onClick={() => setRegenerationResult(null)} className={actionPrimary}>
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
