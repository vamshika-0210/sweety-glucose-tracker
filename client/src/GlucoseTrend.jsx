import { useState } from 'react';

export default function GlucoseTrend({ days }) {
  const points = Object.keys(days).sort().map(date => {
    const values = Object.values(days[date]);
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    const label = new Date(date).toLocaleDateString('en-GB', {
      day: 'numeric', month: 'short', timeZone: 'UTC'
    });
    return { day: Number(date.slice(-2)), label, average };
  });

  const [selected, setSelected] = useState(points.length - 1);
  const current = points[selected];
  const values = points.map(point => point.average);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const step = Math.max(5, Math.ceil((high - low) / 15) * 5);
  const bottom = Math.max(0, Math.round(((low + high) / 2 - 2 * step) / 5) * 5);
  const first = points[0].day;
  const span = points.at(-1).day - first;
  const x = point => span ? 100 * (point.day - first) / span : 50;
  const y = point => 100 - 100 * (point.average - bottom) / (4 * step);

  // Only connect consecutive days, so missing readings stay visible as gaps.
  const path = points.map((point, i) => {
    const join = i > 0 && point.day === points[i - 1].day + 1;
    return (join ? 'L' : 'M') + x(point) + ' ' + y(point);
  }).join(' ');

  return (
    <div className="log trend">
      <div className="trend-title">
        <h2>Daily average</h2>
        <output>{current.label} · <b>{current.average.toFixed(1)} mg/dl</b></output>
      </div>
      <div className="chart-scroll">
        <div className="plot" style={{ minWidth: span * 24 }} role="group" aria-label="Daily glucose averages in mg/dl">
          {[0, 1, 2, 3, 4].map(i =>
            <div key={i} className="gridline" style={{ bottom: i * 25 + '%' }}>
              <span>{bottom + i * step}</span>
            </div>
          )}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={path} stroke="#08796a" strokeWidth="3" vectorEffect="non-scaling-stroke" fill="none" />
          </svg>
          {points.map((point, i) => (
            <button key={point.day} className="point" aria-pressed={i === selected}
              aria-label={point.label + ', ' + point.average.toFixed(1) + ' mg/dl'}
              style={{ left: x(point) + '%', top: y(point) + '%' }}
              onClick={() => setSelected(i)} onFocus={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)} />
          ))}
          {Array.from({ length: Math.min(4, span) + 1 }, (_, i) => {
            const day = first + Math.round(i * span / Math.min(4, span || 1));
            return <span className="day-label" key={day} style={{ left: x({ day }) + '%' }}>{day}</span>;
          })}
        </div>
      </div>
      <p>{span === 0 ? 'One day recorded. Add readings on another day to compare averages.'
        : 'Select a point to see the daily average. Gaps indicate days without readings.'}</p>
    </div>
  );
}
