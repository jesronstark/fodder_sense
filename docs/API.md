# Fodder Sense — API Reference

- **Local base URL:** `http://localhost:5050/api`
- **Production base URL:** `https://<your-vercel-domain>/api` (the same deployment also serves the React dashboard)
- **Postman collection:** [`postman/Fodder-Sense.postman_collection.json`](../postman/Fodder-Sense.postman_collection.json)

All endpoints are JSON REST. There is no WebSocket/socket server: the dashboard polls
the REST API (see [Serverless & polling notes](#serverless--polling-notes)).

---

## Conventions

### Response envelope

Success:

```json
{ "success": true, "data": { }, "message": "Optional human-readable message" }
```

Error:

```json
{
  "success": false,
  "message": "Human readable explanation",
  "code": "MACHINE_CODE",
  "details": [{ "field": "email", "message": "Enter a valid email address" }]
}
```

Common error codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
`DUPLICATE_KEY`, `CONFLICT`, `INVALID_ID`, `INVALID_REFERENCE`, `RATE_LIMITED`,
`AUTO_MODE_ACTIVE`, `SYSTEM_OFF`, `LOW_WATER_LOCK`, `NO_DEVICE`,
`DATABASE_UNAVAILABLE`, `INTERNAL_ERROR`.

`details` is present for validation errors (Zod issues mapped to `{ field, message }`).
Postgres errors are mapped centrally: unique violations → `409 DUPLICATE_KEY`, malformed
UUIDs → `400 INVALID_ID`, foreign-key mistakes → `400 INVALID_REFERENCE`, check
violations → `400 VALIDATION_ERROR`.

### Authentication

| Caller | Header | Notes |
| ------ | ------ | ----- |
| Dashboard users | `Authorization: Bearer <JWT>` | From `POST /api/auth/login`. Default lifetime 7 days (`JWT_EXPIRES_IN`). |
| IoT devices | `x-api-key: <device API key>` | Required for `/api/device/readings`, `/api/device/commands`, `/api/device/commands/:commandId/ack`. Keys are stored only as SHA-256 hashes. |
| Cron / maintenance | `Authorization: Bearer <CRON_SECRET>` or admin JWT | For `/api/cron` and `/api/cron/cleanup`. |
| Public | none | `GET /api/health`, `GET /api`, `POST /api/auth/login`, `POST /api/contact`. |

Admin-only routes: `POST /api/auth/register`, `GET /api/auth/users`,
`PATCH /api/auth/users/:id`, `POST /api/device/register`,
`POST /api/device/:deviceId/rotate-key`, `GET /api/contact`,
`PATCH /api/contact/:id/read`.

Every route except `GET /api/health`, `GET /api`, `POST /api/auth/login` and
`POST /api/contact` requires a JWT (device routes alternatively accept `x-api-key`).

### IDs & timestamps

All primary keys are Postgres UUIDs returned as string `id` (documents created before any
migration are not relevant — the schema starts empty). Timestamps are ISO-8601 UTC
strings and are serialized by Express's JSON output (`createdAt`, `updatedAt`, etc.).
JSONB columns (`thresholds`, `waterConfig`, `alerts`, `sensors`, `currentPumpState`,
`pendingCommand`, `sensorStatus`, `metadata`) are stored and returned in camelCase.

### Defaults

Stored settings are always merged with application defaults on read:

- **thresholds:** `minWaterLevel: 20`, `warningWaterLevel: 35`, `minTemp: 18`,
  `maxTemp: 32`, `highHumiditySkip: 85`, `highTempBoostTemp: 29`,
  `highTempBoostFactor: 1.5`, `maxPumpRunSeconds: 180`,
  `sensorOfflineTimeoutSeconds: 120`
- **waterConfig:** `traditionalBaselineLitersPerDay: 50`,
  `pumpFlowRateLitersPerMinute: 2.4`, `defaultCycleDays: 8`, `tankHeightCm: 42`
- **settings:** `farmName: "Fodder Sense Indoor Farm"`,
  `farmLocation: "Coimbatore, Tamil Nadu"`, `systemEnabled: true`, `pumpMode: "auto"`
- **alerts:** `emailEnabled: false`, `emailTo: ""`

### Rate limits

| Limiter | Scope | Limit |
| ------- | ----- | ----- |
| Global API | every `/api` request | 3000 / 15 min per IP in development, 600 in production |
| Auth | `POST /api/auth/login`, `POST /api/auth/register` | 500 / 15 min in development, 20 in production |
| Device | `/api/device/readings`, `/api/device/commands*` | 240 / minute per IP |
| Contact | `POST /api/contact` | 20 / hour per IP |

Rate-limited responses are `429` with `code: "RATE_LIMITED"`. Tests (`NODE_ENV=test`) skip
rate limiting.

### Database readiness, schema & bootstrap

- On each serverless cold start the first API request (except `/api/health` and `/api`)
  runs a memoised readiness step: it applies `supabase/schema.sql` when `public.users`
  does not exist yet (`DB_AUTO_MIGRATE=true`, default) and then bootstraps the first
  admin/controller **only if their tables are empty** and the env vars are set
  (`ADMIN_EMAIL` + `ADMIN_PASSWORD`; optional `BOOTSTRAP_DEVICE_ID` +
  `BOOTSTRAP_DEVICE_API_KEY`).
- No sample users, devices, trays, cycles, readings, schedules or alerts are ever
  created. The two physical tray slots (1 and 2) are returned as virtual placeholders
  until an operator edits them, at which point a `trays` row is created lazily.
- If the database cannot be reached, readiness returns
  `503 { code: "DATABASE_UNAVAILABLE" }`.

---

## Health & meta

### `GET /api/health`

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "service": "fodder-sense-api",
    "database": "connected",
    "uptimeSeconds": 310,
    "timestamp": "2026-12-20T01:09:16.515Z"
  }
}
```

Returns `503` with `status: "degraded"` and `database: "disconnected"` when Postgres is
unreachable.

### `GET /api`

Returns service name, version and documentation pointers.

---

## Auth & users

### `POST /api/auth/login`

Body: `{ "email": "admin@example.com", "password": "..." }`

Response `200`:

```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "user": {
      "id": "…",
      "name": "Farm Admin",
      "email": "admin@example.com",
      "role": "admin",
      "phone": "",
      "preferredLanguage": "en",
      "avatarUrl": "",
      "isActive": true,
      "lastLoginAt": "2026-12-20T01:10:00.000Z",
      "createdAt": "2026-12-20T01:00:00.000Z",
      "updatedAt": "2026-12-20T01:10:00.000Z"
    }
  }
}
```

Invalid email/password or disabled account → `401 UNAUTHORIZED`.

### `POST /api/auth/register` — admin only

```json
{
  "name": "Ravi Kumar",
  "email": "ravi@example.com",
  "password": "Farmer@12345",
  "role": "farmer",
  "phone": "+91 90000 11111",
  "preferredLanguage": "en"
}
```

- `name` 2–80 chars, valid email, `password` ≥ 8 chars, `role` `"admin"` or `"farmer"`
  (default `"farmer"`), optional `phone` (≤ 30), optional `preferredLanguage` `"en"` / `"ta"`.
- `201` → `{ data: { user }, message }`. Duplicate email → `409`.

### `GET /api/auth/me`

Returns `{ data: { user } }` for the authenticated user.

### `PATCH /api/auth/profile`

Body (any subset): `{ "name", "phone", "preferredLanguage": "en"|"ta", "avatarUrl" }`
(`avatarUrl` must be a URL or `""`). Returns `{ data: { user }, message: "Profile updated" }`.

### `POST /api/auth/change-password`

Body: `{ "currentPassword": "...", "newPassword": "at-least-8-chars" }`.
Wrong current password → `400`. Returns `{ success: true, message: "Password updated successfully" }`.

### `GET /api/auth/users` — admin only

Returns `{ data: { users: [...] } }` sorted newest first (password hashes are never returned).

### `PATCH /api/auth/users/:id` — admin only

Body (any subset): `{ "name", "role": "admin"|"farmer", "phone", "isActive": true|false, "preferredLanguage" }`.
Returns `{ data: { user }, message: "User updated" }`. An admin cannot disable their own
account (`400`).

---

## Sensors

### `GET /api/sensors/latest`

Dashboard bootstrap payload in one request:

```json
{
  "success": true,
  "data": {
    "latest": {
      "id": "…",
      "deviceId": "ESP32-FODDER-01",
      "temperature": 25.3,
      "humidity": 66.1,
      "waterLevel": 75,
      "waterLevelCm": 31.5,
      "flowRateLpm": 0,
      "pumpOn": false,
      "sensorStatus": { "dht22": "online", "waterLevel": "online", "pumpRelay": "online" },
      "source": "hardware",
      "recordedAt": "2026-12-20T01:15:02.000Z",
      "createdAt": "2026-12-20T01:15:02.000Z",
      "updatedAt": "2026-12-20T01:15:02.000Z"
    },
    "device": { "deviceId": "ESP32-FODDER-01", "status": "online", "currentPumpState": { "isOn": false }, "...": "…" },
    "settings": { "systemEnabled": true, "pumpMode": "auto", "thresholds": { }, "waterConfig": { }, "alerts": { } },
    "overallStatus": { "label": "Healthy", "level": "healthy", "reasons": [] },
    "trays": [
      {
        "id": "…",
        "trayNumber": 1,
        "name": "Fodder Tray 1",
        "status": "active",
        "cycleDays": 8,
        "growth": { "dayNumber": 6, "stage": "growing", "progressPercent": 63, "hoursRemaining": 58, "isReady": false },
        "activeCycle": { "id": "…", "cycleNumber": 4, "seedType": "Maize (Corn)" }
      }
    ],
    "unreadNotifications": 0,
    "criticalNotifications": 0
  }
}
```

`latest` is the newest reading for the primary (oldest registered) device, or `null`
before the first reading. `overallStatus.level` is `healthy`, `warning` or `critical`;
`reasons` lists the contributing conditions. `trays` always contains slots 1 and 2
(virtual empty placeholders if no row exists yet). Device API-key hashes and user
password hashes are never included.

### `GET /api/sensors/history`

Query: `range=1h|6h|24h|7d` (default `24h`), `limit` (1–600; defaults to 280 for `7d`
and 200 otherwise), `deviceId` (optional).

```json
{
  "success": true,
  "data": {
    "range": "24h",
    "readings": [{ "id": "…", "temperature": 25.3, "humidity": 66.1, "waterLevel": 75, "recordedAt": "…" }],
    "stats": {
      "avgTemp": 25.1, "minTemp": 24.4, "maxTemp": 26.0,
      "avgHumidity": 66.8, "minWaterLevel": 71, "maxWaterLevel": 79, "count": 200
    }
  }
}
```

When there are no readings, all stat values are `null` and `count` is `0`.

---

## Trays & growth cycles

### `GET /api/trays`

Returns both tray slots (1 and 2, ascending), each with computed `growth` and its
current active cycle embedded as `activeCycle` (or `null`):

```json
{
  "success": true,
  "data": {
    "trays": [
      {
        "id": "…",
        "trayNumber": 1,
        "name": "Fodder Tray 1",
        "seedType": "Maize (Corn)",
        "seedWeightKg": 1.5,
        "sowingDate": "2026-12-15T00:00:00.000Z",
        "cycleDays": 8,
        "status": "active",
        "currentCycleId": "…",
        "notes": "",
        "growth": {
          "dayNumber": 6, "stage": "growing", "progressPercent": 63,
          "expectedHarvestDate": "2026-12-23T00:00:00.000Z",
          "remainingMs": 200000000, "hoursRemaining": 56, "isReady": false
        },
        "activeCycle": { "id": "…", "cycleNumber": 4, "status": "active", "...": "…" }
      }
    ]
  }
}
```

Possible `status`: `active` | `harvested` | `empty`. Growth stages: `soaking`,
`germination`, `sprouting`, `growing`, `ready`, `empty`.

### `PATCH /api/trays/:trayNumber` — `:trayNumber` is `1` or `2`

Body (any subset): `{ "name", "seedType", "seedWeightKg": 0.1–25, "sowingDate": ISO date,
"cycleDays": 4–20, "notes" }`. Creates the tray row lazily on first edit. Keeps the active
cycle in sync (seed type/weight, cycle length, sowing date and expected harvest date).
Returns `{ data: { tray }, message: "Tray N updated" }`.

### `POST /api/trays/:trayNumber/new-cycle`

Starts a new cycle (the current active cycle, if any, is marked `cancelled`).

Body (all optional):

```json
{ "seedType": "Maize (Corn)", "seedWeightKg": 1.5, "cycleDays": 8, "sowingDate": "2026-12-20", "notes": "" }
```

`201` → `{ data: { tray, cycle }, message: "Cycle #N started for Tray N" }` and creates a
`harvest` notification.

### `POST /api/trays/:trayNumber/harvest`

Records a harvest for the active cycle. Body (optional):
`{ "yieldKg": 7.5, "notes": "Healthy green mat", "startNextCycle": true }`.

- `yieldKg` is `0–100` (nullable). Defaults to `seedWeightKg × 6.2` rounded to 0.1 kg.
- `waterUsedLiters` is estimated from `water_usage` rows between the sowing date and today.
- When `startNextCycle` is true, a new cycle starts immediately on the same tray.
- `400` if the tray has no active cycle. Response: `{ data: { tray, harvestedCycle }, message }`.

### `GET /api/trays/cycles`

Query: `trayNumber` (1–2), `status` (`active` | `harvested` | `cancelled`), `limit`
(1–100, default 40). Returns `{ data: { cycles: [...] } }` sorted by `sowingDate`
descending, then `cycleNumber` descending.

---

## Automation & pump control

### `GET /api/automation/status`

```json
{
  "success": true,
  "data": {
    "systemEnabled": true,
    "pumpMode": "auto",
    "pumpState": {
      "isOn": false, "startedAt": null, "maxStopAt": null,
      "triggerSource": "", "mode": "", "reason": "",
      "plannedDurationSeconds": 0, "logId": null
    },
    "thresholds": { "minWaterLevel": 20, "warningWaterLevel": 35, "maxPumpRunSeconds": 180, "": "…" },
    "thresholdState": {
      "waterSafe": true, "waterWarning": false,
      "highHumiditySkipActive": false, "highTempBoostActive": false, "tempOutOfRange": false
    },
    "latestReading": { "temperature": 25.3, "humidity": 66.1, "waterLevel": 75, "recordedAt": "…" },
    "nextSchedule": { "id": "…", "name": "Morning Mist Cycle", "time": "06:00", "durationSeconds": 60, "nextRunAt": "2026-12-21T00:30:00.000Z" },
    "deviceStatus": "online"
  }
}
```

### `PATCH /api/automation/system`

Body: `{ "enabled": false }`. Turning the system OFF stops any running pump, pauses
schedules and blocks manual pumping. Creates a `system` notification.
Response: `{ data: { settings }, message: "System switched OFF" }`.

### `PATCH /api/automation/mode`

Body: `{ "mode": "auto" }` or `{ "mode": "manual" }`. Creates a `system` notification.
Response: `{ data: { settings }, message }`.

### `POST /api/automation/pump`

Body: `{ "action": "ON" | "OFF", "durationSeconds": 60, "reason": "Optional note" }`

- `durationSeconds` is `5–1800` (default 60) and is capped by `thresholds.maxPumpRunSeconds`
  (and a hard minimum of 5 s).
- **ON** requires `pumpMode: "manual"` (`400 AUTO_MODE_ACTIVE`), `systemEnabled: true`
  (`400 SYSTEM_OFF`), and water level ≥ `minWaterLevel` (`400 LOW_WATER_LOCK`, also raises
  a critical low-water notification). The command (`action: "ON"`) is queued on the
  primary device and the pump is reported ON with a safety-capped duration.
- **OFF** stops the pump immediately, records actual runtime and estimated water usage
  (`(seconds / 60) × pumpFlowRateLitersPerMinute`), updates `water_usage` for today, and
  queues an `OFF` command for the ESP32.

Response: `{ data: { pumpState, log }, message: "Pump turned ON (Ns safety limit)" }`.

### `GET /api/automation/logs`

Query: `page` (default 1), `limit` (1–100, default 20), `action` (`ON` | `OFF` | `SKIPPED`
optional).

```json
{
  "success": true,
  "data": {
    "data": [{
      "id": "…", "deviceId": "ESP32-FODDER-01", "action": "ON", "mode": "auto",
      "triggerSource": "schedule", "scheduleId": "…", "durationSeconds": 60,
      "estimatedWaterLiters": 0, "reason": "Schedule \"Morning Mist Cycle\" ran for 60s",
      "triggeredBy": null, "triggeredByName": "Auto Scheduler",
      "waterLevelAtEvent": 75, "tempAtEvent": 25.3, "humidityAtEvent": 66.1,
      "startedAt": "…", "endedAt": null, "createdAt": "…", "updatedAt": "…"
    }],
    "total": 42, "page": 1, "limit": 20, "totalPages": 3
  }
}
```

### How automation runs without a timer

There is no long-running loop. `runAutomationTick()` is invoked:

1. during `GET /api/device/commands` (every ESP32 heartbeat),
2. after `POST /api/device/readings` completes the immediate alert/cutoff pipeline,
3. by `GET/POST /api/cron` (daily Vercel Cron or manual admin call).

Each tick performs offline detection (`sensorOfflineTimeoutSeconds` → device and sensors
marked `offline`, critical notification), pump safety cutoffs (system off, low water,
max runtime, planned duration reached), and auto-mode schedule execution. Schedule
execution is atomic: `UPDATE schedules SET last_run_at, last_run_key, last_outcome
WHERE id = $1 AND last_run_key IS DISTINCT FROM $2` prevents concurrent serverless
invocations from double-running a schedule. Adaptive rules skip high humidity
(≥ `highHumiditySkip`), boost duration by `highTempBoostFactor` when temperature is
≥ `highTempBoostTemp`, and always block below `minWaterLevel`. Pump stops triggered by
safety/timeouts queue an `OFF` command for the controller (it is picked up on the next
command poll).

---

## Schedules

Schedule object:

```json
{
  "id": "…",
  "name": "Morning Mist Cycle",
  "time": "06:00",
  "durationSeconds": 60,
  "daysOfWeek": [1, 2, 3, 4, 5, 6, 0],
  "enabled": true,
  "adaptiveEnabled": true,
  "lastRunAt": null,
  "lastRunKey": "",
  "lastOutcome": "",
  "notes": "",
  "createdBy": "…",
  "createdAt": "…",
  "updatedAt": "…"
}
```

`daysOfWeek` uses JavaScript day numbers: `0` = Sunday … `6` = Saturday.
`time` is 24-hour `HH:MM` (server local time).

| Method & path | Body | Response |
| ------------- | ---- | -------- |
| `GET /api/schedules` | — | `{ data: { schedules } }` sorted by time |
| `POST /api/schedules` | `{ name, time: "HH:MM", durationSeconds: 5–600, daysOfWeek: [0–6] (≥1), enabled?, adaptiveEnabled?, notes? }` | `201 { data: { schedule }, message }` |
| `PATCH /api/schedules/:id` | any subset of the above | `{ data: { schedule }, message: "Schedule updated" }` |
| `DELETE /api/schedules/:id` | — | `{ data: { id }, message: "Schedule deleted" }` |

---

## Water analytics

### `GET /api/water/summary`

```json
{
  "success": true,
  "data": {
    "today":   { "litersUsed": 3.8, "baselineLiters": 50.0, "litersSaved": 46.2, "savingsPercent": 92.4, "pumpRunCount": 2, "totalPumpSeconds": 95, "days": 1 },
    "week":    { "litersUsed": 46.6, "baselineLiters": 350.0, "litersSaved": 303.4, "savingsPercent": 86.7, "pumpRunCount": 22, "totalPumpSeconds": 1165, "days": 7 },
    "month":   { "litersUsed": 224.5, "baselineLiters": 1500.0, "litersSaved": 1275.5, "savingsPercent": 85.0, "pumpRunCount": 103, "totalPumpSeconds": 5612, "days": 30 },
    "allTime": { "litersUsed": 224.5, "baselineLiters": 1500.0, "litersSaved": 1275.5, "savingsPercent": 85.0, "pumpRunCount": 103, "totalPumpSeconds": 5612, "days": 30 },
    "baselineLitersPerDay": 50,
    "pumpFlowRateLitersPerMinute": 2.4
  }
}
```

- `today` uses `baselineLitersPerDay` when no row exists yet (`days: 0`).
- `week` covers today and the previous 6 calendar days; `month` covers today and the
  previous 29 days.
- `litersSaved` is clamped at 0; `savingsPercent` can be negative when usage exceeds the
  baseline.

### `GET /api/water/daily?days=14`

`days` is 1–90 (default 14). Returns one entry per day ascending, with gaps zero-filled:

```json
{
  "success": true,
  "data": {
    "days": [
      { "date": "2026-12-19", "litersUsed": 7.5, "baselineLiters": 50, "pumpRunCount": 4, "savingsPercent": 85.0 }
    ]
  }
}
```

### `GET /api/water/records`

Query: `page` (default 1), `limit` (1–100, default 10), `search` (matches date or source),
`startDate` / `endDate` (`YYYY-MM-DD`).

```json
{
  "success": true,
  "data": {
    "records": [{
      "id": "…", "date": "2026-12-19", "litersUsed": 7.5, "baselineLiters": 50,
      "litersSaved": 42.5, "savingsPercent": 85.0, "pumpRunCount": 4,
      "totalPumpSeconds": 188, "avgTemp": 25.4, "avgHumidity": 67.1,
      "source": "measured", "createdAt": "…", "updatedAt": "…"
    }],
    "total": 30, "page": 1, "limit": 10, "totalPages": 3
  }
}
```

`source` is `measured` for values computed from real pump runs. `litersSaved` and
`savingsPercent` are computed on read.

### `GET /api/water/export`

Same filters as `/records`. Returns `text/csv` as an attachment
(`fodder-sense-water-usage.csv`, first 100 matching rows) with columns:

`Date, Fodder Sense Usage (L), Traditional Baseline (L), Water Saved (L), Savings (%),
Pump Runs, Total Pump Runtime (s), Avg Temp (C), Avg Humidity (%), Data Source`

> CSV export requires the `Authorization` header, so fetch it with the JWT and download
> the blob (as the dashboard does) rather than a plain link.

---

## Notifications

Notification object:

```json
{
  "id": "…",
  "type": "low_water",
  "severity": "critical",
  "title": "Critical Low Water Level",
  "message": "Water tank is at 14%, below safe minimum (20%). Pump locked until refilled.",
  "read": false,
  "readAt": null,
  "metadata": { "waterLevel": 14 },
  "createdAt": "2026-12-20T01:05:00.000Z",
  "updatedAt": "2026-12-20T01:05:00.000Z"
}
```

`type`: `low_water` | `high_temp` | `low_temp` | `sensor_failure` | `pump_status` |
`schedule` | `harvest` | `system` | `device` | `contact`.
`severity`: `info` | `warning` | `critical`.

Alert cooldowns are best-effort in memory per serverless instance (low water critical
2 min, low water warning 5 min, temperature 3 min, sensor fault 2 min, device offline
5 min).

### `GET /api/notifications`

Query: `page` (default 1), `limit` (1–100, default 25), `type`, `severity`,
`unreadOnly=true|false`.

```json
{
  "success": true,
  "data": {
    "data": [ /* notification objects, newest first */ ],
    "total": 6,
    "page": 1,
    "limit": 25,
    "totalPages": 1,
    "counts": { "total": 24, "unread": 6, "critical": 0 }
  }
}
```

`counts` always reflects the entire table, not just the filtered page.

### `PATCH /api/notifications/:id/read`

Marks one notification read and returns `{ data: { notification, counts } }`.

### `PATCH /api/notifications/read-all`

Marks all unread notifications read. Returns
`{ data: { counts }, message: "All notifications marked as read" }`.

### `DELETE /api/notifications/:id`

Deletes one notification. Returns `{ data: { counts }, message: "Notification removed" }`.

### `DELETE /api/notifications`

Deletes **all** notifications. Returns
`{ data: { counts }, message: "All notifications cleared" }`.

All mutations return the updated `{ total, unread, critical }` counts.

---

## Settings

### `GET /api/settings`

```json
{
  "success": true,
  "data": {
    "settings": {
      "key": "global",
      "farmName": "Fodder Sense Indoor Farm",
      "farmLocation": "Coimbatore, Tamil Nadu",
      "systemEnabled": true,
      "pumpMode": "auto",
      "thresholds": {
        "minWaterLevel": 20, "warningWaterLevel": 35,
        "minTemp": 18, "maxTemp": 32,
        "highHumiditySkip": 85, "highTempBoostTemp": 29, "highTempBoostFactor": 1.5,
        "maxPumpRunSeconds": 180, "sensorOfflineTimeoutSeconds": 120
      },
      "waterConfig": {
        "traditionalBaselineLitersPerDay": 50,
        "pumpFlowRateLitersPerMinute": 2.4,
        "defaultCycleDays": 8,
        "tankHeightCm": 42
      },
      "alerts": { "emailEnabled": false, "emailTo": "" },
      "updatedBy": null,
      "createdAt": "…",
      "updatedAt": "…"
    },
    "emailConfigured": false
  }
}
```

The settings row is created lazily with defaults on first read.

### `PATCH /api/settings`

Body: any subset of `farmName`, `farmLocation`, `systemEnabled`, `pumpMode`,
`thresholds`, `waterConfig`, `alerts`. Nested objects are shallow-merged with existing
values.

Validation rules (Zod + cross-field checks):

- `minWaterLevel`, `warningWaterLevel` `0–100`; `minWaterLevel < warningWaterLevel`.
- `minTemp`, `maxTemp` `-10–60`; `minTemp < maxTemp`.
- `highHumiditySkip` `0–100`; `highTempBoostTemp` `0–60`; `highTempBoostFactor` `1–4`.
- `maxPumpRunSeconds` integer `5–1800`; `sensorOfflineTimeoutSeconds` integer `15–3600`.
- `traditionalBaselineLitersPerDay` `1–1000`; `pumpFlowRateLitersPerMinute` `0.1–50`;
  `defaultCycleDays` integer `4–20`; `tankHeightCm` `5–300`.
- `alerts.emailTo` must be empty or a valid email.

Side effects:

- `systemEnabled: false` stops a running pump safely.
- Changing `traditionalBaselineLitersPerDay` recalculates `baseline_liters` on historical
  `water_usage` rows.
- Response: `{ data: { settings, emailConfigured }, message: "Settings saved" }`.

Example validation error:

```json
{
  "success": false,
  "message": "Please check the highlighted fields and try again.",
  "code": "VALIDATION_ERROR",
  "details": [{ "field": "thresholds.minWaterLevel", "message": "Too big: expected number to be <=100" }]
}
```

---

## Device API (ESP32)

Device endpoints require `x-api-key: <device API key>` and are rate-limited to 240 req/min
per IP. The controller is identified by its key; unknown keys return `401 UNAUTHORIZED`.

### `POST /api/device/readings`

Body:

```json
{
  "temperature": 26.4,
  "humidity": 68.0,
  "waterLevel": 78.5,
  "waterLevelCm": 29.0,
  "flowRateLpm": 0,
  "pumpOn": false,
  "sensorStatus": { "dht22": "online", "waterLevel": "online", "pumpRelay": "online" },
  "rssi": -58,
  "ipAddress": "192.168.1.42",
  "firmwareVersion": "1.3.0"
}
```

Required: `temperature` (-40–100), `humidity` (0–100), `waterLevel` (0–100).
Optional: `waterLevelCm` (0–500 or null), `flowRateLpm` (0–100, default 0), `pumpOn`,
`sensorStatus` (`online` | `offline` | `faulty` per sensor), `rssi` (-120–0), `ipAddress`,
`firmwareVersion`. Unknown fields are stripped. Readings are always stored with
`source: "hardware"`.

Response `201`:

```json
{
  "success": true,
  "data": {
    "readingId": "…",
    "recordedAt": "2026-12-20T01:15:02.000Z",
    "overallStatus": "healthy",
    "systemEnabled": true,
    "command": null
  }
}
```

`command` is the pending command
(`{ commandId, action: "ON"|"OFF", durationSeconds, reason, issuedAt, issuedBy }`) if one
is queued, otherwise `null`.

Ingest pipeline:

1. Stores the reading, updates device status/sensors/`lastSeenAt`/RSSI/firmware.
2. Raises notifications: critical low water (< `minWaterLevel`, 2 min cooldown), low
   water warning (< `warningWaterLevel`, 5 min), high/low temperature (3 min), sensor
   fault (any sensor `faulty`, 2 min). Optional email alerts go through `SMTP_*`.
3. If the pump is running and water drops below `minWaterLevel`, immediately calls
   `stopPump` with trigger `safety_low_water` (which queues an `OFF` command, records
   water usage and raises a critical alert).
4. Runs the automation tick after ingestion (best-effort).

### `GET /api/device/commands`

Marks the device online, runs one automation tick, and returns pending pump commands and
safety limits:

```json
{
  "success": true,
  "data": {
    "deviceId": "ESP32-FODDER-01",
    "systemEnabled": true,
    "pumpMode": "auto",
    "command": {
      "commandId": "cmd_0123456789abcdef",
      "action": "ON",
      "durationSeconds": 60,
      "reason": "Schedule \"Morning Mist Cycle\" ran for 60s",
      "issuedAt": "2026-12-20T01:16:00.000Z",
      "issuedBy": "System"
    },
    "safety": { "minWaterLevel": 20, "maxPumpRunSeconds": 180 },
    "serverTime": "2026-12-20T01:16:01.000Z"
  }
}
```

`command` is `null` when nothing is pending. `pumpMode` is `"auto"` or `"manual"`.

### `POST /api/device/commands/:commandId/ack`

Body: `{ "rssi": -58 }` (optional `rssi` updates the device record). Clears the pending
command if the `commandId` matches; then runs one automation tick. Returns
`{ success: true, message: "Command <id> acknowledged" }`.

### `GET /api/device/status` — JWT

Returns `{ data: { device, devices } }` (the primary/oldest device plus all devices).
API key hashes are never returned; `apiKeyPrefix` is shown for identification.

### `POST /api/device/register` — admin JWT

Registers a controller and returns its raw API key **once** (only the SHA-256 hash is
stored). Body:

```json
{ "deviceId": "ESP32-FODDER-01", "name": "Rack Controller", "type": "ESP32", "apiKey": "optional-custom-key-12-chars-min", "firmwareVersion": "1.3.0" }
```

`deviceId` is 3–60 chars matching `[A-Za-z0-9._-]+`; `apiKey` is optional (≥ 12 chars;
otherwise a random `fs_live_<hex>` key is generated). Response `201`:

```json
{
  "success": true,
  "data": {
    "device": { "id": "…", "deviceId": "ESP32-FODDER-01", "apiKeyPrefix": "fs_live_ab12" },
    "apiKey": "fs_live_…"
  },
  "message": "Device registered. Save the API key now — it will not be shown again."
}
```

### `POST /api/device/:deviceId/rotate-key` — admin JWT

Generates a new random device key, stores only its hash, and returns the raw key once:

```json
{
  "success": true,
  "data": { "device": { "deviceId": "ESP32-FODDER-01", "apiKeyPrefix": "fs_live_ab12" }, "apiKey": "fs_live_…" },
  "message": "New API key generated. Save it now — it will not be shown again."
}
```

---

## Maintenance / Cron

### `GET` or `POST /api/cron` (alias: `/api/cron/cleanup`)

Requires either `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this
automatically when `CRON_SECRET` is configured in the Vercel project) or an admin JWT.
Missing/invalid credentials → `401`.

