import { ChevronDown, MapPin, Search } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { locationData } from "./Locationdata";
import { isLatinAmericanCountry } from "../data/latinAmericanCountries";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { Modal } from "../ui/Modal";
import { cn } from "../ui/cn";

export function getSortedLocationCountryKeys(): string[] {
  return Object.keys(locationData)
    .filter((key) => isLatinAmericanCountry(key))
    .sort((a, b) => a.localeCompare(b));
}

export function allStateCodesForCountry(countryKey: string): number[] {
  const entry = locationData[countryKey];
  if (!entry?.states) return [];
  return Object.values(entry.states).map((id) => Number(id));
}

export function deriveCountryNamesFromStateCodes(codes: number[]): string[] {
  if (!codes.length) return [];
  const codeSet = new Set(codes);
  const names = new Set<string>();
  for (const country of Object.keys(locationData)) {
    const states = locationData[country]?.states ?? {};
    for (const id of Object.values(states)) {
      const n = Number(id);
      if (codeSet.has(n)) {
        names.add(country);
        break;
      }
    }
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b));
}

export function resolveLocationDataCountryKey(name: string): string | null {
  const t = name.trim();
  if (!t) return null;
  const keys = Object.keys(locationData) as string[];
  if (keys.includes(t)) return t;
  const lower = t.toLowerCase();
  return keys.find((k) => k.toLowerCase() === lower) ?? null;
}

export function stateCodesFromCountryNames(names: string[]): number[] {
  const out = new Set<number>();
  for (const raw of names) {
    const key = resolveLocationDataCountryKey(raw);
    if (!key) continue;
    for (const id of allStateCodesForCountry(key)) out.add(id);
  }
  return Array.from(out).sort((a, b) => a - b);
}

type LocationSelectorProps = {
  value: number[];
  onChange: (stateCodes: number[]) => void;
  error?: string;
  disabled?: boolean;
};

function CountryCheckbox({
  checked,
  indeterminate,
  onChange,
  disabled,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      className="location-selector-checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={checked ? "Country fully selected" : "Select country"}
    />
  );
}

