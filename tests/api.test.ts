import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError, fetchCurrentWeather, parsePlace, searchPlaces, weatherLabel } from "../src/lib/api.ts";

/** A fake fetch that records the URL and answers with the given status/body. */
function fakeFetch(status: number, body: unknown, seen: string[] = []) {
  return (async (url: string | URL | Request) => {
    seen.push(String(url));
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
}

const manila = { id: 1701668, name: "Manila", admin1: "Metro Manila", country: "Philippines", latitude: 14.6042, longitude: 120.9822, timezone: "Asia/Manila" };

test("city search builds the request and keeps only valid places", async () => {
  const seen: string[] = [];
  const places = await searchPlaces(" Manila ", {
    fetchImpl: fakeFetch(200, { results: [manila, { ...manila, id: 2, timezone: "Not/AZone" }, { name: "broken" }] }, seen),
  });
  assert.equal(places.length, 1);
  assert.deepEqual(places[0], { id: 1701668, name: "Manila", region: "Metro Manila", country: "Philippines", latitude: 14.6042, longitude: 120.9822, timeZone: "Asia/Manila" });
  const url = new URL(seen[0]);
  assert.equal(url.hostname, "geocoding-api.open-meteo.com");
  assert.equal(url.searchParams.get("name"), "Manila");
});

test("short queries never hit the network; 'no results' is an empty list", async () => {
  const seen: string[] = [];
  assert.deepEqual(await searchPlaces("M", { fetchImpl: fakeFetch(200, {}, seen) }), []);
  assert.equal(seen.length, 0);
  assert.deepEqual(await searchPlaces("Zzzzqx", { fetchImpl: fakeFetch(200, { generationtime_ms: 0.4 }) }), []);
});

test("errors become friendly ApiErrors", async () => {
  await assert.rejects(searchPlaces("Manila", { fetchImpl: fakeFetch(429, {}) }), (e: unknown) => e instanceof ApiError && e.status === 429);
  await assert.rejects(searchPlaces("Manila", { fetchImpl: fakeFetch(500, {}) }), /error \(500\)/);
  await assert.rejects(searchPlaces("Manila", { fetchImpl: fakeFetch(200, "<html>") }), /unreadable/);
  const offline = (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch;
  await assert.rejects(searchPlaces("Manila", { fetchImpl: offline }), /offline/);
});

test("an aborted request is passed through, not shown as an error", async () => {
  const aborted = (async () => { throw new DOMException("aborted", "AbortError"); }) as typeof fetch;
  await assert.rejects(searchPlaces("Manila", { fetchImpl: aborted }), (e: unknown) => (e as Error).name === "AbortError");
});

test("current weather", async () => {
  const seen: string[] = [];
  const w = await fetchCurrentWeather({ latitude: 14.6042, longitude: 120.9822 }, {
    fetchImpl: fakeFetch(200, { current: { time: "2026-11-28T20:45", interval: 900, temperature_2m: 27.4, weather_code: 2, is_day: 0 } }, seen),
  });
  assert.deepEqual(w, { temperatureC: 27.4, code: 2, isDay: false });
  assert.equal(new URL(seen[0]).searchParams.get("current"), "temperature_2m,weather_code,is_day");
  await assert.rejects(fetchCurrentWeather({ latitude: 0, longitude: 0 }, { fetchImpl: fakeFetch(200, { current: {} }) }), /isn't available/);
});

test("place validation and weather labels", () => {
  assert.equal(parsePlace({ ...manila, latitude: 95 }), null);
  assert.equal(parsePlace(null), null);
  assert.equal(weatherLabel(0), "Clear sky");
  assert.equal(weatherLabel(63), "Rain");
  assert.equal(weatherLabel(81), "Rain");
  assert.equal(weatherLabel(95), "Thunderstorm");
  assert.equal(weatherLabel(42), "Unknown");
});
