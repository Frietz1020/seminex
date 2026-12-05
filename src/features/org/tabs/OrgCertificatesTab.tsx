import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../../../api/client';
import type { CertificateRecord, OrgSeminar, OrgSeminarCertificateData } from '../../../api/client';
import { CERTIFICATE_CANVAS_HEIGHT, CERTIFICATE_CANVAS_WIDTH } from '../../../api/orgTypes';
import { Dialog } from '../../../components/ui/Dialog';
import { ExportMenu } from '../../../components/ui/ExportMenu';
import { Icon } from '../../../components/ui/Icon';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { LoadingRegion, RetryButton, Skeleton, StateMessage } from '../../../components/ui/StateMessage';
import { useResource } from '../../../hooks/useResource';
import { formatMediumDate } from '../../../shared/format';
import { saveBlob } from '../../history/saveBlob';
import { loadCertificateFonts } from '../certificateFonts';
import { orgActionPrimary as actionPrimary, orgActionTonal as actionTonal } from '../orgActionStyles';
import { dateTime, exportCertificateRecords, getAttendance } from '../seminarDetailsHelpers';

interface OrgCertificatesTabProps {
  seminar: OrgSeminar;
  now: number;
  canWrite?: boolean;
  canEditTemplate?: boolean;
  onOpenEditor?: () => void;
}

