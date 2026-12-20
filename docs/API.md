# Fodder Sense — API Reference

Base URL (local): `http://localhost:5050/api`
Socket.io origin (local): `http://localhost:5050`

All REST endpoints are JSON. A Postman collection is available at
[`postman/Fodder-Sense.postman_collection.json`](../postman/Fodder-Sense.postman_collection.json).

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

`details` is present only for validation errors. Common error codes: `VALIDATION_ERROR`,
`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `RATE_LIMITED`, `AUTO_MODE_ACTIVE`, `LOW_WATER_LOCK`,
`SYSTEM_DISABLED`, `DEVICE_OFFLINE`, `CONFLICT`, `INTERNAL_ERROR`.

### Authentication

| Caller | Header | Notes |
| ------ | ------ | ----- |
| Dashboard users | `Authorization: Bearer <JWT>` | From `POST /api/auth/login`. Default lifetime 7 days (`JWT_EXPIRES_IN`). |
| IoT devices | `x-api-key: <device API key>` | Required for `/api/device/readings`, `/api/device/commands`, `/api/device/commands/:commandId/ack`. Keys are stored as SHA-256 hashes. |
| Public | none | `GET /api/health`, `GET /api`, `POST /api/auth/login`, `POST /api/contact`. |

Every route except `GET /api/health`, `GET /api`, `POST /api/auth/login` and `POST /api/contact`
requires a JWT (device routes alternatively accept `x-api-key`). Admin-only routes
(`POST /api/auth/register`, `GET/PATCH /api/auth/users*`, `POST /api/device/:deviceId/rotate-key`,
`GET /api/contact`, `PATCH /api/contact/:id/read`) additionally require `role: "admin"`.

### IDs & timestamps

MongoDB documents are returned with `id` (string) instead of `_id`, plus `createdAt` / `updatedAt`.
Timestamps are ISO-8601 UTC strings.

### Rate limits

| Limiter | Scope | Limit |
| ------- | ----- | ----- |
| Global API | every `/api` request | 3000 / 15 min per IP in development, 600 in production |
| Auth | `POST /api/auth/login`, `POST /api/auth/register` | 500 / 15 min in development, 20 in production |
| Device | `/api/device/readings`, `/device/commands*` | 240 / minute per IP |
| Contact | `POST /api/contact` | 20 / hour per IP |

Rate-limited responses are `429` with `code: "RATE_LIMITED"`.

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

### `GET /api`

Returns service name, version and links to documentation.

---

## Auth & users

### `POST /api/auth/login`

Body: `{ "email": "admin@foddersense.io", "password": "Admin@12345" }`

Response `200`:

```json
{
  "success": true,
  "data": {
    "token": "<jwt>",
    "user": {
      "id": "…",
      "name": "Dr. Kavitha Rajan",
      "email": "admin@foddersense.io",
      "role": "admin",
      "phone": "",
      "preferredLanguage": "en",
      "avatarUrl": "",
      "isActive": true,
      "lastLoginAt": "2026-12-20T01:10:00.000Z"
    }
  },
  "message": "Welcome back, Dr.!"
}
```

Invalid credentials return `401`. Disabled accounts (`isActive: false`) cannot log in.

### `POST /api/auth/register` — admin only

Body:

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

- `name` 2–80 chars, valid email, `password` ≥ 8 chars, `role` `"admin"` or `"farmer"` (default
  `"farmer"`), optional `phone` (≤ 30), optional `preferredLanguage` `"en"` / `"ta"`.
- `201` → `{ data: { user } }`. Duplicate email → `409`.

### `GET /api/auth/me`

Returns `{ data: { user } }` for the authenticated user.

### `PATCH /api/auth/profile`

Body (any subset): `{ "name", "phone", "preferredLanguage": "en"|"ta", "avatarUrl" }`
(`avatarUrl` must be a URL or `""`). Returns `{ data: { user }, message: "Profile updated" }`.

### `POST /api/auth/change-password`

Body: `{ "currentPassword": "...", "newPassword": "at-least-8-chars" }`.
Wrong current password → `400`. Returns `{ success: true, message: "Password updated successfully" }`.

### `GET /api/auth/users` — admin only

Returns `{ data: { users: [...] } }` sorted newest first (without password hashes).

### `PATCH /api/auth/users/:id` — admin only

Body (any subset): `{ "name", "role": "admin"|"farmer", "phone", "isActive": true|false, "preferredLanguage" }`.
Returns `{ data: { user }, message: "User updated" }`. An admin cannot disable their own account
(`400`).

---

## Sensors

### `GET /api/sensors/latest`

Dashboard bootstrap payload in one request:

```json
{
  "success": true,
  "data": {
    "latest": {
      "id": "…", "deviceId": "ESP32-FODDER-01",
      "temperature": 25.3, "humidity": 66.1,
      "waterLevel": 75, "waterLevelCm": 31.5,
      "flowRateLpm": 0, "pumpOn": false, "source": "simulator",
      "sensorStatus": { "dht22": "online", "waterLevel": "online", "pumpRelay": "online" },
      "recordedAt": "2026-12-20T01:15:02.000Z"
    },
    "device": { "deviceId": "ESP32-FODDER-01", "status": "online", "currentPumpState": { "isOn": false }, "...": "…" },
    "settings": { "systemEnabled": true, "pumpMode": "auto", "demoMode": true, "thresholds": { }, "waterConfig": { }, "alerts": { } },
    "overallStatus": { "level": "healthy", "label": "Healthy", "reasons": [] },
    "trays": [{ "trayNumber": 1, "name": "Tray 1 — North Rack", "growth": { "stage": "growing", "dayNumber": 6, "totalDays": 8, "progressPercent": 63 } }],
    "unreadNotifications": 6,
    "criticalNotifications": 0,
    "simulatorState": { "scenario": "normal", "": "…" }
  }
}
```

`overallStatus.level` is one of `healthy`, `warning`, `critical`, `offline`. `simulatorState` is
`null` when Demo Mode is off.

### `GET /api/sensors/history`

Query: `range=1h|6h|24h|7d` (default `24h`), `limit` (1–600), `deviceId` (optional).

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

### `POST /api/sensors/demo-action`

Requires Demo Mode enabled (`400` otherwise). Body: `{ "action": "refill" }` where action is one of:

| Action | Effect on simulator |
| ------ | ------------------- |
| `refill` | Tank back to ~92% |
| `hot_spike` | Temperature spike to ~35°C |
| `low_water` | Tank drops to ~14% (triggers low-water alerts / pump lock) |
| `high_humidity` | Humidity rises to ~90% (adaptive skip) |
| `sensor_fault` | DHT22 marked faulty |
| `normalize` | Return to normal conditions |

Response: `{ success: true, data: { simState }, message: "Demo scenario \"low_water\" applied" }`.

---

## Trays & growth cycles

### `GET /api/trays`

Returns both trays, each with its current cycle embedded:

```json
{
  "success": true,
  "data": {
    "trays": [
      {
        "id": "…", "trayNumber": 1, "name": "Tray 1 — North Rack",
        "seedType": "Maize (Corn)", "seedWeightKg": 1.5,
        "sowingDate": "2026-12-15T00:00:00.000Z", "cycleDays": 8,
        "status": "active", "notes": "",
        "cycleNumber": 4,
        "growth": { "stage": "growing", "dayNumber": 6, "totalDays": 8, "progressPercent": 63, "daysRemaining": 3 }
      }
    ]
  }
}
```

Possible `status`: `active` | `harvested` | `empty`. Growth stages: `soaking`, `germination`,
`sprouting`, `growing`, `ready`, `harvested`, `empty`.

### `PATCH /api/trays/:trayNumber` — `:trayNumber` is `1` or `2`

Body (any subset): `{ "name", "seedType", "seedWeightKg": 0.1–25, "sowingDate": "YYYY-MM-DD", "cycleDays": 4–20, "notes" }`.
Returns `{ data: { tray }, message }`, broadcasts `tray:updated`.

### `POST /api/trays/:trayNumber/new-cycle`

Starts a new cycle (current active cycle, if any, is marked `cancelled`).

Body (all optional):

```json
{ "seedType": "Maize (Corn)", "seedWeightKg": 1.5, "cycleDays": 8, "sowingDate": "2026-12-20", "notes": "" }
```

`201` → `{ data: { tray, cycle }, message }`, broadcasts `tray:updated` and emits a `schedule`/growth
notification.

### `POST /api/trays/:trayNumber/harvest`

Records a harvest for the active cycle.

Body (optional): `{ "yieldKg": 7.5, "notes": "Healthy green mat", "startNextCycle": true }`

`yieldKg` is `0–100` (nullable). When `startNextCycle` is true, a new cycle starts immediately on the
same tray. Response: `{ data: { tray, harvestedCycle }, message }`.

### `GET /api/trays/cycles`

Query: `trayNumber` (1–2), `status` (`active` | `harvested` | `cancelled`), `limit` (1–100, default
40). Returns `{ data: { cycles: [...] } }` sorted by `sowingDate` descending (includes `yieldKg`,
`sowingDate`, `harvestDate`, `cycleDays`, `seedType`, `trayNumber`, `cycleNumber`, `status`).

---

## Automation & pump control

### `GET /api/automation/status`

```json
{
  "success": true,
  "data": {
    "systemEnabled": true,
    "pumpMode": "auto",
    "pumpState": { "isOn": false, "startedAt": null, "durationSeconds": 0, "reason": "" },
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

Body: `{ "enabled": false }`. Turning the system OFF stops any running pump, pauses schedules and
blocks manual pumping. Broadcasts `settings:updated` and creates a `system` notification.

Response: `{ data: { settings }, message: "System switched OFF" }`.

### `PATCH /api/automation/mode`

Body: `{ "mode": "auto" }` or `{ "mode": "manual" }`. Response: `{ data: { settings }, message: "Switched to Manual mode" }`.
Creates a `system` notification and broadcasts `settings:updated`.

### `POST /api/automation/pump`

Body: `{ "action": "ON" | "OFF", "durationSeconds": 60, "reason": "Optional note" }`

- `durationSeconds` is `5–1800` (default 60) and is capped by `thresholds.maxPumpRunSeconds`.
- **ON** requires `pumpMode: "manual"` (`400 AUTO_MODE_ACTIVE`), `systemEnabled: true`
  (`400 SYSTEM_DISABLED`), and water level ≥ `minWaterLevel` (`400 LOW_WATER_LOCK`). The command is
  queued for the device and the pump is reported ON with a safety-capped duration.
- **OFF** stops the pump immediately and logs the event.

Response: `{ data: { pumpState, log }, message: "Pump turned ON (60s safety limit)" }`.
Broadcasts `pump:status` (and `sensor:reading`/`water:updated` via the automation service).

### `GET /api/automation/logs`

Query: `page` (default 1), `limit` (1–100, default 20), `action` (`ON` | `OFF` optional).

```json
{
  "success": true,
  "data": {
    "data": [{
      "id": "…", "action": "ON", "mode": "auto", "triggerSource": "schedule",
      "reason": "Morning Mist Cycle", "durationSeconds": 60, "waterLevelAtRun": 75,
      "startedAt": "…", "endedAt": "…", "createdAt": "…"
    }],
    "total": 42, "page": 1, "limit": 20, "totalPages": 3
  }
}
```

---

## Schedules

Schedule object:

```json
{
  "id": "…", "name": "Morning Mist Cycle", "time": "06:00", "durationSeconds": 60,
  "daysOfWeek": [1, 2, 3, 4, 5, 6, 0], "enabled": true, "adaptiveEnabled": true,
  "notes": "", "createdBy": "…", "createdAt": "…", "updatedAt": "…"
}
```

`daysOfWeek` uses JavaScript day numbers: `0` = Sunday … `6` = Saturday.

| Method & path | Body | Response |
| ------------- | ---- | -------- |
| `GET /api/schedules` | — | `{ data: { schedules } }` sorted by time |
| `POST /api/schedules` | `{ name, time: "HH:MM", durationSeconds: 5–600, daysOfWeek: [0–6] (≥1), enabled?, adaptiveEnabled?, notes? }` | `201 { data: { schedule }, message }` |
| `PATCH /api/schedules/:id` | any subset of the above | `{ data: { schedule }, message: "Schedule updated" }` |
| `DELETE /api/schedules/:id` | — | `{ data: { id }, message: "Schedule deleted" }` |

All schedule mutations broadcast `schedule:updated`.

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

### `GET /api/water/daily?days=14`

`days` is 1–90 (default 14). Returns one entry per day (zero-filled):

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
      "source": "simulated", "createdAt": "…", "updatedAt": "…"
    }],
    "total": 30, "page": 1, "limit": 10, "totalPages": 3
  }
}
```

`source` is `seed` (sample data), `simulated` (built-in simulator / standalone simulator), or
`measured` (hardware).

### `GET /api/water/export`

Same filters as `/records`. Returns `text/csv` as an attachment (`fodder-sense-water-usage.csv`, first
100 matching rows) with columns:

`Date, Fodder Sense Usage (L), Traditional Baseline (L), Water Saved (L), Savings (%), Pump Runs,
Total Pump Runtime (s), Avg Temp (C), Avg Humidity (%), Data Source`

> CSV export requires the `Authorization` header, so use `axios`/`fetch` with the JWT and download
> the blob (as the dashboard does) rather than a plain link.

---

## Notifications

Notification object:

```json
{
  "id": "…", "type": "low_water", "severity": "critical",
  "title": "Critical: Low Water Level", "message": "Tank at 14%. Pump locked to protect it.",
  "read": false, "readAt": null, "metadata": { },
  "createdAt": "2026-12-20T01:05:00.000Z", "updatedAt": "…"
}
```

`type`: `low_water` | `high_temp` | `low_temp` | `sensor_failure` | `pump_status` | `schedule` |
`harvest` | `system` | `device` | `contact`.
`severity`: `info` | `warning` | `critical`.

### `GET /api/notifications`

Query: `page` (default 1), `limit` (1–100, default 25), `type`, `severity`,
`unreadOnly=true|false`.

```json
{
  "success": true,
  "data": {
    "data": [ /* notification objects, newest first */ ],
    "total": 6, "page": 1, "limit": 25, "totalPages": 1,
    "counts": { "total": 24, "unread": 6, "critical": 0 }
  }
}
```

`counts` always reflects the entire collection, not just the filtered page.

### `PATCH /api/notifications/:id/read`

Marks one notification read and returns `{ data: { notification, counts } }`. Broadcasting a
`notification:counts` event.

### `PATCH /api/notifications/read-all`

Marks all unread notifications read. Returns `{ data: { counts }, message: "All notifications marked as read" }`.

### `DELETE /api/notifications/:id`

Deletes one notification. Returns `{ data: { counts }, message: "Notification removed" }`.

### `DELETE /api/notifications`

Deletes **all** notifications. Returns `{ data: { counts }, message: "All notifications cleared" }`.

All mutations broadcast `notification:counts` with `{ total, unread, critical }`.

---

## Settings

### `GET /api/settings`

```json
{
  "success": true,
  "data": {
    "settings": {
      "id": "…",
      "farmName": "Fodder Sense Indoor Farm",
      "farmLocation": "Coimbatore, Tamil Nadu",
      "systemEnabled": true,
      "pumpMode": "auto",
      "demoMode": true,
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
      "alerts": { "emailEnabled": false, "emailTo": "" }
    },
    "emailConfigured": false
  }
}
```

### `PATCH /api/settings`

Body: any subset of `farmName`, `farmLocation`, `systemEnabled`, `pumpMode`, `demoMode`,
`thresholds`, `waterConfig`, `alerts`. Nested objects are merged with existing values.

Validation rules (Zod + service-level cross-field checks):

- `minWaterLevel` and `warningWaterLevel` are `0–100`; `minWaterLevel < warningWaterLevel`.
- `minTemp` / `maxTemp` are `-10–60`; `minTemp < maxTemp`.
- `highHumiditySkip` `0–100`; `highTempBoostTemp` `0–60`; `highTempBoostFactor` `1–4`.
- `maxPumpRunSeconds` integer `5–1800`; `sensorOfflineTimeoutSeconds` integer `15–3600`.
- `traditionalBaselineLitersPerDay` `1–1000`; `pumpFlowRateLitersPerMinute` `0.1–50`;
  `defaultCycleDays` integer `4–20`; `tankHeightCm` `5–300`.
- `alerts.emailTo` must be empty or a valid email.

Side effects:

- `systemEnabled: false` stops a running pump safely.
- Changing `traditionalBaselineLitersPerDay` recalculates historical water records.
- Response: `{ data: { settings, emailConfigured }, message: "Settings saved" }`; broadcasts
  `settings:updated`.

Example validation error:

```json
{
  "success": false,
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "details": [{ "field": "thresholds.minWaterLevel", "message": "Too small: expected number to be >=0" }]
}
```

---

## Device API (ESP32 / simulator)

All three endpoints require `x-api-key: <device API key>` and are rate-limited to 240 req/min per IP.
The optional `x-device-id` header may be sent for logging; the device is identified by its key.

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
  "firmwareVersion": "1.3.0-esp32",
  "source": "hardware"
}
```

