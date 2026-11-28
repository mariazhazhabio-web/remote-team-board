import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatClock, formatOffset, intersect, isWorkingNow, localMinuteOfDay, parseClock, teamOverlap, toLocal,
  totalMinutes, utcOffsetMinutes, workdayInUtc,
} from "../src/lib/time.ts";

const h = (n: number) => n * 60;

test("utc offsets, including daylight saving", () => {
  const jan = new Date("2026-01-15T12:00:00Z");
  const jul = new Date("2026-07-15T12:00:00Z");
  assert.equal(utcOffsetMinutes("Asia/Manila", jan), 480);
  assert.equal(utcOffsetMinutes("America/New_York", jan), -300);
  assert.equal(utcOffsetMinutes("America/New_York", jul), -240);
  assert.equal(utcOffsetMinutes("Asia/Kolkata", jan), 330);
  assert.equal(utcOffsetMinutes("UTC", jan), 0);
});

test("local working hours become UTC intervals, split at midnight", () => {
  assert.deepEqual(workdayInUtc(h(9), h(17), 480), [{ start: h(1), end: h(9) }]); // Manila 9–5 = 01:00–09:00 UTC
  assert.deepEqual(workdayInUtc(h(9), h(17), -300), [{ start: h(14), end: h(22) }]); // New York (winter)
  assert.deepEqual(workdayInUtc(h(9), h(17), -480), [{ start: h(17), end: h(24) }, { start: 0, end: h(1) }]); // LA wraps
  assert.deepEqual(workdayInUtc(h(22), h(6), 0), [{ start: h(22), end: h(24) }, { start: 0, end: h(6) }]); // night shift
});

test("team overlap", () => {
  // Manila 9–5 and London 9–5 (winter): no shared hours.
  assert.deepEqual(teamOverlap([{ startLocal: h(9), endLocal: h(17), offset: 480 }, { startLocal: h(9), endLocal: h(17), offset: 0 }]), []);
  // Manila 9–5 and London 7–15: shared 07:00–09:00 UTC (London 7–9, Manila 15–17).
  const both = teamOverlap([{ startLocal: h(9), endLocal: h(17), offset: 480 }, { startLocal: h(7), endLocal: h(15), offset: 0 }]);
  assert.deepEqual(both, [{ start: h(7), end: h(9) }]);
  assert.equal(totalMinutes(both), 120);
  // A Manila night-shift VA supporting New York (winter): full overlap of New York's day.
  const va = teamOverlap([{ startLocal: h(22), endLocal: h(6), offset: 480 }, { startLocal: h(9), endLocal: h(17), offset: -300 }]);
  assert.equal(totalMinutes(va), h(8));
  assert.deepEqual(teamOverlap([]), []);
});

test("overlap shown on the viewer's clock", () => {
  assert.deepEqual(toLocal([{ start: h(7), end: h(9) }], 480), [{ start: h(15), end: h(17) }]);
  assert.deepEqual(toLocal([{ start: h(23), end: h(24) }], 120), [{ start: h(1), end: h(2) }]); // 23:00 UTC = 01:00 at UTC+2
  assert.deepEqual(toLocal([{ start: h(22), end: h(24) }], 60), [{ start: 0, end: h(1) }, { start: h(23), end: h(24) }]); // split at midnight, earliest first
});

test("intersect keeps only shared minutes", () => {
  assert.deepEqual(intersect([{ start: 0, end: 100 }], [{ start: 50, end: 200 }]), [{ start: 50, end: 100 }]);
  assert.deepEqual(intersect([{ start: 0, end: 50 }], [{ start: 50, end: 100 }]), []);
});

test("clock parsing and formatting", () => {
  assert.equal(parseClock("09:30"), 570);
  assert.equal(parseClock("23:59"), 1439);
  for (const bad of ["24:00", "9:30", "ab:cd", "", "12:60"]) assert.equal(parseClock(bad), null, bad);
  assert.equal(formatClock(570), "09:30");
  assert.equal(formatClock(1440), "24:00");
  assert.equal(formatOffset(480), "UTC+8");
  assert.equal(formatOffset(-300), "UTC−5");
  assert.equal(formatOffset(330), "UTC+5:30");
});

test("working now, including shifts across midnight", () => {
  assert.ok(isWorkingNow(h(10), h(9), h(17)));
  assert.ok(!isWorkingNow(h(17), h(9), h(17)));
  assert.ok(isWorkingNow(h(23), h(22), h(6)));
  assert.ok(isWorkingNow(h(3), h(22), h(6)));
  assert.ok(!isWorkingNow(h(12), h(22), h(6)));
  assert.equal(localMinuteOfDay("Asia/Manila", new Date("2026-01-15T01:30:00Z")), h(9) + 30);
});

test("weekday in each teammate's own zone", async () => {
  const { localWeekday, isWeekend } = await import("../src/lib/time.ts");
  const fridayNightUtc = new Date("2026-11-27T20:00:00Z"); // Fri 20:00 in London = Sat 04:00 in Manila
  assert.equal(localWeekday("Europe/London", fridayNightUtc), 5);
  assert.equal(localWeekday("Asia/Manila", fridayNightUtc), 6);
  assert.ok(isWeekend(6) && isWeekend(0) && !isWeekend(1));
});
