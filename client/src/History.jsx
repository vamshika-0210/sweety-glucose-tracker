import { useEffect, useState } from 'react';
import { request } from './api.js';
import './history.css';

const daysPerPage = 5;

export default function History({ range, clearRange, page, setPage, slots, openDiary, onExpired }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError('');
    const query = new URLSearchParams({ page, limit: daysPerPage, groupBy: 'date', ...range });
    request('/readings?' + query)
      .then(data => {
        if (!active) return;
        // The last page can disappear after deleting a reading in the diary.
        const last = Math.max(1, data.pagination.totalPages);
        if (page > last) setPage(last);
        else setResult(data);
      })
      .catch(err => {
        if (!active) return;
        if (err.status === 401) return onExpired(null);
        setError(err.message);
      });
    return () => { active = false; };
  }, [page, setPage, onExpired, retry, range]);

  if (error) return <div role="alert">{error} <button onClick={() => setRetry(n => n + 1)}>Retry</button></div>;
  if (!result) return <p role="status">Loading history…</p>;
  const { readings, pagination } = result;
  const { total, totalPages, totalDays, limit } = pagination;
  const offset = (page - 1) * limit;

  function changePage(next) {
    setResult(null);
    setPage(next);
    window.scrollTo(0, 0);
  }

  const groups = new Map();
  for (const reading of readings) {
    if (!groups.has(reading.date)) groups.set(reading.date, []);
    groups.get(reading.date).push(reading);
  }

  const pageLabel = groups.size === 1 ? 'Day ' + (offset + 1) : 'Days ' + (offset + 1) + '–' + (offset + groups.size);
  return <>
    <div className="day">
      <h1>Reading history</h1>
      {total > 0 && <span role="status">
        {totalPages > 1 && (pageLabel + ' of ' + totalDays + ' · ')}
        {total} {total === 1 ? 'reading' : 'readings'}
      </span>}
    </div>
    {range && (
      <div className="history-filter">
        <span>{[range.startDate, range.endDate].map(date =>
          new Date(date).toLocaleDateString('en-GB', {
            day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
          })
        ).join(' – ')}</span>
        <button className="plain" onClick={clearRange}>Show all readings</button>
      </div>
    )}
    {!total && (
      <div className="log empty-report">
        <h2>{range ? 'No readings for this period' : 'No readings yet'}</h2>
        <p>{range ? 'Try another period or show all readings.' : 'Your history will appear here after you save your first reading.'}</p>
        <button className="add" onClick={() => openDiary()}>Open diary</button>
      </div>
    )}
    {Array.from(groups, ([date, entries]) => {
      const day = new Date(date).toLocaleDateString('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
      });
      return (
        <article key={date} className="log history-day">
          <div className="history-heading">
            <h2><time dateTime={date}>{day}</time></h2>
            <button className="plain" aria-label={'Open diary for ' + day} onClick={() => openDiary(date)}>
              Open diary <span aria-hidden="true">→</span>
            </button>
          </div>
          <dl>
            {slots.map(([key, label, icon]) => {
              const reading = entries.find(row => row.slot === key);
              return reading && (
                <div key={key}>
                  <dt>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon}/></svg>
                    {label}
                  </dt>
                  <dd><strong>{reading.value}</strong> mg/dl</dd>
                </div>
              );
            })}
          </dl>
        </article>
      );
    })}
    {totalPages > 1 && (
      <nav className="history-pages" aria-label="History pages">
        <button disabled={page === 1} onClick={() => changePage(page - 1)}>Previous</button>
        <span>Page {page} of {totalPages}</span>
        <button disabled={page === totalPages} onClick={() => changePage(page + 1)}>Next</button>
      </nav>
    )}
  </>;
}
