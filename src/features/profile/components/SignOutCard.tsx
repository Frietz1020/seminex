import { useState } from 'react';
import { SignOutDialog } from '../../../components/shell/SignOutDialog';
import { actionTonal } from '../../../components/ui/actionStyles';
import { cx } from '../../../components/ui/cx';
import { Icon } from '../../../components/ui/Icon';

/**
 * Sign out asks first because it also removes the tickets saved on this device, and getting
 * them back needs a connection. Once confirmed, the API client clears the session and every
 * piece of offline data; the route guard then returns the student to Sign In.
 */
export function SignOutCard() {
  const [confirming, setConfirming] = useState(false);

  return (
    <section
      aria-labelledby="sign-out-heading"
      className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-lg sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-col">
        <h2 id="sign-out-heading" className="font-body-sm-medium text-body-sm-medium text-on-surface">
          End this session
        </h2>
        <p className="font-caption text-caption text-text-secondary">Sign out of Seminex on this device.</p>
      </div>
      <button type="button" onClick={() => setConfirming(true)} className={cx(actionTonal, 'shrink-0')}>
        <Icon name="logout" size={18} />
        <span>Sign out</span>
      </button>

      <SignOutDialog open={confirming} onClose={() => setConfirming(false)} />
    </section>
  );
}