export function LocationSelector({
  value,
  onChange,
  error,
  disabled,
}: LocationSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<Set<number>>(() => new Set(value));

  const countries = useMemo(() => getSortedLocationCountryKeys(), []);

  useEffect(() => {
    if (!open) return;
    setDraft(new Set(value));
    setQuery("");
  }, [open, value]);

  const countryNames = useMemo(
    () => deriveCountryNamesFromStateCodes(value),
    [value],
  );

  const pillLabel =
    countryNames.length === 0
      ? "Select locations"
      : countryNames.length <= 2
        ? countryNames.join(", ")
        : `${countryNames.slice(0, 2).join(", ")} +${countryNames.length - 2}`;

  const matchesSearch = useCallback(
    (country: string) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      if (country.toLowerCase().includes(q)) return true;
      const states = locationData[country]?.states ?? {};
      return Object.keys(states).some((s) => s.toLowerCase().includes(q));
    },
    [query],
  );

  const visibleCountries = useMemo(
    () => countries.filter(matchesSearch),
    [countries, matchesSearch],
  );

  const toggleExpanded = (c: string) => {
    setExpanded((prev) => ({ ...prev, [c]: !prev[c] }));
  };

  const selectAll = () => {
    const next = new Set<number>();
    for (const c of countries) {
      for (const id of allStateCodesForCountry(c)) next.add(id);
    }
    setDraft(next);
  };

  const clearAll = () => setDraft(new Set());

  const setCountryFully = (country: string, checked: boolean) => {
    const ids = allStateCodesForCountry(country);
    setDraft((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const toggleState = (stateId: number, checked: boolean) => {
    setDraft((prev) => {
      const next = new Set(prev);
      if (checked) next.add(stateId);
      else next.delete(stateId);
      return next;
    });
  };

  const commit = () => {
    onChange(Array.from(draft).sort((a, b) => a - b));
    setOpen(false);
  };

  const cancel = () => {
    setDraft(new Set(value));
    setOpen(false);
  };

  const draftCountryNames = useMemo(
    () => deriveCountryNamesFromStateCodes(Array.from(draft)),
    [draft],
  );

  const selectedSummary =
    draftCountryNames.length > 0 ? draftCountryNames.join(", ") : "None";

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(true)}
        className={cn(
          "location-selector-trigger",
          error && "location-selector-trigger--error",
        )}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <MapPin
          className="h-4 w-4 shrink-0 text-[var(--text-secondary)]"
          aria-hidden
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            countryNames.length === 0
              ? "text-[var(--text-muted)]"
              : "font-medium text-[var(--text-primary)]",
          )}
        >
          {pillLabel}
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
          aria-hidden
        />
      </button>

      {error ? (
        <p className="text-xs text-rose-400">{error}</p>
      ) : null}

      <Modal
        open={open}
        onClose={cancel}
        surface="form"
        title="Select Locations"
        description="Choose countries or states for candidate sourcing (Required)"
        contentClassName="max-w-3xl"
        bodyClassName="overflow-hidden !p-0"
      >
        <div className="location-selector-modal">
          <div className="location-selector-modal__top">
            <div className="location-selector-modal__toolbar">
              <div className="location-selector-modal__search">
                <Search
                  className="location-selector-modal__search-icon h-4 w-4"
                  aria-hidden
                />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search countries or states…"
                  aria-label="Search countries or states"
                />
              </div>
              <div className="location-selector-modal__actions">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={selectAll}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={clearAll}
                >
                  Clear all
                </Button>
              </div>
            </div>

            <div className="location-selector-modal__meta">
              <div className="location-selector-modal__selected-label">
                Selected: <strong>{selectedSummary}</strong>
              </div>
              <div className="location-selector-modal__count">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                <span>
                  {draft.size} location{draft.size === 1 ? "" : "s"} selected
                </span>
              </div>
            </div>
          </div>

          <div className="location-selector-modal__scroll">
            <div className="location-selector-modal__list" role="list">
            {visibleCountries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                No countries match your search.
              </div>
            ) : (
              visibleCountries.map((country) => {
                const states = locationData[country]?.states ?? {};
                const stateEntries = Object.entries(states).sort((a, b) =>
                  a[0].localeCompare(b[0]),
                );
                const ids = stateEntries.map(([, id]) => Number(id));
                const selectedCount = ids.filter((id) => draft.has(id)).length;
                const full = ids.length > 0 && selectedCount === ids.length;
                const partial = selectedCount > 0 && !full;
                const isOpen = expanded[country];

                return (
                  <div
                    key={country}
                    className="location-selector-modal__country"
                    role="listitem"
                  >
                    <div className="location-selector-modal__country-header">
                      <CountryCheckbox
                        checked={full}
                        indeterminate={partial}
                        disabled={disabled}
                        onChange={(next) => setCountryFully(country, next)}
                      />
                      <span className="location-selector-modal__country-name">
                        {country}
                      </span>
                      <button
                        type="button"
                        className="location-selector-modal__expand"
                        onClick={() => toggleExpanded(country)}
                        aria-expanded={isOpen}
                      >
                        {stateEntries.length} states
                        <ChevronDown
                          className={cn(
                            "location-selector-modal__expand-icon",
                            isOpen && "location-selector-modal__expand-icon--open",
                          )}
                          aria-hidden
                        />
                      </button>
                    </div>
                    {isOpen ? (
                      <div className="location-selector-modal__states">
                        <div className="location-selector-modal__states-grid">
                          {stateEntries.map(([stateName, rawId]) => {
                            const stateId = Number(rawId);
                            const sel = draft.has(stateId);
                            return (
                              <label
                                key={`${country}-${stateName}`}
                                className={cn(
                                  "location-selector-modal__state",
                                  sel && "location-selector-modal__state--selected",
                                )}
                              >
                                <input
                                  type="checkbox"
                                  className="location-selector-checkbox"
                                  checked={sel}
                                  disabled={disabled}
                                  onChange={(e) =>
                                    toggleState(stateId, e.target.checked)
                                  }
                                />
                                <span className="min-w-0">
                                  <span className="location-selector-modal__state-name">
                                    {stateName}
                                  </span>
                                  <span className="location-selector-modal__state-id">
                                    ID {String(stateId)}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
            </div>
          </div>

          <div className="app-modal__footer">
            <Button type="button" variant="ghost" onClick={cancel}>
              Cancel
            </Button>
            <Button type="button" onClick={commit}>
              Done ({draft.size})
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
