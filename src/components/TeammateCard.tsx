import { memo, useEffect, useState } from "react";
import { ApiError, fetchCurrentWeather, weatherLabel, type CurrentWeather } from "../lib/api.ts";
import { formatClock, formatOffset, isWeekend, isWorkingNow, localMinuteOfDay, localWeekday, parseClock, utcOffsetMinutes } from "../lib/time.ts";
import type { Teammate } from "../lib/team.ts";

type Weather = { kind: "loading" } | { kind: "ok"; data: CurrentWeather } | { kind: "error"; message: string };

const REFRESH_MS = 15 * 60_000; // Open-Meteo updates current conditions every 15 minutes

function useWeather(latitude: number, longitude: number) {
  const [state, setState] = useState<Weather>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const load = () =>
      fetchCurrentWeather({ latitude, longitude }, { signal: controller.signal })
        .then((data) => setState({ kind: "ok", data }))
        .catch((e: unknown) => {
          if ((e as Error).name !== "AbortError")
            setState({ kind: "error", message: e instanceof ApiError ? e.message : "Weather unavailable." });
        });
    setState({ kind: "loading" });
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => { controller.abort(); clearInterval(timer); };
  }, [latitude, longitude, attempt]);
  return { state, retry: () => setAttempt((n) => n + 1) };
}

type Props = {
  mate: Teammate;
  now: Date;
  onChange: (id: string, patch: Partial<Pick<Teammate, "name" | "start" | "end">>) => void;
  onRemove: (id: string) => void;
};

/** One teammate: local time, working status, editable hours and live weather. Memoised: re-renders only when its props change. */
export const TeammateCard = memo(function TeammateCard({ mate, now, onChange, onRemove }: Props) {
  const { state: weather, retry } = useWeather(mate.place.latitude, mate.place.longitude);
  const offset = utcOffsetMinutes(mate.place.timeZone, now);
  const minute = localMinuteOfDay(mate.place.timeZone, now);
  const weekend = isWeekend(localWeekday(mate.place.timeZone, now));
  const working = !weekend && isWorkingNow(minute, mate.start, mate.end);
  const localTime = new Intl.DateTimeFormat(undefined, { timeZone: mate.place.timeZone, hour: "numeric", minute: "2-digit", weekday: "short" }).format(now);
  const where = [mate.place.name, mate.place.country].filter(Boolean).join(", ");
  const headingId = `mate-${mate.id}`;

  return (
    <li className="card" aria-labelledby={headingId}>
      <div className="card__top">
        <div>
          <h3 id={headingId} className="card__name">{mate.name}</h3>
          <p className="card__place">{where} · {formatOffset(offset)}</p>
        </div>
        <span className={working ? "badge badge--on" : "badge"}>{working ? "Working now" : weekend ? "Weekend" : "Off hours"}</span>
      </div>

      <p className="card__time"><time dateTime={now.toISOString()}>{localTime}</time></p>

      <div className="card__weather" aria-live="polite">
        {weather.kind === "loading" && <span className="muted">Loading weather…</span>}
        {weather.kind === "ok" && (
          <span>{Math.round(weather.data.temperatureC)}°C · {weatherLabel(weather.data.code)}{weather.data.isDay ? "" : " · night"}</span>
        )}
        {weather.kind === "error" && (
          <span className="error">{weather.message} <button type="button" className="link" onClick={retry}>Retry</button></span>
        )}
      </div>

      <fieldset className="hours">
        <legend>Working hours ({mate.place.name} time)</legend>
        <label>
          From
          <input type="time" value={formatClock(mate.start)} required
            onChange={(e) => { const v = parseClock(e.target.value); if (v !== null) onChange(mate.id, { start: v }); }} />
        </label>
        <label>
          To
          <input type="time" value={formatClock(mate.end)} required
            onChange={(e) => { const v = parseClock(e.target.value); if (v !== null) onChange(mate.id, { end: v }); }} />
        </label>
      </fieldset>

      <div className="card__actions">
        <label className="rename">
          <span className="sr-only">Name for {where}</span>
          <input type="text" value={mate.name} maxLength={60} onChange={(e) => onChange(mate.id, { name: e.target.value })} />
        </label>
        <button type="button" className="btn btn--ghost" onClick={() => onRemove(mate.id)}>
          Remove<span className="sr-only"> {mate.name}</span>
        </button>
      </div>
    </li>
  );
});
