import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { SeminarDraft } from '../../../api/orgTypes';

const mocks = vi.hoisted(() => ({
  listing: null as unknown,
  saveDraft: vi.fn(),
  uploadCover: vi.fn(),
  removeCover: vi.fn(),
  publishDraft: vi.fn(),
}));

vi.mock('../../../api/client', () => ({
  api: {
    listOrgSeminars: vi.fn(),
    saveOrgDraft: mocks.saveDraft,
    uploadOrgSeminarCover: mocks.uploadCover,
    removeOrgSeminarCover: mocks.removeCover,
    publishOrgDraft: mocks.publishDraft,
  },
}));
vi.mock('../../../hooks/useResource', () => ({
  useResource: () => ({ state: { status: 'success', data: mocks.listing }, reload: vi.fn() }),
}));

import SeminarEditorPage from './SeminarEditorPage';

const legacyCover = 'data:image/png;base64,AQ==';
const publicUrl = 'https://project.test/storage/v1/object/public/seminar-covers/org-1/draft-1/cover.png';
const objectPath = 'org-1/draft-1/12345678-1234-4234-8234-123456789012.png';

function makeDraft(coverImageUrl = legacyCover): SeminarDraft {
  return {
    id: 'draft-1', organizationId: 'org-1', createdByOfficerId: 'user-1',
    createdAt: '2026-11-10T00:00:00.000Z', updatedAt: '2026-11-10T00:00:00.000Z',
    details: {
      title: 'Systems Seminar', description: 'A systems session', speakerName: 'Alex Speaker',
      startsAt: '2027-01-02T02:00:00.000Z', endsAt: '2027-01-02T04:00:00.000Z',
      capacity: 40, venue: 'CCS Hall', coverImageUrl,
    },
    certificate: {
      backgroundUrl: 'https://project.test/template.png',
      nameBox: { x: 1, y: 1, width: 10, height: 10, fontFamily: 'Outfit', fontSize: 12, fontWeight: 700, align: 'center', color: '#000000' },
      updatedAt: '2026-11-10T00:00:00.000Z',
    },
    survey: {
      id: 'survey-1', version: 1, seminarId: 'draft-1', title: 'Evaluation', instructions: '',
      sections: [{ id: 'section-1', title: 'Questions', questions: [{ id: 'q-1', type: 'paragraph', prompt: 'Feedback', required: false, maxLength: 200, placeholder: '' }] }],
    },
  };
}

function renderPage(draft = makeDraft()) {
  mocks.listing = { seminars: { items: [], nextCursor: null }, drafts: { items: [draft], nextCursor: null } };
  return render(<MemoryRouter initialEntries={['/org/drafts/draft-1']}><Routes><Route path="/org/drafts/:draftId" element={<SeminarEditorPage />} /><Route path="*" element={<div />} /></Routes></MemoryRouter>);
}

