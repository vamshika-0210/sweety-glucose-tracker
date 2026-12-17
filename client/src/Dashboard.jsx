import { PeriodPicker, ReportRange, ReportDetails } from './Reports.jsx';
import ReadingForm from './ReadingForm.jsx';
import { useEffect, useState } from 'react';
import { request } from './api.js';
import './dashboard.css';

const slots = [
  ['fasting', 'Fasting', 'M3 17h18M6 21h12M7 14a5 5 0 0 1 10 0M12 3v3M4 7l2 2M20 7l-2 2'],
  ['after_breakfast', 'After breakfast', 'M5 11C0 9 2 3 12 3S24 9 19 11V19Q19 21 17 21H7Q5 21 5 19ZM9 9l-1 2m5-3-3 6m6-4-2 4'],
  ['after_lunch', 'After lunch', 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M1 4v5q2 3 4 0V4M3 4v16M22 20V4q-3 3-3 9h3'],
  ['after_dinner', 'After dinner', 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z']
];

function shift(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function Readings({ date, period, openDiary, onExpired }) {
  const type = period || 'daily';
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [action, setAction] = useState(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    request('/reports?type=' + type + '&date=' + date)
      .then(data => { if (active) setReport(data); })
      .catch(err => {
        if (!active) return;
        if (err.status === 401) return onExpired(null);
        setError(err.message);
      });
    return () => { active = false; };
  }, [date, type, refresh, onExpired]);

  if (!report) return error
    ? <div role="alert">{error} <button onClick={() => setRefresh(n => n + 1)}>Retry</button></div>
    : <p role="status">Loading readings…</p>;

  const form = action && <ReadingForm key={action.slot} action={action} date={date} onExpired={onExpired}
    onClose={() => setAction(null)}
    onSaved={() => {
      setAction(null);
      setReport(null);
      setRefresh(n => n + 1);
    }} />;

  const { average, highest, lowest, count } = report.summary;
  return <>
    {period && <ReportRange report={report} type={type} />}
    <div className="stats" aria-live="polite">
      {[['Average', average?.toFixed(1)], ['Highest', highest], ['Lowest', lowest], ['Readings', count]].map(([title, value]) =>
        <div key={title}>{title}
          <div><strong>{value ?? '—'}</strong> {title === 'Readings' ? (type === 'daily' ? '/ 4' : '') : 'mg/dl'}</div>
        </div>
      )}
    </div>
    {period ? <ReportDetails report={report} type={type} slots={slots} openDiary={openDiary} /> :
      <div className="log">
      <h2>Daily readings</h2>
      {!count && <p>No readings yet. Choose a slot to add your first reading for this day.</p>}
      {slots.map(([slot, label, icon]) => {
        const reading = report.readings.find(row => row.slot === slot);
        return <div className="slot" key={slot}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg>
          <strong>{label}</strong>
          {reading ? <>
            <span><b>{reading.value}</b> mg/dl</span>
            <div className="actions">
              <button className="plain" aria-label={'Edit ' + label}
                onClick={() => setAction({ reading, slot, label })}>Edit</button>
              <button className="plain remove" aria-label={'Delete ' + label}
                onClick={() => setAction({ reading, slot, label, deleting: true })}>Delete</button>
            </div>
          </> : action?.slot === slot ? form :
            <button className="add" aria-label={'Add ' + label}
              onClick={() => setAction({ slot, label })}>+ Add</button>}
        </div>;
      })}
    </div>}
    {action?.reading && form}
  </>;
}

export default function Dashboard({ brand, user, logout, error, setUser }) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
  const [showReports, setShowReports] = useState(false);
  const [diaryDate, setDiaryDate] = useState(today);
  const [reportDate, setReportDate] = useState(today);
  const [period, setPeriod] = useState('daily');
  const date = showReports ? reportDate : diaryDate;
  const setDate = showReports ? setReportDate : setDiaryDate;

  function openDiary(day) {
    setDiaryDate(day);
    setShowReports(false);
  }

  return <div className="diary">
    <header>
      {brand}
      <div className="pages">
        <button aria-pressed={!showReports} onClick={() => setShowReports(false)}>Diary</button>
        <button aria-pressed={showReports} onClick={() => setShowReports(true)}>Reports</button>
      </div>
      <span>{user.name}</span>
      <button className="plain" onClick={logout}>Log out</button>
    </header>
    <main>
      {error && <div role="alert">{error}</div>}
      <div className="day">
        <h1>{showReports ? 'Reports' : 'Glucose diary'}</h1>
        <nav aria-label="Select a day">
          {date !== today && <button className="plain" onClick={() => setDate(today)}>Today</button>}
          <button aria-label="Previous day" disabled={date <= '0001-01-01'} onClick={() => setDate(shift(date, -1))}>‹</button>
          <input aria-label="Reading date" type="date" min="0001-01-01" max={today} value={date}
            onChange={e => { if (e.target.value && e.target.validity.valid) setDate(e.target.value); }} />
          <button aria-label="Next day" disabled={date >= today} onClick={() => setDate(shift(date, 1))}>›</button>
        </nav>
      </div>
      {showReports && <PeriodPicker type={period} onChange={setPeriod} />}
      <Readings key={date + (showReports ? period : 'diary')} date={date} period={showReports ? period : null} openDiary={openDiary} onExpired={setUser} />
    </main>
  </div>;
}
