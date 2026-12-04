export const MAX_SEMINAR_COVER_BYTES = 5 * 1024 * 1024;

export interface DetectedCoverFormat {
  contentType: 'image/png' | 'image/jpeg' | 'image/webp';
  extension: 'png' | 'jpg' | 'webp';
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

export function detectCoverImageFormat(bytes: Uint8Array): DetectedCoverFormat | null {
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return { contentType: 'image/png', extension: 'png' };
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }

  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return { contentType: 'image/webp', extension: 'webp' };
  }

  return null;
}

export function validateCoverBytes(
  bytes: Uint8Array,
  maxBytes = MAX_SEMINAR_COVER_BYTES,
): { ok: true; format: DetectedCoverFormat } | { ok: false; code: 'validation_failed' } {
  if (bytes.byteLength < 1 || bytes.byteLength > maxBytes) {
    return { ok: false, code: 'validation_failed' };
  }
  const format = detectCoverImageFormat(bytes);
  if (!format) {
    return { ok: false, code: 'validation_failed' };
  }
  return { ok: true, format };
}
