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

export function ReportDetails({ report, type, slots, openDiary, openHistory }) {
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
          <div className="slot" data-slot={key} key={key}>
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

  return <>
    <GlucoseTrend days={days} />
    <button className="view-readings" onClick={() => openHistory({
      startDate: report.startDate, endDate: report.endDate
    })}>View readings →</button>
  </>;
}