Performs:

1. Deletes `sensor_readings` older than `SENSOR_READING_TTL_DAYS` (default 30).
2. Deletes `notifications` older than `NOTIFICATION_TTL_DAYS` (default 90).
3. Runs one automation tick (offline detection, safety cutoffs, due schedules).

Response:

```json
{
  "success": true,
  "data": {
    "prunedReadings": 0,
    "prunedNotifications": 0,
    "actions": [],
    "retentionDays": { "sensorReadings": 30, "notifications": 90 },
    "timestamp": "2026-12-20T02:20:38.799Z"
  }
}
```

`vercel.json` schedules this daily at `0 0 * * *` (Hobby-plan compatible). Keep
`CRON_SECRET` set in Vercel so the cron call is authorized.

---

## Contact

### `POST /api/contact` (public, rate-limited 20/hour per IP)

```json
{
  "name": "Murugan S.",
  "email": "murugan@example.com",
  "subject": "Question about the ESP32 firmware",
  "message": "How do I set the tank height for my 200 L drum?"
}
```

`name` 2–80, valid `email`, `subject` 3–140, `message` 10–2000. Creates a
`contact_messages` record and an admin notification (`type: "contact"`). `201` response:

```json
{
  "success": true,
  "data": { "contact": { "id": "…", "name": "…", "email": "…", "subject": "…", "message": "…", "read": false, "createdAt": "…" } },
  "message": "Thank you! Your message has been received — we will reply soon."
}
```

