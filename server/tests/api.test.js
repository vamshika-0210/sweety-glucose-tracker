import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
// Keep temporary tables on one connection and exclude public tables from lookups.
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('options', '-c search_path=pg_temp');
process.env.DATABASE_URL = url.href;
const { db } = await import('../src/db.js');
const { app } = await import('../src/app.js');
const { range } = await import('../src/reports.js');
let server, alice, bob, client;

async function request(path, status, cookie = '', method = 'GET', body) {
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + path, {
    method, headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const data = res.status === 204 ? null : await res.json();
  assert.equal(res.status, status, path + ' ' + JSON.stringify(data));
  assert.equal(res.headers.get('cache-control'), 'no-store');
  return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] };
}

const account = name => ({ name, email: name + '@example.com', password: 'testing123' });
async function register(name) {
  const user = account(name);
  await request('auth/register', 201, '', 'POST', user);
  return (await request('auth/login', 200, '', 'POST', user)).cookie;
}

before(async () => {
  // Pool queries can discard the connection after an expected duplicate-key error.
  client = await db.connect();
  db.query = client.query.bind(client);
  const schema = await readFile('database/schema.sql', 'utf8');
  await db.query(schema.replaceAll('CREATE TABLE', 'CREATE TEMP TABLE'));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  alice = await register('Alice');
  bob = await register('Bob');
});

after(async () => {
  server?.close();

  client?.release();
  await db.end();
});

const entry = { date: '2024-03-15', slot: 'fasting', value: 104 };
const add = (fields, status = 201) => request('readings', status, alice, 'POST', { ...entry, ...fields });

test('login, duplicate registration, password storage and logout', async () => {
  await request('readings?date=' + entry.date, 401);
  await request('auth/register', 409, '', 'POST', account('alice'));
  await request('auth/login', 401, '', 'POST', { ...account('Alice'), password: 'wrong' });
  const { data } = await request('auth/me', 200, alice);
  assert.equal(data.name, 'Alice');
  assert.equal(data.password_hash, undefined);
  const result = await db.query('SELECT password_hash FROM users');
  assert.match(result.rows[0].password_hash, /^\$2/);
  const otherSession = await request('auth/login', 200, '', 'POST', account('Bob'));
  const logout = await request('auth/logout', 204, otherSession.cookie, 'POST');
  await request('auth/me', 401, otherSession.cookie);
  await request('auth/me', 200, bob);
  assert.equal(logout.cookie, 'session=');
});

for (const value of [undefined, null, '', 39, 601, 100.5, '123']) {
  test('reject value ' + JSON.stringify(value), () => add({ value }, 400));
}

test('invalid slot, impossible date and future date', async () => {
  await add({ slot: 'snack' }, 400);
  await add({ date: '2024-02-30' }, 400);
  await add({ date: '2999-01-01' }, 400);
});

test('boundary values, duplicate slot, edit and delete', async () => {
  const date = '2023-01-01';
  const { data } = await add({ date, value: 40 });
  await add({ date }, 409);
  const path = 'readings/' + data.id;
  const updated = await request(path, 200, alice, 'PUT', { ...entry, date, value: 600 });
  assert.equal(updated.data.value, 600);
  await request(path, 204, alice, 'DELETE');
  await add({ date });
});

test('a full day rejects a fifth entry and conflicting edits', async () => {
  const date = '2023-02-01';
  const { data } = await add({ date });
  for (const slot of ['after_lunch', 'after_breakfast', 'after_dinner']) await add({ date, slot });
  assert.match((await add({ date }, 409)).data.error, /4 readings/);
  await request('readings/' + data.id, 409, alice, 'PUT', { ...entry, date, slot: 'after_lunch' });
});

test('another account cannot list, report, edit or delete private readings', async () => {
  const date = '2023-04-10';
  const { data } = await add({ date });
  assert.deepEqual((await request('readings?date=' + date, 200, bob)).data, []);
  const report = await request('reports?type=daily&date=' + date, 200, bob);
  assert.deepEqual(report.data.summary, { count: 0, highest: null, lowest: null, average: null });
  await request('readings/' + data.id, 404, bob, 'PUT', entry);
  await request('readings/' + data.id, 404, bob, 'DELETE');
});

test('report ranges include leap day and cross year boundaries', () => {
  assert.deepEqual(range('monthly', '2024-03-01'), ['2024-02-01', '2024-02-29']);
  assert.deepEqual(range('monthly', '2024-01-15'), ['2023-12-01', '2023-12-31']);
});

