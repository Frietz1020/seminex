import { forwardRef, type SelectHTMLAttributes } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import { SelectMenu } from './SelectMenu';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id' | 'onChange' | 'required' | 'value'> {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  /** Text of the empty first option, for example "Select your program". */
  placeholder: string;
  options: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
}

export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { id, label, required = false, error, placeholder, options, value, onChange, disabled, onBlur },
  ref,
) {
  const errorId = `${id}-error`;

  return (
    <div onBlur={onBlur as unknown as React.FocusEventHandler<HTMLDivElement>}>
      <label
        htmlFor={id}
        className={cx('mb-2 block text-sm font-semibold', error ? 'text-danger-ink' : 'text-charcoal-900')}
      >
        {label}{' '}
        {required && (
          <span className={cx('text-xs font-normal', error ? 'text-danger' : 'text-charcoal-500')}>
            (Required)
          </span>
        )}
      </label>

      <div className={cx(error && 'motion-safe:animate-[field-invalid_180ms_ease-out]')}>
        <SelectMenu
          id={id}
          size="lg"
          value={value}
          onChange={onChange}
          options={options}
          placeholder={placeholder}
          disabled={disabled}
          error={Boolean(error)}
          ariaLabel={label}
          ariaInvalid={error ? true : undefined}
          ariaDescribedBy={error ? errorId : undefined}
          triggerButtonRef={ref as unknown as React.Ref<HTMLButtonElement>}
        />
      </div>

      {error && (
        <p id={errorId} role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger">
          <Icon name="error" size={16} className="mt-0.5" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});
