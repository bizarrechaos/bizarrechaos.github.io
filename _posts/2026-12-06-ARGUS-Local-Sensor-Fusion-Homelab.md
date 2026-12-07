---
layout: post
title: "ARGUS: Local RF, Airspace, and Sensor Fusion"
series: "Homelab Security Stack"
series_order: 4
image: /attachments/homelab-stack/argus-stats.png
date: 2026-12-06 22:55:00 +0000
categories:
    - posts
tags:
    - homelab
    - security
    - python
    - rf
    - sigint
---

In [Part 3]({{ site.baseurl }}/posts/NetWatch-Hunting-Homelab-Egress-Traffic/), I covered **NetWatch** for hunting outbound network flows and DNS anomalies.

**ARGUS** (Airspace, RF, and Ground Unified Surveillance) is the weirdest and probably the most fun project in my homelab. Instead of monitoring LAN traffic or container logs, ARGUS is a passive, 100% local sensor-fusion engine that correlates RF, airspace, cellular, LoRa mesh, and local NVR events with zero cloud dependency.

## Pulling Fragmented Sensors Into One Place

If you play with SDRs (Software-Defined Radios), Wi-Fi/Bluetooth monitoring, or local cameras, you end up with five different tools that do not talk to each other. ARGUS pulls them into a single Python ingestion service backed by PostgreSQL:

