import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import App from './App.jsx';
import GlucoseTrend from './GlucoseTrend.jsx';

const account = { id: 1, name: 'Sam', email: 'sam@example.com' };
const entry = { id: 1, date: '2026-10-15', slot: 'fasting', value: 102 };
const daily = {
  startDate: entry.date, endDate: entry.date, readings: [entry],
  summary: { average: 102, highest: 102, lowest: 102, count: 1 }
};
const empty = {
  startDate: '2026-09-01', endDate: '2026-09-30', readings: [],
  summary: { average: null, highest: null, lowest: null, count: 0 }
};
const month = { ...daily, startDate: '2026-10-01' };
let user;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-15T06:00:00Z'));
  vi.stubGlobal('fetch', vi.fn());
  vi.stubGlobal('scrollTo', vi.fn());
  user = userEvent.setup();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// Keep the actual request helper and replace only the HTTP responses.
function reply(data, status = 200) {
  fetch.mockResolvedValueOnce(Response.json(data, { status }));
}

async function start(report = daily) {
  reply(account);
  reply(report);
  render(<App />);
  await screen.findByText('Daily readings');
}

const button = name => screen.getByRole('button', { name });
const click = name => user.click(button(name));
const requested = () => fetch.mock.lastCall[0];

async function signedOut() {
  reply({ error: 'Please log in.' }, 401);
  render(<App />);
  await waitFor(() => expect(button('Log in')).toBeEnabled());
}

async function credentials() {
  await user.type(screen.getByLabelText('Email address'), account.email);
  await user.type(screen.getByLabelText('Password'), 'testing123');
}

test('signup blocks mismatched passwords before registering and signing in', async () => {
  await signedOut();
  await click('Create an account');
  await user.type(screen.getByLabelText('Name'), account.name);
  await credentials();
  await user.type(screen.getByLabelText('Confirm password'), 'testing12');
  await click('Create account');
  expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match');
  expect(fetch).toHaveBeenCalledTimes(1);

  reply(account, 201);
  reply(account);
  reply(daily);
  await user.type(screen.getByLabelText('Confirm password'), '3');
  await click('Create account');
  expect(await screen.findByText('Glucose diary')).toBeVisible();
  expect(fetch.mock.calls.slice(1, 3).map(([url]) => url)).toEqual(['/api/auth/register', '/api/auth/login']);
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({
    name: account.name, email: account.email, password: 'testing123'
  });
});

test('failed login displays the API error and keeps the diary private', async () => {
  await signedOut();
  await credentials();
  reply({ error: 'Incorrect email or password.' }, 401);
  await click('Log in');
  expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.');
  expect(screen.queryByText('Glucose diary')).not.toBeInTheDocument();
  expect(button('Log in')).toBeEnabled();
});

test('an existing session opens the diary and logout removes private content', async () => {
  await start();
  expect(screen.getByText(account.name)).toBeVisible();
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await click('Log out');
  expect(await screen.findByText('Welcome back')).toBeVisible();
  expect(requested()).toBe('/api/auth/logout');
  expect(screen.queryByText(account.name)).not.toBeInTheDocument();
});

test('saving the first reading refreshes the summary and replaces Add with Edit', async () => {
  await start({ ...empty, startDate: entry.date, endDate: entry.date });
  expect(screen.getByText(/No readings yet/)).toBeVisible();
  await click('Add Fasting');
  reply(entry, 201);
  reply(daily);
  await user.type(screen.getByRole('spinbutton'), '102{Enter}');
  expect(await screen.findByText('102.0')).toBeVisible();
  expect(button('Edit Fasting')).toBeEnabled();
  expect(requested()).toBe('/api/reports?type=daily&date=2026-10-15');
});

test('date navigation blocks tomorrow and retries a failed day without stale data', async () => {
  await start();
  expect(button('Next day')).toBeDisabled();
  reply({ error: 'Temporarily unavailable' }, 503);
  await click('Previous day');
  expect(await screen.findByRole('alert')).toHaveTextContent('Temporarily unavailable');
  expect(screen.queryByText('102.0')).not.toBeInTheDocument();
  reply({ ...empty, startDate: '2026-10-14', endDate: '2026-10-14' });
  await click('Retry');
  expect(await screen.findByText(/No readings yet/)).toBeVisible();
  expect(requested()).toBe('/api/reports?type=daily&date=2026-10-14');
  reply(daily);
  await click('Next day');
  expect(await screen.findByText('102.0')).toBeVisible();
});

test('daily reports list only recorded slots and have no editing controls', async () => {
  await start();
  reply(daily);
  await click('Reports');
  expect(await screen.findByText('15 Oct 2026')).toBeVisible();
  expect(screen.getByText('Fasting')).toBeVisible();
  expect(screen.queryByText('After lunch')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Edit|Delete|Add/ })).not.toBeInTheDocument();
});

