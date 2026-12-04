import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui/Toast';

const mocked = vi.hoisted(() => ({
  uploadAvatar: vi.fn(),
  expireSession: vi.fn(),
}));

vi.mock('../../../api/client', () => ({
  api: {
    uploadAvatar: mocked.uploadAvatar,
  },
}));

vi.mock('../../../session/storage', () => ({
  expireSession: mocked.expireSession,
}));

import { AvatarUpload } from './AvatarUpload';

const sampleProfile = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  avatarUrl: undefined,
};

let originalCreateObjectURL: typeof URL.createObjectURL;
let originalRevokeObjectURL: typeof URL.revokeObjectURL;
let originalGetContext: typeof HTMLCanvasElement.prototype.getContext;
let originalToBlob: typeof HTMLCanvasElement.prototype.toBlob;

beforeEach(() => {
  vi.clearAllMocks();

  originalCreateObjectURL = URL.createObjectURL;
  originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = vi.fn(() => 'blob:mock-avatar-preview');
  URL.revokeObjectURL = vi.fn();

  originalGetContext = HTMLCanvasElement.prototype.getContext;
  originalToBlob = HTMLCanvasElement.prototype.toBlob;

  const fakeCtx = {
    fillStyle: '',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
  };
  HTMLCanvasElement.prototype.getContext = vi.fn(() => fakeCtx) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.toBlob = vi.fn((callback: BlobCallback, type?: string) => {
    callback(new Blob(['cropped-bytes'], { type: type ?? 'image/jpeg' }));
  });
});

afterEach(() => {
  cleanup();
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
});

function renderAvatarUpload(onUploaded = vi.fn()) {
  const result = render(
    <ToastProvider>
      <AvatarUpload profile={sampleProfile} onUploaded={onUploaded} />
    </ToastProvider>,
  );
  const input = result.container.querySelector('input[type="file"]') as HTMLInputElement;
  return { ...result, input, onUploaded };
}

describe('AvatarUpload', () => {
  it('opens the Edit profile photo dialog instead of immediately uploading when a valid image is picked', () => {
    const { input } = renderAvatarUpload();
    const file = new File(['raw-image'], 'photo.jpg', { type: 'image/jpeg' });

    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByRole('heading', { name: 'Edit profile photo' })).toBeTruthy();
    expect(mocked.uploadAvatar).not.toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalledWith(file);
  });

  it('closes the dialog and revokes the object URL without uploading when canceled', () => {
    const { input } = renderAvatarUpload();
    const file = new File(['raw-image'], 'photo.jpg', { type: 'image/jpeg' });

    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByRole('heading', { name: 'Edit profile photo' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('heading', { name: 'Edit profile photo' })).toBeNull();
    expect(mocked.uploadAvatar).not.toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-avatar-preview');
  });

  it('exports a cropped File and calls api.uploadAvatar and onUploaded when Save photo is confirmed', async () => {
    const onUploaded = vi.fn();
    mocked.uploadAvatar.mockResolvedValue({
      ok: true,
      data: { avatarUrl: 'https://example.test/signed-avatar.jpg' },
    });

    const { input } = renderAvatarUpload(onUploaded);
    const file = new File(['raw-image'], 'photo.jpg', { type: 'image/jpeg' });

    fireEvent.change(input, { target: { files: [file] } });

    const previewImg = screen.getByAltText('Profile photo framing preview') as HTMLImageElement;
    Object.defineProperty(previewImg, 'naturalWidth', { value: 800, configurable: true });
    Object.defineProperty(previewImg, 'naturalHeight', { value: 600, configurable: true });
    fireEvent.load(previewImg);

    const saveButton = screen.getByRole('button', { name: 'Save photo' });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(mocked.uploadAvatar).toHaveBeenCalledTimes(1);
    });

    const uploadedFile = mocked.uploadAvatar.mock.calls[0][0] as File;
    expect(uploadedFile).toBeInstanceOf(File);
    expect(uploadedFile.name).toBe('avatar.jpg');
    expect(uploadedFile.type).toBe('image/jpeg');

    await waitFor(() => {
      expect(onUploaded).toHaveBeenCalledWith('https://example.test/signed-avatar.jpg');
    });
    expect(screen.queryByRole('heading', { name: 'Edit profile photo' })).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-avatar-preview');
  });
});