Required: `temperature` (-40–100), `humidity` (0–100), `waterLevel` (0–100). Optional:
`waterLevelCm` (0–500 or null), `flowRateLpm` (0–100, default 0), `pumpOn`, `sensorStatus`
(`online` | `offline` | `faulty` per sensor), `rssi` (-120–0), `ipAddress`, `firmwareVersion`,
`source` (`hardware` | `simulator`, default `hardware`). Unknown fields (e.g. `deviceId`) are
ignored.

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

`command` is the pending command (`{ commandId, action: "ON"|"OFF", durationSeconds, reason, issuedAt }`)
if one is queued, otherwise `null` — the device may act on it immediately or wait for polling.

The ingest pipeline validates thresholds, raises notifications (low water, temperature out of range,
sensor fault, device offline), updates device status/attributes, evaluates the automation loop
(schedules + adaptive rules) and broadcasts `sensor:reading`, plus `pump:status` /
`water:updated` when the pump stops. When a run ends, water usage is recorded in `WaterUsage`.

### `GET /api/device/commands`

Marks the device online and returns pending pump commands and safety limits:

```json
{
  "success": true,
  "data": {
    "deviceId": "ESP32-FODDER-01",
    "systemEnabled": true,
    "pumpMode": "auto",
    "command": {
      "commandId": "cmd-172…",
      "action": "ON",
      "durationSeconds": 60,
      "reason": "Manual ON by Dr. Kavitha Rajan",
      "issuedAt": "2026-12-20T01:16:00.000Z"
    },
    "safety": { "minWaterLevel": 20, "maxPumpRunSeconds": 180 },
    "serverTime": "2026-12-20T01:16:01.000Z"
  }
}
```

