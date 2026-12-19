import {
  INCIDENT_STATUSES,
  SEVERITIES,
  type IncidentSort,
  type ListIncidentsParams,
} from '../../../api/incidents';
import { Button } from '../../../components/ui/Button';
import { SelectField } from '../../../components/ui/SelectField';
import { TextField } from '../../../components/ui/TextField';
import { SEVERITY, STATUS } from '../../../lib/labels';
import { useServices } from '../../services/hooks/useServices';
import { hasFilters } from '../list-params';

const SORT_OPTIONS: { value: IncidentSort; label: string }[] = [
  { value: '-startedAt', label: 'Newest first' },
  { value: 'startedAt', label: 'Oldest first' },
  { value: 'severity', label: 'Most severe first' },
  { value: '-severity', label: 'Least severe first' },
  { value: '-number', label: 'Highest number first' },
  { value: 'number', label: 'Lowest number first' },
];

interface IncidentFiltersProps {
  params: ListIncidentsParams;
  onChange: (changes: Partial<ListIncidentsParams>) => void;
  onClear: () => void;
}

/** Every choice applies at once, except the search, which waits for Enter or its button. */
export function IncidentFilters({ params, onChange, onClear }: IncidentFiltersProps) {
  return (
    <section aria-label="Filters" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <form
          // A new key when the address changes (Back, "Clear filters") puts its text in the box.
          key={params.q}
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            const text = new FormData(event.currentTarget).get('q');
            onChange({ q: typeof text === 'string' ? text.trim() : '' });
          }}
          className="flex w-full items-end gap-2 md:w-auto md:flex-1"
        >
          <div className="min-w-0 flex-1">
            <TextField
              label="Search"
              type="search"
              name="q"
              defaultValue={params.q}
              maxLength={100}
              placeholder="Words in the title, or INC-42"
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <div className="flex w-full gap-4 *:min-w-0 *:flex-1 md:w-auto">
          <ServiceFilter service={params.service} onChange={(service) => onChange({ service })} />
          <SelectField
            label="Sort by"
            options={SORT_OPTIONS}
            value={params.sort}
            onChange={(event) => {
              const sort = SORT_OPTIONS.find(({ value }) => value === event.target.value)?.value;
              if (sort) onChange({ sort });
            }}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <ToggleGroup
          legend="Status"
          options={INCIDENT_STATUSES}
          labelOf={(status) => STATUS[status].label}
          selected={params.status}
          onChange={(status) => onChange({ status })}
        />
        <ToggleGroup
          legend="Severity"
          options={SEVERITIES}
          labelOf={(severity) => SEVERITY[severity].label}
          selected={params.severity}
          onChange={(severity) => onChange({ severity })}
        />
        {hasFilters(params) && (
          <Button variant="quiet" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </div>
    </section>
  );
}

/** Checkboxes drawn as one strip of buttons: any number of them can be on. */
function ToggleGroup<T extends string>({
  legend,
  options,
  labelOf,
  selected,
  onChange,
}: {
  legend: string;
  options: readonly T[];
  labelOf: (option: T) => string;
  selected: readonly T[];
  onChange: (selected: T[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 font-medium">{legend}</legend>
      <div className="flex flex-wrap pt-px pl-px">
        {options.map((option) => (
          <label
            key={option}
            className="relative -mt-px -ml-px flex min-h-9 cursor-pointer items-center border border-edge px-2 text-[0.8125rem] hover:bg-wash sm:px-3 sm:text-sm has-checked:z-1 has-checked:border-ink has-checked:bg-ink has-checked:text-white has-focus-visible:z-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent pointer-coarse:min-h-11"
          >
            <input
              type="checkbox"
              checked={selected.includes(option)}
              onChange={(event) =>
                onChange(
                  options.filter((each) =>
                    each === option ? event.target.checked : selected.includes(each),
                  ),
                )
              }
              className="sr-only"
            />
            {labelOf(option)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Archived services are offered too: their old incidents are still in the list. */
function ServiceFilter({
  service,
  onChange,
}: {
  service: string;
  onChange: (service: string) => void;
}) {
  const services = useServices(true);
  const options = [
    { value: '', label: 'Any service' },
    ...(services.data ?? []).map(({ id, name, isArchived }) => ({
      value: id,
      label: isArchived ? `${name} (archived)` : name,
    })),
  ];
  // From a shared link, before the catalog has loaded or after the service was deleted. Without
  // its own option the box would say "Any service" while the list is filtered.
  if (!options.some(({ value }) => value === service)) {
    options.push({ value: service, label: services.isPending ? 'Loading…' : 'Unknown service' });
  }

  return (
    <SelectField
      label="Service"
      options={options}
      value={service}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
