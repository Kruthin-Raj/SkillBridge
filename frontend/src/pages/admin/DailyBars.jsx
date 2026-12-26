import { useState } from 'react';

const dayLabel = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** One measure per day. Hover, tap or tab to a day to read its number. */
export default function DailyBars({ title, unit, days, field }) {
  const [active, setActive] = useState(null);
  const max = Math.max(1, ...days.map((d) => d[field]));
  const total = days.reduce((sum, d) => sum + d[field], 0);
  const shown = active === null ? null : days[active];
  return (
    <figure className="card !p-4">
      <figcaption>
        <span className="text-sm font-semibold text-cw-text-2">{title}</span>
        <span className="block font-display text-2xl font-extrabold tabular-nums">{shown ? shown[field] : total}</span>
        <span className="block text-xs text-cw-text-3">{shown ? dayLabel(shown.date) : 'in the last 14 days'}</span>
      </figcaption>
      <div className="mt-3 flex h-24 items-stretch gap-0.5 border-b border-cw-border" onMouseLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button
            key={d.date}
            type="button"
            aria-label={`${dayLabel(d.date)}: ${d[field]} ${unit}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(i)}
            className="flex flex-1 items-end justify-center"
          >
            <span
              className={`w-full max-w-[1.25rem] rounded-t bg-cw-accent transition-opacity ${active !== null && active !== i ? 'opacity-40' : ''}`}
              style={{ height: d[field] ? `${Math.max(6, (d[field] / max) * 100)}%` : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-cw-text-3" aria-hidden="true">
        <span>{dayLabel(days[0].date)}</span>
        <span>{dayLabel(days[days.length - 1].date)}</span>
      </div>
    </figure>
  );
}
