import { useRef } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { SelectMenu } from '../../../components/ui/SelectMenu';
import type { SortKey } from '../catalog';
import { DepartmentFilter } from './DepartmentFilter';

interface SeminarToolbarProps {
  query: string;
  onQueryChange: (query: string) => void;
  sort: SortKey;
  onSortChange: (sort: SortKey) => void;
  departments: string[];
  department: string | null;
  onDepartmentChange: (department: string | null) => void;
}

export function SeminarToolbar({
  query,
  onQueryChange,
  sort,
  onSortChange,
  departments,
  department,
  onDepartmentChange,
}: SeminarToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col items-stretch justify-between gap-space-md rounded-xl bg-surface-card p-space-md shadow-card md:flex-row md:items-center">
      <form role="search" onSubmit={(event) => event.preventDefault()} className="relative flex-1">
        <label htmlFor="seminar-search" className="sr-only">
          Search seminars by title, speaker, topic, department, or venue
        </label>
        <Icon name="search" size={20} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" />
        <input
          ref={inputRef}
          id="seminar-search"
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search title, speaker, topic, department, or venue"
          className="h-11 w-full rounded-lg border border-charcoal-300 bg-surface-light pl-10 pr-11 font-body-sm text-base text-on-surface outline-none transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-text-subtle focus:border-primary-container focus:bg-surface-card focus:ring-2 focus:ring-primary-container/30 md:text-body-sm"
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => { onQueryChange(''); inputRef.current?.focus(); }} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-lg text-text-subtle transition-colors hover:text-on-surface">
            <Icon name="close" size={18} />
          </button>
        )}
      </form>

      <div className="flex flex-wrap items-center gap-space-sm">
        <SelectMenu
          id="seminar-sort"
          ariaLabel="Sort seminars"
          leadingIcon="swap_vert"
          value={sort}
          onChange={(value) => onSortChange(value as SortKey)}
          className="min-w-[240px] flex-1 md:flex-none"
          options={[
            { value: 'nearest', label: 'Sort by: Date (nearest first)' },
            { value: 'latest', label: 'Sort by: Date (latest first)' },
            { value: 'title', label: 'Sort by: Title (A to Z)' },
            { value: 'title-desc', label: 'Sort by: Title (Z to A)' },
            { value: 'slots', label: 'Sort by: Available slots (most first)' },
            { value: 'fewest-slots', label: 'Sort by: Available slots (fewest first)' },
            { value: 'shortest', label: 'Sort by: Duration (shortest first)' },
            { value: 'longest', label: 'Sort by: Duration (longest first)' },
          ]}
        />

        <DepartmentFilter departments={departments} value={department} onChange={onDepartmentChange} />
      </div>
    </div>
  );
}
