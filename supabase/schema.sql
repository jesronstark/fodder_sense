-- ============================================================================
-- Fodder Sense — Supabase / PostgreSQL schema
-- ============================================================================
-- This schema is intentionally EMPTY: it creates tables, constraints, indexes
-- and Row Level Security, but inserts NO sample users, devices, trays,
-- readings or settings. The API creates default settings and (optionally) the
-- first admin account from environment variables at bootstrap.
--
-- How to apply:
--   1. Supabase Dashboard -> SQL Editor -> paste this whole file -> Run, OR
--   2. `npm run db:push` from the repo root with DATABASE_URL set, OR
--   3. Let the API apply it automatically on first boot (DB_AUTO_MIGRATE=true,
--      the default).
--
-- Security model:
--   * The Express API connects with the Postgres connection string (table
--     owner / service role), which bypasses RLS.
--   * RLS is enabled on every table with NO policies, and privileges are
--     revoked from the `anon` / `authenticated` roles, so the browser can never
--     read or write these tables directly through Supabase's REST API.
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Users (admins + farmers)
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null default 'farmer' check (role in ('admin', 'farmer')),
  phone text not null default '',
  preferred_language text not null default 'en' check (preferred_language in ('en', 'ta')),
  avatar_url text not null default '',
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_users_role on public.users (role);

-- ---------------------------------------------------------------------------
-- Devices (ESP32 controllers)
-- ---------------------------------------------------------------------------
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  device_id text not null unique,
  name text not null default 'Hydroponic Rack Controller',
  type text not null default 'ESP32',
  api_key_hash text not null unique,
  api_key_prefix text not null default '',
  status text not null default 'offline' check (status in ('online', 'offline', 'faulty')),
  last_seen_at timestamptz,
  firmware_version text not null default '1.0.0',
  ip_address text not null default '',
  rssi integer,
  sensors jsonb not null default '{}'::jsonb,
  current_pump_state jsonb not null default '{}'::jsonb,
  pending_command jsonb,
  last_command_ack_at timestamptz,
  last_source text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Settings (single row, key = 'global')
