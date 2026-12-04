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

function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** Up to two uppercase initials from a person's display name. */
export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

export function formatMediumDate(value: string | number | Date): string {
  return MEDIUM_DATE.format(toDate(value));
}

export function formatMediumDateTime(value: string | number | Date): string {
  return MEDIUM_DATE_TIME.format(toDate(value));
}

export function formatLongDateTime(value: string | number | Date): string {
  return LONG_DATE_TIME.format(toDate(value));
}

export function formatShortTime(value: string | number | Date): string {
  return SHORT_TIME.format(toDate(value));
}
