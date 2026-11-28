// The team model and how it is saved. Pure: unit-tested in tests/team.test.ts.
import { parsePlace, type Place } from "./api.ts";

export type Teammate = { id: string; name: string; place: Place; start: number; end: number };

export const DEFAULT_START = 9 * 60;
export const DEFAULT_END = 17 * 60;
export const MAX_TEAM = 12;

/** A Place as this app saves it (camelCase keys), re-validated with the same rules as API results. */
function parseSavedPlace(raw: unknown): Place | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = raw as Record<string, unknown>;
  return parsePlace({ id: p.id, name: p.name, admin1: p.region, country: p.country, latitude: p.latitude, longitude: p.longitude, timezone: p.timeZone });
}

const isMinute =(v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 24 * 60;

/** Re-checks a saved team. Invalid entries are dropped rather than crashing the page. */
export function parseTeam(raw: unknown): Teammate[] | null {
  if (!Array.isArray(raw)) return null;
  const team: Teammate[] = [];
  for (const r of raw.slice(0, MAX_TEAM)) {
    if (typeof r !== "object" || r === null) continue;
    const t = r as Record<string, unknown>;
    const place = parseSavedPlace(t.place);
    if (typeof t.id !== "string" || typeof t.name !== "string" || !place || !isMinute(t.start) || !isMinute(t.end)) continue;
    team.push({ id: t.id, name: t.name.slice(0, 60), place, start: t.start, end: t.end });
  }
  return team;
}

export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);

/** A sample team so a first-time visitor sees the app working immediately (coordinates from Open-Meteo geocoding). */
export const SAMPLE_TEAM: Omit<Teammate, "id">[] = [
  { name: "You", place: { id: 1701668, name: "Manila", region: "Metro Manila", country: "Philippines", latitude: 14.6042, longitude: 120.9822, timeZone: "Asia/Manila" }, start: 9 * 60, end: 18 * 60 },
  { name: "Project lead", place: { id: 2643743, name: "London", region: "England", country: "United Kingdom", latitude: 51.5085, longitude: -0.1257, timeZone: "Europe/London" }, start: 8 * 60, end: 16 * 60 },
  { name: "Client", place: { id: 2147714, name: "Sydney", region: "New South Wales", country: "Australia", latitude: -33.8678, longitude: 151.2073, timeZone: "Australia/Sydney" }, start: 9 * 60, end: 17 * 60 },
];
