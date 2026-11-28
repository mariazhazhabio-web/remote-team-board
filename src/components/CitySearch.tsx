import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ApiError, searchPlaces, type Place } from "../lib/api.ts";
import { useDebounced } from "../hooks.ts";

type Status = { kind: "idle" } | { kind: "loading" } | { kind: "done"; results: Place[] } | { kind: "error"; message: string };

const describe = (p: Place) => [p.region, p.country].filter(Boolean).join(", ");

/**
 * City search as an ARIA 1.2 combobox: type to search, ↑/↓ to move, Enter to pick, Escape to close.
 * Requests are debounced (300 ms) and the previous request is cancelled when a new one starts, so results
 * never arrive out of order.
 */
export function CitySearch({ onPick, disabled }: { onPick: (place: Place) => void; disabled?: boolean }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const debounced = useDebounced(query, 300);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (debounced.trim().length < 2) {
      setStatus({ kind: "idle" });
      return;
    }
    const controller = new AbortController();
    setStatus({ kind: "loading" });
    searchPlaces(debounced, { signal: controller.signal })
      .then((results) => {
        setStatus({ kind: "done", results });
        setActive(results.length ? 0 : -1);
        setOpen(true);
      })
      .catch((e: unknown) => {
        if ((e as Error).name === "AbortError") return;
        setStatus({ kind: "error", message: e instanceof ApiError ? e.message : "Search failed. Please try again." });
      });
    return () => controller.abort();
  }, [debounced]);

  const results = status.kind === "done" ? status.results : [];
  const showList = open && results.length > 0;

  function pick(place: Place) {
    onPick(place);
    setQuery("");
    setOpen(false);
    setStatus({ kind: "idle" });
    inputRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && results.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp" && results.length) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter" && showList && active >= 0) {
      e.preventDefault();
      pick(results[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const message =
    status.kind === "loading" ? "Searching…"
    : status.kind === "error" ? status.message
    : status.kind === "done" && !results.length ? `No places match “${debounced.trim()}”.`
    : status.kind === "done" ? `${results.length} result${results.length === 1 ? "" : "s"}. Use the arrow keys to choose.`
    : "";

  return (
    <div className="search">
      <label htmlFor={`${listId}-input`}>Add a teammate's city</label>
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-opt-${active}` : undefined}
        aria-describedby={`${listId}-status`}
        autoComplete="off"
        placeholder="e.g. Cebu, Toronto, Dubai"
        value={query}
        disabled={disabled}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      <p id={`${listId}-status`} className={status.kind === "error" ? "status status--error" : "status"} aria-live="polite">
        {disabled ? "The board is full (12 teammates)." : message}
      </p>
      {showList && (
        <ul id={listId} role="listbox" className="results" aria-label="Matching places">
          {results.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "result is-active" : "result"}
              onMouseDown={(e) => e.preventDefault() /* keep focus in the input */}
              onClick={() => pick(p)}
            >
              <strong>{p.name}</strong> <span>{describe(p)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
