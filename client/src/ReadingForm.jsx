import { useEffect, useRef, useState } from 'react';
import { request } from './api.js';
import './reading-dialog.css';

export default function ReadingForm({ action, date, onClose, onSaved, onExpired }) {
  const dialog = useRef(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { reading, slot, label, deleting } = action;
  const title = deleting ? 'Delete reading?' : 'Edit reading';

  const day = new Date(date).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
  });

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = Number(form.get('value'));
    if (!deleting) {
      if (!form.get('value')) return setError('Please enter a glucose value.');
      if (!Number.isInteger(value) || value < 40 || value > 600)
        return setError('Enter a whole number between 40 and 600 mg/dl.');
    }

    setSaving(true);
    try {
      const path = reading ? '/readings/' + reading.id : '/readings';
      if (deleting) {
        await request(path, undefined, 'DELETE');
      } else {
        const data = { date, slot, value };
        await request(path, data, reading ? 'PUT' : 'POST');
      }
      onSaved();
    } catch (err) {
      if (err.status === 401) return onExpired(null);
      setError(err.message);
      setSaving(false);
    }
  }

  if (!reading) {
    return (
      <form className="quick-add" onSubmit={submit}>
        <input autoFocus name="value" type="number" inputMode="numeric" step="any"
          aria-label={label + ' glucose in mg/dl'} placeholder="mg/dl"
          onChange={() => setError('')} />
        <button disabled={saving}>Save</button>
        <button type="button" disabled={saving} className="plain" onClick={onClose}>Cancel</button>
        {error && <div role="alert">{error}</div>}
      </form>
    );
  }

  return (
    <dialog className="reading-dialog" ref={dialog} aria-labelledby="reading-title" aria-describedby="reading-context"
      onCancel={event => saving ? event.preventDefault() : onClose()}>
      <form onSubmit={submit}>
        <h2 id="reading-title">{title}</h2>
        <p id="reading-context">{label} · {day}</p>
        {deleting ? (
          <div className="delete-summary">
            <strong>{reading.value} mg/dl</strong>
            <span>This action cannot be undone.</span>
          </div>
        ) : <>
          <label>Glucose level
            <span className="value-field">
              <input name="value" type="number" inputMode="numeric" step="any"
                defaultValue={reading.value} onChange={() => setError('')} />
              <span>mg/dl</span>
            </span>
          </label>
        </>}
        {error && <div role="alert">{error}</div>}
        <div className="actions">
          <button type="button" disabled={saving} className="plain" onClick={onClose}>Cancel</button>
          <button disabled={saving} className={deleting ? 'danger' : ''}>
            {deleting ? 'Delete' : 'Save changes'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
