// Time-zone and working-hours maths. Pure functions (no React, no network), unit-tested in tests/time.test.ts.
// All overlap maths happens in "UTC minutes of the day" (0–1439) so every teammate is compared on one clock.

export const DAY = 24 * 60;

/** A half-open range of minutes [start, end) within one UTC day. */
export type Interval = { start: number; end: number };

/** Minutes the zone is ahead of UTC at `at` (Manila → 480, New York in winter → −300). Handles daylight saving. */
export function utcOffsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"));
  const atMinute = Math.floor(at.getTime() / 60000) * 60000; // ignore seconds so the difference is whole minutes
  return Math.round((asUtc - atMinute) / 60000);
}

/** True if the browser/runtime knows this IANA zone name. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** Converts local working hours ("09:00"–"17:00" as minutes) into one or two UTC intervals (split at midnight). */
export function workdayInUtc(startLocal: number, endLocal: number, offsetMinutes: number): Interval[] {
  const length = mod(endLocal - startLocal, DAY) || DAY; // 22:00–06:00 is an 8-hour night shift; equal = 24 h
  const start = mod(startLocal - offsetMinutes, DAY);
  const end = start + length;
  return end <= DAY ? [{ start, end }] : [{ start, end: DAY }, { start: 0, end: end - DAY }];
}

/** Intersection of two sets of intervals. */
export function intersect(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const x of a)
    for (const y of b) {
      const start = Math.max(x.start, y.start);
      const end = Math.min(x.end, y.end);
      if (end > start) out.push({ start, end });
    }
  return out.sort((p, q) => p.start - q.start);
}

/** Hours (in UTC minutes) when every teammate is inside their working hours. Empty team → empty result. */
export function teamOverlap(team: { startLocal: number; endLocal: number; offset: number }[]): Interval[] {
  if (!team.length) return [];
  return team
    .map((m) => workdayInUtc(m.startLocal, m.endLocal, m.offset))
    .reduce((acc, next) => intersect(acc, next));
}

export const totalMinutes = (xs: Interval[]) => xs.reduce((sum, x) => sum + (x.end - x.start), 0);

/** Shifts UTC intervals into another zone's clock, keeping them inside 0–1440 (splitting at midnight). */
export function toLocal(xs: Interval[], offsetMinutes: number): Interval[] {
  return xs
    .flatMap((x) => workdayInUtc(x.start, x.end, -offsetMinutes))
    .sort((p, q) => p.start - q.start);
}

/** "09:30" → 570. Returns null for anything that isn't a valid 24-hour time. */
export function parseClock(value: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 570 → "09:30" (1440 → "24:00", used for "until midnight"). */
export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "UTC+8", "UTC−5", "UTC+5:30". */
export function formatOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? "−" : "+";
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

/** Is `minuteOfDay` (local) inside the local working window? Handles windows that cross midnight. */
export function isWorkingNow(minuteOfDay: number, startLocal: number, endLocal: number): boolean {
  if (startLocal === endLocal) return true;
  return startLocal < endLocal
    ? minuteOfDay >= startLocal && minuteOfDay < endLocal
    : minuteOfDay >= startLocal || minuteOfDay < endLocal;
}

/** The local minute of the day in `timeZone` at `at`. */
export function localMinuteOfDay(timeZone: string, at: Date): number {
  const utcMinute = at.getUTCHours() * 60 + at.getUTCMinutes();
  return mod(utcMinute + utcOffsetMinutes(timeZone, at), DAY);
}

/** Day of the week in `timeZone` at `at` (0 = Sunday … 6 = Saturday). */
export function localWeekday(timeZone: string, at: Date): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(at);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

export const isWeekend = (weekday: number) => weekday === 0 || weekday === 6;
