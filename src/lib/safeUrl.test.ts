import { describe, expect, it } from 'vitest';
import { safeExternalHref } from './safeUrl';

describe('safeExternalHref', () => {
  it('allows valid https URLs', () => {
    expect(safeExternalHref('https://meet.google.com/abc-defg-hij')).toBe('https://meet.google.com/abc-defg-hij');
    expect(safeExternalHref('https://zoom.us/j/123456789?pwd=xyz')).toBe('https://zoom.us/j/123456789?pwd=xyz');
  });

  it('allows http URLs only for localhost and 127.0.0.1', () => {
    expect(safeExternalHref('http://localhost:5173/join')).toBe('http://localhost:5173/join');
    expect(safeExternalHref('http://127.0.0.1:8080/room')).toBe('http://127.0.0.1:8080/room');
    expect(safeExternalHref('http://example.com/meeting')).toBeNull();
  });

  it('blocks javascript, data, vbscript, and other unsafe schemes', () => {
    expect(safeExternalHref('javascript:alert(1)')).toBeNull();
    expect(safeExternalHref('JAVASCRIPT:void(0)')).toBeNull();
    expect(safeExternalHref('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeExternalHref('vbscript:msgbox(1)')).toBeNull();
    expect(safeExternalHref('file:///etc/passwd')).toBeNull();
  });

  it('rejects null, undefined, empty, and malformed URLs', () => {
    expect(safeExternalHref(null)).toBeNull();
    expect(safeExternalHref(undefined)).toBeNull();
    expect(safeExternalHref('')).toBeNull();
    expect(safeExternalHref('not a url')).toBeNull();
    expect(safeExternalHref('/relative/path')).toBeNull();
  });
});
