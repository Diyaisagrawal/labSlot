# LabSlot

A MERN application for booking shared labs and equipment (GPU workstations, 3D printers, project rooms).

- **Repository:** https://github.com/Diyaisagrawal/labSlot

**Problem:** shared resources are often booked through paper registers or chat messages, which leads to clashes and no clear view of what is free. LabSlot shows availability by the hour and makes double-booking impossible at the database level.

## Features

- Register and sign in (JWT sessions, hashed passwords)
- Hour-by-hour availability grid for each resource
- Book 1–3 continuous hours with a stated purpose
- View, edit and cancel your upcoming bookings
- Change password (signs out other sessions)
- Admins add and delete resources (and can cancel any booking through the API)
- Rules: 09:00–18:00, up to 14 days ahead, 4 hours per user per day, no past slots

## Technologies

| Layer | Tools |
|---|---|
| Frontend | React, Vite |
| Backend | Node.js, Express 5, Zod, JWT, bcryptjs, cookie-parser, Helmet, express-rate-limit |
| Database | MongoDB with Mongoose |
| Testing | node:test, Supertest, Vitest, Testing Library, mongodb-memory-server, GitHub Actions |

## Architecture

```
React (client/)  --fetch /api-->  Express (server/)  --Mongoose-->  MongoDB
                                  route -> auth -> validate -> rules -> model
```

```
client/src/  api/ (fetch wrapper)  context/ (session)  pages/  components/
server/src/  config/  models/  routes/  middleware/  utils/ (rules, schemas, time)
server/tests/  rules.test.js (unit)  api.test.js (integration)
```

### Data model

| Collection | Fields |
|---|---|
| users | name, email (unique), passwordHash, role, tokenVersion |
| resources | name (unique), location, description |
| bookings | user, resource, date, hours[], quota[], purpose |

### Key design decision: preventing double-booking

"Check if free, then insert" fails when two requests arrive together: both see a free slot. Instead, each booking stores its hours as an array, and `bookings` has a unique index on `{ resource, date, hours }`. MongoDB indexes every array element, so a second booking sharing any hour is rejected atomically, and the API returns `409 Conflict`.

The daily limit uses the same idea: each user has four numbered tokens per date (`quota`), under a unique index on `{ user, date, quota }`, so parallel requests cannot exceed it.

### Sessions

The JWT is stored in an `httpOnly`, `SameSite=Strict` cookie (`Secure` when `NODE_ENV=production`), so page scripts cannot read it.

### API

| Method | Path | Access |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | Public |
| POST | /api/auth/logout | Public |
| GET | /api/auth/me | Signed in |
| POST | /api/auth/password | Signed in |
| GET | /api/resources | Signed in |
| GET | /api/resources/:id/availability?date= | Signed in |
| POST / DELETE | /api/resources, /api/resources/:id | Admin |
| GET | /api/bookings/mine | Signed in |
| POST | /api/bookings | Signed in |
| PATCH / DELETE | /api/bookings/:id | Owner or admin |
| GET | /api/health | Public |

## Setup

Requirements: Node.js 22.9+ and MongoDB. Use any one of: a local MongoDB install, MongoDB Atlas (free cloud), or Docker (`docker compose up -d`).

```bash
git clone https://github.com/Diyaisagrawal/labSlot.git
cd labslot
npm run install:all
```

Create the environment file:

```bash
# macOS / Linux
cp server/.env.example server/.env
```
```powershell
# Windows PowerShell
Copy-Item server/.env.example server/.env
```

