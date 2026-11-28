import { useCallback, useMemo } from "react";
import type { Place } from "./lib/api.ts";
import { localMinuteOfDay, teamOverlap, utcOffsetMinutes } from "./lib/time.ts";
import { DEFAULT_END, DEFAULT_START, MAX_TEAM, newId, parseTeam, SAMPLE_TEAM, type Teammate } from "./lib/team.ts";
import { useNow, usePersistentState } from "./hooks.ts";
import { CitySearch } from "./components/CitySearch.tsx";
import { TeammateCard } from "./components/TeammateCard.tsx";
import { OverlapBar } from "./components/OverlapBar.tsx";

const viewerZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

export function App() {
  const now = useNow();
  const [team, setTeam] = usePersistentState<Teammate[]>("remote-team-board.v1", [], parseTeam);

  const add = useCallback((place: Place) => {
    setTeam((t) => (t.length >= MAX_TEAM ? t : [...t, { id: newId(), name: `Teammate in ${place.name}`, place, start: DEFAULT_START, end: DEFAULT_END }]));
  }, [setTeam]);
  const change = useCallback((id: string, patch: Partial<Teammate>) => {
    setTeam((t) => t.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, [setTeam]);
  const remove = useCallback((id: string) => setTeam((t) => t.filter((m) => m.id !== id)), [setTeam]);

  // Offsets are recalculated when the time changes, so daylight-saving switches are picked up automatically.
  const overlap = useMemo(
    () => teamOverlap(team.map((m) => ({ startLocal: m.start, endLocal: m.end, offset: utcOffsetMinutes(m.place.timeZone, now) }))),
    [team, now],
  );
  const viewerOffset = utcOffsetMinutes(viewerZone, now);

  return (
    <>
      <header className="site">
        <div className="wrap">
          <h1>Remote Team Overlap Board</h1>
          <p className="lede">See every teammate's local time and weather, and the hours when everyone is online.</p>
        </div>
      </header>
      <main className="wrap" id="main">
        <OverlapBar overlapUtc={overlap} viewerOffset={viewerOffset} viewerZone={viewerZone} teamSize={team.length}
          nowMinute={localMinuteOfDay(viewerZone, now)} />

        <section aria-labelledby="team-title">
          <div className="team-head">
            <h2 id="team-title">Team ({team.length})</h2>
            <CitySearch onPick={add} disabled={team.length >= MAX_TEAM} />
          </div>
          {team.length === 0 ? (
            <div className="empty">
              <p>No teammates yet. Search for a city above, or start with an example.</p>
              <button type="button" className="btn" onClick={() => setTeam(SAMPLE_TEAM.map((m) => ({ ...m, id: newId() })))}>
                Load example team
              </button>
            </div>
          ) : (
            <ul className="grid">
              {team.map((m) => <TeammateCard key={m.id} mate={m} now={now} onChange={change} onRemove={remove} />)}
            </ul>
          )}
        </section>
      </main>
      <footer className="wrap foot">
        Weather and places from <a href="https://open-meteo.com/">Open-Meteo</a> (CC BY 4.0). Your team is saved only in this browser.
      </footer>
    </>
  );
}
