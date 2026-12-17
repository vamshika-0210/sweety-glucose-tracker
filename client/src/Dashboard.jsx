import { useEffect, useState } from 'react';
import { request } from './api.js';
import './dashboard.css';

const slots = [
  ['fasting', 'Fasting', 'M3 17h18M6 21h12M7 14a5 5 0 0 1 10 0M12 3v3M4 7l2 2M20 7l-2 2'],
  ['after_breakfast', 'After breakfast', 'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M7 3v3M12 3v3'],
  ['after_lunch', 'After lunch', 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1'],
  ['after_dinner', 'After dinner', 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z']
];

function shift(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function DailyReadings({ date, onExpired }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState('');
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    request('/reports?type=daily&date=' + date)
      .then(data => { if (active) setReport(data); })
      .catch(err => {
        if (!active) return;
        if (err.status === 401) return onExpired();
        setError(err.message);
      });
    return () => { active = false; };
  }, [date, refresh, onExpired]);

  async function save(event) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('value');
    if (!value) return setError('Please enter a glucose value.');
    if (!Number.isInteger(Number(value)) || value < 40 || value > 600)
      return setError('Enter a whole number between 40 and 600 mg/dl.');
    setSaving(true);
    try {
      await request('/readings', { date, slot: editing, value: Number(value) });
      setEditing('');
      setReport(null);
      setRefresh(n => n + 1);
    } catch (err) {
      if (err.status === 401) return onExpired();
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (!report) return error
    ? <div role="alert">{error} <button onClick={() => setRefresh(n => n + 1)}>Retry</button></div>
    : <p role="status">Loading readings…</p>;

  const { average, highest, lowest, count } = report.summary;
  return <>
    <div className="stats" aria-live="polite">
      {[['Average', average?.toFixed(1)], ['Highest', highest], ['Lowest', lowest], ['Readings', count]].map(([title, value]) =>
        <div key={title}>{title}
          <div><strong>{value ?? '—'}</strong> {title === 'Readings' ? '/ 4' : 'mg/dl'}</div>
        </div>
      )}
    </div>
    <div className="log">
      <h2>Daily readings</h2>
      {!count && <p>No readings yet. Choose a slot to add your first reading for this day.</p>}
      {slots.map(([slot, label, icon]) => {
        const reading = report.readings.find(row => row.slot === slot);
        return <div className="slot" key={slot}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg>
          <strong>{label}</strong>
          {reading ? <span><b>{reading.value}</b> mg/dl</span> : editing === slot ?
            <form onSubmit={save} noValidate>
              <input autoFocus type="number" name="value" aria-label={label + ' glucose in mg/dl'} placeholder="mg/dl" />
              <button disabled={saving}>Save</button>
              <button type="button" disabled={saving} className="plain" onClick={() => { setEditing(''); setError(''); }}>Cancel</button>
              {error && <div role="alert">{error}</div>}
            </form> :
            <button className="add" disabled={saving} aria-label={'Add ' + label} onClick={() => { setEditing(slot); setError(''); }}>+ Add</button>}
        </div>;
      })}
    </div>
  </>;
}

export default function Dashboard({ brand, user, logout, error, setUser }) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
  const [date, setDate] = useState(today);
  return <div className="diary">
    <header>{brand}<span>{user.name}</span><button className="plain" onClick={logout}>Log out</button></header>
    <main>
      {error && <div role="alert">{error}</div>}
      <div className="day">
        <h1>Glucose diary</h1>
        <nav aria-label="Select a day">
          {date !== today && <button className="plain" onClick={() => setDate(today)}>Today</button>}
          <button aria-label="Previous day" disabled={date <= '0001-01-01'} onClick={() => setDate(shift(date, -1))}>‹</button>
          <input aria-label="Reading date" type="date" min="0001-01-01" max={today} value={date}
            onChange={e => { if (e.target.value && e.target.validity.valid) setDate(e.target.value); }} />
          <button aria-label="Next day" disabled={date >= today} onClick={() => setDate(shift(date, 1))}>›</button>
        </nav>
      </div>
      <DailyReadings key={date} date={date} onExpired={setUser} />
    </main>
  </div>;
}