describe('SeminarEditorPage cover persistence', () => {
  beforeEach(() => {
    mocks.saveDraft.mockReset();
    mocks.uploadCover.mockReset();
    mocks.removeCover.mockReset();
    mocks.publishDraft.mockReset();
    mocks.uploadCover.mockResolvedValue({ ok: true, data: { publicUrl, objectPath } });
    mocks.removeCover.mockResolvedValue({ ok: true, data: undefined });
    mocks.saveDraft.mockImplementation(async (draft: SeminarDraft) => ({ ok: true, data: draft }));
    mocks.publishDraft.mockResolvedValue({ ok: true, data: { id: 'seminar-1' } });
  });

  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('clamps saved certificate placements when the canvas is reduced without mutating the loaded draft', async () => {
    const draft = makeDraft();
    draft.certificate = {
      ...draft.certificate!,
      canvasWidth: 1920,
      canvasHeight: 1080,
      nameBox: { ...draft.certificate!.nameBox, x: 1500, y: 900, width: 400, height: 200 },
      qrCodeBox: { x: 1800, y: 1000, width: 100, height: 80 },
    };
    const originalNameBox = { ...draft.certificate.nameBox };
    const originalQrBox = { ...draft.certificate.qrCodeBox! };
    const user = userEvent.setup();
    renderPage(draft);
    await user.click(await screen.findByRole('button', { name: /Certificate/ }));

    const width = screen.getByRole('spinbutton', { name: 'Canvas width (px)' });
    await user.clear(width);
    await user.type(width, '1000');
    fireEvent.blur(width);
    const height = screen.getByRole('spinbutton', { name: 'Canvas height (px)' });
    await user.clear(height);
    await user.type(height, '500');
    fireEvent.blur(height);
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    const saved = mocks.saveDraft.mock.calls.at(-1)?.[0] as SeminarDraft;
    expect(saved.certificate).toMatchObject({ canvasWidth: 1000, canvasHeight: 500 });
    expect(saved.certificate?.nameBox).toMatchObject({ x: 600, y: 300, width: 400, height: 200 });
    expect(saved.certificate?.qrCodeBox).toEqual({ x: 900, y: 420, width: 100, height: 80 });
    expect(draft.certificate?.nameBox).toEqual(originalNameBox);
    expect(draft.certificate?.qrCodeBox).toEqual(originalQrBox);
  });

  it('uploads and saves a legacy cover URL before publishing', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Review & Publish/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish seminar' }));

    await waitFor(() => expect(mocks.publishDraft).toHaveBeenCalledWith('draft-1'));
    expect(mocks.uploadCover).toHaveBeenCalledWith('draft-1', expect.objectContaining({ type: 'image/png', size: 1 }));
    const uploadedAt = mocks.uploadCover.mock.invocationCallOrder[0];
    const savedAt = mocks.saveDraft.mock.invocationCallOrder[0];
    const publishedAt = mocks.publishDraft.mock.invocationCallOrder[0];
    expect(uploadedAt).toBeLessThan(savedAt ?? 0);
    expect(savedAt).toBeLessThan(publishedAt ?? 0);
    expect(mocks.saveDraft.mock.calls[0]?.[0].details.coverImageUrl).toBe(publicUrl);
  });

  it('does not save or publish when cover upload fails', async () => {
    mocks.uploadCover.mockResolvedValue({ ok: false, error: { code: 'network' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Review & Publish/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish seminar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('cover could not be uploaded');
    expect(mocks.saveDraft).not.toHaveBeenCalled();
    expect(mocks.publishDraft).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Details/ }));
    expect(screen.getByAltText('Seminar cover preview').getAttribute('src')).toBe(legacyCover);
  });

  it('removes a newly uploaded cover when draft save fails', async () => {
    mocks.saveDraft.mockResolvedValue({ ok: false, error: { code: 'validation_failed' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Save draft' }));

    expect((await screen.findByRole('alert')).textContent).toContain('draft could not be saved');
    expect(mocks.removeCover).toHaveBeenCalledWith('draft-1', objectPath);
    expect(mocks.publishDraft).not.toHaveBeenCalled();
    expect(screen.getByAltText('Seminar cover preview').getAttribute('src')).toBe(legacyCover);
  });

  it('keeps an uploaded object when a network failure leaves draft save status unknown', async () => {
    mocks.saveDraft.mockResolvedValue({ ok: false, error: { code: 'network' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Save draft' }));

    expect((await screen.findByRole('alert')).textContent).toContain('reload the draft');
    expect(mocks.removeCover).not.toHaveBeenCalled();
    expect(mocks.publishDraft).not.toHaveBeenCalled();
    expect(screen.getByAltText('Seminar cover preview').getAttribute('src')).toBe(legacyCover);
  });

  it('keeps spaces and punctuation typed into an evaluation option', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /Evaluation/ }));
    await user.click(screen.getByRole('combobox', { name: 'Question type' }));
    await user.click(screen.getByRole('option', { name: 'Multiple choice' }));
    const option = screen.getByRole('textbox', { name: 'Option 1' });
    await user.clear(option);
    await user.type(option, 'Strongly agree, mostly');
    (option as HTMLInputElement).setSelectionRange(8, 8);
    await user.keyboard(' very');

    expect((option as HTMLInputElement).value).toBe('Strongly very agree, mostly');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    const saved = mocks.saveDraft.mock.calls.at(-1)?.[0] as SeminarDraft;
    const question = saved.survey?.sections[0]?.questions[0];
    expect(question?.type).toBe('choice');
    if (question?.type === 'choice') {
      expect(question.options[0]).toMatchObject({ value: expect.stringMatching(/^option-/), label: 'Strongly very agree, mostly' });
      expect(question.options[0]?.value).not.toBe(question.options[0]?.label);
    }
    await user.click(screen.getByRole('button', { name: 'Add option' }));
    expect(screen.getByRole('textbox', { name: 'Option 3' })).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Remove option 3' }));
    expect(screen.queryByRole('textbox', { name: 'Option 3' })).toBeNull();
  });

  it('authors minute-based confirmation windows with equivalent defaults', async () => {
    renderPage();
    expect((screen.getByLabelText('Confirmation opens (minutes before)') as HTMLInputElement).value).toBe('1440');
    expect((screen.getByLabelText('Confirmation closes (minutes before)') as HTMLInputElement).value).toBe('60');
  });

  it('accepts typed local date and time and saves the corresponding instant', async () => {
    const user = userEvent.setup();
    renderPage();
    const start = screen.getByLabelText('Start date and time');
    await user.clear(start);
    await user.type(start, '2030-06-02T09:30');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    const saved = mocks.saveDraft.mock.calls.at(-1)?.[0] as SeminarDraft;
    expect(saved.details.startsAt).toBe(new Date(2030, 5, 2, 9, 30).toISOString());
    expect(screen.queryByText('Enter a complete date and time.')).toBeNull();
  });

  it('persists configurable scale bounds and the respondent description', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: /Evaluation/ }));
    await user.click(screen.getByRole('combobox', { name: 'Question type' }));
    await user.click(screen.getByRole('option', { name: 'Linear scale' }));
    await user.clear(screen.getByRole('textbox', { name: 'Question description' }));
    await user.type(screen.getByRole('textbox', { name: 'Question description' }), 'Rate the practical value.');
    await user.click(screen.getByRole('combobox', { name: 'Scale minimum' }));
    await user.click(screen.getByRole('option', { name: '0' }));
    await user.click(screen.getByRole('combobox', { name: 'Scale maximum' }));
    await user.click(screen.getByRole('option', { name: '10' }));
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    const saved = mocks.saveDraft.mock.calls.at(-1)?.[0] as SeminarDraft;
    expect(saved.survey?.sections[0]?.questions[0]).toMatchObject({ type: 'scale', min: 0, max: 10, description: 'Rate the practical value.' });
  });

  it('removes the superseded cover only after the replacement draft saves', async () => {
    const oldCover = 'https://project.test/storage/v1/object/public/seminar-covers/org-1/draft-1/12345678-1234-4234-8234-123456789099.png';
    const oldPath = 'org-1/draft-1/12345678-1234-4234-8234-123456789099.png';
    renderPage(makeDraft(oldCover));
    fireEvent.change(screen.getByLabelText(/Replace cover image/), {
      target: { files: [new File(['replacement'], 'replacement.png', { type: 'image/png' })] },
    });
    await waitFor(() => expect(screen.queryByAltText('Seminar cover preview')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.removeCover).toHaveBeenCalledWith('draft-1', oldPath));
    expect(mocks.saveDraft.mock.invocationCallOrder[0]).toBeLessThan(mocks.removeCover.mock.invocationCallOrder[0] ?? 0);
  });

  it('normalizes a JPEG certificate background to PNG before saving the draft', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 800, height: 600, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['normalized-png'], { type: 'image/png' })));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Certificate/ }));
    fireEvent.change(screen.getByLabelText(/Replace certificate background/), {
      target: { files: [new File(['jpeg-bytes'], 'background.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => expect(document.querySelector('[style*="data:image"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    expect(mocks.saveDraft.mock.calls[0]?.[0].certificate.backgroundUrl).toMatch(/^data:image\/png;base64,/);
    expect(HTMLCanvasElement.prototype.toBlob).toHaveBeenCalled();
  });

  it('normalizes WebP bytes mislabeled as JPEG to PNG', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 800, height: 600, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['normalized-png'], { type: 'image/png' })));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Certificate/ }));
    fireEvent.change(screen.getByLabelText(/Replace certificate background/), {
      target: { files: [new File(['RIFF\x00\x00\x00\x00WEBP'], 'background.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => expect(document.querySelector('[style*="data:image"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    expect(mocks.saveDraft.mock.calls[0]?.[0].certificate.backgroundUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('keeps the existing certificate background when the selected raster cannot be decoded', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('unsupported image')));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Certificate/ }));
    fireEvent.change(screen.getByLabelText(/Replace certificate background/), {
      target: { files: [new File(['not-an-image'], 'background.jpg', { type: 'image/jpeg' })] },
    });
    expect((await screen.findByRole('alert')).textContent).toContain('image could not be read');
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    expect(mocks.saveDraft.mock.calls[0]?.[0].certificate.backgroundUrl).toBe('https://project.test/template.png');
  });

  it('keeps a valid SVG certificate background as SVG data', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Certificate/ }));
    fireEvent.change(screen.getByLabelText(/Replace certificate background/), {
      target: { files: [new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'background.svg', { type: 'image/svg+xml' })] },
    });
    await waitFor(() => expect(document.querySelector('[style*="data:image"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));

    await waitFor(() => expect(mocks.saveDraft).toHaveBeenCalled());
    expect(mocks.saveDraft.mock.calls[0]?.[0].certificate.backgroundUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(globalThis.createImageBitmap).toBeUndefined();
  });

});
