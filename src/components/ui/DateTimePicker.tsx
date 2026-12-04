import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

interface DateTimePickerProps {
  id?: string;
  mode?: 'datetime' | 'date';
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  placeholder?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

const pad = (n: number) => String(n).padStart(2, '0');

function parseLocalValue(value: string, mode: 'datetime' | 'date') {
  if (!value) return null;
  const match =
    mode === 'date'
      ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
      : /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour24 = mode === 'datetime' ? Number(match[4]) : 9;
  const minute = mode === 'datetime' ? Number(match[5]) : 0;
  const date = new Date(year, month, day, hour24, minute);
  if (Number.isNaN(date.getTime()) || date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  return { year, month, day, hour24, minute, date };
}

function formatLocalValue(year: number, month: number, day: number, hour24: number, minute: number, mode: 'datetime' | 'date') {
  const datePart = `${year}-${pad(month + 1)}-${pad(day)}`;
  return mode === 'date' ? datePart : `${datePart}T${pad(hour24)}:${pad(minute)}`;
}

function formatDisplay(value: string, mode: 'datetime' | 'date') {
  const parsed = parseLocalValue(value, mode);
  if (!parsed) return '';
  if (mode === 'date') {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed.date);
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(parsed.date);
}

/**
 * Custom Seminex calendar and time picker popover. Keeps a clean editable text input
 * (supporting direct keyboard entry and paste) paired with a brand-styled calendar/time panel
 * instead of the browser's native blue OS date popup.
 */
export function DateTimePicker({
  id,
  mode = 'datetime',
  value,
  onChange,
  ariaLabel,
  ariaInvalid,
  ariaDescribedBy,
  placeholder,
  min,
  max,
  disabled = false,
  className,
}: DateTimePickerProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  const parsed = useMemo(() => parseLocalValue(value, mode), [value, mode]);
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [draftText, setDraftText] = useState<string | null>(null);
  const [view, setView] = useState(() => {
    const base = parsed?.date ?? new Date();
    return { year: base.getFullYear(), month: base.getMonth() };
  });
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function openPicker() {
    if (disabled) return;
    const base = parsed?.date ?? new Date();
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setOpen(true);
  }

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;
  const selectedKey = parsed ? `${parsed.year}-${parsed.month}-${parsed.day}` : null;

  const calendarDays = useMemo(() => {
    const first = new Date(view.year, view.month, 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const prevMonthDays = new Date(view.year, view.month, 0).getDate();
    const cells: Array<{ year: number; month: number; day: number; inMonth: boolean }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = new Date(view.year, view.month - 1, prevMonthDays - i);
      cells.push({ year: d.getFullYear(), month: d.getMonth(), day: d.getDate(), inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({ year: view.year, month: view.month, day, inMonth: true });
    }
    while (cells.length < 42) {
      const nextDay = cells.length - (startWeekday + daysInMonth) + 1;
      const d = new Date(view.year, view.month + 1, nextDay);
      cells.push({ year: d.getFullYear(), month: d.getMonth(), day: d.getDate(), inMonth: false });
    }
    return cells;
  }, [view]);

  const activeHour24 = parsed?.hour24 ?? 9;
  const activeMinute = parsed?.minute ?? 0;
  const isPm = activeHour24 >= 12;
  const activeHour12 = activeHour24 % 12 === 0 ? 12 : activeHour24 % 12;
  const minuteOptions = useMemo(() => {
    if (MINUTES.includes(activeMinute as (typeof MINUTES)[number])) return [...MINUTES];
    return [...MINUTES, activeMinute].sort((a, b) => a - b);
  }, [activeMinute]);

  function commitDate(year: number, month: number, day: number) {
    onChange(formatLocalValue(year, month, day, activeHour24, activeMinute, mode));
    setView({ year, month });
    if (mode === 'date') setOpen(false);
  }

  function commitTime(nextHour12: number, nextMinute: number, nextPm: boolean) {
    const base = parsed ?? {
      year: today.getFullYear(),
      month: today.getMonth(),
      day: today.getDate(),
    };
    const h24 = (nextHour12 % 12) + (nextPm ? 12 : 0);
    onChange(formatLocalValue(base.year, base.month, base.day, h24, nextMinute, 'datetime'));
  }

  function shiftMonth(delta: number) {
    const next = new Date(view.year, view.month + delta, 1);
    setView({ year: next.getFullYear(), month: next.getMonth() });
  }

  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
    new Date(view.year, view.month, 1),
  );

  const isDayDisabled = (year: number, month: number, day: number) => {
    const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
    if (min && iso < min.slice(0, 10)) return true;
    if (max && iso > max.slice(0, 10)) return true;
    return false;
  };

  return (
    <div ref={rootRef} className={cx('relative', className)}>
      <div
        className={cx(
          'flex h-11 w-full items-center rounded-xl border bg-surface-card shadow-card transition-[border-color,box-shadow] duration-150 ease-out',
          ariaInvalid
            ? 'border-danger-border ring-2 ring-danger-border/20'
            : open || focused
              ? 'border-primary ring-2 ring-primary/20'
              : 'border-outline-variant/80 hover:border-outline',
          disabled && 'opacity-50',
        )}
      >
        <input
          id={inputId}
          type="text"
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          disabled={disabled}
          value={draftText !== null ? draftText : focused ? value : formatDisplay(value, mode) || value}
          placeholder={placeholder ?? (mode === 'date' ? 'Select date' : 'Select date & time')}
          onFocus={() => {
            setFocused(true);
            setDraftText(value);
          }}
          onBlur={() => {
            setFocused(false);
            setDraftText(null);
          }}
          onChange={(event) => {
            const next = event.target.value;
            setDraftText(next);
            onChange(next);
          }}
          className="h-full min-w-0 flex-1 bg-transparent pl-3.5 pr-1 font-body-sm text-base tabular-nums text-on-surface outline-none placeholder:text-text-subtle md:text-body-sm"
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={`Open ${mode === 'date' ? 'calendar' : 'date and time'} picker`}
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : openPicker())}
          className={cx(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-150',
            open ? 'bg-maroon-container text-primary' : 'text-text-subtle hover:bg-surface-container hover:text-on-surface',
          )}
        >
          <Icon name="calendar_today" size={18} />
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label={mode === 'date' ? 'Choose date' : 'Choose date and time'}
          className="ui-popover origin-top-left absolute inset-x-0 top-full z-50 mt-2 w-full max-w-[calc(100vw-2rem)] rounded-2xl border border-border-subtle bg-surface-card p-3 shadow-overlay sm:inset-x-auto sm:left-0 sm:w-max sm:p-4"
        >
          <div className={cx('flex flex-col gap-4', mode === 'datetime' && 'sm:flex-row')}>
            {/* Calendar Grid */}
            <div className="w-full sm:w-[320px]">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => shiftMonth(-1)}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                  <Icon name="chevron_left" size={20} />
                </button>
                <span className="font-body-sm-medium text-body-sm-medium text-on-surface">{monthLabel}</span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => shiftMonth(1)}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                  <Icon name="chevron_right" size={20} />
                </button>
              </div>

