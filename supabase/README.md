# Fodder Sense — Supabase / PostgreSQL schema

`schema.sql` is the single source of truth for the database. It is **intentionally empty**:

- Creates all 11 tables, constraints, indexes, `updated_at` triggers and RLS.
- Inserts **no rows** — no sample users, devices, trays, readings, water records,
  schedules or alerts.
- Settings are created with defaults on first read; the first admin account and
  optional first controller are created from environment variables only while
  their tables are empty.

## Tables

| Table | Purpose |
| ----- | ------- |
| `users` | Admin/farmer accounts (bcrypt password hashes) |
| `devices` | ESP32 controllers; only SHA-256 API-key hashes are stored |
| `settings` | Single row (`key = 'global'`) with farm, thresholds and water config |
| `trays` | Physical tray slots (1 and 2); rows are created lazily when edited |
| `growth_cycles` | Fodder cycles per tray (sowing → harvest) |
| `schedules` | Auto-mode watering schedules (atomic claim via `last_run_key`) |
| `sensor_readings` | Raw telemetry pushed by the ESP32 |
| `water_usage` | Daily water usage aggregates (one row per `YYYY-MM-DD`) |
| `pump_logs` | Pump ON / OFF / SKIPPED audit trail |
| `notifications` | In-app alerts (low water, temperature, sensor faults, etc.) |
| `contact_messages` | Messages from the public contact form |

## Apply the schema

Any one of these works:

1. **Supabase Dashboard → SQL Editor** — paste the contents of `schema.sql` and run it.
2. **From the repo** with `DATABASE_URL` set:
   ```bash
   npm run db:push
   ```
3. **Automatically on first boot** — the API applies `schema.sql` when
   `public.users` does not exist yet (`DB_AUTO_MIGRATE=true`, the default).
   An advisory lock prevents concurrent cold starts from racing each other.

## Security model

- The Express API connects with the Supabase Postgres connection string
  (`DATABASE_URL`, preferably the pooled connection string on port `6543` for
  serverless), which acts as the table owner and bypasses RLS.
- Row Level Security is enabled on every table with **no policies**, and privileges
  are revoked from the `anon` and `authenticated` Supabase roles (when they exist).
  The browser never talks to Supabase directly, so the tables are not reachable
  through Supabase's auto-generated REST API.

## Retention

There are no TTL indexes in Postgres. Instead, `GET /api/cron` (Vercel Cron or an
admin JWT) deletes readings older than `SENSOR_READING_TTL_DAYS` (default 30) and
notifications older than `NOTIFICATION_TTL_DAYS` (default 90), then runs one
automation tick.