-- ---------------------------------------------------------------------------
create table if not exists public.settings (
  key text primary key default 'global',
  farm_name text not null default 'Fodder Sense Indoor Farm',
  farm_location text not null default 'Coimbatore, Tamil Nadu',
  system_enabled boolean not null default true,
  pump_mode text not null default 'auto' check (pump_mode in ('auto', 'manual')),
  thresholds jsonb not null default '{}'::jsonb,
  water_config jsonb not null default '{}'::jsonb,
  alerts jsonb not null default '{}'::jsonb,
  updated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Trays + growth cycles
-- ---------------------------------------------------------------------------
create table if not exists public.trays (
  id uuid primary key default gen_random_uuid(),
  tray_number integer not null unique check (tray_number in (1, 2)),
  name text not null default 'Fodder Tray',
  seed_type text not null default 'Maize (Corn)',
  seed_weight_kg double precision not null default 1.5,
  sowing_date timestamptz,
  cycle_days integer not null default 8 check (cycle_days between 4 and 20),
  status text not null default 'empty' check (status in ('active', 'harvested', 'empty')),
  current_cycle_id uuid,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.growth_cycles (
  id uuid primary key default gen_random_uuid(),
  tray_number integer not null check (tray_number in (1, 2)),
  tray_id uuid references public.trays(id) on delete set null,
  cycle_number integer not null check (cycle_number >= 1),
  seed_type text not null default 'Maize (Corn)',
  seed_weight_kg double precision not null default 1.5,
  cycle_days integer not null default 8 check (cycle_days between 4 and 20),
  sowing_date timestamptz not null,
  expected_harvest_date timestamptz not null,
  actual_harvest_date timestamptz,
  status text not null default 'active' check (status in ('active', 'harvested', 'cancelled')),
  yield_kg double precision,
  water_used_liters double precision not null default 0,
  notes text not null default '',
  started_by uuid references public.users(id) on delete set null,
  harvested_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint growth_cycles_tray_cycle_unique unique (tray_number, cycle_number)
);

create index if not exists idx_growth_cycles_tray_sowing
  on public.growth_cycles (tray_number, sowing_date desc);
create index if not exists idx_growth_cycles_status on public.growth_cycles (status);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'trays_current_cycle_id_fkey'
  ) then
    alter table public.trays
      add constraint trays_current_cycle_id_fkey
      foreign key (current_cycle_id) references public.growth_cycles(id) on delete set null;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Watering schedules
-- ---------------------------------------------------------------------------
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  time text not null check (time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_seconds integer not null default 45 check (duration_seconds between 5 and 600),
  days_of_week integer[] not null default '{0,1,2,3,4,5,6}',
  enabled boolean not null default true,
  adaptive_enabled boolean not null default true,
  last_run_at timestamptz,
  last_run_key text not null default '',
  last_outcome text not null default '',
  notes text not null default '',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_schedules_enabled on public.schedules (enabled);

-- ---------------------------------------------------------------------------
-- Raw sensor telemetry
-- ---------------------------------------------------------------------------
create table if not exists public.sensor_readings (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  temperature double precision not null,
  humidity double precision not null,
  water_level double precision not null,
  water_level_cm double precision,
  flow_rate_lpm double precision not null default 0,
  pump_on boolean not null default false,
  sensor_status jsonb not null default '{}'::jsonb,
  source text not null default 'hardware',
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_sensor_readings_device_recorded
  on public.sensor_readings (device_id, recorded_at desc);
create index if not exists idx_sensor_readings_recorded
  on public.sensor_readings (recorded_at);

-- ---------------------------------------------------------------------------
-- Daily water usage aggregates (one row per calendar day, date = YYYY-MM-DD)
-- ---------------------------------------------------------------------------
create table if not exists public.water_usage (
  date text primary key check (date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  liters_used double precision not null default 0 check (liters_used >= 0),
  baseline_liters double precision not null default 50 check (baseline_liters >= 0),
  pump_run_count integer not null default 0 check (pump_run_count >= 0),
  total_pump_seconds integer not null default 0 check (total_pump_seconds >= 0),
  avg_temp double precision,
  avg_humidity double precision,
  source text not null default 'measured',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Pump activity log
-- ---------------------------------------------------------------------------
create table if not exists public.pump_logs (
  id uuid primary key default gen_random_uuid(),
  device_id text not null,
  action text not null check (action in ('ON', 'OFF', 'SKIPPED')),
  mode text not null default 'auto' check (mode in ('auto', 'manual', 'safety')),
  trigger_source text not null default 'user',
  schedule_id uuid references public.schedules(id) on delete set null,
  duration_seconds integer not null default 0,
  estimated_water_liters double precision not null default 0,
  reason text not null default '',
  triggered_by uuid references public.users(id) on delete set null,
  triggered_by_name text not null default 'System',
  water_level_at_event double precision,
  temp_at_event double precision,
  humidity_at_event double precision,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_pump_logs_started on public.pump_logs (started_at desc);
create index if not exists idx_pump_logs_device on public.pump_logs (device_id);

-- ---------------------------------------------------------------------------
-- Notifications / alerts
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'critical')),
  title text not null,
  message text not null,
  read boolean not null default false,
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notifications_created on public.notifications (created_at desc);
create index if not exists idx_notifications_read_created on public.notifications (read, created_at desc);

-- ---------------------------------------------------------------------------
-- Contact form messages
-- ---------------------------------------------------------------------------
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  subject text not null,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_contact_messages_created on public.contact_messages (created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at triggers (idempotent)
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
  tables text[] := array[
    'users', 'devices', 'settings', 'trays', 'growth_cycles', 'schedules',
    'sensor_readings', 'water_usage', 'pump_logs', 'notifications', 'contact_messages'
  ];
begin
  foreach tbl in array tables loop
    execute format('drop trigger if exists set_updated_at on public.%I', tbl);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row when (old.* is distinct from new.*) execute function public.set_updated_at()',
      tbl
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: enabled everywhere, no policies.
-- Only the API's Postgres role (table owner / service role) can access rows.
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
  tables text[] := array[
    'users', 'devices', 'settings', 'trays', 'growth_cycles', 'schedules',
    'sensor_readings', 'water_usage', 'pump_logs', 'notifications', 'contact_messages'
  ];
begin
  foreach tbl in array tables loop
    execute format('alter table public.%I enable row level security', tbl);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on table public.%I from anon', tbl);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on table public.%I from authenticated', tbl);
    end if;
  end loop;
end;
$$;