### `GET /api/contact` — admin

Returns the latest 100 contact messages: `{ data: { messages } }`.

### `PATCH /api/contact/:id/read` — admin

Marks a message read: `{ data: { contact } }`.

---

## Serverless & polling notes

- **No WebSocket server.** `SocketContext` in the React client keeps its context API for
  compatibility but exposes `socket: null`. It polls `GET /api/sensors/latest` and
  `GET /api/notifications?limit=6` every 8 seconds (pausing when the tab is hidden) and
  appends new readings to `liveBuffer` so charts stay live.
- **Notifications page** polls its list every 15 s; **Water page** polls summary/daily
  every 20 s while visible.
- **Automation/safety** runs on device heartbeats, ingest and the cron endpoint — never
  on a background timer.
- **One deployment serves everything:** `vercel.json` rewrites requests to
  `api/index.js`, which exports the Express app; Express serves `/api/*` and the built
  React app from `client/dist` with an SPA fallback.

---

## Quick reference — cURL

```bash
# Login (bash)
TOKEN=$(curl -s -X POST http://localhost:5050/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-password"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).data.token")

# Latest dashboard snapshot
curl -s http://localhost:5050/api/sensors/latest -H "Authorization: Bearer $TOKEN"

# Register a device (admin) — copy the returned apiKey once
curl -s -X POST http://localhost:5050/api/device/register \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"deviceId":"ESP32-FODDER-01","name":"Rack Controller"}'

# Manual pump ON (requires manual mode)
curl -s -X POST http://localhost:5050/api/automation/pump \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"action":"ON","durationSeconds":30}'

# Device push (ESP32 path)
curl -s -X POST http://localhost:5050/api/device/readings \
  -H "Content-Type: application/json" -H "x-api-key: $DEVICE_API_KEY" \
  -d '{"temperature":26.4,"humidity":68,"waterLevel":78.5,"waterLevelCm":29}'

# Maintenance run (cron secret or admin JWT)
curl -s http://localhost:5050/api/cron -H "Authorization: Bearer $CRON_SECRET"
```

PowerShell equivalents: use `Invoke-RestMethod` with
`-Headers @{ Authorization = "Bearer $token" }` and `ConvertTo-Json` bodies; or import
the Postman collection.
