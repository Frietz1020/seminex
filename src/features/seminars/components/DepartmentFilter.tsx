import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';

interface DepartmentFilterProps {
  departments: string[];
  /** null means all departments. */
  value: string | null;
  onChange: (department: string | null) => void;
}

/**
 * A button that opens a list of radio options. Native radios give arrow-key behavior for free.
 * Escape, a click outside, or tabbing away closes it.
 */
export function DepartmentFilter({ departments, value, onChange }: DepartmentFilterProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}
        className={`flex h-11 w-full items-center justify-between gap-2 rounded-xl border px-3.5 font-body-sm-medium text-body-sm-medium shadow-card transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out motion-safe:active:scale-[0.97] md:w-auto ${
          value
            ? 'border-primary/40 bg-maroon-container/60 text-primary hover:bg-maroon-container'
            : 'border-outline-variant/80 bg-surface-card text-on-surface hover:border-outline hover:bg-surface-container-low'
        }`}
      >
        <span className="flex items-center gap-2">
          <Icon name="filter_list" size={18} className={value ? 'text-primary' : 'text-text-subtle'} />
          <span>Department: {value ?? 'All'}</span>
        </span>
        <Icon
          name="keyboard_arrow_down"
          size={18}
          className={`text-text-subtle motion-safe:transition-transform motion-safe:duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <fieldset
          id={panelId}
          className="ui-popover origin-top-right absolute right-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-3rem)] rounded-xl border border-border-subtle bg-surface-card p-1.5 shadow-overlay"
        >
          <legend className="sr-only">Department</legend>
          {[null, ...departments].map((department) => {
            const selected = value === department;
            return (
              <label
                key={department ?? 'all'}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 transition-colors duration-150 ${
                  selected
                    ? 'bg-maroon-container/60 font-body-sm-medium text-primary'
                    : 'font-body-sm text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <input
                  type="radio"
                  name="department"
                  checked={selected}
                  onChange={() => {
                    onChange(department);
                    setOpen(false);
                  }}
                  className="sr-only"
                />
                <span className="truncate text-body-sm">{department ?? 'All departments'}</span>
                {selected && <Icon name="check" size={18} className="shrink-0 text-primary" />}
              </label>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}