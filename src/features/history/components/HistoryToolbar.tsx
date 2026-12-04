import { useId } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { SelectMenu } from '../../../components/ui/SelectMenu';
import {
  FILTER_LABELS,
  SORT_OPTIONS,
  type HistoryFilter,
  type HistorySort,
} from '../historyView';

interface HistoryToolbarProps {
  query: string;
  onQueryChange: (value: string) => void;
  filter: HistoryFilter;
  onFilterChange: (value: HistoryFilter) => void;
  counts: Record<HistoryFilter, number>;
  sort: HistorySort;
  onSortChange: (value: HistorySort) => void;
}

const FILTERS: readonly HistoryFilter[] = ['all', 'ready', 'pending'];

export function HistoryToolbar({
  query,
  onQueryChange,
  filter,
  onFilterChange,
  counts,
  sort,
  onSortChange,
}: HistoryToolbarProps) {
  const searchId = useId();
  const sortId = 'history-sort';

  return (
    <section
      aria-label="History filters"
      className="flex flex-col gap-space-md rounded-xl border border-border-subtle bg-surface-card p-space-md lg:flex-row lg:items-center lg:justify-between"
    >
      <form role="search" onSubmit={(event) => event.preventDefault()} className="relative w-full lg:max-w-md">
        <label htmlFor={searchId} className="sr-only">
          Search history by title, speaker, or venue
        </label>
        <Icon
          name="search"
          size={18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle"
        />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search title, speaker, or venue…"
          className="h-12 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest pl-10 pr-3 font-body-sm text-base text-on-surface outline-none placeholder:text-text-subtle focus:border-primary focus:ring-2 focus:ring-primary/20 md:text-body-sm"
        />
      </form>

      <div className="flex flex-col gap-space-sm sm:flex-row sm:items-center">
        <SelectMenu
          id={sortId}
          ariaLabel="Sort by"
          leadingIcon="swap_vert"
          value={sort}
          onChange={(value) => onSortChange(value as HistorySort)}
          options={SORT_OPTIONS}
          className="min-w-[180px]"
        />

        <div
          role="group"
          aria-label="Filter seminars"
          className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border-subtle bg-surface-container-low p-1"
        >
          {FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => onFilterChange(value)}
              className={`min-h-11 shrink-0 rounded-lg px-3.5 font-body-sm-medium text-body-sm-medium tabular-nums transition-[background-color,color,box-shadow,transform] duration-150 ease-out motion-safe:active:scale-[0.97] ${
                filter === value
                  ? 'bg-surface-card text-primary shadow-card'
                  : 'text-text-secondary hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              {FILTER_LABELS[value]} ({counts[value]})
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
