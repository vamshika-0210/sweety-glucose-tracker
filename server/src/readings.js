import { Router } from 'express';
import { db } from './db.js';
import { dateError } from './dates.js';

export const readings = Router();
const slots = ['fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
const fields = 'id, reading_date::text AS date, slot, value';

function validate({ date, slot, value }) {
  if (value == null || value === '') return 'Please enter a glucose value.';
  if (!Number.isInteger(value) || value < 40 || value > 600)
    return 'Enter a whole number between 40 and 600 mg/dl.';
  if (!slots.includes(slot)) return 'Choose a valid time slot.';
  return dateError(date);
}

export async function listReadings(userId, start, end) {
  const { rows } = await db.query(
    `SELECT ${fields} FROM readings
     WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3
     ORDER BY reading_date, array_position($4::text[], slot)`,
    [userId, start, end, slots]
  );
  return rows;
}

readings.get('/', async (req, res) => {
  const { date } = req.query;
  const error = dateError(date);
  if (error) return res.status(400).json({ error });
  res.json(await listReadings(req.user.id, date, date));
});

readings.param('id', (req, res, next, id) => {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647)
    return res.status(400).json({ error: 'Invalid reading ID.' });
  next();
});

async function save(req, res) {
  const error = validate(req.body || {});
  if (error) return res.status(400).json({ error });

  const { date, slot, value } = req.body;
  const { id } = req.params;
  const params = [req.user.id, date, slot, value];
  try {
    const result = id
      ? await db.query(
          `UPDATE readings SET reading_date=$2, slot=$3, value=$4, updated_at=now()
           WHERE user_id=$1 AND id=$5 RETURNING ${fields}`, [...params, id])
      : await db.query(
          `INSERT INTO readings(user_id,reading_date,slot,value)
           VALUES ($1,$2,$3,$4) RETURNING ${fields}`, params);
    if (!result.rowCount) return res.status(404).json({ error: 'Reading not found.' });
    res.status(id ? 200 : 201).json(result.rows[0]);
  } catch (err) {
    // The unique constraint also catches simultaneous submissions.
    if (err.code !== '23505') throw err;
    const day = await listReadings(req.user.id, date, date);
    const full = day.length === 4 && !day.some(row => row.id === Number(id));
    const message = full ? 'You can add only 4 readings per day.'
      : 'You already have a reading for ' + slot.replaceAll('_', ' ') + ' on this date.';
    res.status(409).json({ error: message });
  }
}

readings.post('/', save);
readings.put('/:id', save);
readings.delete('/:id', async (req, res) => {
  const result = await db.query('DELETE FROM readings WHERE user_id=$1 AND id=$2',
    [req.user.id, req.params.id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Reading not found.' });
  res.sendStatus(204);
});
