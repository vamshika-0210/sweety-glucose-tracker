import { slots, todayInIndia } from '../../shared/diary.mjs';
import bcrypt from 'bcrypt';
import { db } from '../src/db.js';

const email = 'demo@sweety.example';
const password = 'SweetyDemo26!';

function sampleReadings(today) {
  const end = new Date(today);
  const start = new Date(today);
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() - 1);

  const rows = [];
  for (const day = start; day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    const n = day.getUTCDate() + day.getUTCMonth() * 31;
    // Leave gaps for the chart and two open slots to try adding readings today.
    if (date !== today && day.getUTCDate() % 11 === 0) continue;
    const count = date === today ? 2 : n % 5 === 0 ? 3 : 4;
    const fasting = 87 + (n * 7) % 23;
    const values = [fasting, fasting + 26 + n % 17, 118 + (n * 13) % 42, 108 + (n * 11) % 38];
    for (let i = 0; i < count; i++) rows.push({ date, slot: slots[i], value: values[i] });
  }
  return rows;
}

async function seed() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Public sample accounts are disabled in production.');
  const today = todayInIndia();
  const hash = await bcrypt.hash(password, 12);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING',
      ['Mira Rao', email, hash]
    );
    const { rows: [demo] } = await client.query(
      'SELECT id, password_hash FROM users WHERE email = $1', [email]
    );
    if (!(await bcrypt.compare(password, demo.password_hash))) {
      throw new Error('Demo email already in use with another password. No readings added.');
    }

    const result = await client.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       SELECT $1, date, slot, value
       FROM jsonb_to_recordset($2::jsonb) AS sample(date date, slot text, value integer)
       ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
      [demo.id, JSON.stringify(sampleReadings(today))]
    );
    await client.query('COMMIT');
    console.log('Demo account:', email, '| Readings added:', result.rowCount);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

try {
  await seed();
} finally {
  await db.end();
}