`command` is `null` when nothing is pending. `pumpMode` is `"auto"` or `"manual"`.

### `POST /api/device/commands/:commandId/ack`

Body: `{ "executed": true, "pumpOn": true, "rssi": -58, "message": "Pump ON" }`
(`executed`, `pumpOn`, `message` are optional; `rssi` updates the device record). Clears the pending
command if the `commandId` matches the current pending command. Returns
`{ success: true, message: "Command <id> acknowledged" }`.

### `GET /api/device/status` — JWT

Returns `{ data: { device, devices } }` (the primary device plus all devices).

### `POST /api/device/:deviceId/rotate-key` — admin JWT

Generates a new random device key, stores only its hash, and returns the raw key **once**:

```json
{
  "success": true,
  "data": { "device": { "deviceId": "ESP32-FODDER-01", "apiKeyPrefix": "fs_ab12cd34ef" }, "apiKey": "fs_<random>" },
  "message": "New API key generated. Save it now — it will not be shown again."
}
```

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

`name` 2–80, valid `email`, `subject` 3–140, `message` 10–2000. Creates a contact record and an
admin notification (`type: "contact"`). `201` response:

```json
{
  "success": true,
  "data": { "contact": { "id": "…", "name": "…", "email": "…", "subject": "…", "message": "…", "read": false, "createdAt": "…" } },
  "message": "Thank you! Your message has been received - we will reply soon."
}
```