              <div className="mb-1 grid grid-cols-7 text-center font-caption text-caption font-medium text-text-subtle">
                {WEEKDAYS.map((day) => (
                  <span key={day} className="py-1">
                    {day}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-0.5 tabular-nums">
                {calendarDays.map((cell) => {
                  const key = `${cell.year}-${cell.month}-${cell.day}`;
                  const isSelected = key === selectedKey;
                  const isToday = key === todayKey;
                  const cellDisabled = isDayDisabled(cell.year, cell.month, cell.day);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={cellDisabled}
                      onClick={() => commitDate(cell.year, cell.month, cell.day)}
                      className={cx(
                        'flex min-h-11 w-full items-center justify-center rounded-lg font-body-sm text-body-sm transition-[background-color,color,transform] duration-150 motion-safe:active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 sm:min-w-11',
                        isSelected
                          ? 'bg-primary-container font-semibold text-on-primary shadow-card'
                          : isToday
                            ? 'bg-maroon-container/60 font-semibold text-primary ring-1 ring-primary/30 hover:bg-maroon-container'
                            : cell.inMonth
                              ? 'text-on-surface hover:bg-surface-container'
                              : 'text-text-subtle/50 hover:bg-surface-container-low',
                      )}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Time Column */}
            {mode === 'datetime' && (
              <div className="flex flex-col gap-3 border-t border-border-subtle pt-3 sm:w-44 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                <div className="flex items-center justify-between">
                  <span className="font-caption text-caption font-semibold text-text-secondary">Time</span>
                  <div className="grid grid-cols-2 rounded-lg bg-surface-container p-0.5 font-caption text-caption font-semibold">
                    {(['AM', 'PM'] as const).map((period) => {
                      const active = (period === 'PM') === isPm;
                      return (
                        <button
                          key={period}
                          type="button"
                          onClick={() => commitTime(activeHour12, activeMinute, period === 'PM')}
                          className={cx(
                            'min-h-11 min-w-11 rounded-md px-2.5 py-1 transition-colors',
                            active ? 'bg-primary-container text-on-primary shadow-card' : 'text-text-secondary hover:text-on-surface',
                          )}
                        >
                          {period}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 tabular-nums">
                  <div className="flex flex-col">
                    <span className="mb-1 text-center font-caption text-caption text-text-subtle">Hr</span>
                    <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto overscroll-contain pr-1">
                      {HOURS_12.map((hour) => {
                        const active = hour === activeHour12;
                        return (
                          <button
                            key={hour}
                            type="button"
                            onClick={() => commitTime(hour, activeMinute, isPm)}
                            className={cx(
                              'flex min-h-11 items-center justify-center rounded-lg font-body-sm text-body-sm transition-colors',
                              active
                                ? 'bg-maroon-container font-semibold text-primary'
                                : 'text-on-surface hover:bg-surface-container',
                            )}
                          >
                            {pad(hour)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <span className="mb-1 text-center font-caption text-caption text-text-subtle">Min</span>
                    <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto overscroll-contain pr-1">
                      {minuteOptions.map((minute) => {
                        const active = minute === activeMinute;
                        return (
                          <button
                            key={minute}
                            type="button"
                            onClick={() => commitTime(activeHour12, minute, isPm)}
                            className={cx(
                              'flex min-h-11 items-center justify-center rounded-lg font-body-sm text-body-sm transition-colors',
                              active
                                ? 'bg-maroon-container font-semibold text-primary'
                                : 'text-on-surface hover:bg-surface-container',
                            )}
                          >
                            {pad(minute)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 font-caption text-caption font-medium text-text-secondary transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              Clear
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  onChange(formatLocalValue(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), mode));
                  setView({ year: now.getFullYear(), month: now.getMonth() });
                }}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 font-caption text-caption font-semibold text-primary transition-colors hover:bg-maroon-container/60"
              >
                {mode === 'date' ? 'Today' : 'Now'}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg bg-primary-container px-3 font-caption text-caption font-semibold text-on-primary shadow-card transition-colors hover:bg-maroon-dark"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
