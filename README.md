# Sweety

Sweety is a blood glucose diary built with React, Node.js, Express and PostgreSQL. Each user can record up to four readings a day, review past entries and compare daily and monthly summaries.

## Try the demo

After running the seed command in either setup below, sign in with `demo@sweety.example` and `SweetyDemo26!`. These credentials are public. Use fictional data only.

1. In **Diary**, add a reading to an open slot. Edit its value and check how the daily average changes.
2. In **Reports**, select **Month to date** or **Previous month**. Select a point on the chart to see that day's average.
3. Choose **View readings** to open **History** for the report dates. **Open diary** takes you to a specific day. Returning to Reports restores the previous selection.

The seed uses the current and previous calendar months. It leaves gaps in the chart and two slots open today on the first run. Rerunning fills missing sample slots, including deleted ones, without overwriting saved values. If the email belongs to an account with a different password, the script stops.

## Screenshots

| Glucose diary | Month-to-date report |
| --- | --- |
| ![Daily summary and readings by time slot](screenshots/03-diary.jpg) | ![Month-to-date summary and daily average chart](screenshots/06-month-to-date.jpg) |

<details>
<summary>View the other six screenshots</summary>

| Login | Sign up |
| --- | --- |
| ![Login form](screenshots/01-login.jpg) | ![Account registration form](screenshots/02-signup.jpg) |

| Input validation | Daily report |
| --- | --- |
| ![Error for a reading below 40 mg/dl](screenshots/04-validation.jpg) | ![Daily statistics and individual readings](screenshots/05-daily-report.jpg) |

| Previous month | Reading history |
| --- | --- |
| ![Previous calendar month's glucose trend](screenshots/07-previous-month.jpg) | ![Reading history grouped by date](screenshots/08-history.jpg) |

</details>

## Run with Docker Compose

For a local demo, use Docker with Compose v2 or newer and Linux containers. This option builds React and serves it through Express. PostgreSQL runs on the internal Compose network with its own data volume. You can skip the local installation steps below.

1. Copy [the Compose template](.env.example) to `.env` in the repository root. This is separate from `server/.env`.
2. Set `POSTGRES_PASSWORD`, `APP_DB_PASSWORD` and `JWT_SECRET` to three different random hex strings. In PowerShell, run `[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')` three times. Keep both database passwords unchanged when reusing the volume.
3. Run the following from the repository root.

```powershell
docker compose up --build -d
docker compose logs -f app
```

Once Express reports that it is listening, press Ctrl+C to exit the log viewer. The containers keep running. To add the optional demo account, run `docker compose exec app node database/seed.js`.

On a fresh volume, PostgreSQL runs [init-role.sql](server/database/init-role.sql) to create the non-superuser `sweety_app` role. Existing volumes from the earlier Compose configuration need that role and table permissions provisioned before upgrading. Back up existing data first.

Open [Sweety on port 8080](http://127.0.0.1:8080). Run `docker compose down` to stop the app and database. The named volume retains readings between runs. This setup is intended for local evaluation over HTTP.

## Run locally

Use Node.js 24, npm and PostgreSQL 18. Start from the repository root. The commands below use PowerShell.

### 1. Create the database

In pgAdmin, create an empty database named `sweety`. Alternatively, run `createdb -U postgres sweety` if PostgreSQL tools are on your PATH. Use an account that can create tables in the database.

### 2. Configure and start the API

```powershell
cd server
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Edit `server/.env` using [the server template](server/.env.example).

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection URL for the database above. Replace the username and password and URL-encode any special characters in them. |
| `JWT_SECRET` | Paste the random value printed by the Node command. Use at least 32 random characters. Keep this private. |
| `PORT` | Keep `3000` for the default Vite proxy. |
| `HOST` | Defaults to `127.0.0.1` for local development. Compose sets the container host separately. |
| `NODE_ENV` | Use `development` locally. Production mode requires HTTPS cookies and disables demo seeding. |

```powershell
npm run db:setup
npm run seed
npm run dev
```

The setup command creates the tables in [schema.sql](server/database/schema.sql). Skip the seed command if you want an empty diary. Keep the API running on port 3000.

### 3. Start the client

In a second terminal at the repository root, run the following commands.

```powershell
cd client
npm ci
npm run dev
```

Open the URL printed by Vite, usually [localhost:5173](http://localhost:5173). Vite forwards `/api` requests to Express. Run `npm run build` in `client/` to build the React app.

## Tests

Run `npm test` or `npm run test:coverage` in each directory after installing its dependencies.

| Directory | What runs | Requirements |
| --- | --- | --- |
| `server/` | Node integration tests for authentication, ownership, reading validation, date ranges and pagination | PostgreSQL and `server/.env`. Tests use connection-local temporary tables and need the TEMPORARY privilege. |
| `client/` | Vitest and React Testing Library tests for user workflows, forms, history and charts | HTTP responses are simulated. No running API or database is needed. |

Frontend coverage includes all application JavaScript and JSX under `client/src` and the shared diary rules. Open `client/coverage/index.html` for the detailed report. Backend coverage includes loaded modules under `server/src` and shared rules. The tests start Express directly, so they skip the standalone startup file.

## API

Send JSON and retain the HTTP-only session cookie returned at login. The API derives the user ID from the signed token and scopes reading queries to that user.

| Method and path | Purpose |
| --- | --- |
| `POST /api/auth/register` | Register with name, email and password. Passwords are hashed with bcrypt. |
| `POST /api/auth/login` | Sign in with email and password. |
| `GET /api/auth/me` · `POST /api/auth/logout` | Restore or end the browser session. |
| `GET /api/readings?date=2026-10-15` | List one day's readings in slot order. |
| `GET /api/readings?page=1&limit=20` | List individual readings, newest date first. The maximum limit is 100. |
| `GET /api/readings?page=1&limit=5&groupBy=date` | Return five dates with all their readings. Add `startDate` and `endDate` for an inclusive range. |
| `POST /api/readings` · `PUT /api/readings/:id` | Create or update a reading using the body below. |
| `DELETE /api/readings/:id` | Delete a reading belonging to the signed-in user. |
| `GET /api/reports?date=2026-10-15&type=mtd` | Return the date range, summary and readings. |

```json
{ "date": "2026-10-15", "slot": "fasting", "value": 104 }
```

## Notes

- This is a single-server assessment app for fictional data. Active session IDs are kept in memory. Logout invalidates that session, and restarting the API signs everyone out. A multi-instance deployment would need a shared session store.
- Registration and login share a limit of 15 failed attempts per IP in 15 minutes. The development proxy can make local requests share an IP.
- The browser, API and seed script use [shared diary rules](shared/diary.mjs). Keep the database constraints in sync if the slot list or glucose limits change.

- Dates follow the Asia/Kolkata calendar. Future dates are rejected. Values must be whole numbers from 40 to 600 mg/dl.
- PostgreSQL limits slots to `fasting`, `after_breakfast`, `after_lunch` and `after_dinner`. A unique constraint on user, date and slot prevents duplicate entries, including simultaneous submissions.
- For 15 October 2026, `daily` covers 15 October, `mtd` covers 1–15 October and `monthly` covers 1–30 September.
- Each report counts every recorded value and rounds the average to one decimal place. The chart averages each day separately. Missing dates appear as gaps. Empty reports return zero readings and null statistics.
- History paginates by date to keep a day's readings together. The API also supports pagination by individual reading.
- With more time, I would add password recovery and let users select their own time zone.
