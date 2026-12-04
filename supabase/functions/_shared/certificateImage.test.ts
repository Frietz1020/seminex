import {
  isCertificateJpegWithinLimits,
  isCertificatePngWithinLimits,
  isCertificateRasterWithinLimits,
  isCertificateRenderedSizeWithinLimits,
} from './certificateImage.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function makePngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  // PNG signature
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR chunk length (13)
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  // IHDR chunk type
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

function makeJpegWithSof(marker: number, width: number, height: number): Uint8Array {
  // SOI + APP0 segment (length 6: 2 bytes len + 4 bytes payload) + SOF segment (length 11) + EOI
  const bytes = new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46, // APP0
    0xff, marker, 0x00, 0x0b, // SOF marker + length (11)
    0x08, // precision
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00, // 1 component
    0xff, 0xd9, // EOI
  ]);
  return bytes;
}

Deno.test('PNG IHDR: accepts valid dimensions and rejects decompression bombs', () => {
  assert(isCertificatePngWithinLimits(makePngHeader(1920, 1080)), 'Expected 1920x1080 PNG to be accepted');
  assert(isCertificatePngWithinLimits(makePngHeader(8192, 2000)), 'Expected 8192x2000 PNG within pixel limit to be accepted');

  assert(!isCertificatePngWithinLimits(makePngHeader(8193, 100)), 'Expected PNG width > 8192 to be rejected');
  assert(!isCertificatePngWithinLimits(makePngHeader(100, 8193)), 'Expected PNG height > 8192 to be rejected');
  assert(!isCertificatePngWithinLimits(makePngHeader(6000, 5000)), 'Expected PNG pixels > 24M to be rejected');
  assert(!isCertificatePngWithinLimits(makePngHeader(0, 1080)), 'Expected 0-width PNG to be rejected');
  assert(!isCertificatePngWithinLimits(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), 'Expected truncated PNG to be rejected');
});

Deno.test('JPEG SOF0/SOF2: accepts valid dimensions and rejects decompression bombs', () => {
  assert(isCertificateJpegWithinLimits(makeJpegWithSof(0xc0, 1920, 1080)), 'Expected valid SOF0 JPEG to be accepted');
  assert(isCertificateJpegWithinLimits(makeJpegWithSof(0xc2, 2400, 1600)), 'Expected valid progressive SOF2 JPEG to be accepted');

  assert(!isCertificateJpegWithinLimits(makeJpegWithSof(0xc0, 9000, 1000)), 'Expected SOF0 JPEG width > 8192 to be rejected');
  assert(!isCertificateJpegWithinLimits(makeJpegWithSof(0xc2, 6000, 5000)), 'Expected SOF2 JPEG pixels > 24M to be rejected');
  assert(!isCertificateJpegWithinLimits(new Uint8Array([0xff, 0xd8, 0xff, 0xd9])), 'Expected JPEG without SOF to be rejected');
});

Deno.test('isCertificateRasterWithinLimits dispatches PNG and JPEG checks', () => {
  assert(isCertificateRasterWithinLimits('image/png', makePngHeader(1920, 1080)), 'Expected valid PNG to pass');
  assert(!isCertificateRasterWithinLimits('image/png', makePngHeader(10000, 10000)), 'Expected oversized PNG to fail');
  assert(isCertificateRasterWithinLimits('image/jpeg', makeJpegWithSof(0xc0, 1280, 720)), 'Expected valid JPEG to pass');
  assert(!isCertificateRasterWithinLimits('image/jpeg', makeJpegWithSof(0xc2, 10000, 10000)), 'Expected oversized JPEG to fail');
});

Deno.test('isCertificateRenderedSizeWithinLimits bounds SVG rendered height and area', () => {
  assert(isCertificateRenderedSizeWithinLimits(1920, 1080), 'Expected 1920x1080 rendered SVG to pass');
  assert(!isCertificateRenderedSizeWithinLimits(1920, 100000), 'Expected extreme SVG height (viewBox="0 0 1 100000") to be rejected');
  assert(!isCertificateRenderedSizeWithinLimits(6000, 5000), 'Expected SVG area > 24M pixels to be rejected');
  assert(!isCertificateRenderedSizeWithinLimits(0, 100), 'Expected zero dimension to be rejected');
  assert(!isCertificateRenderedSizeWithinLimits(Number.NaN, 100), 'Expected NaN dimension to be rejected');
});
