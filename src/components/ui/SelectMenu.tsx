import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';
import type { IconName } from './icons';

export interface SelectMenuOption {
  value: string;
  label: string;
  fontFamily?: string;
}

export interface SelectMenuGroup {
  label: string;
  options: readonly SelectMenuOption[];
}

export interface SelectMenuProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options?: readonly SelectMenuOption[];
  groups?: readonly SelectMenuGroup[];
  placeholder?: string;
  leadingIcon?: IconName;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  disabled?: boolean;
  error?: boolean;
  size?: 'sm' | 'md' | 'lg';
  align?: 'left' | 'right';
  className?: string;
  menuClassName?: string;
  triggerButtonRef?: Ref<HTMLButtonElement>;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'min-h-11 rounded-xl px-3 font-body-sm text-body-sm',
  md: 'h-11 rounded-xl px-3.5 font-body-sm-medium text-body-sm-medium',
  lg: 'h-12 rounded-xl px-3.5 text-base',
};

/**
 * Custom accessible listbox dropdown styled in Seminex's warm OKLCH design system,
 * replacing the browser's unstyled native <select> popup.
 */
export function SelectMenu({
  id,
  value,
  onChange,
  options,
  groups,
  placeholder = 'Select an option',
  leadingIcon,
  ariaLabel,
  ariaInvalid,
  ariaDescribedBy,
  disabled = false,
  error = false,
  size = 'md',
  align = 'left',
  className,
  menuClassName,
  triggerButtonRef,
}: SelectMenuProps) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const listboxId = `${baseId}-listbox`;
  const optionId = (index: number) => `${baseId}-option-${index}`;
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useImperativeHandle(triggerButtonRef, () => triggerRef.current!, []);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const flatOptions = useMemo<SelectMenuOption[]>(() => {
    if (groups) return groups.flatMap((group) => [...group.options]);
    return options ? [...options] : [];
  }, [groups, options]);

  const selectedOption = flatOptions.find((opt) => opt.value === value) ?? null;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const idx = highlightedIndex >= 0 ? highlightedIndex : Math.max(0, flatOptions.findIndex((o) => o.value === value));
    optionRefs.current[idx]?.scrollIntoView?.({ block: 'nearest' });
  }, [open, highlightedIndex, flatOptions, value]);

  function openMenu() {
    if (disabled) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect && typeof window !== 'undefined') {
      setOpenUp(window.innerHeight - rect.bottom < 260 && rect.top > 260);
    }
    const idx = flatOptions.findIndex((o) => o.value === value);
    setHighlightedIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  }

  function selectValue(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (disabled) return;
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      case 'ArrowDown':
        event.preventDefault();
        setHighlightedIndex((i) => (flatOptions.length ? (i + 1) % flatOptions.length : -1));
        return;
      case 'ArrowUp':
        event.preventDefault();
        setHighlightedIndex((i) => (flatOptions.length ? (i - 1 + flatOptions.length) % flatOptions.length : -1));
        return;
      case 'Home':
        event.preventDefault();
        setHighlightedIndex(0);
        return;
      case 'End':
        event.preventDefault();
        setHighlightedIndex(flatOptions.length - 1);
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (highlightedIndex >= 0 && flatOptions[highlightedIndex]) {
          selectValue(flatOptions[highlightedIndex].value);
        }
        return;
    }
  }

  function renderOptionRow(opt: SelectMenuOption, flatIndex: number) {
    const selected = opt.value === value;
    const highlighted = flatIndex === highlightedIndex;
    return (
      <button
        key={opt.value}
        id={optionId(flatIndex)}
        ref={(el) => {
          optionRefs.current[flatIndex] = el;
        }}
        type="button"
        role="option"
        aria-selected={selected}
        onMouseEnter={() => setHighlightedIndex(flatIndex)}
        onClick={() => selectValue(opt.value)}
        style={opt.fontFamily ? { fontFamily: `"${opt.fontFamily}", sans-serif` } : undefined}
        className={cx(
          'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left font-body-sm text-body-sm transition-colors duration-150',
          selected
            ? 'bg-maroon-container/75 font-medium text-primary'
            : highlighted
              ? 'bg-surface-container-low text-on-surface'
              : 'text-on-surface hover:bg-surface-container-low',
        )}
      >
        <span className="truncate">{opt.label}</span>
        {selected && <Icon name="check" size={16} className="shrink-0 text-primary" />}
      </button>
    );
  }

  const activeDescendantId =
    open && highlightedIndex >= 0 && highlightedIndex < flatOptions.length
      ? optionId(highlightedIndex)
      : undefined;

  let runningIndex = 0;

  return (
    <div
      ref={rootRef}
      className={cx('relative', className)}
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        className={cx(
          'flex w-full items-center justify-between gap-2 border text-left shadow-card transition-[border-color,background-color,box-shadow,transform] duration-150 ease-out focus:outline-none motion-safe:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50',
          SIZE_CLASSES[size],
          error
            ? 'border-danger-border bg-danger-surface/50 ring-2 ring-danger-border/20 focus-visible:ring-danger-border'
            : open
              ? 'border-primary bg-surface-card ring-2 ring-primary/20 focus-visible:ring-primary'
              : 'border-outline-variant/80 bg-surface-card hover:border-outline focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary',
          selectedOption ? 'text-on-surface' : 'text-text-subtle',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {leadingIcon && <Icon name={leadingIcon} size={18} className="shrink-0 text-text-subtle" />}
          <span
            className="truncate"
            style={selectedOption?.fontFamily ? { fontFamily: `"${selectedOption.fontFamily}", sans-serif` } : undefined}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <Icon
          name="keyboard_arrow_down"
          size={18}
          className={cx(
            'shrink-0 text-text-subtle motion-safe:transition-transform motion-safe:duration-150',
            open && 'rotate-180 text-primary',
          )}
        />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={cx(
            'ui-popover absolute z-40 max-h-72 min-w-full overflow-y-auto overscroll-contain rounded-2xl border border-border-subtle bg-surface-card p-1.5 shadow-overlay',
            openUp ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top',
            align === 'right' ? 'right-0' : 'left-0',
            menuClassName,
          )}
        >
          {groups
            ? groups.map((group, groupIndex) => (
                <div key={group.label} className={cx(groupIndex > 0 && 'mt-1 border-t border-border-subtle/70 pt-1')}>
                  <div className="px-3 pb-1 pt-1.5 font-caption text-caption font-semibold text-text-subtle">
                    {group.label}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {group.options.map((opt) => renderOptionRow(opt, runningIndex++))}
                  </div>
                </div>
              ))
            : (
                <div className="flex flex-col gap-0.5">
                  {flatOptions.map((opt, idx) => renderOptionRow(opt, idx))}
                </div>
              )}
        </div>
      )}
    </div>
  );
}
