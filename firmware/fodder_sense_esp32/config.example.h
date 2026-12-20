// Copy this file to config.h and fill in your WiFi + backend server values.
// config.h is git-ignored so credentials are never committed.

#pragma once

// WiFi Credentials
#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"

// Fodder Sense API Server (use https:// in production on Render/Railway)
// Match DEFAULT_DEVICE_ID / DEFAULT_DEVICE_API_KEY in server/.env
#define API_BASE_URL    "http://192.168.1.100:5050"
#define DEVICE_ID       "ESP32-FODDER-01"
#define DEVICE_API_KEY  "fs_dev_fodder_sense_demo_key_2026"   // demo key — rotate before production

// Pin Assignments (ESP32 DevKit v1)
#define DHT_PIN         4
#define DHT_TYPE        DHT22
#define TRIG_PIN        12
#define ECHO_PIN        14
#define RELAY_PIN       26
#define STATUS_LED_PIN  2

// Relay polarity (most 5V optocoupler relay modules are active-LOW)
#define RELAY_ACTIVE_LOW true

// Water tank geometry (distance from ultrasonic sensor to tank bottom/full)
#define TANK_EMPTY_CM   42.0   // Sensor distance when tank is empty
#define TANK_FULL_CM    6.0    // Sensor distance when tank is full

// Polling intervals (milliseconds)
#define TELEMETRY_INTERVAL_MS     5000
#define COMMAND_POLL_INTERVAL_MS  3000

// Fallback local offline failsafes (active even if WiFi drops).
// While online, the sketch also syncs minWaterLevel + maxPumpRunSeconds from
// GET /api/device/commands "safety" and clamps any pump command to those limits.
#define LOCAL_MIN_WATER_PCT       20.0
#define LOCAL_MAX_PUMP_SECONDS    180
