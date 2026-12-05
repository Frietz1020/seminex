import { jsPDF } from 'jspdf';
import type { Profile, Registration, Seminar, Ticket } from './types';

export interface TicketPdfInput {
  seminar: Seminar;
  ticket: Ticket;
  profile: Profile;
  registration: Registration;
}
/**
 * Build a one-page ticket PDF from the signed-in student's ticket data.
 *
 * @param input Seminar, caller-owned ticket and profile, and active registration data.
 * @returns A browser PDF Blob. Attendance scanning uses a short-lived QR shown in the app;
 * printed PDFs intentionally contain no scan code.
 */
export async function createTicketPdf(input: TicketPdfInput): Promise<Blob> {
  const fullName = [
    input.profile.firstName,
    input.profile.middleInitial ? `${input.profile.middleInitial}.` : '',
    input.profile.lastName,
  ].filter(Boolean).join(' ');
  const startsAt = new Date(input.seminar.startsAt);
  const endsAt = new Date(input.seminar.endsAt);
  const validStart = Number.isFinite(startsAt.getTime());
  const validEnd = Number.isFinite(endsAt.getTime());
  const date = validStart ? new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(startsAt) : 'TBD';
  const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const timeRange = validStart && validEnd ? `${clock.format(startsAt)} - ${clock.format(endsAt)}` : 'TBD';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: false });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Seminex admission ticket', 18, 15);
  doc.setFontSize(20);
  const titleLines = doc.splitTextToSize(input.seminar.title, 174) as string[];
  doc.text(titleLines, 18, 28);
  let y = 28 + Math.max(1, titleLines.length) * 9 + 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  const applicantLines = doc.splitTextToSize(`Applicant: ${fullName}`, 174) as string[];
  doc.text(applicantLines, 18, y);
  y += Math.max(1, applicantLines.length) * 6 + 4;
  doc.text(`Student ID: ${input.ticket.studentId}`, 18, y);
  y += 10;
  doc.text(`Registration: ${input.registration.reference}`, 18, y);
  y = Math.max(100, y + 20);
  doc.setFontSize(11);
  doc.text('Show the live attendance QR in the Seminex app to record attendance.', 18, y, { maxWidth: 174 });
  y = Math.max(158, y + 24);
  doc.setFontSize(11);
  doc.text(`Date: ${date}`, 18, y);
  doc.text(`Time: ${timeRange}`, 18, y + 10);
  doc.text(`Venue: ${input.seminar.venue}`, 18, y + 20, { maxWidth: 174 });
  return doc.output('blob');
}

/** Return a safe, stable filename for a seminar ticket PDF. */
export function ticketPdfFilename(reference: string): string {
  const safeReference = reference
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^[ .]+|[ .]+$/g, '');
  return `seminex-${safeReference || 'ticket'}-ticket.pdf`;
}
