import { useState } from 'react';
import { api } from '../../api/client';
import { actionPrimary, actionTonal } from '../ui/actionStyles';
import { cx } from '../ui/cx';
import { Dialog } from '../ui/Dialog';
import { Spinner } from '../ui/Spinner';

interface SignOutDialogProps {
  open: boolean;
  onClose: () => void;
  /** Copy explaining what signing out clears on this device. */
  description?: string;
  /** Optional callback after api.signOut() completes (e.g. navigating to an org sign-in route). */
  onSignedOut?: () => void;
}

const DEFAULT_DESCRIPTION =
  'Tickets and drafts saved on this device are removed. You need an internet connection to sign in again and get your tickets back.';

export function SignOutDialog({
  open,
  onClose,
  description = DEFAULT_DESCRIPTION,
  onSignedOut,
}: SignOutDialogProps) {
  const [signingOut, setSigningOut] = useState(false);

  async function handleConfirm() {
    if (signingOut) return;
    setSigningOut(true);
    await api.signOut();
    onSignedOut?.();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Sign out of Seminex?" hideCloseButton>
      <p className="mt-space-sm font-body-sm text-body-sm text-text-secondary">{description}</p>
      <div className="mt-space-lg flex flex-col-reverse gap-space-sm sm:flex-row sm:justify-end">
        <button type="button" disabled={signingOut} onClick={onClose} className={actionTonal}>
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleConfirm()}
          aria-disabled={signingOut || undefined}
          aria-busy={signingOut || undefined}
          className={cx(actionPrimary, signingOut && 'cursor-wait opacity-90')}
        >
          {signingOut && <Spinner />}
          <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
        </button>
      </div>
    </Dialog>
  );
}
