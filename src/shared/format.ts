const MEDIUM_DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const MEDIUM_DATE_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const LONG_DATE_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'long',
  timeStyle: 'short',
});
const SHORT_TIME = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });

function toValidDate(value: string | number | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Up to two uppercase initials from a person's display name. */
export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toUpperCase();
}

export function formatMediumDate(value: string | number | Date): string {
  const date = toValidDate(value);
  return date ? MEDIUM_DATE.format(date) : '';
}

export function formatMediumDateTime(value: string | number | Date): string {
  const date = toValidDate(value);
  return date ? MEDIUM_DATE_TIME.format(date) : '';
}

export function formatLongDateTime(value: string | number | Date): string {
  const date = toValidDate(value);
  return date ? LONG_DATE_TIME.format(date) : '';
}

export function formatShortTime(value: string | number | Date): string {
  const date = toValidDate(value);
  return date ? SHORT_TIME.format(date) : '';
}
