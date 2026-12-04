import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import { api, type Profile } from '../../../api/client';
import { actionTonal } from '../../../components/ui/actionStyles';
import { Avatar } from '../../../components/ui/Avatar';
import { cx } from '../../../components/ui/cx';
import { Dialog } from '../../../components/ui/Dialog';
import { errorText } from '../../../components/ui/errorText';
import { Icon } from '../../../components/ui/Icon';
import { Spinner } from '../../../components/ui/Spinner';
import { useToast } from '../../../components/ui/Toast';
import { AVATAR_HINT, AVATAR_TYPES } from '../../../config';
import { expireSession } from '../../../session/storage';
import { validateAvatarFile } from '../avatarFile';
import { AvatarImageEditor } from './AvatarImageEditor';

interface AvatarUploadProps {
  profile: Pick<Profile, 'firstName' | 'lastName' | 'avatarUrl'>;
  onUploaded: (avatarUrl: string) => void;
}

interface PendingPhoto {
  url: string;
  type: string;
}

/**
 * Avatar with a file picker that opens an interactive crop dialog before uploading.
 * Validates the chosen file first and revokes any object URLs on cancel, completion, or unmount.
 */
export function AvatarUpload({ profile, onUploaded }: AvatarUploadProps) {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingUrlRef = useRef<string | null>(null);
  const [pendingPhoto, setPendingPhoto] = useState<PendingPhoto | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const hintId = useId();
  const errorId = useId();

  useEffect(
    () => () => {
      if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    },
    [],
  );

  function clearPendingPhoto() {
    if (pendingUrlRef.current) URL.revokeObjectURL(pendingUrlRef.current);
    pendingUrlRef.current = null;
    setPendingPhoto(null);
    setEditorError(null);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ''; // Lets the same file be chosen again after a failure or cancel.
    if (!file || uploading) return;

    const problem = validateAvatarFile(file);
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    clearPendingPhoto();
    const objectUrl = URL.createObjectURL(file);
    pendingUrlRef.current = objectUrl;
    setPendingPhoto({ url: objectUrl, type: file.type });
  }

  function handleCancelEdit() {
    if (uploading) return;
    clearPendingPhoto();
  }

  async function handleSaveCropped(croppedFile: File) {
    if (uploading) return;
    setUploading(true);
    setError(null);
    setEditorError(null);

    const result = await api.uploadAvatar(croppedFile);
    setUploading(false);

    if (!result.ok) {
      if (result.error.code === 'session_expired') {
        clearPendingPhoto();
        expireSession();
        return;
      }
      setEditorError(`Your photo was not uploaded. ${errorText(result.error.code)}`);
      return;
    }

    clearPendingPhoto();
    onUploaded(result.data.avatarUrl);
    showToast({ title: 'Photo updated', message: 'Your new profile photo is saved.' });
  }

  return (
    <div className="flex flex-col items-center gap-space-xs">
      <div className="relative">
        <Avatar
          src={profile.avatarUrl}
          firstName={profile.firstName}
          lastName={profile.lastName}
          size="xl"
          alt={profile.avatarUrl ? 'Your profile photo' : ''}
          className={cx(uploading && 'opacity-60')}
        />
      </div>

      <input
        ref={inputRef}
        type="file"
        hidden
        accept={AVATAR_TYPES.join(',')}
        onChange={handleChange}
      />
      <button
        type="button"
        onClick={() => {
          if (!uploading) inputRef.current?.click();
        }}
        aria-disabled={uploading || undefined}
        aria-busy={uploading || undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        className={cx(actionTonal, 'mt-space-xs', uploading && 'cursor-wait')}
      >
        {uploading ? <Spinner /> : <Icon name="photo_camera" size={18} />}
        <span>{uploading ? 'Uploading photo' : 'Upload new photo'}</span>
      </button>
      <p id={hintId} className="font-caption text-caption text-text-subtle">
        {AVATAR_HINT}
      </p>
      <div role="alert" id={errorId} className="max-w-xs text-center">
        {error && <p className="font-body-sm-medium text-body-sm-medium text-error">{error}</p>}
      </div>

      <Dialog
        open={Boolean(pendingPhoto)}
        onClose={handleCancelEdit}
        title="Edit profile photo"
        preventClose={uploading}
      >
        {pendingPhoto && (
          <AvatarImageEditor
            key={pendingPhoto.url}
            sourceUrl={pendingPhoto.url}
            fileType={pendingPhoto.type}
            busy={uploading}
            error={editorError}
            onSave={handleSaveCropped}
            onCancel={handleCancelEdit}
          />
        )}
      </Dialog>
    </div>
  );
}