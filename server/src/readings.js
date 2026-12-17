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

function positiveInteger(value) {
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
}

readings.get('/', async (req, res) => {
  const { date, page = '1', limit = '20' } = req.query;
  const userId = req.user.id;
  const { startDate, endDate, groupBy } = req.query;
  if (groupBy !== undefined && groupBy !== 'date')
    return res.status(400).json({ error: 'Only grouping by date is supported.' });
  if (startDate !== undefined || endDate !== undefined) {
    if (date !== undefined)
      return res.status(400).json({ error: 'Choose either a date or a range.' });
    const error = dateError(startDate) || dateError(endDate);
    if (error) return res.status(400).json({ error });
    if (startDate > endDate)
      return res.status(400).json({ error: 'Start date must be on or before end date.' });
  }
  if (date !== undefined) {
    const error = dateError(date);
    if (error) return res.status(400).json({ error });
    // Preserve the original array response for a single day.
    if (!groupBy && req.query.page === undefined && req.query.limit === undefined)
      return res.json(await listReadings(userId, date, date));
  }

  if (!positiveInteger(limit) || Number(limit) > 100)
    return res.status(400).json({ error: 'Limit must be a whole number from 1 to 100.' });
  const offset = (Number(page) - 1) * Number(limit);
  if (!positiveInteger(page) || !Number.isSafeInteger(offset))
    return res.status(400).json({ error: 'Enter a valid page number starting at 1.' });

  const filter = 'WHERE user_id=$1 AND ($2::date IS NULL OR reading_date BETWEEN $2 AND $3)';
  const params = [userId, date ?? startDate ?? null, date ?? endDate ?? null];
  if (groupBy === 'date') {
    // Page the dates first so every slot for a day stays on the same page.
    const { rows: [counts] } = await db.query(
      `SELECT COUNT(*)::int AS total, COUNT(DISTINCT reading_date)::int AS days
       FROM readings ${filter}`, params
    );
    const { rows } = await db.query(
      `SELECT ${fields} FROM readings
       WHERE user_id=$1 AND reading_date IN (
         SELECT DISTINCT reading_date FROM readings ${filter}
         ORDER BY reading_date DESC LIMIT $5 OFFSET $6
       )
       ORDER BY reading_date DESC, array_position($4::text[], slot)`,
      [...params, slots, Number(limit), offset]
    );
    return res.json({
      readings: rows,
      pagination: {
        page: Number(page), limit: Number(limit), total: counts.total,
        totalDays: counts.days, totalPages: Math.ceil(counts.days / limit)
      }
    });
  }

  const count = await db.query(`SELECT COUNT(*) AS total FROM readings ${filter}`, params);
  const total = Number(count.rows[0].total);
  const { rows } = await db.query(
    `SELECT ${fields} FROM readings ${filter}
     ORDER BY reading_date DESC, array_position($4::text[], slot)
     LIMIT $5 OFFSET $6`,
    [...params, slots, Number(limit), offset]
  );
  res.json({
    readings: rows,
    pagination: { page: Number(page), limit: Number(limit), total, totalPages: Math.ceil(total / limit) }
  });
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
