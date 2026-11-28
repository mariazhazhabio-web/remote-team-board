import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_TEAM, parseTeam, SAMPLE_TEAM } from "../src/lib/team.ts";

const good = { id: "a", ...SAMPLE_TEAM[0] };

test("a saved team round-trips through JSON", () => {
  assert.deepEqual(parseTeam(JSON.parse(JSON.stringify([good]))), [good]);
});

test("bad saved data is dropped, not trusted", () => {
  assert.equal(parseTeam("nope"), null);
  assert.deepEqual(parseTeam([
    null,
    { ...good, start: 2000 },                                   // impossible time
    { ...good, place: { ...good.place, timeZone: "Mars/Base" } }, // unknown zone
    { ...good, id: 5 },                                         // wrong type
  ]), []);
  assert.equal(parseTeam(Array.from({ length: 50 }, (_, i) => ({ ...good, id: String(i) })))!.length, MAX_TEAM);
});
