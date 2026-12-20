# Fodder Sense

**Adaptive, water-efficient IoT indoor hydroponic fodder cultivation system** — a serverless
dashboard + API that monitors a grow room, waters on an adaptive schedule, enforces pump safety
limits, tracks tray growth, and shows how much water you save against traditional flood
irrigation.

Built with **Supabase Postgres, Express (Node.js), React (Vite), Tailwind CSS, and an ESP32
firmware sketch**. It deploys as a **single Vercel project** (API + dashboard on the same
origin), starts from a completely **empty database** (no sample data of any kind), and runs
without long-lived servers, timers, or WebSockets.

---

## Table of contents

- [Highlights](#highlights)
- [Pages](#pages)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Quick start (local development)](#quick-start-local-development)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Automation on serverless](#automation-on-serverless)
- [How the adaptive watering engine works](#how-the-adaptive-watering-engine-works)
- [Water savings analytics](#water-savings-analytics)
- [Trays & growth cycles](#trays--growth-cycles)
- [ESP32 hardware & firmware](#esp32-hardware--firmware)
- [API & Postman](#api--postman)
- [Testing](#testing)
- [Deploying to Vercel + Supabase](#deploying-to-vercel--supabase)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)

---

## Highlights

- **Real-time monitoring** — temperature, humidity, tank water level, pump state and sensor health
  are polled from the REST API every 8 seconds (pausing when the tab is hidden) so charts, cards
  and counters update live without a refresh.
- **Adaptive watering engine** — skips misting on humid days, boosts duration on hot afternoons,
  and hard-stops the pump on low water, max runtime, system disable, sensor-offline timeout, or
  manual override. Every decision is logged.
- **Serverless by design** — no long-running Express process, no background timers, no Socket.io.
  Automation, safety cut-offs and schedules are evaluated on device heartbeats, on reading ingest,
  and by a daily Vercel Cron maintenance endpoint.
- **Pump control** — Automatic (schedules + adaptive rules) and Manual modes, manual ON/OFF with a
  safety-capped runtime, and a full pump activity log.
- **Tray growth tracking** — two physical tray slots from soaking → germination → sprouting →
  growing → ready, with progress, countdowns, harvest recording, yield, and cycle history. Rows
  are created lazily the first time an operator edits a tray or starts a cycle.
- **Water analytics** — today / week / month / all-time consumption vs. a configurable traditional
  baseline, daily comparison chart (7/14/30 days), searchable and date-filtered records, and CSV
  export.
- **Alerts** — in-app notifications with live toasts, unread/critical counts, filters, mark read /
  mark all read / delete / clear all, optional SMTP email delivery, and a public contact form that
  lands in the admin's notifications.
- **Auth & roles** — JWT auth with bcrypt password hashing, `admin` and `farmer` roles, profile
  edit, password change, and admin-only user management (create, enable/disable, change role).
- **Safety-by-default IoT API** — device endpoints use a hashed API key (`x-api-key`); readings
  are validated with Zod; commands are queued and acknowledged; keys can be rotated by an admin
  and the raw key is shown only once.
- **Empty-database boot** — the schema is applied automatically on first boot (or via
  `npm run db:push`), and the **first admin account** (plus optionally the **first controller**) is
  created from environment variables only while the corresponding table is empty. Nothing else is
  seeded — no demo users, trays, readings, schedules, or alerts.
- **Farmer-friendly UI** — mobile-first with bottom navigation and a "More" drawer, green/earthy
  palette, light/dark themes, English/Tamil toggle, skeletons, empty/error states, ARIA labels,
  keyboard-friendly modals, and colour-coded status badges.

## Pages

| Route           | Access        | Description                                                                 |
| --------------- | ------------- | --------------------------------------------------------------------------- |
| `/`             | authenticated | Dashboard: system status, sensor cards, pump card, tray progress, recent alerts |
| `/growth`       | authenticated | Trays, stages, start new cycle, record harvest, cycle history               |
| `/automation`   | authenticated | System switch, Auto/Manual mode, manual pump control, schedules, pump log   |
| `/sensors`      | authenticated | Temperature/humidity trend charts (1h/6h/24h/7d), water gauge, sensor health |
| `/water`        | authenticated | Water savings hero, period cards, daily comparison chart, records table, CSV export |
| `/notifications`| authenticated | Alert counts, filters, mark read/all read, delete/clear, pagination         |
| `/settings`     | authenticated | Farm details, modes, thresholds, water calibration, email alerts            |
| `/profile`      | authenticated | Update name/phone/language/avatar, change password                          |
| `/register`     | admin only    | User management: create accounts, enable/disable, change role               |
| `/about`        | public        | Product story, architecture, adaptive rules, growth timeline, tech, contact form |
| `/login`        | public        | Sign in                                                                     |
| `*`             | public        | Friendly 404 page                                                           |

## Architecture

```
┌──────────────────────┐        HTTPS / Wi-Fi         ┌──────────────────────────────────────────┐
│  ESP32 Field Unit    │  POST /api/device/readings   │        Vercel Serverless Function         │
│  DHT22 (temp/hum)    │  GET  /api/device/commands   │        api/index.js → Express app         │
│  HC-SR04 (tank)      │  POST .../commands/:id/ack   │  Helmet · CORS · CSP · rate limits · Zod  │
│  5V relay + pump     │ ───────────────────────────► │  JWT auth · hashed device API keys        │
└──────────────────────┘                              │                                           │
          ▲                                           │  Controllers / Services                   │
          │  queued pump commands + safety limits     │   ├─ Automation & safety engine           │
          └────────────────────────────────────────── │   ├─ Water analytics                      │
                                                      │   ├─ Notification + optional SMTP email   │
┌──────────────────────┐        REST (JWT) + polling  │   └─ Settings service                     │
│  React Dashboard     │ ◄───────────────────────────► │                 │                         │
│  Vite · Tailwind     │   GET /api/sensors/latest     │                 ▼                         │
│  Recharts · Framer   │   (every 8s, visibility-aware)│      Supabase Postgres (pg Pool)          │
│  Mobile-first PWA UI │                               │  users · devices · settings · trays       │
└──────────────────────┘                               │  cycles · schedules · readings ·          │
                                                       │  water usage · pump logs · alerts         │
                                                       └──────────────────────────────────────────┘
                                                                    ▲
                                                       Vercel Cron  │  GET /api/cron (daily)
                                                       prunes old readings/notifications
                                                       + runs one automation tick
```

**Telemetry flow:** the ESP32 pushes a reading → Zod validates it → the reading is stored and
device status updated → immediate alert/cut-off logic runs (low water, temperature, sensor fault,
safety pump stop) → an automation tick runs → the dashboard sees the new data on its next poll.

**Telemetry is never simulated.** Every reading in the database comes from a registered controller
(or from an explicit `POST /api/device/readings` call with a valid `x-api-key`).

## Tech stack

| Layer     | Tools |
| --------- | ----- |
| Frontend  | React 18, Vite 6, React Router 6, Tailwind CSS 3, Recharts, Framer Motion, Lucide React, Axios |
| Backend   | Node.js ≥ 20, Express 4, `pg` (node-postgres), JWT (`jsonwebtoken`), bcryptjs, Zod, Helmet, CORS, express-rate-limit, Morgan, Nodemailer, dotenv |
| Database  | Supabase Postgres (any PostgreSQL 14+ works; `supabase/schema.sql` is the source of truth) |
| Hosting   | Vercel serverless function + static build + Vercel Cron |
| Hardware  | ESP32 DevKit v1, DHT22, HC-SR04, 5V relay module + 12V mist pump (Arduino sketch in `firmware/`) |
| Docs      | `docs/API.md`, Postman collection in `postman/`, `supabase/README.md` |

## Project structure

```
uthiran/
├─ api/
│  └─ index.js                    Vercel Functions entry — re-exports the Express app
├─ client/                        React + Vite dashboard
│  ├─ src/
│  │  ├─ api/client.js            Axios instance + JWT interceptor + friendly errors
│  │  ├─ context/                 Auth, Socket (polling context), Theme, Language (EN/TA), Toast
│  │  ├─ components/
│  │  │  ├─ layout/               AppShell, sidebar, mobile bottom nav + More drawer, header
│  │  │  ├─ ui/                   Card, Badge, Button, Toggle, Modal, ConfirmDialog, Skeleton, EmptyState, Toasts, PageHeader
│  │  │  ├─ dashboard/            Sensor cards, status banner, trays, alerts widgets
│  │  │  ├─ automation/           Pump control, schedule manager, pump log
│  │  │  ├─ sensors/              WaterGauge, charts
│  │  │  ├─ growth/               PlantStageIllustration, stage helpers
│  │  │  └─ about/                ArchitectureFlow
│  │  ├─ pages/                   Dashboard, Growth, Automation, Sensors, Water, Notifications, Settings, Profile, Register, Login, About, NotFound
│  │  └─ utils/                   formatters, growth stages, i18n dictionary
│  ├─ .env.example
│  └─ vite.config.js
├─ server/                        Express API (also invoked by Vercel via api/index.js)
│  ├─ src/
│  │  ├─ app.js                   Express app (CORS, CSP, health, static client/dist)
│  │  ├─ server.js                Local listener only (not used on Vercel)
│  │  ├─ bootstrap.js             Schema auto-apply + env-only first admin/device bootstrap
│  │  ├─ config/                  env validation (Zod), pg Pool, defaults
│  │  ├─ controllers/             auth, sensors, trays, automation, schedules, water, notifications, settings, device, contact, cron
│  │  ├─ routes/                  route definitions under /api
│  │  ├─ middleware/              auth (JWT + roles + cron), deviceAuth (hashed x-api-key), validate (Zod), rateLimiters, errorHandler
│  │  ├─ services/                automationService, waterService, notificationService, emailService, settingsService
│  │  ├─ validators/schemas.js    all Zod request schemas
│  │  └─ utils/                   ApiError, asyncHandler, crypto, csv, date, logger, serialize
│  ├─ scripts/                    setup-db.js, smoke-test.js
│  └─ .env.example
├─ supabase/
│  ├─ schema.sql                  Idempotent Postgres schema (11 tables, empty — no seed rows)
│  └─ README.md                   Schema overview & how to apply it
├─ firmware/fodder_sense_esp32/
│  ├─ fodder_sense_esp32.ino      ESP32 sketch (telemetry push, command poll, ack, local failsafes)
│  └─ config.example.h            copy to config.h (Wi-Fi, API URL/key, pins, tank geometry)
├─ docs/API.md                    full REST reference
├─ postman/Fodder-Sense.postman_collection.json
├─ vercel.json                    install/build commands, function bundle, rewrite, daily cron
├─ package.json                   convenience scripts
└─ README.md
```

## Quick start (local development)

**Prerequisites:** Node.js 20 or newer, npm, and a PostgreSQL database — either a Supabase project
(free tier is enough) or a local PostgreSQL 14+ instance.

```bash
# 1) Install dependencies (server + client)
npm run install:all

# 2) Configure environment
#    Copy the templates and fill in DATABASE_URL + first-boot admin credentials.
cp server/.env.example server/.env      # Windows: copy server\.env.example server\.env
cp client/.env.example client/.env      # Windows: copy client\.env.example client\.env
```

Edit `server/.env`:

```ini
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/fodder_sense
JWT_SECRET=<any random string, at least 32 chars in production>

# First-boot admin — created only while the users table is empty
ADMIN_NAME=Farm Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=ChangeThis@12345
```

Continue:

```bash
# 3) Apply the schema now (optional — it is also applied automatically on first boot)
npm run db:push

# 4) Start the API (terminal 1)
npm run dev:server          # http://localhost:5050

# 5) Start the dashboard (terminal 2)
npm run dev:client          # http://localhost:5173 (or the next free port Vite prints)
```

Open the URL Vite prints and sign in with the `ADMIN_EMAIL` / `ADMIN_PASSWORD` you configured.
There are **no default/demo accounts** — the admin exists only because you set those env vars
before the `users` table had any rows.

Next steps after first login:

1. Register your first controller from **Automation / Device** (or `POST /api/device/register`) and
   save the returned `apiKey` — it is shown once.
2. Put that key and the API base URL into the ESP32 `config.h` (see
   [ESP32 hardware & firmware](#esp32-hardware--firmware)).
3. Optionally create farmer accounts at `/register`.

### One-service production-style run

```bash
npm run build:client        # builds client/dist
npm start                   # Express serves the API and the built React app on port 5050
```

When Express serves `client/dist`, leave `VITE_API_URL` empty so the dashboard calls the same
origin (`/api`).

## Configuration

All templates are checked in: [`server/.env.example`](server/.env.example) and
[`client/.env.example`](client/.env.example). Never commit `.env` files or `config.h` (they are
git-ignored).

### Server (`server/.env`, and Vercel Project Settings → Environment Variables)

| Variable | Default | Purpose |
| -------- | ------- | ------- |
| `DATABASE_URL` | *(required)* | Supabase Postgres connection string (recommended: the **pooled** / Supavisor string on port `6543` for serverless). `POSTGRES_URL` and `SUPABASE_DB_URL` are accepted as fallbacks. |
| `DB_SSL` | auto | Auto-enabled for any non-localhost host; set `true`/`false` to force. |
| `DB_POOL_MAX` | `3` in production, `10` otherwise | Max pool connections per instance. |
| `DB_AUTO_MIGRATE` | `true` | Apply `supabase/schema.sql` automatically when `public.users` does not exist yet. |
| `NODE_ENV` | `development` | `development`, `test`, or `production` (strict JWT secret rules, production rate limits / CSP). Vercel sets this automatically. |
| `PORT` | `5050` | Local API port (ignored on Vercel). |
| `CLIENT_URL` | empty | Optional comma-separated list of extra browser origins allowed by CORS. Same-origin requests always work. |
| `JWT_SECRET` | dev placeholder | **Must be a random string of at least 32 characters in production** (the server refuses to start otherwise). |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime. |
| `ADMIN_NAME` | `Farm Admin` | Name for the first-boot admin. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | empty | **First-boot admin bootstrap.** Set both (password ≥ 8 chars) or neither. Used only while `users` is empty. |
| `BOOTSTRAP_DEVICE_ID` / `BOOTSTRAP_DEVICE_API_KEY` | empty | Optional **first-boot controller bootstrap.** Set both or neither. Used only while `devices` is empty; you can instead register a device from the dashboard/API after first login. |
| `CRON_SECRET` | empty | Shared secret that Vercel Cron sends as `Authorization: Bearer <CRON_SECRET>` for `/api/cron`. Admins can also call it with a JWT. |
| `SENSOR_READING_TTL_DAYS` | `30` | Readings older than this are pruned by the cron job. |
| `NOTIFICATION_TTL_DAYS` | `90` | Notifications older than this are pruned by the cron job. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | empty / `587` / `false` | Optional Nodemailer transport. Leave `SMTP_HOST` empty to disable email (in-app alerts still work). |
| `ALERT_EMAIL_TO` | empty | Default alert recipient. |

### Client (`client/.env`)

| Variable | Example | Purpose |
| -------- | ------- | ------- |
| `VITE_API_URL` | *(empty)* | REST base URL. Leave empty to use the same-origin `/api` path (recommended for Vercel and the Vite dev proxy). |
| `VITE_PROXY_TARGET` | `http://127.0.0.1:5050` | Dev-server proxy target for `/api`. |

No environment variables are required for the client on Vercel — it calls the same deployment's
`/api`.

### Database schema

[`supabase/schema.sql`](supabase/schema.sql) creates all 11 tables (`users`, `devices`, `settings`,
`trays`, `growth_cycles`, `schedules`, `sensor_readings`, `water_usage`, `pump_logs`,
`notifications`, `contact_messages`), constraints, indexes, `updated_at` triggers, and enables Row
Level Security (with no policies, revoking access from the `anon`/`authenticated` Supabase roles —
only the API's Postgres connection can read/write). It inserts **zero rows**.

You can apply it by pasting it into Supabase → SQL Editor, running `npm run db:push`, or simply
letting the first API request apply it automatically (`DB_AUTO_MIGRATE=true`). See
[`supabase/README.md`](supabase/README.md).

## Scripts

Run from the repository root (or with `npm --prefix server` / `npm --prefix client`):

| Command | What it does |
| ------- | ------------ |
| `npm run install:all` | Install server and client dependencies |
| `npm run db:push` | Apply `supabase/schema.sql` and run the first-boot admin/device bootstrap |
| `npm run dev:server` | Start API with Node `--watch` (port from `server/.env`) |
| `npm run dev:client` | Start Vite dev server |
| `npm run build:client` | Production build into `client/dist` |
| `npm start` | Start API locally (serves `client/dist` if built) |
| `npm run smoke` | End-to-end API smoke test against a running server (creates its own device/user/readings — use a test database) |
| `npm run vercel-install` | Install command used by `vercel.json` |
| `npm run vercel-build` | Build command used by `vercel.json` |

## Automation on serverless

There is no long-running loop or background timer. `runAutomationTick()` is invoked:

1. during `GET /api/device/commands` (every ESP32 heartbeat, every ~3 s),
2. after `POST /api/device/readings` finishes its immediate alert/cut-off pipeline,
3. by `GET`/`POST /api/cron` (Vercel Cron daily, or an admin/cron-secret call).

Each tick performs **offline detection** (a device silent for longer than
`sensorOfflineTimeoutSeconds` is marked offline, its pump state cleared, and a critical
notification raised), **pump safety cut-offs** (system disabled, low water, max runtime, planned
duration reached), and **auto-mode schedule execution**. Schedule execution is claimed atomically
in Postgres (`UPDATE ... WHERE id = $1 AND last_run_key IS DISTINCT FROM $2`), so concurrent
serverless invocations cannot double-run a schedule. Pump stops triggered by safety/timeouts queue
an `OFF` command that the ESP32 picks up on its next command poll.

The dashboard polls instead of listening on a socket: `SocketContext` (kept for API compatibility,
`socket` is always `null`) polls `GET /api/sensors/latest` and the notification counts every
8 seconds while the tab is visible, appending new readings to `liveBuffer`; the Notifications page
polls every 15 s and the Water page every 20 s.

## How the adaptive watering engine works

**Safety checks (always enforced):**

1. **Master switch** — when `systemEnabled` is false, schedules pause, manual pumping is blocked
   and any running pump is stopped immediately.
2. **Low-water lock** — the pump cannot start when tank level is below `minWaterLevel` (default
   **20%**). Crossing `warningWaterLevel` (default **35%**) raises a warning; dropping below the
   minimum raises a critical alert and stops a running pump.
3. **Maximum runtime watchdog** — every pump run is capped at `maxPumpRunSeconds` (default
   **180 s**).
4. **Sensor/offline watchdog** — if the controller is silent longer than
   `sensorOfflineTimeoutSeconds` (default **120 s**), the device is marked offline, the pump is
   stopped and an alert is raised.
5. **Manual mode safety** — manual pump ON requires `pumpMode: manual`, an enabled system and safe
   water level; otherwise the API returns `400` (`AUTO_MODE_ACTIVE`, `SYSTEM_OFF`,
   `LOW_WATER_LOCK`).

**Schedules:** each schedule has a name, `time` (`HH:MM`, 24-hour), `durationSeconds` (5–600),
`daysOfWeek` (0 = Sunday … 6 = Saturday), `enabled`, and `adaptiveEnabled`. Schedules fire at most
once per matching day (claimed atomically in the database), only when the system is enabled and in
automatic mode. Because ticks run on heartbeats and cron, a schedule fires on the first tick after
its scheduled time (within the trigger window).

**Adaptive rules (for schedules with `adaptiveEnabled: true`):**

| Condition | Rule | Default |
| --------- | ---- | ------- |
| Humidity ≥ `highHumiditySkip` | Skip the scheduled misting — roots already have enough moisture | 85% |
| Temperature ≥ `highTempBoostTemp` | Extend the run by `highTempBoostFactor` (still capped at max runtime) | 29°C, 1.5× |
| Tank ≤ `warningWaterLevel` | Raise a "tank getting low" warning | 35% |
| Temperature outside `minTemp`–`maxTemp` | Raise low/high temperature alerts (with hysteresis to avoid alert storms) | 18–32°C |

All thresholds are editable in **Settings**. The firmware sketch also fetches
`safety.minWaterLevel` and `safety.maxPumpRunSeconds` from `GET /api/device/commands` and enforces
them locally, so the hardware stays safe if Wi-Fi drops.

## Water savings analytics

- **Litres used** = pump runtime (seconds) × `pumpFlowRateLitersPerMinute` / 60, accumulated into a
  per-day `water_usage` row whenever a pump run ends (manual, scheduled, or safety-stopped).
- **Baseline** = `traditionalBaselineLitersPerDay` (default **50 L/day**) for every recorded day.
- **Saved** = `max(0, baseline − used)`; **savings %** = `saved / baseline × 100`.
- Changing the baseline in Settings recalculates historical records so reports stay consistent.
- **Endpoints:** `GET /api/water/summary` (today / week / month / all-time buckets), `GET
  /api/water/daily?days=7|14|30`, `GET /api/water/records` (search, date range, pagination) and
  `GET /api/water/export` (CSV with the same filters).
- Records appear only after real pump runs — nothing is seeded. The dashboard labels the data
  source as `Measured`.

## Trays & growth cycles

- There are two physical tray slots (`1` and `2`). Until an operator edits a tray or starts a
  cycle, `GET /api/trays` returns virtual placeholders (`id: null`, `status: "empty"`, default
  name `Fodder Tray N`). No tray rows are seeded.
- Editing a tray (`PATCH /api/trays/:trayNumber`) lazily creates its row and keeps the active
  cycle in sync. Starting a new cycle or recording a harvest runs in a transaction; harvesting can
  immediately start the next cycle on the same tray.
- Growth stages: `soaking` → `germination` → `sprouting` → `growing` → `ready`; progress,
  expected harvest date and remaining hours are computed on read from `sowingDate` and `cycleDays`.

## ESP32 hardware & firmware

Firmware: [`firmware/fodder_sense_esp32/fodder_sense_esp32.ino`](firmware/fodder_sense_esp32/fodder_sense_esp32.ino)

**Bill of materials**

| Part | Purpose |
| ---- | ------- |
| ESP32 DevKit v1 (or similar) | Wi-Fi controller |
| DHT22 | Air temperature + humidity |
| HC-SR04 | Ultrasonic tank level |
| 5V single-channel relay module (optocoupler) | Switches the pump |
| 12V submersible mist pump + 12V supply | Misting (relay switches the low-voltage side / driver) |

**Default pin map** (`config.h`)

| Signal | ESP32 pin |
| ------ | --------- |
| DHT22 data | GPIO 4 |
| HC-SR04 TRIG | GPIO 12 |
| HC-SR04 ECHO | GPIO 14 (use a voltage divider — HC-SR04 is 5V) |
| Relay IN | GPIO 26 (active-LOW by default) |
| Status LED | GPIO 2 |
| DHT type | `DHT22` |

**Setup**

1. Install Arduino IDE + ESP32 board support, and these libraries: **DHT sensor library** (Adafruit),
   **Adafruit Unified Sensor**, **ArduinoJson** (v6.x recommended).
2. Copy `firmware/fodder_sense_esp32/config.example.h` → `config.h` (git-ignored).
3. Set `WIFI_SSID`, `WIFI_PASSWORD`, and `API_BASE_URL` (use
   `https://<your-vercel-domain>/api` in production, or `http://<your-LAN-IP>:5050/api` locally).
4. Set `DEVICE_ID` and `DEVICE_API_KEY` to a controller registered in the dashboard/API — either
   the one created from `BOOTSTRAP_DEVICE_*` or one registered via `POST /api/device/register`
   (the key is returned only once).
5. Set `TANK_EMPTY_CM` / `TANK_FULL_CM` to the ultrasonic distance (sensor to surface) when the
   tank is empty and full, and check the relay polarity (`RELAY_ACTIVE_LOW`).
6. Flash the sketch. Serial monitor at **115200 baud** shows telemetry, HTTP codes and failsafes.

**What the sketch does**

- Every 5 s: reads DHT22 + HC-SR04 (median of 3 ping samples), keeps last valid values when a
  sensor fails, marks the sensor `faulty`, and posts to `POST /api/device/readings` with
  `x-api-key`.
- Every 3 s: polls `GET /api/device/commands` for `systemEnabled`, pending pump commands
  (`ON`/`OFF` + duration) and safety limits; turns the relay on/off and acknowledges via
  `POST /api/device/commands/:commandId/ack`.
- Local failsafes that work even without Wi-Fi: relay off when tank level is below the synced
  minimum safe level, a hard cap on every run (synced `maxPumpRunSeconds`, falling back to
  `LOCAL_MAX_PUMP_SECONDS`), and pump forced off when the cloud reports the system disabled.

**Rotating the device key:** an admin can call `POST /api/device/:deviceId/rotate-key` (JWT
required). The new raw key is returned once — save it and update `config.h`. The old key stops
working immediately.

## API & Postman

- **Full REST reference:** [`docs/API.md`](docs/API.md)
- **Postman collection:** [`postman/Fodder-Sense.postman_collection.json`](postman/Fodder-Sense.postman_collection.json)
  — set `baseUrl` (default `http://localhost:5050/api`) and your login credentials, run
  **Auth → Login (Admin)** which stores `token` automatically, register a device to get an API
  key, and paste it into the `deviceApiKey` collection variable.

All endpoints are under `/api` and return `{ "success": true, "data": ... }`; errors return
`{ "success": false, "message": "...", "code": "...", "details": [...]? }`.

| Group | Endpoints |
| ----- | --------- |
| Health | `GET /api/health`, `GET /api` |
| Auth | `POST /api/auth/login`, `POST /api/auth/register` (admin), `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/change-password`, `GET /api/auth/users` (admin), `PATCH /api/auth/users/:id` (admin) |
| Sensors | `GET /api/sensors/latest`, `GET /api/sensors/history?range=1h\|6h\|24h\|7d` |
| Trays | `GET /api/trays`, `PATCH /api/trays/:trayNumber`, `POST /api/trays/:trayNumber/new-cycle`, `POST /api/trays/:trayNumber/harvest`, `GET /api/trays/cycles` |
| Automation | `GET /api/automation/status`, `PATCH /api/automation/system`, `PATCH /api/automation/mode`, `POST /api/automation/pump`, `GET /api/automation/logs` |
| Schedules | `GET /api/schedules`, `POST /api/schedules`, `PATCH /api/schedules/:id`, `DELETE /api/schedules/:id` |
| Water | `GET /api/water/summary`, `GET /api/water/daily?days=14`, `GET /api/water/records`, `GET /api/water/export` (CSV) |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read`, `DELETE /api/notifications/:id`, `DELETE /api/notifications` |
| Settings | `GET /api/settings`, `PATCH /api/settings` |
| Device (API key) | `POST /api/device/readings`, `GET /api/device/commands`, `POST /api/device/commands/:commandId/ack` |
| Device (JWT) | `GET /api/device/status`, `POST /api/device/register` (admin), `POST /api/device/:deviceId/rotate-key` (admin) |
| Maintenance | `GET` / `POST /api/cron`, `/api/cron/cleanup` (cron secret or admin JWT) |
| Contact | `POST /api/contact` (public, rate-limited), `GET /api/contact` (admin), `PATCH /api/contact/:id/read` (admin) |

## Testing

### API smoke test

The smoke test exercises the real API against a running server and creates its own test data
(a device, a reading, a pump run, a farmer user, notifications, a contact message). Point it at a
**test database** — never your production database.

```bash
# 1) Start the server with known admin credentials (e.g. against a test/local Postgres DB)
npm run dev:server

# 2) In another terminal, with the same ADMIN_EMAIL/ADMIN_PASSWORD (and optionally API_URL)
npm run smoke
```

It covers health, login, role checks, device registration + API-key auth, readings ingest,
latest/history, trays + lazy row creation + cycles + harvest, automation system/mode/pump safety
(auto-mode rejection, commands polling/ack), schedules CRUD, water summary/daily/records/CSV,
notifications, settings validation, cron maintenance, contact form, user admin, key rotation, and
404/removed-endpoint handling. Set `API_URL` (and `ADMIN_EMAIL` / `ADMIN_PASSWORD`) to target
another server, e.g. `API_URL=http://127.0.0.1:5050/api npm run smoke`.

### Client build

```bash
npm run build:client    # verifies the production bundle compiles into client/dist
```

## Deploying to Vercel + Supabase

The repository is prepared for a single Vercel project that serves both the API and the built
dashboard. `vercel.json` sets the install/build commands, bundles `client/dist` and
`supabase/schema.sql` with the `api/index.js` function (30 s max duration), rewrites every route
to the Express app, and registers a daily cron for `/api/cron`.

### 1. Create the Supabase database

1. Create a project at [supabase.com](https://supabase.com).
2. Open **Project Settings → Database → Connection string** and copy the **Transaction pooler**
   URI (host `...pooler.supabase.com`, port `6543`); replace the password placeholder. This pooled
   connection is recommended for serverless functions.
3. The schema does not need to be applied manually — the first API request applies
   `supabase/schema.sql` automatically (`DB_AUTO_MIGRATE=true`). If you prefer, paste it into the
   SQL Editor or run `DATABASE_URL=... npm run db:push`.

### 2. Push the code to GitHub

```bash
git add -A
git commit -m "Migrate to Supabase Postgres and Vercel serverless"
git push origin main
```

The target repository/branch is `jesronstark/fodder_sense` → `main`.

### 3. Import the project in Vercel

1. In the Vercel dashboard choose **Add New → Project** and import `jesronstark/fodder_sense`.
2. Leave the framework preset as detected/Other — `vercel.json` defines `installCommand`
   (`npm run vercel-install`) and `buildCommand` (`npm run vercel-build`) and output directory
   `client/dist`. Do not override them.
3. Add the environment variables below (Production — and Preview if you use preview deployments),
   then click **Deploy**.

### 4. Environment variables to set in Vercel

| Variable | Required | Notes |
| -------- | -------- | ----- |
| `DATABASE_URL` | **Yes** | Supabase Postgres connection string (pooled, port `6543`). |
| `JWT_SECRET` | **Yes** | Random string, **at least 32 characters** (e.g. `openssl rand -hex 32`). |
| `ADMIN_EMAIL` | **Yes** (first boot) | Email for the first admin account. |
| `ADMIN_PASSWORD` | **Yes** (first boot) | Password (≥ 8 chars) for the first admin account. |
| `CRON_SECRET` | Recommended | Random string; Vercel Cron automatically sends it as `Authorization: Bearer <CRON_SECRET>` to `/api/cron`. |
| `BOOTSTRAP_DEVICE_ID` | Optional | First controller id, e.g. `ESP32-FODDER-01` (set together with the key). |
| `BOOTSTRAP_DEVICE_API_KEY` | Optional | API key for that controller (≥ 12 chars, long random). Only used while `devices` is empty. |
| `ADMIN_NAME` | Optional | Display name for the first admin (default `Farm Admin`). |
| `CLIENT_URL` | Optional | Only needed if a different origin (e.g. a custom domain) calls the API cross-origin. Same-origin works without it. |
| `DB_SSL` / `DB_POOL_MAX` / `DB_AUTO_MIGRATE` | Optional | Usually leave unset (SSL auto for non-localhost, pool 3 in production, auto-migrate on). |
| `SENSOR_READING_TTL_DAYS` / `NOTIFICATION_TTL_DAYS` | Optional | Defaults 30 / 90. |
| `SMTP_*`, `ALERT_EMAIL_TO` | Optional | Only if you want email alerts. |

`ADMIN_*` and `BOOTSTRAP_DEVICE_*` are read **only while their tables are empty**, so they are
safe to leave set (or remove them after the first successful boot). After the first deployment:

1. Open `https://<your-project>.vercel.app` and log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
2. If you did not set `BOOTSTRAP_DEVICE_*`, register your controller from the dashboard/API and
   copy its API key (shown once).
3. Set the firmware `config.h` `API_BASE_URL` to `https://<your-project>.vercel.app/api`,
   `DEVICE_ID` and `DEVICE_API_KEY` accordingly, and flash the ESP32.
4. Optionally change the admin password in **Profile**, and create farmer accounts in **Users**.

### Vercel Cron

`vercel.json` registers:

```json
{ "crons": [{ "path": "/api/cron", "schedule": "0 0 * * *" }] }
```

This calls `GET /api/cron` once a day (Hobby plan compatible), prunes expired sensor readings and
notifications, and runs one automation tick. With `CRON_SECRET` set in Vercel, the request is
authorized automatically. An admin JWT can also call `/api/cron` at any time.

## Security notes

- Passwords hashed with bcrypt (cost 10) and never returned by the API.
- JWTs signed with `JWT_SECRET`; production refuses weak/default secrets; role checks on admin
  routes (`register`, `users`, device registration/key rotation, contact inbox).
- Device API keys generated with 192 bits of randomness, stored only as SHA-256 hashes, compared by
  hash lookup. Key rotation returns the raw key once.
- Every request body/query validated with Zod; unknown fields are stripped by the schemas.
- Helmet security headers, an explicit Content-Security-Policy in production, a CORS allowlist, and
  a 1 MB JSON body limit.
- Postgres row-level security is enabled on all tables with no policies and privileges revoked from
  Supabase's `anon`/`authenticated` roles; only the API's connection can access them.
- Device unique command ids prevent stale acknowledgements from clearing a newer command.
- Retention is handled by the cron job (no background timers), not TTL indexes.
- Never commit `.env`, `client/.env`, or firmware `config.h`; use environment variables for all
  secrets.

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| Server exits with "DATABASE_URL is required" | Set `DATABASE_URL` (or `POSTGRES_URL` / `SUPABASE_DB_URL`) in `server/.env` or Vercel env vars. |
| Server exits with "JWT_SECRET must be a random string of at least 32 characters in production" | Set a long random `JWT_SECRET` in Vercel (Production env vars). |
| `GET /api/health` returns `503` / `database: "disconnected"` | Check `DATABASE_URL` (password, host, port), that the Supabase project is running, and whether SSL settings are appropriate (`DB_SSL=true/false`). |
| No admin exists after first deploy | `ADMIN_EMAIL` + `ADMIN_PASSWORD` were empty or the `users` table was not empty. Set both and redeploy, or register a user directly if an admin already exists. |
| Login fails right after deploy | Check the deployment logs for the schema/bootstrap messages; make sure `ADMIN_EMAIL`/`ADMIN_PASSWORD` match what you typed (and password ≥ 8 chars). |
| Device requests return `401` | The `x-api-key` doesn't match any stored key hash. Register a device or rotate the key, then update `config.h`. |
| Dashboard shows "Offline"/cannot reach API | Confirm the API is running locally on port `5050` and `client/.env` has `VITE_API_URL` empty (Vite proxy target default `http://127.0.0.1:5050`). Restart Vite after editing `.env`. |
| CORS error in production | Same-origin requests work automatically. If calling the API from another origin, add that exact origin to `CLIENT_URL` (comma-separated) and redeploy. |
| Trays show as empty placeholders | Expected on a fresh database: edit a tray or start a cycle to create its row. |
| Manual pump ON returns `AUTO_MODE_ACTIVE` | Switch pump mode to **Manual** in Settings or on the Automation page (`PATCH /api/automation/mode { "mode": "manual" }`). |
| Manual pump ON returns `LOW_WATER_LOCK` | Tank level is below `minWaterLevel`. Refill the tank and wait for a reading above the threshold. |
| Manual pump ON returns `SYSTEM_OFF` | Turn the system switch ON (`PATCH /api/automation/system { "enabled": true }`). |
| `GET /api/cron` returns `401` | Set `CRON_SECRET` in Vercel (the cron request sends it as Bearer) or call it with an admin JWT. |
| Readings not visible on dashboard | Confirm the device is registered, the key is correct, and POSTs to `/api/device/readings` return `201`; the dashboard polls every 8 s. |
| Port 5050 already in use locally | Change `PORT` in `server/.env` and update `client/.env` `VITE_PROXY_TARGET` / `VITE_API_URL` and the firmware `API_BASE_URL`. |
| Email alerts not delivered | Fill `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, restart the API, then enable email alerts in Settings. In-app alerts work regardless. |

---

Built as a complete IoT + full-stack project: **sensors → serverless API → Postgres → live
dashboard → pump control → water savings**.
