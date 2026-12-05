import {
  canOrgMemberWrite,
  detectCoverImageFormat,
  MAX_SEMINAR_COVER_BYTES,
  validateCoverBytes,
} from './validation.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// Minimal valid 1x1 PNG header (signature + IHDR chunk).
const PNG_HEADER = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, // RIFF
  0x24, 0x00, 0x00, 0x00, // chunk size
  0x57, 0x45, 0x42, 0x50, // WEBP
  0x56, 0x50, 0x38, 0x20, // VP8
]);

Deno.test('detects valid PNG, JPEG, and WebP magic bytes and returns canonical MIME + extension', () => {
  const png = detectCoverImageFormat(PNG_HEADER);
  assert(png?.contentType === 'image/png' && png?.extension === 'png', 'Expected PNG detection');

  const jpeg = detectCoverImageFormat(JPEG_HEADER);
  assert(jpeg?.contentType === 'image/jpeg' && jpeg?.extension === 'jpg', 'Expected JPEG detection');

  const webp = detectCoverImageFormat(WEBP_HEADER);
  assert(webp?.contentType === 'image/webp' && webp?.extension === 'webp', 'Expected WebP detection');
});

Deno.test('rejects forged or non-image byte payloads (HTML, SVG, EXE, GIF, RIFF-WAV, truncated headers)', () => {
  const encoder = new TextEncoder();
  const forgedPayloads: Array<[string, Uint8Array]> = [
    ['HTML', encoder.encode('<!doctype html><script>alert(1)</script>')],
    ['SVG', encoder.encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')],
    ['EXE', new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00])],
    ['GIF', encoder.encode('GIF89a\x01\x00\x01\x00')],
    ['RIFF WAV', new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45])],
    ['truncated PNG', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a])],
    ['truncated JPEG', new Uint8Array([0xff, 0xd8])],
    ['truncated WebP', new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42])],
  ];

  for (const [label, payload] of forgedPayloads) {
    assert(detectCoverImageFormat(payload) === null, `Expected ${label} payload to be rejected by magic-byte check`);
    const result = validateCoverBytes(payload);
    assert(!result.ok && result.code === 'validation_failed', `Expected ${label} to fail validation`);
  }
});

Deno.test('enforces non-empty and max cover size bounds', () => {
  const empty = validateCoverBytes(new Uint8Array(0));
  assert(!empty.ok && empty.code === 'validation_failed', 'Expected empty file to fail validation');

  const atLimit = new Uint8Array(MAX_SEMINAR_COVER_BYTES);
  atLimit.set(PNG_HEADER, 0);
  const validAtLimit = validateCoverBytes(atLimit);
  assert(validAtLimit.ok && validAtLimit.format.contentType === 'image/png', 'Expected exact max-size PNG to pass');

  const overLimit = new Uint8Array(MAX_SEMINAR_COVER_BYTES + 1);
  overLimit.set(PNG_HEADER, 0);
  const rejectedOverLimit = validateCoverBytes(overLimit);
  assert(!rejectedOverLimit.ok && rejectedOverLimit.code === 'validation_failed', 'Expected oversized PNG to fail');
});

Deno.test('canOrgMemberWrite grants write access only to non-assistant executive/main-secretary/business-manager roles', () => {
  const writeEnabledPositions: Array<string | null | undefined> = [
    'President',
    'Vice President - Internal',
    'Vice President - External',
    'Secretary - Main Internal',
    'Secretary - Main External',
    'Business Manager - Main',
    'Secretary',
    null,
    undefined,
    '',
    '   ',
  ];

  for (const position of writeEnabledPositions) {
    assert(
      canOrgMemberWrite(position) === true,
      `Expected position ${JSON.stringify(position)} to allow write access`,
    );
  }

  const readOnlyPositions = [
    'Secretary - Asst. Internal',
    'Secretary - Asst. External',
    'Treasurer - Main',
    'Treasurer - Asst.',
    'Auditor - Main',
    'Auditor - Asst.',
    'Public Information Officer - Main',
    'Public Information Officer - Asst.',
    'Business Manager - Asst.',
    'Treasurer',
    'Auditor',
    'Public Information Officer',
    'PIO',
    'PIO - Main',
    '  treasurer - main  ',
    'Assistant Secretary',
  ];

  for (const position of readOnlyPositions) {
    assert(
      canOrgMemberWrite(position) === false,
      `Expected position ${JSON.stringify(position)} to be read-only`,
    );
  }
});
