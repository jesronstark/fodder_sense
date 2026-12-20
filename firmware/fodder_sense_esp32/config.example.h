// Copy this file to config.h and fill in your WiFi + backend server values.
// config.h is git-ignored so credentials are never committed.

#pragma once

// WiFi Credentials
#define WIFI_SSID       "YOUR_WIFI_NAME"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"

// Fodder Sense API Server — always use https:// in production (Vercel).
// Example: "https://your-project.vercel.app/api"
#define API_BASE_URL    "https://your-project.vercel.app/api"
// Device ID registered via BOOTSTRAP_DEVICE_ID or POST /api/device/register.
#define DEVICE_ID       "YOUR_DEVICE_ID"
// API key for that device, shown once on registration or key rotation.
// Server-side only its SHA-256 hash is stored.
#define DEVICE_API_KEY  "PASTE_DEVICE_API_KEY_HERE"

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