- **802.11 and BLE telemetry:** Polls [Kismet](https://www.kismetwireless.net/) every 5 seconds for nearby Wi-Fi frames, Bluetooth Low Energy (BLE) advertisements, probed SSIDs, and raw payload bytes.
- **Airspace (ADS-B):** Reads a local [readsb](https://github.com/wiedehopf/readsb) 1090 MHz JSON feed every 2 seconds. [ADS-B](https://en.wikipedia.org/wiki/Automatic_Dependent_Surveillance%E2%80%93Broadcast) is the unencrypted broadcast aircraft transponders transmit with their ID, altitude, speed, and position.
- **Cellular anomalies:** Integrates with the EFF's [Rayhunter](https://github.com/EFForg/rayhunter) project to flag suspicious cellular downgrades or rogue base station behavior.
- **LoRa mesh (MeshMonitor):** Pulls node telemetry and channel traffic from [Meshtastic](https://meshtastic.org/) via MeshMonitor's REST API.
- **Local NVR & Home State:** Connects to [Frigate](https://frigate.video/) for on-prem person and vehicle detections, plus local home sensor state to filter out normal household activity.

```text
  [ Kismet (Wi-Fi / BLE) ] ──┐
  [ readsb (1090MHz ADSB)] ──┼──> ARGUS Ingestion (Python) ──> PostgreSQL ──> Web HUD / Maps / Replay
  [ Rayhunter / LoRa     ] ──┤        │                              │
  [ Frigate NVR (Local)  ] ──┘        └──> WiGLE KML Sync            └──> Pushover / NVR Sub-Labels
```

## Classifying RF Devices at Speed

Raw RF captures are noisy. Modern phones and wearables rotate randomized MAC addresses constantly (in my environment, over 50% of all BLE/Wi-Fi sightings are randomized private addresses).

![ARGUS Environment Statistics Dashboard]({{ site.baseurl }}/attachments/homelab-stack/argus-stats.png)

To make sense of the non-random signals, ARGUS uses a hash-indexed signature engine (`signatures.py`) adapted from the MIT-licensed [Fieldwatch](https://github.com/OffGridPete/Fieldwatch) catalog. It indexes 255 device fleets and nearly 7,000 rules across **MAC OUIs** (the first three bytes of a MAC address, which identify the hardware vendor), **BLE 16-bit Service UUIDs** (short identifiers Bluetooth devices broadcast to advertise their capabilities), Bluetooth SIG company IDs, and SSID patterns for `O(1)` lookup speed.

It also unpacks **ASTM F3411 Remote ID** (`0xFFFA`) BLE frames broadcast by modern drones, and uses a priority map to resolve multi-match collisions cleanly:

```python
# Higher score wins primary tag when a device matches multiple heuristics
KIND_PRIORITY = {
    "HACKING": 100,
    "LAW_ENFORCEMENT": 95,
    "SURVEILLANCE": 90,
    "DRONE": 85,
    "GLASSES": 82,
    "FINDER": 78,
    "MESH": 72,
    "VEHICLE": 65,
    "WEARABLE": 60,
    "PHONE": 15,
    "OTHER": 5,
}
```

## WiGLE Integration and Mapping

When a Wi-Fi client walks by, it often broadcasts **directed probe requests** looking for networks it has connected to before (`dot11.device.probed_ssid_map` in Kismet). By themselves, those SSIDs are just strings.

To turn them into geographic context, ARGUS includes a [WiGLE](https://wigle.net/) sync engine (`wigle_sync.py`) that pulls my own completed wardrive uploads via the WiGLE API, parses the KML placemarks, and caches BSSID/SSID coordinates locally in PostgreSQL (`wigle_cache`):

```sql
CREATE TABLE IF NOT EXISTS wigle_cache (
    netid VARCHAR(64) PRIMARY KEY,
    trilat NUMERIC(9,6),
    trilong NUMERIC(9,6),
    city TEXT,
    region TEXT,
    ssid TEXT,
    bssid TEXT,
    last_queried TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

When a device probes for a non-generic SSID that exists in `wigle_cache`, ARGUS maps those triangulated locations alongside live ADS-B flight paths, fleet/infrastructure markers, and a temporal incident replay scrubber (`/replay`) so I can step through RF, airspace, and cellular events on one timeline (map tiles, airport codes, and tail numbers redacted below):

![ARGUS Tactical Map with ADS-B and Fleet Layers]({{ site.baseurl }}/attachments/homelab-stack/argus-map.png)

## Target Dossiers and Behavioral Correlation

Clicking any MAC address, fleet tag, or aircraft opens a **Target Dossier** pulling together everything ARGUS knows about that emitter:

- **Sightings & RSSI Timeline:** First seen, last seen, signal strength history, and probed SSIDs.
- **Rolling-MAC Continuity (`ble_continuity_cluster`):** Attempts to link randomized BLE MAC rotations when an old address disappears and a new one appears inside a tight handoff window (`-90s` to `+30s`) within `+/- 8 dB` of the same signal strength.
- **Recurrence & Behavioral Tagging:** Separates one-off passersby from repeat visitors (`FIRST VISIT` vs. `RETURNING VISITOR (Nx)` across episodes at least 15 minutes apart) and tags nocturnal or persistent patterns.
- **Fast Omnibar Search:** Searching across sightings, probed SSIDs, and aircraft registrations originally crawled when using basic `ILIKE` joins. Adding PostgreSQL **GIN trigram indexes** (`pg_trgm`, which breaks strings into 3-character chunks so wildcard searches stay indexed) dropped omnibar search latency from minutes down to under 20 ms.

## Patrol Vehicle Correlation and Multi-Domain Air + Ground Fusion

Emergency and municipal patrol vehicles tend to carry recognizable RF hardware (in-car cellular gateways like Cradlepoint and Sierra Wireless AirLink, or in-car video/bodycam systems like WatchGuard and Axon Fleet).

When ARGUS sees one of those fleets pass within strong **RSSI** (Received Signal Strength Indicator, `>= -80 dBm`), it coalesces the pass into a 15-minute episode in a `patrol_passes` table so a slow cruiser does not fire ten duplicate alerts. It also waits a short calibrated transit delay and polls Frigate for a matching local `car` event so the pass is logged with context.

The neatest part is **Multi-Domain Fusion**: if a patrol fleet ground unit passes nearby at the exact same time an orbiting or law-enforcement aircraft is active overhead on ADS-B, ARGUS elevates the alert to a `MULTIDOMAIN_FUSION` event and links the aircraft record directly to the ground pass.

## MeshMonitor LoRa Alerting

For off-grid radio telemetry, ARGUS polls MeshMonitor's API every 30 seconds (`/api/v1/sources/default/nodes` and `/messages`) to track nearby [Meshtastic](https://meshtastic.org/) LoRa nodes:

- **Node Health:** Hops away, MQTT gateway status, battery voltage, SNR (Signal-to-Noise Ratio), RSSI, and channel/air-transmit utilization.
- **Watchlist Alerting:** Watches public and private mesh channels for specific node IDs or watchwords and forwards matches straight to Pushover.

## Flood Detectors, Trackers, and Optical-to-RF Correlation

On top of the feeds above, a few smaller detectors handle day-to-day anomalies:

- **BLE Pairing & Wi-Fi Beacon Floods:** Flipper Zero BLE spam or ESP32 Marauder beacon floods show up as 5+ rotating BLE addresses or 7+ new SSIDs arriving within a tight RSSI band (`+/- 6 to 8 dBm`) over a 15-second window.
- **Persistent BLE Trackers:** Instead of alerting on every AirTag or Tile walking past, ARGUS tracks an hourly presence bitmap (`hours_bitmap`) and only fires `TRACKER_PERSIST` if a tracker sticks around across 3+ distinct hours or multiple days.
- **Airspace Loitering & Emergency Squawks:** Flags emergency transponder squawk codes (`7700` general emergency, `7600` radio failure, `7500` hijack) and aircraft dwelling inside a tight `0.08` degree bounding box for more than 8 minutes.
- **Optical-to-RF Correlation (and an Emoji Bug):** Correlating a local Frigate person/vehicle event with a nearby RF/BLE probe requires a fresh arrival, strong RSSI, stationary-device filtering, and high confidence before writing a sub-label back to the NVR. One funny real-world lesson while building that sub-label formatter: never send colon-delimited MAC addresses (`AA:DE:4C:...`) to mobile notification apps, because push clients love turning `:de:`, `:be:`, or `:D` into flag emojis and smiley faces. Switching to hyphenated EUI-48 format fixed it immediately:

```python
def format_device_sub_label(vendor, common_name=None, mac=None, tactical_fleet=None):
    # Hyphens prevent mobile notification parsers from turning :D or :de: into emojis
    mac_clean = (mac or "").strip().upper().replace(":", "-") or "UNKNOWN-MAC"
    if tactical_fleet:
        return f"{tactical_fleet[:22]} ({mac_clean})"
    if vendor and "randomized" not in vendor.lower():
        return f"{vendor[:18].strip()} ({mac_clean})"
    return mac_clean
```

## Next Up

At this point in the series, I had three separate custom security tools (Chainsaw, NetWatch, and ARGUS) plus a handful of infrastructure monitors, all firing alerts independently. In **Part 5**, I will wrap up the series with **Overwatch**, the single-pane triage dashboard and built-in local AI console I built to tie everything together.