### `GET /api/contact` — admin

Returns the latest 100 contact messages: `{ data: { messages } }`.

### `PATCH /api/contact/:id/read` — admin

Marks a message read: `{ data: { contact } }`.

---

## Socket.io

Connect with the JWT in the handshake auth payload:

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:5050', {
  auth: { token: localStorage.getItem('fodder_sense_token') },
  transports: ['websocket', 'polling'],
});
```

- Allowed origins follow the same rules as CORS (`CLIENT_URL` in production; any localhost port in
  development). Missing/invalid token → connection error (`connect_error` with `Unauthorized`).
- On connection the server joins the socket to the `farm` room and emits `socket:ready`
  `{ connectedAt }` to that socket. Clients then hydrate via REST (`GET /api/sensors/latest`,
  schedules, notifications, etc.). All other server events are broadcast to the `farm` room and
  therefore reach every authenticated dashboard client.

### Server → client events

| Event | Payload | When |
| ----- | ------- | ---- |
| `socket:ready` | `{ connectedAt }` | After a successful authenticated connection |
| `sensor:reading` | `{ reading, device, overallStatus }` | Every new reading (hardware or simulator) |
| `pump:status` | `{ deviceId, pumpState, log }` | Pump starts/stops (manual, schedule, safety, offline) |
| `device:status` | `device` | Device connects/polls, goes offline, or attributes change |
| `settings:updated` | `settings` | Settings/system/mode changed |
| `tray:updated` | `tray` | Tray edited, new cycle started, or harvested |
| `schedule:updated` | `{ action: "created"\|"updated"\|"deleted", schedule?, scheduleId? }` | Schedule changed |
| `water:updated` | updated `WaterUsage` record (with `litersSaved`, `savingsPercent`) | Pump run ends and water usage is recorded |
| `notification:new` | `{ notification, counts: { total, unread, critical } }` | A new alert is created (also shows a toast client-side) |
| `notification:counts` | `{ total, unread, critical }` | Alerts marked read / deleted / cleared |

### Client → server events

None required. All mutations go through REST; Socket.io is a one-way broadcast channel.

---

## Quick reference — cURL

```bash
# Login (bash)
TOKEN=$(curl -s -X POST http://localhost:5050/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@foddersense.io","password":"Admin@12345"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).data.token")

# Latest dashboard snapshot
curl -s http://localhost:5050/api/sensors/latest -H "Authorization: Bearer $TOKEN"

# Manual pump ON (requires manual mode)
curl -s -X POST http://localhost:5050/api/automation/pump \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"action":"ON","durationSeconds":30}'

# Device push (ESP32 path)
curl -s -X POST http://localhost:5050/api/device/readings \
  -H "Content-Type: application/json" -H "x-api-key: fs_dev_fodder_sense_demo_key_2026" \
  -d '{"temperature":26.4,"humidity":68,"waterLevel":78.5,"waterLevelCm":29,"source":"hardware"}'
```

PowerShell equivalents: use `Invoke-RestMethod` with `-Headers @{ Authorization = "Bearer $token" }`
and `ConvertTo-Json` bodies; or import the Postman collection.
