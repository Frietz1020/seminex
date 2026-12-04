import { cx } from '../ui/cx';
import { Icon } from '../ui/Icon';
import { PASSWORD_RULES } from '../../features/auth/validation';

/** Live checklist. Each rule is shown by icon and by text that assistive technology reads. */
export function PasswordRules({ password }: { password: string }) {
  return (
    <div className="mt-3 rounded-control border border-charcoal-200 bg-surface-card p-3 md:bg-cream-50/70 md:p-4">
      <p className="mb-2 text-xs font-semibold text-charcoal-700">Password must contain:</p>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-2">
        {PASSWORD_RULES.map((rule) => {
          const met = rule.test(password);
          return (
            <li
              key={rule.id}
              className={cx(
                'flex items-center gap-2 text-xs md:text-sm',
                met ? 'font-medium text-success' : 'text-charcoal-700',
              )}
            >
              {met ? (
                <Icon name="check" size={16} />
              ) : (
                <Icon name="radio_button_unchecked" size={16} className="text-charcoal-500" />
              )}
              <span>
                {rule.label}
                <span className="sr-only">{met ? ': met' : ': not met yet'}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}