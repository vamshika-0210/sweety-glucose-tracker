# Sweety

Sweety records up to four blood glucose readings per day. The Express API stores readings in PostgreSQL. The React client supports signup, login and a daily diary with date navigation, glucose summaries and entry by time slot.

## Run the API

Tested with Node.js 24 and PostgreSQL 18. Start PostgreSQL and create an empty database with `createdb sweety` or use pgAdmin.

From the repository root, run these PowerShell commands.

```powershell
cd server
npm ci
Copy-Item .env.example .env
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Set JWT_SECRET in .env to the generated value and update DATABASE_URL with your PostgreSQL credentials. Keep .env private. Skip the copy step if already configured.

```powershell
npm run db:setup
npm test
npm run dev
```

The API defaults to http://localhost:3000/api. Use `npm start` to run without file watching. Tests use temporary tables on a single connection. PostgreSQL removes them on disconnect. The test user needs TEMPORARY on the database (normally enabled by default).

## Demo account

After creating the tables, run `npm run seed` from `server/` against a local development database. Sign in with `demo@sweety.example` and `SweetyDemo26!`. These public demo credentials are for fictional data only.

The script adds sample readings for the previous calendar month and the current month through today (India time). It leaves some days blank and two slots open today on a fresh seed. Try adding a reading, comparing monthly reports and paging through History.

Rerunning fills missing sample slots, including deleted samples, without overwriting saved values. If the demo email has a different password, the script stops without changing the account.

## Run the React client

Keep the API running on port 3000. Open another terminal at the repository root.

```powershell
cd client
npm ci
npm run dev
```

Open the local URL printed by Vite. Requests to `/api` go to Express through the Vite development proxy. Run `npm run build` to create a production build.

### Frontend tests

From `client/`, run `npm test` or `npm run test:coverage`. React Testing Library exercises authentication, the diary, reading forms, reports, history and the chart with the real request helper and simulated HTTP responses. No running server or database is needed. Coverage includes all application JS and JSX under `client/src`, including files the tests never import. Open `client/coverage/index.html` to inspect the results.

For backend coverage, run `npm run test:coverage` from `server/` with PostgreSQL running. Node reports loaded modules under `server/src`. The tests start Express directly, so the standalone startup file is outside this report.

## API

Send JSON and retain the session cookie after login.

- POST /api/auth/register accepts name, email and password. Use at least eight characters and at most 72 UTF-8 bytes.
- POST /api/auth/login accepts email and password. GET /api/auth/me returns the current user. POST /api/auth/logout clears the cookie.
- GET /api/readings?page=1&limit=20 returns the signed-in user's history, newest dates first and fasting through dinner within each day. Page defaults to 1 and limit to 20 (maximum 100). The response includes a readings array and pagination with page, limit, total and totalPages. Pages beyond the last return an empty array. Add a date to paginate a single day, or use startDate and endDate together for an inclusive range. Monthly reports link to History with this range applied.
- GET /api/readings?page=1&limit=5&groupBy=date returns every slot for up to five dates with readings. In this mode total counts readings, totalDays counts dates and totalPages is based on dates.
- GET /api/readings?date=2026-10-15 lists the day's entries in slot order.
- POST /api/readings and PUT /api/readings/:id accept a complete reading such as `{"date":"2026-10-15","slot":"fasting","value":104}`.
- DELETE /api/readings/:id removes one entry.
- GET /api/reports?date=2026-10-15&type=mtd returns the range, summary and readings. Supported types are daily, mtd and monthly.

## Notes

Dates use the Asia/Kolkata calendar. The four slots are fasting, after_breakfast, after_lunch and after_dinner. Each accepts one whole number from 40 to 600 mg/dl per user per day.

Month-to-date includes the selected day. Monthly covers the previous calendar month. Empty reports return a count of zero and null statistics. Reports calculate the summary from the same rows returned to the client, at most 124 per month.

With more time I would add user-specific time zones and password recovery.
