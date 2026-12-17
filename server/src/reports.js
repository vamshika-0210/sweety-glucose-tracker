import { dateError } from './dates.js';
import { listReadings } from './readings.js';

export function range(type, date) {
  const first = date.slice(0, 8) + '01';
  if (type === 'daily') return [date, date];
  if (type === 'mtd') return [first, date];
  if (type === 'monthly') {
    const last = new Date(first);
    last.setUTCDate(0);
    const end = last.toISOString().slice(0, 10);
    return [end.slice(0, 8) + '01', end];
  }
}

export async function report(req, res) {
  const { type, date } = req.query;
  const error = dateError(date);
  if (error) return res.status(400).json({ error });
  const dates = range(type, date);
  if (!dates) return res.status(400).json({ error: 'Choose daily, mtd or monthly.' });

  const [startDate, endDate] = dates;
  const readings = await listReadings(req.user.id, startDate, endDate);
  const values = readings.map(row => row.value);
  const count = values.length;
  const total = values.reduce((sum, value) => sum + value, 0);
  const summary = {
    count,
    highest: count ? Math.max(...values) : null,
    lowest: count ? Math.min(...values) : null,
    average: count ? Math.round(total * 10 / count) / 10 : null
  };
  res.json({ startDate, endDate, summary, readings });
}
