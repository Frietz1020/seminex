import { Icon } from '../../../components/ui/Icon';
import type { CertificateRecord, CertificateTemplate, OrgRegistration } from '../../../api/client';

interface Props {
  records: CertificateRecord[];
  roster: OrgRegistration[];
  template: CertificateTemplate | null;
  selectedRecordId: string | null;
  onSelect: (record: CertificateRecord) => void;
}

function displayName(student?: OrgRegistration) {
  if (!student) return 'Participant';
  return [student.firstName, student.middleInitial && `${student.middleInitial}.`, student.lastName]
    .filter(Boolean)
    .join(' ');
}

export function CertificateAttendeeFilmstrip({ records, roster, template, selectedRecordId, onSelect }: Props) {
  if (!records.length) return null;

  const selectedIndex = Math.max(0, records.findIndex((record) => record.id === selectedRecordId));

  function step(direction: -1 | 1) {
    const nextIndex = (selectedIndex + direction + records.length) % records.length;
    onSelect(records[nextIndex]!);
  }

  return (
    <section aria-label="Generated attendee certificates" className="sticky bottom-2 z-10 flex flex-col gap-space-sm rounded-xl border border-border-subtle bg-surface-card/95 p-space-md shadow-card backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div>
          <h2 className="font-label-md text-label-md text-on-surface">Attendee certificate previews <span className="ml-1 font-caption text-caption tabular-nums text-primary">{records.length}</span></h2>
          <p className="font-caption text-caption text-text-secondary">Select a certificate to preview its name and QR placement in the editor.</p>
        </div>
        {records.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="font-caption text-caption tabular-nums text-text-secondary">{selectedIndex + 1} / {records.length}</span>
            <button type="button" onClick={() => step(-1)} aria-label="Previous attendee certificate" className="flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface hover:bg-surface-container-low"><Icon name="chevron_left" size={18} /></button>
            <button type="button" onClick={() => step(1)} aria-label="Next attendee certificate" className="flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface hover:bg-surface-container-low"><Icon name="chevron_right" size={18} /></button>
          </div>
        )}
      </div>
      <div className="flex gap-space-sm overflow-x-auto pb-1 [scrollbar-color:#C5A059_#F0E8E1] [scrollbar-width:thin]">
        {records.map((record, index) => {
          const student = roster.find((row) => row.studentId === record.studentId);
          const name = displayName(student);
          const active = selectedRecordId === record.id;
          const status = record.state === 'issued' ? 'Issued' : record.state === 'blocked' ? 'Blocked' : 'Waiting';
          return (
            <button
              key={record.id}
              type="button"
              aria-pressed={active}
              aria-label={`Preview certificate ${index + 1} for ${name}, ${record.studentId}. Status: ${status}.`}
              onClick={() => onSelect(record)}
              className={`w-40 shrink-0 rounded-lg border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? 'border-primary bg-primary/5 shadow-card' : 'border-border-subtle bg-surface-card hover:border-primary/40 hover:bg-surface-container-low'}`}
            >
              <div className="relative w-full overflow-hidden rounded border border-[#C5A059]/70 bg-surface-container-low [container-type:inline-size]" style={{ aspectRatio: `${template?.canvasWidth ?? 1920} / ${template?.canvasHeight ?? 1080}`, backgroundImage: template ? `url("${template.backgroundUrl}")` : undefined, backgroundPosition: 'center', backgroundSize: '100% 100%' }}>
                {template ? (
                  <span
                    className="pointer-events-none absolute flex items-center justify-center overflow-hidden"
                    style={{
                      left: `${(template.nameBox.x / (template.canvasWidth ?? 1920)) * 100}%`,
                      top: `${(template.nameBox.y / (template.canvasHeight ?? 1080)) * 100}%`,
                      width: `${(template.nameBox.width / (template.canvasWidth ?? 1920)) * 100}%`,
                      height: `${(template.nameBox.height / (template.canvasHeight ?? 1080)) * 100}%`,
                      color: template.nameBox.color,
                      fontFamily: `"${template.nameBox.fontFamily}", sans-serif`,
                      fontSize: `max(4px, ${(template.nameBox.fontSize / (template.canvasWidth ?? 1920)) * 100}cqw)`,
                      fontWeight: template.nameBox.fontWeight,
                      fontStyle: template.nameBox.italic ? 'italic' : 'normal',
                      textDecoration: template.nameBox.underline ? 'underline' : 'none',
                      textAlign: template.nameBox.align,
                      opacity: (template.nameBox.opacity ?? 100) / 100,
                    }}
                  >
                    <span className="w-full break-words px-0.5">{name}</span>
                  </span>
                ) : (
                  <span className="flex h-full items-center justify-center"><Icon name="workspace_premium" size={18} className="text-primary" /></span>
                )}
              </div>
              <span className="mt-1 block truncate font-caption text-caption text-on-surface">{name}</span>
              <span className="block truncate font-caption text-caption tabular-nums text-text-secondary">{record.studentId}</span>
              <span className={`mt-1 inline-flex rounded px-1.5 py-0.5 font-caption text-caption ${record.state === 'issued' ? 'bg-status-available-container text-status-available' : record.state === 'blocked' ? 'bg-danger-surface text-danger' : 'bg-surface-container-high text-text-secondary'}`}>{status}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
