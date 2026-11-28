// Open-Meteo API client (free, no API key, CORS enabled). https://open-meteo.com/en/docs
// Every response is validated before use: the UI never trusts the shape of data it didn't create.
import { isValidTimeZone } from "./time.ts";

export const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
export const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

export type Place = {
  id: number;
  name: string;
  region: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
  timeZone: string;
};

export type CurrentWeather = { temperatureC: number; code: number; isDay: boolean };

/** A failed request, with a message that is safe to show to people. */
export class ApiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type Fetch = typeof fetch;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

async function getJson(url: string, signal: AbortSignal | undefined, fetchImpl: Fetch): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchImpl(url, { signal, headers: { Accept: "application/json" } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e; // a newer request replaced this one: not an error to show
    throw new ApiError("You seem to be offline. Check your connection and try again.");
  }
  if (res.status === 429) throw new ApiError("The weather service is busy. Please try again in a minute.", 429);
  if (!res.ok) throw new ApiError(`The weather service answered with an error (${res.status}).`, res.status);
  try {
    return await res.json();
  } catch {
    throw new ApiError("The weather service sent an unreadable answer.");
  }
}

/** Turns one raw geocoding result into a Place, or null if anything required is missing or invalid. */
export function parsePlace(raw: unknown): Place | null {
  if (!isObj(raw)) return null;
  const id = num(raw.id);
  const name = str(raw.name);
  const latitude = num(raw.latitude);
  const longitude = num(raw.longitude);
  const timeZone = str(raw.timezone);
  if (id === null || !name || latitude === null || longitude === null || !timeZone || !isValidTimeZone(timeZone)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { id, name, region: str(raw.admin1), country: str(raw.country), latitude, longitude, timeZone };
}

/** City search. Queries shorter than 2 characters return [] without a request. */
export async function searchPlaces(query: string, opts: { signal?: AbortSignal; fetchImpl?: Fetch } = {}): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `${GEOCODE_URL}?${new URLSearchParams({ name: q.slice(0, 80), count: "6", language: "en", format: "json" })}`;
  const data = await getJson(url, opts.signal, opts.fetchImpl ?? fetch);
  const results = isObj(data) && Array.isArray(data.results) ? data.results : []; // no matches → no "results" key
  return results.map(parsePlace).filter((p): p is Place => p !== null);
}

export function parseCurrentWeather(data: unknown): CurrentWeather {
  const current = isObj(data) && isObj(data.current) ? data.current : null;
  const temperatureC = current ? num(current.temperature_2m) : null;
  const code = current ? num(current.weather_code) : null;
  if (temperatureC === null || code === null) throw new ApiError("Weather data isn't available for this place right now.");
  return { temperatureC, code, isDay: current?.is_day !== 0 };
}

export async function fetchCurrentWeather(
  place: Pick<Place, "latitude" | "longitude">,
  opts: { signal?: AbortSignal; fetchImpl?: Fetch } = {},
): Promise<CurrentWeather> {
  const url = `${FORECAST_URL}?${new URLSearchParams({
    latitude: place.latitude.toFixed(4),
    longitude: place.longitude.toFixed(4),
    current: "temperature_2m,weather_code,is_day",
    timezone: "auto",
  })}`;
  return parseCurrentWeather(await getJson(url, opts.signal, opts.fetchImpl ?? fetch));
}

/** WMO weather interpretation codes (as documented by Open-Meteo) → short label. */
export function weatherLabel(code: number): string {
  if (code === 0) return "Clear sky";
  if (code === 1) return "Mainly clear";
  if (code === 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "Rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "Snow";
  if (code >= 95 && code <= 99) return "Thunderstorm";
  return "Unknown";
}
