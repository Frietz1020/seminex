/**
 * Returns a normalized external href only for https: URLs (or localhost http: in development),
 * blocking javascript:, data:, and other unsafe schemes before rendering into <a href>.
 */
export function safeExternalHref(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.toString();
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) {
      return url.toString();
    }
  } catch {
    // Reject malformed URLs.
  }
  return null;
}
