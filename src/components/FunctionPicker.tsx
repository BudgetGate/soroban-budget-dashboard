import { useId, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { compareFunctionNames } from '../metrics';
import type { FunctionSummary } from '../metrics';

interface PickerOption {
  value: string;
  label: string;
}

interface PickerSection {
  label: string | null;
  options: PickerOption[];
}

interface FunctionPickerProps {
  summaries: FunctionSummary[];
  // The same selection the Compare ticks edit: empty is all functions, one name is
  // that function alone, several are compared. Choosing a function here ticks or
  // unticks it, so the picker and the ticks are one way of choosing, not two.
  selection: string[];
  maxCompared: number;
  onToggle: (name: string) => void;
  onSelectAll: () => void;
}

const ALL_FUNCTIONS: PickerOption = { value: 'all', label: 'All functions (aggregate)' };

// Searchable function selector following the ARIA combobox pattern: focus stays in the
// text input, the highlighted option is exposed with aria-activedescendant, and the
// listbox groups functions from the latest snapshot separately from older ones.
function FunctionPicker({ summaries, selection, maxCompared, onToggle, onSelectAll }: FunctionPickerProps) {
  const listboxId = useId();
  const hintId = useId();
  const [open, setOpen] = useState(false);
  // Null while closed, so the input shows the current selection. While open it holds
  // the search text, starting empty so the whole list is visible.
  const [query, setQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const sections = useMemo<PickerSection[]>(() => {
    const byName = (a: FunctionSummary, b: FunctionSummary) => compareFunctionNames(a.name, b.name);
    const toOption = (summary: FunctionSummary): PickerOption => ({ value: summary.name, label: summary.name });
    const all: PickerSection[] = [
      { label: null, options: [ALL_FUNCTIONS] },
      {
        label: 'In latest snapshot',
        options: summaries.filter(s => s.inLatestSnapshot).sort(byName).map(toOption),
      },
      {
        label: 'Not in latest snapshot',
        options: summaries.filter(s => !s.inLatestSnapshot).sort(byName).map(toOption),
      },
    ];
    const needle = (query ?? '').trim().toLocaleLowerCase();
    if (!needle) return all;
    return all
      .map(section => ({
        ...section,
        options: section.options.filter(option => option.label.toLocaleLowerCase().includes(needle)),
      }))
      .filter(section => section.options.length > 0);
  }, [summaries, query]);

  const options = useMemo(() => sections.flatMap(section => section.options), [sections]);
  const selectedLabel = selection.length === 0
    ? ALL_FUNCTIONS.label
    : selection.length === 1
      ? selection[0]
      : `${selection.length} functions compared`;
  const activeOption = options[activeIndex];

  const openList = () => {
    if (open) return;
    setQuery('');
    setActiveIndex(Math.max(0, options.findIndex(option => option.value === (selection[0] ?? 'all'))));
    setOpen(true);
  };

  const closeList = () => {
    setOpen(false);
    setQuery(null);
  };

  const isSelected = (option: PickerOption) =>
    option.value === 'all' ? selection.length === 0 : selection.includes(option.value);
  // A function that is not ticked cannot be added once the comparison is full.
  const isDisabled = (option: PickerOption) =>
    option.value !== 'all' && !selection.includes(option.value) && selection.length >= maxCompared;

  const choose = (option: PickerOption | undefined) => {
    if (!option || isDisabled(option)) return;
    if (option.value === 'all') onSelectAll();
    else onToggle(option.value);
    closeList();
  };

  const moveActive = (index: number) => {
    if (options.length === 0) return;
    setActiveIndex(Math.min(options.length - 1, Math.max(0, index)));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (open) moveActive(activeIndex + 1);
        else openList();
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (open) moveActive(activeIndex - 1);
        else openList();
        break;
      case 'Home':
        if (open) {
          event.preventDefault();
          moveActive(0);
        }
        break;
      case 'End':
        if (open) {
          event.preventDefault();
          moveActive(options.length - 1);
        }
        break;
      case 'PageDown':
        if (open) {
          event.preventDefault();
          moveActive(activeIndex + 10);
        }
        break;
      case 'PageUp':
        if (open) {
          event.preventDefault();
          moveActive(activeIndex - 10);
        }
        break;
      case 'Enter':
        if (open) {
          event.preventDefault();
          choose(activeOption);
        }
        break;
      case 'Escape':
        if (open) {
          event.preventDefault();
          closeList();
        }
        break;
      case 'Tab':
        closeList();
        break;
      default:
        break;
    }
  };

  return (
    <div data-print="hide" className="flex items-start gap-3 w-full sm:w-auto">
      <label htmlFor="function-picker" className="text-xs text-accent font-bold uppercase tracking-widest pt-3">
        Function:
      </label>
      <div className="relative w-full sm:w-80">
        <input
          id="function-picker"
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={open && activeOption ? `${listboxId}-option-${activeIndex}` : undefined}
          aria-describedby={hintId}
          autoComplete="off"
          spellCheck={false}
          placeholder={selectedLabel}
          value={query ?? selectedLabel}
          onFocus={openList}
          onClick={openList}
          onBlur={closeList}
          onChange={event => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="glass-input text-accent text-xs block w-full p-2 pr-10 outline-none font-mono"
        />
        <ChevronDown className="w-4 h-4 text-accent absolute right-3 top-3 pointer-events-none" aria-hidden="true" />
        <p id={hintId} className="text-[10px] text-dim mt-1">
          Type to search. Choosing a function ticks or unticks it for comparison (up to {maxCompared}); choose All functions for the aggregate.
        </p>
        {open && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Functions"
            className="absolute left-0 right-0 top-full z-50 mt-1 max-h-80 overflow-y-auto border border-accent/40 bg-surface shadow-[0_0_20px_color-mix(in_srgb,var(--accent)_25%,transparent)]"
          >
            {options.length === 0 ? (
              <li role="option" aria-selected={false} aria-disabled={true} className="px-3 py-2 text-xs text-dim">
                No functions match your search.
              </li>
            ) : (
              sections.map((section, sectionIndex) => {
                const startIndex = sections.slice(0, sectionIndex).reduce((total, earlier) => total + earlier.options.length, 0);
                const renderedOptions = section.options.map((option, optionOffset) => {
                  const index = startIndex + optionOffset;
                  const active = index === activeIndex;
                  const selected = isSelected(option);
                  const disabled = isDisabled(option);
                  return (
                    <li
                      key={option.value}
                      id={`${listboxId}-option-${index}`}
                      role="option"
                      aria-selected={selected}
                      aria-disabled={disabled || undefined}
                      onMouseDown={event => {
                        event.preventDefault();
                        choose(option);
                      }}
                      onMouseEnter={() => setActiveIndex(index)}
                      className={`flex items-center justify-between gap-3 px-3 py-2 text-xs ${
                        disabled ? 'cursor-not-allowed text-dim' : 'cursor-pointer'
                      } ${active && !disabled ? 'bg-accent/20 text-ink' : disabled ? '' : 'text-accent'}`}
                    >
                      <span className="break-all">{option.label}</span>
                      {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    </li>
                  );
                });
                if (!section.label) return renderedOptions;
                return (
                  <li key={section.label} role="group" aria-label={section.label}>
                    <div className="px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-widest text-dim" aria-hidden="true">
                      {section.label}
                    </div>
                    <ul>{renderedOptions}</ul>
                  </li>
                );
              })
            )}
          </ul>
        )}
        <span role="status" className="sr-only">
          {open ? `${options.length} ${options.length === 1 ? 'function' : 'functions'} available.` : ''}
        </span>
      </div>
    </div>
  );
}

export default FunctionPicker;