export function OrgCertificatesTab({ seminar, now, canWrite = true, canEditTemplate = false, onOpenEditor }: OrgCertificatesTabProps) {
  const id = seminar.id;
  const [downloadingCertificateId, setDownloadingCertificateId] = useState<string | null>(null);
  const [certificateDownloadError, setCertificateDownloadError] = useState(false);
  const [regenerationTarget, setRegenerationTarget] = useState<CertificateRecord | null>(null);
  const [regeneratingCertificateId, setRegeneratingCertificateId] = useState<string | null>(null);
  const [regenerationResult, setRegenerationResult] = useState<'success' | 'error' | null>(null);
  const [inspection, setInspection] = useState<{ record: CertificateRecord; pdfUrl?: string; loading: boolean; error: boolean } | null>(null);
  const regenerationTriggerRef = useRef<HTMLButtonElement | null>(null);
  const replaceButtonRef = useRef<HTMLButtonElement>(null);
  const resultCloseButtonRef = useRef<HTMLButtonElement>(null);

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

  useEffect(() => () => {
    if (inspection?.pdfUrl) URL.revokeObjectURL(inspection.pdfUrl);
  }, [inspection?.pdfUrl]);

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

  async function inspectCertificate(record: CertificateRecord) {
    setInspection({ record, loading: record.state === 'issued', error: false });
    if (record.state !== 'issued') return;
    try {
      const result = await api.getOrgCertificate(id, record.id);
      if (result.ok) {
        const pdfUrl = URL.createObjectURL(result.data);
        setInspection((current) => {
          if (current?.record.id !== record.id) {
            URL.revokeObjectURL(pdfUrl);
            return current;
          }
          return { ...current, pdfUrl, loading: false, error: false };
        });
      } else {
        setInspection((current) => current?.record.id === record.id ? { ...current, loading: false, error: true } : current);
      }
    } catch {
      setInspection((current) => current?.record.id === record.id ? { ...current, loading: false, error: true } : current);
    }
  }

  function moveInspection(direction: -1 | 1) {
    const records = certificateData.state.status === 'success' ? certificateData.state.data.records : [];
    if (!inspection || records.length < 2) return;
    const currentIndex = records.findIndex((record) => record.id === inspection.record.id);
    if (currentIndex < 0) return;
    const nextIndex = (currentIndex + direction + records.length) % records.length;
    void inspectCertificate(records[nextIndex]);
  }

  useEffect(() => {
    if (!inspection) return;
    function handleInspectionKeys(event: KeyboardEvent) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      event.preventDefault();
      moveInspection(event.key === 'ArrowLeft' ? -1 : 1);
    }
    document.addEventListener('keydown', handleInspectionKeys);
    return () => document.removeEventListener('keydown', handleInspectionKeys);
  }, [inspection?.record.id]);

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
  const inspectionStudent = inspection ? attendees.find((row) => row.studentId === inspection.record.studentId) : null;
  const inspectionName = inspectionStudent ? `${inspectionStudent.firstName} ${inspectionStudent.lastName}` : inspection?.record.studentId ?? '';
  const templatePreviewName = tpl?.nameBox.textTransform === 'uppercase'
    ? inspectionName.toLocaleUpperCase()
    : tpl?.nameBox.textTransform === 'lowercase'
      ? inspectionName.toLocaleLowerCase()
      : tpl?.nameBox.textTransform === 'capitalize'
        ? inspectionName.replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase())
        : inspectionName;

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
                        Last updated {formatMediumDate(tpl.updatedAt)}. The student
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
              <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-3">
                {certificateData.state.data.records.map((record) => {
                  const student = attendees.find((row) => row.studentId === record.studentId);
                  const name = student ? `${student.firstName} ${student.lastName}` : 'Participant';
                  const minutes = attendance.rows.find((row) => row.student.studentId === record.studentId)?.minutes ?? 0;
                  const duration = Math.max(1, (Date.parse(seminar.endsAt) - Date.parse(seminar.startsAt)) / 60000);
                  const percent = Math.min(100, Math.round((minutes / duration) * 100));
                  const cardName = tpl?.nameBox.textTransform === 'uppercase'
                    ? name.toLocaleUpperCase()
                    : tpl?.nameBox.textTransform === 'lowercase'
                      ? name.toLocaleLowerCase()
                      : tpl?.nameBox.textTransform === 'capitalize'
                        ? name.replace(/\b\p{L}/gu, (letter) => letter.toLocaleUpperCase())
                        : name;
                  const cw = tpl?.canvasWidth ?? CERTIFICATE_CANVAS_WIDTH;
                  const ch = tpl?.canvasHeight ?? CERTIFICATE_CANVAS_HEIGHT;
                  const nb = tpl?.nameBox;
                  const statusClass = record.state === 'issued'
                    ? 'bg-status-available-container text-status-available'
                    : record.state === 'blocked'
                      ? 'bg-danger-surface text-danger'
                      : 'bg-surface-container-high text-text-secondary';
                  return (
                    <article key={record.id} className="group flex flex-col overflow-hidden rounded-xl border border-border-subtle bg-surface-card shadow-sm transition-[border-color,box-shadow] hover:border-primary/30 hover:shadow-card">
                      <button
                        type="button"
                        onClick={() => void inspectCertificate(record)}
                        aria-label={`Inspect certificate for ${name}, ${record.studentId}`}
                        className="block w-full p-space-md text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
                      >
                        <div className="relative mx-auto w-full overflow-hidden rounded-lg border-[3px] border-double border-[#C4A47C] bg-surface-container-low shadow-inner [container-type:inline-size]" style={{ aspectRatio: `${cw} / ${ch}`, backgroundImage: tpl ? `url("${tpl.backgroundUrl}")` : undefined, backgroundPosition: 'center', backgroundSize: '100% 100%' }}>
                          {tpl && nb ? (
                            <div className="pointer-events-none absolute flex items-center justify-center overflow-hidden" style={{ left: `${(nb.x / cw) * 100}%`, top: `${(nb.y / ch) * 100}%`, width: `${(nb.width / cw) * 100}%`, height: `${(nb.height / ch) * 100}%`, color: nb.color, fontFamily: `"${nb.fontFamily}", sans-serif`, fontSize: `max(5px, ${(nb.fontSize / cw) * 100}cqw)`, lineHeight: `${((nb.lineHeight ?? Math.round(nb.fontSize * 1.25)) / cw) * 100}cqw`, fontWeight: nb.fontWeight, fontStyle: nb.italic ? 'italic' : 'normal', textDecoration: nb.underline ? 'underline' : 'none', textAlign: nb.align, opacity: (nb.opacity ?? 100) / 100 }}>
                              <span className="w-full break-words px-1 tracking-tight">{cardName}</span>
                            </div>
                          ) : (
                            <div className="flex h-full flex-col items-center justify-center gap-1 text-center text-text-secondary">
                              <Icon name="workspace_premium" size={28} className="text-primary" />
                              <span className="font-caption text-caption">Certificate preview unavailable</span>
                            </div>
                          )}
                          {tpl?.qrCodeBox && (
                            <div className="pointer-events-none absolute bg-white p-0.5" style={{ left: `${(tpl.qrCodeBox.x / cw) * 100}%`, top: `${(tpl.qrCodeBox.y / ch) * 100}%`, width: `${(tpl.qrCodeBox.width / cw) * 100}%`, height: `${(tpl.qrCodeBox.height / ch) * 100}%` }}>
                              <QRCodeSVG value={`Seminex certificate: ${seminar.reference}`} size={Math.max(24, Math.round(Math.min(tpl.qrCodeBox.width, tpl.qrCodeBox.height)))} level="M" marginSize={2} className="h-full w-full" />
                            </div>
                          )}
                          <span className="absolute bottom-2 right-2 rounded bg-white/90 px-2 py-1 font-caption text-caption text-text-secondary">Layout preview</span>
                        </div>
                        <div className="mt-space-md flex items-start justify-between gap-space-sm">
                          <div className="min-w-0">
                            <p className="truncate font-body-sm-medium text-body-sm-medium text-on-surface group-hover:text-primary">{name}</p>
                            <p className="mt-0.5 truncate font-caption text-caption tabular-nums text-text-secondary">{record.studentId}</p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 font-caption text-caption ${statusClass}`}>{record.state === 'issued' ? 'Issued' : record.state === 'blocked' ? 'Blocked' : 'Waiting'}</span>
                        </div>
                      </button>
                      <div className="mt-auto border-t border-border-subtle px-space-md pb-space-md pt-space-sm">
                        <div className="mb-space-sm flex items-center justify-between gap-2">
                          <span className="font-caption text-caption text-text-secondary">Attendance</span>
                          <span className="font-caption text-caption tabular-nums text-text-secondary">{percent}% / {seminar.requiredAttendancePercent}%</span>
                        </div>
                        <ProgressBar value={percent} max={100} label={`${percent}% attendance for ${name}`} />
                        <p className="mt-space-sm min-h-10 line-clamp-2 font-caption text-caption text-text-secondary">{record.reason}</p>
                        {record.serial && <p className="mt-1 truncate font-mono text-caption tabular-nums text-text-subtle">{record.serial}{record.issuedAt ? ` · ${dateTime(record.issuedAt)}` : ''}</p>}
                        <div className="mt-space-sm flex flex-wrap gap-2">
                          <button type="button" onClick={() => void inspectCertificate(record)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-outline-variant/50 px-2.5 font-caption text-caption text-on-surface hover:bg-surface-container-low"><Icon name="visibility" size={14} />Inspect</button>
                          <button type="button" disabled={record.state !== 'issued' || downloadingCertificateId !== null || regeneratingCertificateId !== null} onClick={() => void downloadCertificate(record)} title={record.state === 'issued' ? 'Download this issued certificate' : 'Certificate is not issued yet.'} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-outline-variant/50 px-2.5 font-caption text-caption text-on-surface disabled:cursor-not-allowed disabled:opacity-50"><Icon name="download" size={14} />{downloadingCertificateId === record.id ? 'Downloading…' : 'Download'}</button>
                          {canWrite && record.state === 'issued' && <button type="button" disabled={regeneratingCertificateId !== null || downloadingCertificateId !== null} onClick={(event) => { regenerationTriggerRef.current = event.currentTarget; setRegenerationResult(null); setRegenerationTarget(record); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-outline-variant/50 px-2.5 font-caption text-caption text-on-surface disabled:cursor-not-allowed disabled:opacity-50"><Icon name="refresh" size={14} />Regenerate</button>}
                        </div>
                      </div>
                    </article>
                  );
                })}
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

      <Dialog
        open={inspection !== null}
        onClose={() => setInspection(null)}
        title="Certificate inspection"
        className="w-full max-w-5xl"
      >
        {inspection && (
          <div className="flex flex-col gap-space-md">
            <div className="flex flex-wrap items-start justify-between gap-space-sm">
              <div>
                <p className="font-body-sm-medium text-body-sm-medium text-on-surface">{inspectionName}</p>
                <p className="font-caption text-caption text-text-secondary">Student ID: {inspection.record.studentId}</p>
                {inspection.record.serial && <p className="font-mono text-caption tabular-nums text-text-secondary">Serial: {inspection.record.serial}</p>}
              </div>
              <span className={`rounded-md px-2.5 py-1 font-label-sm text-label-sm ${inspection.record.state === 'issued' ? 'bg-status-available-container text-status-available' : inspection.record.state === 'blocked' ? 'bg-danger-surface text-danger' : 'bg-surface-container-high text-text-secondary'}`}>
                {inspection.record.state === 'issued' ? 'Issued certificate' : inspection.record.state === 'blocked' ? 'Eligibility blocked' : 'Awaiting issuance'}
              </span>
            </div>

            {certificateData.state.status === 'success' && certificateData.state.data.records.length > 1 && (
              <div className="flex items-center justify-between rounded-lg bg-surface-container-low px-space-sm py-2">
                <button type="button" onClick={() => moveInspection(-1)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-outline-variant/50 bg-surface-card px-3 font-label-sm text-label-sm text-on-surface hover:bg-surface-container-high" aria-label="Previous certificate">
                  <Icon name="chevron_left" size={18} />Previous
                </button>
                <span className="font-caption text-caption tabular-nums text-text-secondary">
                  {certificateData.state.data.records.findIndex((record) => record.id === inspection.record.id) + 1} of {certificateData.state.data.records.length} attendees · use ← / → keys
                </span>
                <button type="button" onClick={() => moveInspection(1)} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-outline-variant/50 bg-surface-card px-3 font-label-sm text-label-sm text-on-surface hover:bg-surface-container-high" aria-label="Next certificate">
                  Next<Icon name="chevron_right" size={18} />
                </button>
              </div>
            )}

            {inspection.loading ? (
              <LoadingRegion label="Loading generated certificate"><Skeleton className="min-h-[55vh] rounded-xl" /></LoadingRegion>
            ) : inspection.pdfUrl ? (
              <iframe title={`Generated certificate for ${inspectionName}`} src={inspection.pdfUrl} className="min-h-[60vh] w-full rounded-xl border border-border-subtle bg-surface-container-low" />
            ) : inspection.error ? (
              <StateMessage role="alert" icon="sync_problem" title="Generated certificate could not be opened">
                The certificate record is still available. Try again from the collection table.
              </StateMessage>
            ) : tpl ? (
              <div className="flex flex-col gap-space-sm">
                <div
                  className="relative mx-auto w-full max-w-4xl overflow-hidden rounded-lg border-[3px] border-double border-[#C4A47C] bg-surface-container-low shadow-inner [container-type:inline-size]"
                  style={{ aspectRatio: `${tpl.canvasWidth ?? CERTIFICATE_CANVAS_WIDTH} / ${tpl.canvasHeight ?? CERTIFICATE_CANVAS_HEIGHT}`, backgroundImage: `url("${tpl.backgroundUrl}")`, backgroundPosition: 'center', backgroundSize: '100% 100%' }}
                >
                  <div
                    className="pointer-events-none absolute flex items-center justify-center overflow-hidden"
                    style={{
                      left: `${(tpl.nameBox.x / (tpl.canvasWidth ?? CERTIFICATE_CANVAS_WIDTH)) * 100}%`,
                      top: `${(tpl.nameBox.y / (tpl.canvasHeight ?? CERTIFICATE_CANVAS_HEIGHT)) * 100}%`,
                      width: `${(tpl.nameBox.width / (tpl.canvasWidth ?? CERTIFICATE_CANVAS_WIDTH)) * 100}%`,
                      height: `${(tpl.nameBox.height / (tpl.canvasHeight ?? CERTIFICATE_CANVAS_HEIGHT)) * 100}%`,
                      color: tpl.nameBox.color,
                      fontFamily: `"${tpl.nameBox.fontFamily}", sans-serif`,
                      fontSize: `max(6px, ${(tpl.nameBox.fontSize / (tpl.canvasWidth ?? CERTIFICATE_CANVAS_WIDTH)) * 100}cqw)`,
                      fontWeight: tpl.nameBox.fontWeight,
                      fontStyle: tpl.nameBox.italic ? 'italic' : 'normal',
                      textDecoration: tpl.nameBox.underline ? 'underline' : 'none',
                      textAlign: tpl.nameBox.align,
                      opacity: (tpl.nameBox.opacity ?? 100) / 100,
                    }}
                  >
                    <span className="w-full break-words px-1">{templatePreviewName}</span>
                  </div>
                </div>
                <p className="font-caption text-caption text-text-secondary">Template preview with this participant’s name. No certificate PDF has been issued yet.</p>
              </div>
            ) : (
              <StateMessage icon="workspace_premium" title="Certificate template unavailable">
                Add a certificate background and name placement in the seminar editor before reviewing a preview.
              </StateMessage>
            )}

            <div className="rounded-lg bg-surface-container-low p-space-md">
              <p className="font-label-sm text-label-sm text-text-secondary">Eligibility note</p>
              <p className="mt-1 font-body-sm text-body-sm text-on-surface">{inspection.record.reason}</p>
            </div>
            <div className="flex flex-wrap justify-end gap-space-sm">
              {canEditTemplate && onOpenEditor && (
                <button type="button" onClick={onOpenEditor} className={actionTonal}>
                  <Icon name="edit" size={18} />Edit certificate template
                </button>
              )}
              <button type="button" onClick={() => setInspection(null)} className={actionPrimary}>Close inspection</button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={regenerationTarget !== null}
        onClose={() => {
          if (regeneratingCertificateId === null) setRegenerationTarget(null);
        }}
        title="Replace this issued certificate?"
        role="alertdialog"
        ariaDescribedBy="certificate-regeneration-description"
        hideCloseButton
        preventClose={regeneratingCertificateId !== null}
        initialFocusRef={replaceButtonRef}
      >
        {regenerationTarget && (
          <div
            onKeyDown={(event) => {
              if (event.key === 'Escape' && regeneratingCertificateId === null) {
                event.preventDefault();
                setRegenerationTarget(null);
              }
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
                ref={replaceButtonRef}
                type="button"
                disabled={regeneratingCertificateId !== null}
                onClick={() => void regenerateCertificate()}
                className={actionPrimary}
              >
                {regeneratingCertificateId === regenerationTarget.id ? 'Regenerating…' : 'Replace certificate'}
              </button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={regenerationResult !== null}
        onClose={() => setRegenerationResult(null)}
        title={regenerationResult === 'success' ? 'Certificate replaced' : 'Certificate replacement failed'}
        role="dialog"
        hideCloseButton
        initialFocusRef={resultCloseButtonRef}
      >
        <p className="mt-space-sm font-body-sm text-body-sm text-text-secondary">
          {regenerationResult === 'success'
            ? 'The new PDF is ready. The existing certificate serial is unchanged.'
            : 'The current certificate is still available. Reconnect and try again.'}
        </p>
        <div className="mt-space-lg flex justify-end">
          <button ref={resultCloseButtonRef} type="button" onClick={() => setRegenerationResult(null)} className={actionPrimary}>
            Close
          </button>
        </div>
      </Dialog>
    </>
  );
}
