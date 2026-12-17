import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env');

export const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000
});

// Idle connections can drop between requests, for example during a database restart.
db.on('error', error => {
  console.error('PostgreSQL connection lost', error.code);
});
