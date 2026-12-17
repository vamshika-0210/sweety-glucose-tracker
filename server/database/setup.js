import { readFile } from 'node:fs/promises';
import { db } from '../src/db.js';

try {
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await db.query(schema);
  console.log('Sweety tables ready');
} finally {
  await db.end();
}
