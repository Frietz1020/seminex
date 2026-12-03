import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCsv, exportTable, xmlEscape } from './exportTable';

function readStoredZipEntries(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries = new Map<string, string>();
  let offset = 0;

  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    const content = decoder.decode(bytes.subarray(dataStart, dataStart + compressedSize));
    entries.set(name, content);
    offset = dataStart + compressedSize;
  }

  return entries;
}

describe('buildCsv', () => {
  const decodeBlobWithBom = async (blob: Blob) =>
    new TextDecoder('utf-8', { ignoreBOM: true }).decode(await blob.arrayBuffer());

  it('prefixes cells starting with formula triggers with a single quote', async () => {
    const blob = buildCsv([
      ['=1+1', '+2+2', '-1+1', '-SUM(A1)', '@SUM(1,2)', '\tcmd', '\rcmd'],
      [' =1+1', '\n+2+2', '=HYPERLINK("http://evil", "Click\x0Bhere")'],
    ]);
    const text = await decodeBlobWithBom(blob);

    expect(text.startsWith('\uFEFF')).toBe(true);
    expect(text).toBe(
      '\uFEFF' +
        [
          `"'=1+1","'+2+2","'-1+1","'-SUM(A1)","'@SUM(1,2)","'\tcmd","'\rcmd"`,
          `"' =1+1","'\n+2+2","'=HYPERLINK(""http://evil"", ""Click\x0Bhere"")"`,
        ].join('\r\n'),
    );
  });

  it('leaves normal text, leading-space text, and finite negative numbers unprefixed', async () => {
    const blob = buildCsv([['Alice', '  Bob', -42, 0, null, undefined]]);
    const text = await decodeBlobWithBom(blob);

    expect(text).toBe('\uFEFF"Alice","  Bob","-42","0","",""');
  });
});

describe('xmlEscape', () => {
  it('escapes XML special characters', () => {
    expect(xmlEscape(`a & b < c > d "e" 'f'`)).toBe(
      'a &amp; b &lt; c &gt; d &quot;e&quot; &apos;f&apos;',
    );
  });

  it('strips illegal XML 1.0 control characters while preserving tab, LF, and CR', () => {
    const illegalChars = [
      '\x00',
      '\x01',
      '\x02',
      '\x03',
      '\x04',
      '\x05',
      '\x06',
      '\x07',
      '\x08',
      '\x0B',
      '\x0C',
      '\x0E',
      '\x0F',
      '\x10',
      '\x1B',
      '\x1F',
    ].join('');

    expect(xmlEscape(`start${illegalChars}end`)).toBe('startend');
    expect(xmlEscape('tab\tline\nreturn\r')).toBe('tab\tline\nreturn\r');
    expect(xmlEscape('=HYPERLINK("http://evil", "Click\x0Bhere")')).toBe(
      '=HYPERLINK(&quot;http://evil&quot;, &quot;Clickhere&quot;)',
    );
  });
});

describe('exportTable', () => {
  let capturedBlob: Blob | null = null;
  let createObjectUrlSpy: ReturnType<typeof vi.spyOn>;
  let revokeObjectUrlSpy: ReturnType<typeof vi.spyOn>;
  let appendSpy: ReturnType<typeof vi.spyOn>;
  let clickSpy: ReturnType<typeof vi.spyOn>;
  let removeSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    capturedBlob = null;
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        writable: true,
        configurable: true,
        value: () => 'blob:mock',
      });
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        writable: true,
        configurable: true,
        value: () => {},
      });
    }
    createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      capturedBlob = blob as Blob;
      return 'blob:test-url';
    });
    revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    appendSpy = vi.spyOn(document.body, 'append');
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    removeSpy = vi.spyOn(HTMLAnchorElement.prototype, 'remove');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('delegates download to saveBlob (appends anchor to DOM, clicks, removes, and defers revokeObjectURL)', () => {
    exportTable('report.csv', [['Name'], ['Alice']], 'csv');

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(appendSpy).toHaveBeenCalledTimes(1);
    const appendedNode = appendSpy.mock.calls[0]?.[0] as HTMLAnchorElement;
    expect(appendedNode).toBeInstanceOf(HTMLAnchorElement);
    expect(appendedNode.download).toBe('report.csv');
    expect(appendedNode.href).toBe('blob:test-url');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledTimes(1);

    // Must NOT revoke synchronously (breaks Safari/Firefox downloads)
    expect(revokeObjectUrlSpy).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:test-url');
  });

  it('strips illegal XML 1.0 control chars and stores formula text as inlineStr in xlsx exports', async () => {
    const comment = '=HYPERLINK("http://evil", "Click\x0Bhere")\x00';
    exportTable('evaluations', [['Comment'], [comment]], 'xlsx', 'Eval\x0BSheet');

    expect(capturedBlob).not.toBeNull();
    const bytes = new Uint8Array(await capturedBlob!.arrayBuffer());
    const entries = readStoredZipEntries(bytes);

    const workbookXml = entries.get('xl/workbook.xml');
    const sheetXml = entries.get('xl/worksheets/sheet1.xml');
    expect(workbookXml).toContain('name="EvalSheet"');
    expect(workbookXml).not.toContain('\x0B');

    expect(sheetXml).toContain('t="inlineStr"');
    expect(sheetXml).toContain('=HYPERLINK(&quot;http://evil&quot;, &quot;Clickhere&quot;)');
    expect(sheetXml).not.toContain('\x0B');
    expect(sheetXml).not.toContain('\x00');
  });
});
