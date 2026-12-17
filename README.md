# Sweety

Sweety records up to four blood glucose readings per day. The Express API stores readings in PostgreSQL. The React client is planned for the next stage.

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

## API

Send JSON and retain the session cookie after login.

- POST /api/auth/register accepts name, email and password. Use at least eight characters and at most 72 UTF-8 bytes.
- POST /api/auth/login accepts email and password. GET /api/auth/me returns the current user. POST /api/auth/logout clears the cookie.
- GET /api/readings?date=2026-10-15 lists the day's entries in slot order.
- POST /api/readings and PUT /api/readings/:id accept a complete reading such as `{"date":"2026-10-15","slot":"fasting","value":104}`.
- DELETE /api/readings/:id removes one entry.
- GET /api/reports?date=2026-10-15&type=mtd returns the range, summary and readings. Supported types are daily, mtd and monthly.

## Notes

Dates use the Asia/Kolkata calendar. The four slots are fasting, after_breakfast, after_lunch and after_dinner. Each accepts one whole number from 40 to 600 mg/dl per user per day.

Month-to-date includes the selected day. Monthly covers the previous calendar month. Empty reports return a count of zero and null statistics. Reports calculate the summary from the same rows returned to the client, at most 124 per month.

With more time I would add user-specific time zones and password recovery.