Edit `server/.env`:
- `JWT_SECRET`: at least 32 characters (generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
- `MONGODB_URI`: `mongodb://127.0.0.1:27017/labslot` for a local MongoDB, or your Atlas connection string
- `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ characters): the first admin account

Then create the admin account and sample resources:

```bash
npm run seed
```

## Run

```bash
npm run dev:server   # terminal 1: API on http://localhost:5000
npm run dev:client   # terminal 2: app on http://localhost:5173
```

Open **http://localhost:5173**. Port 5000 serves the API only (check http://localhost:5000/api/health). Sign in with the admin credentials from your `.env`, or register a student account.

Single-server production build: `npm run build && npm start`, then open http://localhost:5000.

## Testing

```bash
npm test
```

Expected: 20 backend tests and 3 frontend tests pass.

By default the backend tests download a temporary MongoDB. To use your own, set `TEST_MONGODB_URI` to a database whose name ends in `_test` (the suite drops it):

```powershell
# Windows PowerShell
$env:TEST_MONGODB_URI="mongodb://127.0.0.1:27017/labslot_test"
npm test
```
```bash
# macOS / Linux
TEST_MONGODB_URI=mongodb://127.0.0.1:27017/labslot_test npm test
```

Covered: validation, authentication, admin permissions, overlap and simultaneous booking, daily limit (also in parallel), booking edits, password change, ownership, cascade delete, error responses, slot selection and the slot grid.

## Screenshots

| Sign in | Booking |
|---|---|
| ![Sign in](docs/screenshots/sign-in.png) | ![Booking](docs/screenshots/booking.png) |

| Conflict handling | Admin |
|---|---|
| ![Conflict](docs/screenshots/conflict.png) | ![Admin](docs/screenshots/admin.png) |

## Bugs found and fixed

- **Date reset after cancelling:** cancelling a booking sent the calendar back to today, because changing the component `key` remounted it. Fixed by reloading slots through a `refreshKey` prop instead.
- **Daily limit could be exceeded:** the limit was checked before inserting, so parallel requests could pass together. Fixed with numbered `quota` tokens under a unique index, and a test that sends two simultaneous requests.
- **Stale error message:** a conflict error stayed on screen after the next successful action. Fixed by clearing the message whenever the date or resource changes.

## Known limitations

- No email verification or forgotten-password reset (both need an email service).
- One campus time zone only.

## AI development experience

I used the Code0 VS Code extension to understand, extend, test and debug it. I reviewed every change before keeping it and can explain each part.

| # | Task | How Code0 helped | What I verified independently | Outcome |
|---|---|---|---|---|
| 1 | **Understand the code:** trace a booking from the Book button to the MongoDB write | Read the client and server files and listed each file and function in order, including both unique-index guards | Followed every step in my editor. Code0 missed `requireAuth`, the time-window check and the Vite proxy, and said the retry loop runs `maxHoursPerDay` times when it runs one more | I can explain the full request path and how the indexes stop double-booking |
| 2 | **Testing:** add a test that cancelling a booking that already started returns 400 | Generated a first draft of the test | The draft was wrong: it cancelled as a non-owner (which returns 404, not 400) and never created a started booking. It also overwrote my test file, so I restored it from Git. I rewrote the test to insert a past booking directly, then removed the `started` check to confirm the test fails | A working regression test, and a rule to run and mutation-check AI-generated tests |
| 3 | **API development:** add `PATCH /api/resources/:id` so admins can edit a resource | Planned the work, then wrote the route, a partial-update Zod schema and 6 tests (403, partial update, 409, 400, 404) | Read the diff line by line and ran the suite against my local MongoDB (confirm). Checked that it used an explicit schema, because `.partial()` would have wiped the description. Removed `requireAdmin` to confirm the 403 test fails (confirm). Code0 had not run the tests itself | Admin edit endpoint with validation and tests |
| 4 | **Debugging:** check whether parallel requests can exceed the daily booking limit | Analysed `saveBooking.js` and `Booking.js` and explained three layers that stop it: a re-read check, fixed token allocation and a unique index | Confirmed in the code. Added a stress test with 6 parallel bookings, then commented out the `{ user, date, quota }` unique index and saw the test fail (confirm) | The limit is enforced by the database, and a test proves it |

**Reflection:** Code0 was fastest at reading unfamiliar code and drafting boilerplate. It was least reliable when asked to write tests: twice it claimed code "will pass" without running it, and once it overwrote a file. I ran the tests myself and used mutation checks (breaking the code on purpose and confirming the test fails) to check its work. Git history and small, reviewed diffs made its mistakes easy to catch.