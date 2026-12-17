import GlucoseTrend from './GlucoseTrend.jsx';
import './reports.css';

const periods = [
  ['daily', 'Daily'],
  ['mtd', 'Month to date'],
  ['monthly', 'Previous month']
];

export function PeriodPicker({ type, onChange }) {
  return (
    <div className="periods" role="group" aria-label="Report period">
      {periods.map(([key, label]) =>
        <button key={key} aria-pressed={key === type} onClick={() => onChange(key)}>
          {label}
        </button>
      )}
    </div>
  );
}

function formatDate(date, year = true) {
  return new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC'
  });
}

export function ReportRange({ report, type }) {
  const { startDate, endDate } = report;
  const range = type === 'daily' ? formatDate(startDate)
    : formatDate(startDate, false) + ' – ' + formatDate(endDate);
  return <p className="report-range">{range}</p>;
}

export function ReportDetails({ report, type, slots, openDiary }) {
  if (!report.readings.length) return (
    <div className="log empty-report">
      <h2>No readings for this period</h2>
      <p>Choose another date or visit your diary to record a reading.</p>
      <button className="add" onClick={() => openDiary(report.endDate)}>Open diary</button>
    </div>
  );

  if (type === 'daily') return (
    <div className="log">
      <h2>Daily readings</h2>
      {slots.map(([key, label, icon]) => {
        const reading = report.readings.find(row => row.slot === key);
        return reading && (
          <div className="slot" key={key}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg>
            <strong>{label}</strong>
            <span><b>{reading.value}</b> mg/dl</span>
          </div>
        );
      })}
    </div>
  );

  const days = {};
  for (const { date, slot, value } of report.readings) {
    days[date] ??= {};
    days[date][slot] = value;
  }

  return (
    <>
      <GlucoseTrend days={days} />
      <div className="log">
        <h2>Readings by day</h2>
        <p>Select a date to open it in your diary. Values are in mg/dl.</p>
        <div className="report-table">
          <table aria-label="Glucose readings by day in mg/dl">
            <thead><tr>
              <th scope="col">Date</th>
              {slots.map(([key, label]) => <th key={key} scope="col">{label}</th>)}
            </tr></thead>
            <tbody>
              {Object.entries(days).reverse().map(([date, values]) =>
                <tr key={date}>
                  <th scope="row"><button className="plain" onClick={() => openDiary(date)}>{formatDate(date, false)}</button></th>
                  {slots.map(([key]) => <td key={key}>{values[key] ?? '—'}</td>)}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