test('previous month uses the selected reference date and handles an empty month', async () => {
  await start();
  reply(daily);
  await click('Reports');
  reply(empty);
  await click('Previous month');
  expect(await screen.findByText(/^1 Sept? – 30 Sept? 2026$/)).toBeVisible();
  expect(requested()).toBe('/api/reports?type=monthly&date=2026-10-15');
  expect(screen.getByText('No readings for this period')).toBeVisible();
  expect(screen.queryByText('Daily average')).not.toBeInTheDocument();
});

function history(readings, page = 1, total = readings.length, totalDays = new Set(readings.map(row => row.date)).size) {
  reply({ readings, pagination: { page, limit: 5, total, totalDays, totalPages: Math.ceil(totalDays / 5) } });
}

async function openMonth() {
  await start();
  reply(daily);
  await click('Reports');
  reply(month);
  await click('Month to date');
  expect(await screen.findByText('1 Oct – 15 Oct 2026')).toBeVisible();
  expect(requested()).toBe('/api/reports?type=mtd&date=2026-10-15');
}

test('history requests five dates per page and keeps partially filled days together', async () => {
  await start();
  const slots = ['fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
  const rows = Array.from({ length: 20 }, (_, i) => ({
    ...entry, id: i + 1, slot: slots[i % 4], date: '2026-10-' + (15 - Math.floor(i / 4))
  }));
  history(rows.slice(0, 17), 1, 21, 6);
  await click('History');
  expect(await screen.findByText('Days 1–5 of 6 · 21 readings')).toBeVisible();
  expect(screen.getAllByRole('article')).toHaveLength(5);
  expect(button('Previous')).toBeDisabled();
  history(slots.map(slot => ({ ...entry, slot, date: '2026-10-10' })), 2, 21, 6);
  await click('Next');
  expect(await screen.findByText('Day 6 of 6 · 21 readings')).toBeVisible();
  expect(requested()).toBe('/api/readings?page=2&limit=5&groupBy=date');
  expect(button('Next')).toBeDisabled();
  expect(screen.getAllByRole('article')).toHaveLength(1);
});

test('View readings passes the report bounds and Show all removes both filters', async () => {
  await openMonth();
  history([entry]);
  await click(/View readings/);
  expect(await screen.findByText('1 Oct 2026 – 15 Oct 2026')).toBeVisible();
  const query = new URL(requested(), 'http://localhost').searchParams;
  expect(query.get('startDate')).toBe(month.startDate);
  expect(query.get('endDate')).toBe(month.endDate);
  history([entry, { ...entry, date: '2026-09-30' }]);
  await click('Show all readings');
  expect(await screen.findByText('2 readings')).toBeVisible();
  expect(requested()).toBe('/api/readings?page=1&limit=5&groupBy=date');
  expect(screen.queryByText('Show all readings')).not.toBeInTheDocument();
});

test('opening a historical day preserves the monthly report and its reference date', async () => {
  await openMonth();
  const older = { ...entry, date: '2026-10-14' };
  history([older]);
  await click('History');
  reply({ ...daily, startDate: older.date, endDate: older.date, readings: [older] });
  await click(/Open diary for/);
  expect(screen.getByLabelText('Reading date')).toHaveValue(older.date);
  reply(month);
  await click('Reports');
  expect(await screen.findByText('1 Oct – 15 Oct 2026')).toBeVisible();
  expect(button('Month to date')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByLabelText('Reading date')).toHaveValue(entry.date);
});

test('the chart averages each day and breaks its line across missing days', async () => {
  render(<GlucoseTrend days={{
    '2026-10-01': { fasting: 100, after_lunch: 121 },
    '2026-10-02': { fasting: 115 },
    '2026-10-04': { fasting: 90 }
  }} />);
  expect(screen.getByRole('status')).toHaveTextContent('4 Oct · 90.0 mg/dl');
  await click('1 Oct, 110.5 mg/dl');
  expect(screen.getByRole('status')).toHaveTextContent('1 Oct · 110.5 mg/dl');
  const path = screen.getByRole('group').querySelector('path').getAttribute('d');
  // Move to day 1, draw to day 2, then move without drawing to day 4.
  expect(path.match(/[ML]/g)).toEqual(['M', 'L', 'M']);
});

test('invalid dates block saving against the previously selected day', async () => {
  await start();
  const date = screen.getByLabelText('Reading date');
  fireEvent.change(date, { target: { value: '2026-10-16' } });
  expect(screen.getByRole('alert')).toHaveTextContent('Date cannot be in the future.');
  expect(screen.queryByText('Daily readings')).not.toBeInTheDocument();
  reply(empty);
  fireEvent.change(date, { target: { value: '2026-10-14' } });
  await screen.findByText(/No readings yet/);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('a network failure allows retry and session expiry explains why login is needed', async () => {
  await start();
  fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await click('History');
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach Sweety');
  reply({ error: 'Please log in.' }, 401);
  await click('Retry');
  expect(await screen.findByText('Welcome back')).toBeVisible();
  expect(screen.getByRole('alert')).toHaveTextContent('Your session expired');
});
