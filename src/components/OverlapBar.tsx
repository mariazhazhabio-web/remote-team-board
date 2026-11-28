import { DAY, formatClock, formatOffset, toLocal, totalMinutes, type Interval } from "../lib/time.ts";

const hoursText = (m: number) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return [h && `${h} h`, r && `${r} min`].filter(Boolean).join(" ") || "0 h";
};

/** 24-hour strip on the viewer's clock with the shared working hours highlighted, plus a text summary for everyone. */
export function OverlapBar({ overlapUtc, viewerOffset, viewerZone, teamSize, nowMinute }: {
  overlapUtc: Interval[]; viewerOffset: number; viewerZone: string; teamSize: number; nowMinute: number;
}) {
  const local = toLocal(overlapUtc, viewerOffset);
  const total = totalMinutes(overlapUtc);
  const ranges = local.map((x) => `${formatClock(x.start)}–${formatClock(x.end)}`).join(" and ");

  return (
    <section className="overlap" aria-labelledby="overlap-title">
      <h2 id="overlap-title">Shared working hours</h2>
      <p className="overlap__summary">
        {teamSize < 2 ? "Add at least two teammates to see when everyone is working."
          : total === 0 ? "There is no time when everyone is working. Try adjusting someone's hours."
          : <>Everyone is working for <strong>{hoursText(total)}</strong> a day: <strong>{ranges}</strong> your time ({viewerZone}, {formatOffset(viewerOffset)}).</>}
      </p>
      <div className="bar" aria-hidden="true">
        {local.map((x) => (
          <span key={x.start} className="bar__fill" style={{ left: `${(x.start / DAY) * 100}%`, width: `${((x.end - x.start) / DAY) * 100}%` }} />
        ))}
        <span className="bar__now" style={{ left: `${(nowMinute / DAY) * 100}%` }} title="Now" />
      </div>
      <div className="bar__ticks" aria-hidden="true">
        {[0, 6, 12, 18, 24].map((h) => <span key={h}>{String(h).padStart(2, "0")}:00</span>)}
      </div>
    </section>
  );
}
