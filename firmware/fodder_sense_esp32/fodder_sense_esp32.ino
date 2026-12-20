/*
 * Fodder Sense - ESP32 / NodeMCU IoT Controller Firmware
 * --------------------------------------------------------------------------
 * Hardware:
 *   - ESP32 DevKit v1 (or ESP8266 NodeMCU with minor pin adjustments)
 *   - DHT22 Temperature & Humidity Sensor
 *   - HC-SR04 Ultrasonic Water Level Sensor
 *   - 5V Single-Channel Relay Module driving 12V submersible mist pump
 *
 * Required Arduino Libraries (Library Manager):
 *   - DHT sensor library (Adafruit)
 *   - Adafruit Unified Sensor
 *   - ArduinoJson (v6.x — this sketch uses StaticJsonDocument)
 *
 * Setup:
 *   1. Copy config.example.h to config.h and enter WiFi + API URL/key.
 *   2. Flash to ESP32 using Arduino IDE (115200 baud serial monitor).
 *
 * Cloud contract (see docs/API.md):
 *   POST /api/device/readings             -> push telemetry (x-api-key)
 *   GET  /api/device/commands             -> poll systemEnabled, command, safety limits
 *   POST /api/device/commands/:id/ack     -> acknowledge executed command
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include "config.h"

DHT dht(DHT_PIN, DHT_TYPE);

unsigned long lastTelemetryMs = 0;
unsigned long lastCommandPollMs = 0;
unsigned long pumpStartedMs = 0;
unsigned long pumpPlannedDurationMs = 0;
bool pumpIsOn = false;

float lastValidTemp = 25.0;
float lastValidHum = 65.0;
float lastValidWaterPct = 50.0;
float lastValidWaterCm = 24.0;

// Safety limits synced from the server on every command poll. They start at the
// compile-time defaults and keep their last known values if WiFi drops, so the
// local failsafes still work offline.
float serverMinWaterPct = LOCAL_MIN_WATER_PCT;
unsigned long serverMaxPumpSeconds = LOCAL_MAX_PUMP_SECONDS;

void setPumpRelay(bool turnOn) {
  pumpIsOn = turnOn;
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(RELAY_PIN, turnOn ? LOW : HIGH);
  } else {
    digitalWrite(RELAY_PIN, turnOn ? HIGH : LOW);
  }
  digitalWrite(STATUS_LED_PIN, turnOn ? HIGH : LOW);
  if (turnOn) {
    pumpStartedMs = millis();
  } else {
    pumpStartedMs = 0;
    pumpPlannedDurationMs = 0;
  }
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.printf("Connecting to WiFi %s", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 15000) {
    delay(500);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\nConnected! IP: %s RSSI: %d dBm\n",
                  WiFi.localIP().toString().c_str(), WiFi.RSSI());
  } else {
    Serial.println("\nWiFi unavailable — continuing local safety loop.");
  }
}

// Reads HC-SR04 ultrasonic distance (median of 3 pings) and converts to %
bool readWaterLevel(float &percentOut, float &heightCmOut) {
  float samples[3];
  int validCount = 0;
  for (int i = 0; i < 3; i++) {
    digitalWrite(TRIG_PIN, LOW);
    delayMicroseconds(2);
    digitalWrite(TRIG_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(TRIG_PIN, LOW);
    long duration = pulseIn(ECHO_PIN, HIGH, 30000); // 30ms timeout
    if (duration > 0) {
      samples[validCount++] = (duration * 0.0343f) / 2.0f;
    }
    delay(25);
  }
  if (validCount == 0) return false;

  float avgDist = 0;
  for (int i = 0; i < validCount; i++) avgDist += samples[i];
  avgDist /= validCount;

  float usableSpan = TANK_EMPTY_CM - TANK_FULL_CM;
  float pct = ((TANK_EMPTY_CM - avgDist) / usableSpan) * 100.0f;
  percentOut = constrain(pct, 0.0f, 100.0f);
  heightCmOut = constrain(TANK_EMPTY_CM - avgDist, 0.0f, TANK_EMPTY_CM);
  return true;
}

void acknowledgeCommand(const String &commandId, bool executed, const String &message) {
  if (WiFi.status() != WL_CONNECTED || commandId.length() == 0) return;

  HTTPClient http;
  String url = String(API_BASE_URL) + "/api/device/commands/" + commandId + "/ack";
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DEVICE_API_KEY);
  http.addHeader("x-device-id", DEVICE_ID);

  StaticJsonDocument<256> doc;
  doc["executed"] = executed;
  doc["pumpOn"] = pumpIsOn;
  doc["rssi"] = WiFi.RSSI();
  doc["message"] = message;

  String body;
  serializeJson(doc, body);
  http.POST(body);
  http.end();
}

void pollCommands() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  String url = String(API_BASE_URL) + "/api/device/commands";
  http.begin(url);
  http.addHeader("x-api-key", DEVICE_API_KEY);
  http.addHeader("x-device-id", DEVICE_ID);

  int code = http.GET();
  if (code == 200) {
    String resp = http.getString();
    StaticJsonDocument<1024> doc;
    if (!deserializeJson(doc, resp)) {
      bool systemEnabled = doc["data"]["systemEnabled"] | true;
      if (!systemEnabled && pumpIsOn) {
        setPumpRelay(false);
        Serial.println("[SAFETY] System disabled from cloud — pump OFF");
      }

      // Adopt server safety limits (clamped to sane hardware ranges).
      if (!doc["data"]["safety"].isNull()) {
        float minWater = doc["data"]["safety"]["minWaterLevel"] | serverMinWaterPct;
        int maxRun = doc["data"]["safety"]["maxPumpRunSeconds"] | (int)serverMaxPumpSeconds;
        serverMinWaterPct = constrain(minWater, 0.0f, 100.0f);
        serverMaxPumpSeconds = constrain((unsigned long)maxRun, 5UL, 1800UL);
      }

      JsonObject cmd = doc["data"]["command"];
      if (!cmd.isNull()) {
        String commandId = cmd["commandId"] | "";
        String action = cmd["action"] | "";
        int durationSec = cmd["durationSeconds"] | 60;

        if (action == "ON") {
          if (lastValidWaterPct < serverMinWaterPct) {
            setPumpRelay(false);
            acknowledgeCommand(commandId, false, "Blocked locally: low water");
            Serial.println("[FAILSAFE] Refused ON command due to low water!");
          } else {
            int safeSec = min(durationSec, (int)serverMaxPumpSeconds);
            setPumpRelay(true);
            pumpPlannedDurationMs = (unsigned long)safeSec * 1000UL;
            acknowledgeCommand(commandId, true, "Pump ON");
            Serial.printf("[CMD] Pump ON for %d s\n", safeSec);
          }
        } else if (action == "OFF") {
          setPumpRelay(false);
          acknowledgeCommand(commandId, true, "Pump OFF");
          Serial.println("[CMD] Pump OFF");
        }
      }
    }
  } else {
    Serial.printf("[CMD] Poll HTTP %d\n", code);
  }
  http.end();
}

void sendTelemetry() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  bool dhtOk = !isnan(t) && !isnan(h);
  if (dhtOk) {
    lastValidTemp = t;
    lastValidHum = h;
  }

  float waterPct = 0, waterCm = 0;
  bool waterOk = readWaterLevel(waterPct, waterCm);
  if (waterOk) {
    lastValidWaterPct = waterPct;
    lastValidWaterCm = waterCm;
  }

  // Enforce local hardware safety cutoffs immediately
  if (pumpIsOn && waterOk && waterPct < serverMinWaterPct) {
    setPumpRelay(false);
    Serial.println("[FAILSAFE] Low water cutoff!");
  }

  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  String url = String(API_BASE_URL) + "/api/device/readings";
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", DEVICE_API_KEY);
  http.addHeader("x-device-id", DEVICE_ID);

  StaticJsonDocument<512> doc;
  doc["deviceId"] = DEVICE_ID;
  doc["temperature"] = lastValidTemp;
  doc["humidity"] = lastValidHum;
  doc["waterLevel"] = lastValidWaterPct;
  doc["waterLevelCm"] = lastValidWaterCm;
  doc["flowRateLpm"] = pumpIsOn ? 2.4 : 0.0;
  doc["pumpOn"] = pumpIsOn;
  doc["rssi"] = WiFi.RSSI();
  doc["ipAddress"] = WiFi.localIP().toString();
  doc["firmwareVersion"] = "1.3.0-esp32";
  doc["source"] = "hardware";

  JsonObject status = doc.createNestedObject("sensorStatus");
  status["dht22"] = dhtOk ? "online" : "faulty";
  status["waterLevel"] = waterOk ? "online" : "faulty";
  status["pumpRelay"] = "online";

  String payload;
  serializeJson(doc, payload);
  int code = http.POST(payload);
  Serial.printf("[TX] HTTP %d | T=%.1fC H=%.1f%% Water=%.1f%% Pump=%s\n",
                code, lastValidTemp, lastValidHum, lastValidWaterPct, pumpIsOn ? "ON" : "OFF");
  http.end();
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(STATUS_LED_PIN, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  setPumpRelay(false);
  dht.begin();
  connectWiFi();
  Serial.println("Fodder Sense ESP32 controller ready.");
}

void loop() {
  unsigned long now = millis();

  // Enforce local maximum runtime & planned duration timer even offline
  if (pumpIsOn && pumpStartedMs > 0) {
    unsigned long elapsed = now - pumpStartedMs;
    unsigned long limitMs = (pumpPlannedDurationMs > 0)
                                ? min(pumpPlannedDurationMs, serverMaxPumpSeconds * 1000UL)
                                : serverMaxPumpSeconds * 1000UL;
    if (elapsed >= limitMs) {
      setPumpRelay(false);
      Serial.println("[FAILSAFE] Pump timer expired — OFF");
    }
  }

  connectWiFi();

  if (now - lastCommandPollMs >= COMMAND_POLL_INTERVAL_MS) {
    lastCommandPollMs = now;
    pollCommands();
  }

  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;
    sendTelemetry();
  }
}
