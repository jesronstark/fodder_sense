# Fodder Sense

**Adaptive, water-efficient IoT indoor hydroponic fodder cultivation system** — a production-ready
MERN dashboard that monitors a grow room in real time, waters on an adaptive schedule, enforces
pump safety limits, tracks tray growth, and shows how much water you save against traditional
flood irrigation.

Built with **MongoDB + Mongoose, Express, React (Vite), Tailwind CSS, Socket.io, and an ESP32
firmware sketch**. It runs with **zero setup** thanks to an automatic in-memory MongoDB fallback,
seeded demo data, and a built-in sensor simulator — and switches to real hardware without changing
the dashboard.

---

## Table of contents

- [Highlights](#highlights)
- [Screenshots / pages](#pages)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Quick start (5 minutes, no hardware, no MongoDB install)](#quick-start-5-minutes-no-hardware-no-mongodb-install)
- [Demo accounts](#demo-accounts)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [How the adaptive watering engine works](#how-the-adaptive-watering-engine-works)
- [Water savings analytics](#water-savings-analytics)
- [Demo Mode & simulators](#demo-mode--simulators)
- [ESP32 hardware & firmware](#esp32-hardware--firmware)
- [API & Postman](#api--postman)
- [Testing](#testing)
- [Production deployment](#production-deployment)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)

---

## Highlights

- **Real-time monitoring** — temperature, humidity, tank water level, pump state and sensor health
  stream over Socket.io with automatic polling fallback and a live connection badge.
- **Adaptive watering engine** — skips misting on humid days, boosts duration on hot afternoons, and
  hard-stops the pump on low water, max runtime, system disable, offline sensor timeout, or manual
  override. Every decision is logged and broadcast.
- **Pump control** — Automatic (schedules + adaptive rules) and Manual modes, a manual ON/OFF pump
  control with a safety-capped runtime, and a full pump activity log.
- **Tray growth tracking** — two staggered trays from soaking → germination → sprouting → growing →
  ready, with progress, countdowns, harvest recording, yield, and cycle history.
- **Water analytics** — today / week / month / all-time consumption vs. a configurable traditional
  baseline, daily comparison chart (7/14/30 days), searchable and date-filtered records, and CSV
  export.
- **Alerts** — in-app notifications with live toasts, unread/critical counts, filters, mark read /
  mark all read / delete / clear all, optional SMTP email delivery, and a public contact form that
  lands in the admin's alerts.
- **Auth & roles** — JWT auth with bcrypt password hashing, `admin` and `farmer` roles, profile edit,
  password change, and admin-only user management (create, enable/disable, change role).
- **Safety-by-default IoT API** — device endpoints use a hashed API key (`x-api-key`); readings are
  validated with Zod; commands are queued and acknowledged; keys can be rotated by an admin.
- **Farmer-friendly UI** — mobile-first with bottom navigation and a "More" drawer, green/earthy
  palette, light/dark themes, English/Tamil toggle, skeletons, empty/error states, ARIA labels,
  keyboard-friendly modals, and colour-coded status badges.
- **Zero-setup local demo** — auto-seeds an empty database and boots in-memory MongoDB when local
  MongoDB is unreachable in development (`AUTO_MEMORY_FALLBACK=true`).

## Pages

| Route           | Access        | Description                                                                 |
| --------------- | ------------- | --------------------------------------------------------------------------- |
| `/`             | authenticated | Dashboard: system status, sensor cards, pump card, tray progress, recent alerts |
| `/growth`       | authenticated | Trays, stages, start new cycle, record harvest, cycle history               |
| `/automation`   | authenticated | System switch, Auto/Manual mode, manual pump control, schedules, pump log   |
| `/sensors`      | authenticated | Temperature/humidity trend charts (1h/6h/24h/7d), water gauge, sensor health, demo scenarios |
| `/water`        | authenticated | Water savings hero, period cards, daily comparison chart, records table, CSV export |
| `/notifications`| authenticated | Alert counts, filters, mark read/all read, delete/clear, pagination         |
| `/settings`     | authenticated | Farm details, modes, thresholds, water calibration, email alerts            |
| `/profile`      | authenticated | Update name/phone/language/avatar, change password                          |
| `/register`     | admin only    | User management: create accounts, enable/disable, change role               |
| `/about`        | public        | Product story, architecture, adaptive rules, growth timeline, tech, contact form |
| `/login`        | public        | Sign in (demo quick-fill buttons)                                           |
| `*`             | public        | Friendly 404 page                                                           |

## Architecture

```
┌──────────────────────┐        HTTPS / Wi-Fi        ┌──────────────────────────────────────┐
│  ESP32 Field Unit    │  POST /api/device/readings  │            Express API               │
│  DHT22 (temp/hum)    │  GET  /api/device/commands  │  Helmet · CORS · rate limits · Zod   │
│  HC-SR04 (tank)      │  POST .../commands/:id/ack  │  JWT auth · hashed device API keys   │
│  5V relay + pump     │ ──────────────────────────► │                                      │
└──────────────────────┘                             │  Controllers / Services              │
          ▲                                          │   ├─ Automation & safety watchdog    │
          │  queued pump commands + safety limits    │   ├─ Simulator (Demo Mode)           │
          └───────────────────────────────────────── │   ├─ Water analytics                 │
                                                     │   ├─ Notification + email service    │
┌──────────────────────┐        Socket.io (JWT)      │   └─ Settings service                │
│  React Dashboard     │ ◄──────────────────────────► │                 │                    │
│  Vite · Tailwind     │        REST (JWT)           │                 ▼                    │
│  Recharts · Framer   │ ──────────────────────────► │          MongoDB (Mongoose)          │
│  Mobile-first PWA UI │                             │  users · devices · settings · trays  │
└──────────────────────┘                             │  cycles · schedules · readings ·     │
                                                     │  water usage · pump logs · alerts    │
                                                     └──────────────────────────────────────┘
```

**Telemetry flow:** the ESP32 (or built-in simulator) pushes a reading → Zod validates it → the
automation service evaluates thresholds, fires alerts, records water usage on pump stop, and stores
the reading → Socket.io broadcasts `sensor:reading` to every signed-in dashboard → the React UI
updates charts, cards, toasts and counters without a refresh.

## Tech stack

| Layer     | Tools |
| --------- | ----- |
| Frontend  | React 18, Vite 6, React Router 6, Tailwind CSS 3, Recharts, Framer Motion, Lucide React, Axios, Socket.io Client |
| Backend   | Node.js ≥ 18, Express 4, Mongoose 8, Socket.io 4, JWT (`jsonwebtoken`), bcryptjs, Zod, Helmet, CORS, express-rate-limit, Morgan, Nodemailer, dotenv |
| Database  | MongoDB (local or Atlas); `mongodb-memory-server` for zero-setup dev/demo and tests |
| Hardware  | ESP32 DevKit v1, DHT22, HC-SR04, 5V relay module + 12V mist pump (Arduino sketch in `firmware/`) |
| Docs      | `docs/API.md`, Postman collection in `postman/` |

## Project structure

```
uthiran/
├─ client/                       React + Vite dashboard
│  ├─ src/
│  │  ├─ api/client.js           Axios instance + JWT interceptor + friendly errors
│  │  ├─ context/                Auth, Socket, Theme, Language (EN/TA), Toast
│  │  ├─ components/
│  │  │  ├─ layout/              AppShell, sidebar, mobile bottom nav + More drawer, header
│  │  │  ├─ ui/                  Card, Badge, Button, Toggle, Modal, ConfirmDialog, Skeleton, EmptyState, Toasts, PageHeader
│  │  │  ├─ dashboard/           Sensor cards, status banner, trays, alerts widgets
│  │  │  ├─ automation/          Pump control, schedule manager, pump log
│  │  │  ├─ sensors/             WaterGauge, charts
│  │  │  ├─ growth/              PlantStageIllustration, stage helpers
│  │  │  └─ about/               ArchitectureFlow
│  │  ├─ pages/                  Dashboard, Growth, Automation, Sensors, Water, Notifications, Settings, Profile, Register, Login, About, NotFound
│  │  └─ utils/                  formatters, growth stages, i18n dictionary
│  ├─ .env.example
│  └─ vite.config.js
├─ server/                       Express + Mongoose API
│  ├─ src/
│  │  ├─ config/                 env validation (Zod), DB connection with memory fallback
│  │  ├─ models/                 User, Device, Settings, Tray, GrowthCycle, Schedule, SensorReading, WaterUsage, PumpLog, Notification, ContactMessage + plugins (toJSON, TTL)
│  │  ├─ controllers/            auth, sensors, trays, automation, schedules, water, notifications, settings, device, contact
│  │  ├─ routes/                 route definitions under /api
│  │  ├─ middleware/             auth (JWT + roles), deviceAuth (hashed x-api-key), validate (Zod), rateLimiters, errorHandler
│  │  ├─ services/               automationService, simulatorService, waterService, notificationService, emailService, settingsService, socketService
│  │  ├─ validators/schemas.js   all Zod request schemas
│  │  └─ utils/                  ApiError, asyncHandler, crypto, csv, date, logger
│  ├─ scripts/                   seed.js, simulator.js, smoke-test.js
│  └─ .env.example
├─ firmware/fodder_sense_esp32/
│  ├─ fodder_sense_esp32.ino     ESP32 sketch (telemetry push, command poll, ack, local failsafes)
│  └─ config.example.h           copy to config.h (Wi-Fi, API URL/key, pins, tank geometry)
├─ docs/API.md                   full REST + Socket.io reference
├─ postman/Fodder-Sense.postman_collection.json
├─ package.json                  convenience scripts
└─ README.md
```

## Quick start (5 minutes, no hardware, no MongoDB install)

**Prerequisites:** Node.js 18 or newer and npm. Git optional.

```bash
# 1) Install dependencies (server + client)
npm run install:all

# 2) Configure environment
#    server/.env and client/.env ship ready for local development.
#    To create them yourself:
#      copy server\.env.example server\.env   (Windows)   |  cp server/.env.example server/.env
#      copy client\.env.example client\.env   (Windows)   |  cp client/.env.example client/.env

# 3) Start the API (terminal 1)
npm run dev:server          # http://localhost:5050  (auto-seeds an empty DB)

# 4) Start the dashboard (terminal 2)
npm run dev:client          # http://localhost:5173  (or the next free port Vite prints)
```

Open the URL Vite prints (usually `http://localhost:5173`) and sign in with a demo account below.
No MongoDB running? In development the server falls back to an ephemeral in-memory MongoDB
automatically (`AUTO_MEMORY_FALLBACK=true`), seeds realistic demo data on first boot, and the
built-in **Demo Mode** simulator generates live readings every 5 seconds.

To use a real MongoDB instead, install MongoDB Community (or create a free MongoDB Atlas cluster) and
set `MONGODB_URI` in `server/.env`. Use `USE_MEMORY_DB=true` to force the in-memory database.

> First run of the in-memory fallback downloads the `mongod` binary once (via `mongodb-memory-server`).
> If that download is blocked, install MongoDB locally and point `MONGODB_URI` at it.

### One-service production-style run

```bash
npm run build:client        # builds client/dist
npm start                   # Express serves the API and the built React app on port 5050
```

When the client is served by Express, build it with `VITE_API_URL=` and `VITE_SOCKET_URL=` empty so
it uses the same origin (`/api` and `/socket.io`).

## Demo accounts

| Role   | Email                   | Password       |
| ------ | ----------------------- | -------------- |
| Admin  | `admin@foddersense.io`  | `Admin@12345`  |
| Farmer | `farmer@foddersense.io` | `Farmer@12345` |

The Login page has **quick-fill buttons** for both accounts. Change these passwords (and
`SEED_ADMIN_PASSWORD` / `SEED_FARMER_PASSWORD`) before any real deployment.

Admin can manage users at **Users** (`/register`); farmers do not see that page.

## Configuration

### Server (`server/.env`)

| Variable | Default (dev) | Purpose |
| -------- | ------------- | ------- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` (disables memory fallback + dev CORS in production) |
| `PORT` | `5050` | API port |
| `CLIENT_URL` | `http://localhost:5173` | Allowed browser origin(s), comma-separated for multiple |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/fodder_sense` | MongoDB or Atlas connection string |
| `USE_MEMORY_DB` | `false` | `true` forces ephemeral in-memory MongoDB |
| `AUTO_MEMORY_FALLBACK` | `true` | In development, fall back to in-memory MongoDB if `MONGODB_URI` is unreachable |
| `JWT_SECRET` | dev placeholder | **Set a long random string (32+ chars) in production** |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `DEFAULT_DEVICE_ID` | `ESP32-FODDER-01` | Seeded controller id (must match firmware) |
| `DEFAULT_DEVICE_API_KEY` | `fs_dev_fodder_sense_demo_key_2026` | Seeded device key, stored only as SHA-256 hash; **rotate in production** |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | `admin@foddersense.io` / `Admin@12345` | Seeded admin account |
| `SEED_FARMER_EMAIL` / `SEED_FARMER_PASSWORD` | `farmer@foddersense.io` / `Farmer@12345` | Seeded farmer account |
| `SIMULATOR_INTERVAL_MS` | `5000` | Telemetry interval for the built-in simulator / standalone script |
| `SENSOR_READING_TTL_DAYS` | `30` | TTL retention for sensor readings |
| `NOTIFICATION_TTL_DAYS` | `90` | TTL retention for notifications |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | empty / `587` / `false` | Optional Nodemailer transport. Leave `SMTP_HOST` empty to disable email (in-app alerts still work) |
| `ALERT_EMAIL_TO` | empty | Default alert recipient (can also be set per farm in Settings) |

### Client (`client/.env`)

| Variable | Example | Purpose |
| -------- | ------- | ------- |
| `VITE_API_URL` | `http://localhost:5050/api` | REST base URL. Leave empty to use the Vite proxy (`/api`) or same-origin Express |
| `VITE_SOCKET_URL` | `http://localhost:5050` | Socket.io origin. Leave empty for same origin |
| `VITE_PROXY_TARGET` | `http://127.0.0.1:5050` | Target for the Vite dev proxy (`/api`, `/socket.io`) |

## Scripts

Run from the repository root (or with `npm --prefix server` / `npm --prefix client`):

| Command | What it does |
| ------- | ------------ |
| `npm run install:all` | Install server and client dependencies |
| `npm run dev:server` | Start API with Node `--watch` (port from `server/.env`) |
| `npm run dev:client` | Start Vite dev server |
| `npm run build:client` | Production build into `client/dist` |
| `npm start` | Start API (serves `client/dist` if built) |
| `npm run seed` | Idempotent seed — fills missing collections (real DB) |
| `npm run seed:fresh` | Wipe all collections, then seed |
| `npm run simulator` | Standalone device simulator (use when Demo Mode is OFF) |
| `npm run smoke` | End-to-end API smoke test (52 checks) against a running server |

`npm run seed` / `seed:fresh` operate on the configured `MONGODB_URI`. For the ephemeral in-memory
database, seeding happens automatically on server boot when the `users` collection is empty.

## How the adaptive watering engine works

The automation loop runs every **5 seconds** (`automationService.startAutomationLoop`) and also
re-evaluates on every incoming reading, settings change and schedule edit.

**Safety checks (always enforced):**

1. **Master switch** — when `systemEnabled` is false, schedules pause, manual pumping is blocked and
   any running pump is stopped immediately.
2. **Low-water lock** — the pump cannot start when tank level is below `minWaterLevel` (default
   **20%**). Crossing `warningWaterLevel` (default **35%**) raises a warning; dropping below the
   minimum raises a critical alert and stops a running pump.
3. **Maximum runtime watchdog** — every pump run is capped at `maxPumpRunSeconds` (default **180 s**).
4. **Sensor/offline watchdog** — if the controller is silent longer than
   `sensorOfflineTimeoutSeconds` (default **120 s**), the device is marked offline, the pump is
   stopped and an alert is raised.
5. **Manual mode safety** — manual pump ON requires `pumpMode: manual`, an enabled system and safe
   water level; otherwise the API returns `400` (`AUTO_MODE_ACTIVE`, `SYSTEM_DISABLED`,
   `LOW_WATER_LOCK`).

**Schedules:** each schedule has a name, `time` (`HH:MM`, 24-hour), `durationSeconds` (5–600),
`daysOfWeek` (0 = Sunday … 6 = Saturday), `enabled`, and `adaptiveEnabled`. Schedules fire once per
matching day, with a small trigger tolerance, only when the system is enabled and in automatic mode.

**Adaptive rules (for schedules with `adaptiveEnabled: true`):**

| Condition | Rule | Default |
| --------- | ---- | ------- |
| Humidity ≥ `highHumiditySkip` | Skip the scheduled misting — roots already have enough moisture | 85% |
| Temperature ≥ `highTempBoostTemp` | Extend the run by `highTempBoostFactor` (still capped at max runtime) | 29°C, 1.5× |
| Tank ≤ `warningWaterLevel` | Raise a "tank getting low" warning | 35% |
| Temperature outside `minTemp`–`maxTemp` | Raise low/high temperature alerts (with hysteresis to avoid alert storms) | 18–32°C |

All thresholds are editable in **Settings** and stored in the `Settings` document. The firmware
sketch also fetches `safety.minWaterLevel` and `safety.maxPumpRunSeconds` from
`GET /api/device/commands` and enforces them locally, so the hardware stays safe if Wi-Fi drops.

Example: at 30°C, a 60 s adaptive schedule runs for about 90 s (60 × 1.5), still capped by the
maximum pump runtime.

## Water savings analytics

- **Litres used** = pump runtime (seconds) × `pumpFlowRateLitersPerMinute` / 60, accumulated into a
  per-day `WaterUsage` document whenever a pump run ends (manual, scheduled, or simulated).
- **Baseline** = `traditionalBaselineLitersPerDay` (default **50 L/day**) for every recorded day.
- **Saved** = `max(0, baseline − used)`; **savings %** = `saved / baseline × 100`.
- Changing the baseline in Settings recalculates historical records so reports stay consistent.
- **Endpoints:** `GET /api/water/summary` (today / week / month / all-time buckets), `GET
  /api/water/daily?days=7|14|30`, `GET /api/water/records` (search, date range, pagination) and `GET
  /api/water/export` (CSV with the same filters).
- Seeded sample records are marked `seed`; real runs are `measured`; simulator runs are `simulated`.

## Demo Mode & simulators

Two independent simulators are included:

1. **Built-in Demo Mode (server-side, default ON)** — when `settings.demoMode` is true, the server
   generates realistic readings for the default device every `SIMULATOR_INTERVAL_MS`, drifting
   gradually with occasional day/night temperature swings. It also simulates water consumption while
   the pump runs, so the Water Analytics page updates live.
   Turn it **OFF in Settings** when your physical ESP32 is connected.
   With Demo Mode on, the **Live Sensors** page exposes test scenarios:
   `refill` (tank to 92%), `hot_spike` (35°C), `low_water` (14%), `high_humidity` (90%),
   `sensor_fault` (DHT22 faulty), and `normalize` (back to normal).
2. **Standalone simulator (`npm run simulator`)** — a Node script that talks to the REST API exactly
   like real hardware: it pushes readings with `x-api-key`, polls pump commands and acknowledges
   them. Use it with Demo Mode **off** to exercise the hardware path end to end (it will receive and
   execute manual pump commands from the dashboard).

Both use `DEFAULT_DEVICE_ID` / `DEFAULT_DEVICE_API_KEY` from `server/.env` by default (override with
`API_URL`, `DEVICE_API_KEY`, `SIMULATOR_INTERVAL_MS` environment variables).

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
3. Set `WIFI_SSID`, `WIFI_PASSWORD`, `API_BASE_URL` (e.g. `http://192.168.1.100:5050` on your LAN, or
   your HTTPS deployment), `DEVICE_ID` and `DEVICE_API_KEY` to match the server's
   `DEFAULT_DEVICE_ID` / `DEFAULT_DEVICE_API_KEY` (or a rotated key).
4. Set `TANK_EMPTY_CM` / `TANK_FULL_CM` to the ultrasonic distance (sensor to surface) when the tank
   is empty and full, and check the relay polarity (`RELAY_ACTIVE_LOW`).
5. Flash the sketch. Serial monitor at **115200 baud** shows telemetry, HTTP codes and failsafes.
6. In the dashboard, turn **Demo Mode OFF** so the built-in simulator doesn't compete with real
   readings.

**What the sketch does**

- Every 5 s: reads DHT22 + HC-SR04 (median of 3 ping samples), keeps last valid values when a sensor
  fails, marks the sensor `faulty`, and posts to `POST /api/device/readings` with `x-api-key`.
- Every 3 s: polls `GET /api/device/commands` for `systemEnabled`, pending pump commands
  (`ON`/`OFF` + duration) and safety limits; turns the relay on/off and acknowledges via
  `POST /api/device/commands/:commandId/ack`.
- Local failsafes that work even without Wi-Fi: relay off when tank level is below the synced
  minimum safe level, a hard cap on every run (synced `maxPumpRunSeconds`, falling back to
  `LOCAL_MAX_PUMP_SECONDS`), and pump forced off when the cloud reports the system disabled.

**Rotating the device key:** an admin can call `POST /api/device/ESP32-FODDER-01/rotate-key` (JWT
required). The new raw key is returned once — save it and update `config.h`. Note: the seed/simulator
read `DEFAULT_DEVICE_API_KEY` from `server/.env`, so update that too (or set `DEVICE_API_KEY`).

## API & Postman

- **Full REST + Socket.io reference:** [`docs/API.md`](docs/API.md)
- **Postman collection:** [`postman/Fodder-Sense.postman_collection.json`](postman/Fodder-Sense.postman_collection.json)
  — set the `baseUrl` variable (default `http://localhost:5050/api`), run **Auth → Login (admin)**
  which stores `token` automatically, and the device requests use the `deviceApiKey` variable.

All endpoints are under `/api` and return `{ "success": true, "data": ... }`; errors return
`{ "success": false, "message": "...", "code": "...", "details": [...]? }`.

| Group | Endpoints |
| ----- | --------- |
| Health | `GET /api/health`, `GET /api` |
| Auth | `POST /api/auth/login`, `POST /api/auth/register` (admin), `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/change-password`, `GET /api/auth/users` (admin), `PATCH /api/auth/users/:id` (admin) |
| Sensors | `GET /api/sensors/latest`, `GET /api/sensors/history?range=1h\|6h\|24h\|7d`, `POST /api/sensors/demo-action` |
| Trays | `GET /api/trays`, `PATCH /api/trays/:trayNumber`, `POST /api/trays/:trayNumber/new-cycle`, `POST /api/trays/:trayNumber/harvest`, `GET /api/trays/cycles` |
| Automation | `GET /api/automation/status`, `PATCH /api/automation/system`, `PATCH /api/automation/mode`, `POST /api/automation/pump`, `GET /api/automation/logs` |
| Schedules | `GET /api/schedules`, `POST /api/schedules`, `PATCH /api/schedules/:id`, `DELETE /api/schedules/:id` |
| Water | `GET /api/water/summary`, `GET /api/water/daily?days=14`, `GET /api/water/records`, `GET /api/water/export` (CSV) |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read`, `DELETE /api/notifications/:id`, `DELETE /api/notifications` |
| Settings | `GET /api/settings`, `PATCH /api/settings` |
| Device (API key) | `POST /api/device/readings`, `GET /api/device/commands`, `POST /api/device/commands/:commandId/ack` |
| Device (JWT) | `GET /api/device/status`, `POST /api/device/:deviceId/rotate-key` (admin) |
| Contact | `POST /api/contact` (public, rate-limited), `GET /api/contact` (admin), `PATCH /api/contact/:id/read` (admin) |

**Socket.io events** (connect with `auth: { token }`):

- Server → client: `sensor:reading`, `pump:status`, `device:status`, `settings:updated`,
  `tray:updated`, `schedule:updated`, `water:updated`, `notification:new`, `notification:counts`,
  `socket:ready`.
- All events are broadcast to the authenticated `farm` room. Unauthenticated sockets are rejected.

## Testing

### API smoke test (52 checks)

Start the server, then:

```bash
# from the repo root (reads port from server/.env)
npm run smoke

# or target another server explicitly
# PowerShell:
$env:API_URL = "http://127.0.0.1:5050/api"; npm run smoke
# bash:
API_URL=http://127.0.0.1:5050/api npm run smoke
```

It covers health, login (admin + farmer), role restrictions, sensors/history/latest, demo actions,
trays + cycles + harvest, automation system/mode/pump safety (auto-mode rejection, low-water lock),
schedules CRUD, water summary/daily/records/CSV export, notifications, settings validation and
threshold persistence, device API key auth + ingestion + command polling/ack, contact form, admin
user management, key rotation, and 404 handling.

### UI verification

The dashboard was verified in a real browser (Chrome via Playwright) across all routes with admin
and farmer accounts: login/logout, protected-route redirects, water chart/filters/CSV download,
growth, automation, live sensors, notifications (filters, mark read), profile, settings (client
validation, cross-field rules, persistence), user creation/disable, 404, theme + Tamil toggles,
Socket.io live updates, and mobile (390×844) layout with no horizontal overflow — 65 checks, zero
console errors.

## Production deployment

Checklist:

1. **Database:** set `MONGODB_URI` to MongoDB Atlas or a managed MongoDB; set `NODE_ENV=production`
   (memory fallback and dev CORS are disabled).
2. **Secrets:** generate a long random `JWT_SECRET`; change seed passwords; rotate the device API
   key (via the rotate endpoint or a fresh `DEFAULT_DEVICE_API_KEY` before first seed); never commit
   `.env` or `config.h`.
3. **Client build:** build the React app with `VITE_API_URL` / `VITE_SOCKET_URL` pointing at the
   public API origin (or leave them empty when Express serves `client/dist` on the same origin).
   Express automatically serves `client/dist` if present and falls back to `index.html` for SPA
   routes.
4. **CORS:** set `CLIENT_URL` to your exact frontend origin(s), comma-separated.
5. **HTTPS:** terminate TLS at your reverse proxy / platform; the ESP32 should use `https://`.
6. **Email (optional):** configure `SMTP_*` and enable email alerts in Settings.
7. **Rate limits:** the API applies per-IP limits (see `server/src/middleware/rateLimiters.js`):
   3000 req/15 min in dev (600 in prod) globally, 500/15 min auth in dev (20 in prod), 240/min for
   device endpoints, 20/hour for contact. `trust proxy` is enabled for reverse proxies.
8. **Process manager:** run `npm start --prefix server` under PM2, systemd, Docker, or a PaaS; health
   check `GET /api/health`.

## Security notes

- Passwords hashed with bcrypt (cost 10) and never returned by the API.
- JWTs signed with `JWT_SECRET`; role checks on admin routes (`register`, `users`, key rotation,
  contact inbox).
- Device API keys generated with 192 bits of randomness, stored only as SHA-256 hashes, compared by
  hash lookup. Key rotation returns the raw key once.
- Every request body/query validated with Zod; unknown fields are stripped by the schemas.
- Helmet security headers, strict CORS allowlist in production, JSON body limit 1 MB.
- Device unique command ids prevent stale acknowledgements from clearing a newer command.
- TTL indexes auto-purge old sensor readings (30 days) and notifications (90 days).

## Troubleshooting

| Symptom | Fix |
| ------- | --- |
| API exits with "MongoDB connection failed" | You are in `NODE_ENV=production` or set `AUTO_MEMORY_FALLBACK=false`. Start MongoDB / fix `MONGODB_URI`, or use `USE_MEMORY_DB=true` in development. |
| In-memory MongoDB download fails on first boot | No network access for the binary download. Install MongoDB Community locally and keep `MONGODB_URI=mongodb://127.0.0.1:27017/fodder_sense`. |
| Data disappears after restart | You are using the in-memory database. Point `MONGODB_URI` at a real MongoDB for persistence. |
| Dashboard shows "Offline"/cannot reach API | Confirm the API is running on port `5050` and `client/.env` has `VITE_API_URL=http://localhost:5050/api` (or proxy target `http://127.0.0.1:5050`). Restart Vite after editing `.env`. |
| Live badge not green | Socket.io requires a valid JWT and an allowed origin. In production add the frontend origin to `CLIENT_URL`; in development any `localhost`/`127.0.0.1` port is accepted. |
| Port 5050 already in use | Change `PORT` in `server/.env`, update `client/.env` (`VITE_API_URL`, `VITE_SOCKET_URL`, `VITE_PROXY_TARGET`) and `config.h` on the device. |
| Demo values overwrite hardware readings | Turn **Demo Mode OFF** in Settings (or the manual pump/readings will compete with the simulator). |
| Email alerts not delivered | Fill `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` in `server/.env`, restart the API, then enable email alerts in Settings. In-app alerts work regardless. |
| Manual pump ON returns `AUTO_MODE_ACTIVE` | Switch pump mode to **Manual** in Settings or on the Automation page, or call `PATCH /api/automation/mode { "mode": "manual" }`. |
| Manual pump ON returns `LOW_WATER_LOCK` | Tank level is below `minWaterLevel`. Refill the tank or use the `refill` demo scenario when Demo Mode is on. |

---

Built as a complete MERN + IoT portfolio/course project: **sensors → API → database → real-time
dashboard → pump control → water savings**.