test('daily slot order, average and inclusive month boundaries', async () => {
  await add({ slot: 'after_lunch', value: 128 });
  await add({});
  await add({ slot: 'after_breakfast', value: 148 });
  for (const date of ['2024-02-29', '2024-03-01', '2024-03-16']) await add({ date });
  const report = async type => (await request('reports?date=' + entry.date + '&type=' + type, 200, alice)).data;
  const daily = await report('daily');
  assert.deepEqual(daily.summary, { highest: 148, lowest: 104, count: 3, average: 126.7 });
  assert.deepEqual(daily.readings.map(row => row.value), [104, 148, 128]);
  assert.equal((await report('mtd')).summary.count, 4);
  assert.equal((await report('monthly')).summary.count, 1);
});

test('history defaults, stable pages and private totals', async () => {
  const user = await register('History');
  const history = async query => (await request('readings' + query, 200, user)).data;
  assert.deepEqual(await history(''), {
    readings: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 }
  });

  for (const fields of [{ date: '2024-03-14' }, { slot: 'after_dinner' }, {}])
    await request('readings', 201, user, 'POST', { ...entry, ...fields });

  const first = await history('?limit=2');
  assert.deepEqual(first.pagination, { page: 1, limit: 2, total: 3, totalPages: 2 });
  assert.deepEqual(first.readings.map(row => row.slot), ['fasting', 'after_dinner']);
  const second = await history('?page=2&limit=2');
  assert.deepEqual(second.readings.map(row => row.date), ['2024-03-14']);
  const pastEnd = await history('?page=3&limit=2');
  assert.equal(pastEnd.pagination.total, 3);
  assert.deepEqual(pastEnd.readings, []);

  const filtered = await history('?date=2024-03-15&page=2&limit=1');
  assert.equal(filtered.pagination.total, 2);
  assert.equal(filtered.readings[0].slot, 'after_dinner');
  assert.deepEqual(await history('?date=2024-03-15'), first.readings);
});

test('pagination rejects invalid or repeated parameters', async () => {
  for (const query of ['page=0', 'page=-1', 'page=1.5', 'page=1&page=2', 'limit=', 'limit=101', 'limit=abc'])
    await request('readings?' + query, 400, alice);
});

test('history filters both totals and pages by inclusive report dates', async () => {
  const user = await register('Period');
  for (const date of ['2024-02-29', '2024-03-01', '2024-03-15', '2024-03-16'])
    await request('readings', 201, user, 'POST', { ...entry, date });

  const path = 'readings?startDate=2024-03-01&endDate=2024-03-15&limit=1';
  const first = await request(path, 200, user);
  assert.equal(first.data.pagination.total, 2);
  assert.equal(first.data.readings[0].date, '2024-03-15');
  const second = await request(path + '&page=2', 200, user);
  assert.equal(second.data.readings[0].date, '2024-03-01');
  await request(path + '&date=2024-03-01', 400, user);
  await request('readings?startDate=2024-03-01', 400, user);
  await request('readings?startDate=2024-03-02&endDate=2024-03-01', 400, user);
});

test('date pagination keeps all four slots together across a partial day boundary', async () => {
  const user = await register('Grouped');
  const slots = ['fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
  for (const day of [17, 16, 15, 14, 13, 12]) {
    for (const slot of day === 17 ? ['fasting'] : slots)
      await request('readings', 201, user, 'POST', { ...entry, date: '2024-12-' + day, slot });
  }
  await add({ date: '2024-12-12' });
  const path = 'readings?groupBy=date&limit=5&startDate=2024-12-01&endDate=2024-12-17';
  const first = (await request(path, 200, user)).data;
  assert.deepEqual(first.pagination, { page: 1, limit: 5, total: 21, totalDays: 6, totalPages: 2 });
  assert.equal(first.readings.length, 17);
  assert.equal(first.readings.at(-1).date, '2024-12-13');
  const second = (await request(path + '&page=2', 200, user)).data;
  assert.ok(second.readings.every(row => row.date === '2024-12-12'));
  assert.deepEqual(second.readings.map(row => row.slot), slots);
});

test('malformed requests return JSON with the correct status', async () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/api/readings';
  for (const [type, body, status] of [
    ['text/plain', 'invalid', 415],
    ['application/json', '{', 400],
    ['application/json', JSON.stringify({ value: 'x'.repeat(17000) }), 413]
  ]) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body });
    assert.equal(res.status, status);
    assert.ok((await res.json()).error);
  }
  await request('missing', 404, alice);
  await request('auth/register', 400, '', 'POST', { ...account('Test'), name: 'a\0b' });
});

test('cross-site writes are refused before the reading is saved', async () => {
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/readings', {
    method: 'POST',
    headers: { cookie: alice, 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
    body: JSON.stringify({ ...entry, date: '2024-05-01' })
  });
  assert.equal(res.status, 403);
  assert.deepEqual((await request('readings?date=2024-05-01', 200, alice)).data, []);
});
