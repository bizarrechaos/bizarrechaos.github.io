---
layout: post
title: "Overwatch: Single-Pane Homelab Triage and AI Console"
series: "Homelab Security Stack"
series_order: 5
image: /attachments/homelab-stack/overwatch-dashboard.png
date: 2026-12-06 23:10:00 +0000
categories:
    - posts
tags:
    - homelab
    - security
    - python
    - automation
    - ai
---

Across [Part 1]({{ site.baseurl }}/posts/Building-My-Own-Homelab-Security-Stack/), [Part 2 (Chainsaw)]({{ site.baseurl }}/posts/Chainsaw-Lightweight-Homelab-SIEM/), [Part 3 (NetWatch)]({{ site.baseurl }}/posts/NetWatch-Hunting-Homelab-Egress-Traffic/), and [Part 4 (ARGUS)]({{ site.baseurl }}/posts/ARGUS-Local-Sensor-Fusion-Homelab/), I walked through the custom monitoring and detection apps I built for my homelab.

Once all of them were running alongside a couple of smaller infrastructure checks (an attack surface scanner and a backup monitor), I immediately ran into the classic SOC problem: **alert sprawl**.

Getting a Pushover alert on my phone and having to remember which of five different web UIs to open just to see what fired gets old fast. **Overwatch** is the single-pane triage dashboard I built to sit on top of everything.

## One Aggregator, Zero Duplicated State

Overwatch does not replace Chainsaw, NetWatch, or ARGUS. Each upstream tool still owns its own database and detection logic. Overwatch just fans out async HTTP requests in parallel using [FastAPI](https://fastapi.tiangolo.com/) and [HTTPX](https://www.python-httpx.org/), normalizes every open alert into a common schema (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), and caches the combined result for a few seconds behind an `asyncio.Lock` so rapid refreshes do not hammer the upstream apps.

![Overwatch Unified Alert Triage Dashboard]({{ site.baseurl }}/attachments/homelab-stack/overwatch-dashboard.png)

Because every tool speaks a slightly different severity dialect (Syslog numeric `0-7`, `ERROR`/`WARN`, or `HIGH`/`MEDIUM`), Overwatch normalizes severities and generates a short deterministic fingerprint for each alert:

```python
import hashlib

def normalize_severity(val) -> str:
    s = str(val or "MEDIUM").upper()
    if s in ("EMERGENCY", "ALERT", "CRITICAL", "0", "1", "2"):
        return "CRITICAL"
    if s in ("ERROR", "HIGH", "3"):
        return "HIGH"
    if s in ("WARNING", "WARN", "MEDIUM", "4"):
        return "MEDIUM"
    return "LOW"

def alert_fingerprint(severity: str, title: str, summary: str) -> str:
    raw = f"{severity}|{title}|{summary}".encode("utf-8", errors="replace")
    return hashlib.sha1(raw).hexdigest()[:16]
```

That fingerprint lets Overwatch track local snoozes or acknowledgments cleanly in SQLite without losing track if an alert changes. If an upstream issue escalates from `MEDIUM` to `HIGH` or its message changes, the fingerprint changes too, so it pops right back into the active queue.

## Fast Triage From a Phone

When I click **Resolve**, **Ack**, or **Clear All** in Overwatch, it proxies the action directly back to the owning app's REST API (Chainsaw, NetWatch, ARGUS, etc.) and invalidates the cache. That way I can clear out noise or acknowledge a known maintenance alert in one tap from my phone without hopping across five tabs.

All Pushover notifications from the underlying apps also deep-link straight into Overwatch, so every alert lands in the same mobile-friendly view.

## Wiring In a Quake-Style AI Triage Console

The newest piece of Overwatch is the drop-down **Quake-style AI console** (triggered from the `agy Review` button in the header or the per-alert button on any card).

Instead of copying alert JSON out of a dashboard and pasting it into a terminal to investigate, clicking a button opens a slide-down drawer and runs an AI triage workflow that inspects the active alerts, explains what happened, and proposes concrete fixes or tuning rules.

Building that reliably inside a Docker container taught me two practical lessons:

1. **Async job polling beats long-lived streams on mobile:** My first attempt used raw terminal WebSockets and held-open Server-Sent Events (SSE). Mobile browsers love killing background connections the second you switch apps or lock your screen. Switching to a simple async job queue (`POST /api/agy/start` returning a `job_id`, polled via `GET /api/agy/job/{id}`) made mobile triage rock solid.
2. **Locked-down SSH forced commands (zero root, zero shell):** Rather than giving the Overwatch container broad host access, it connects to the Docker host over SSH using a dedicated key restricted with `restrict,command="..."` in `authorized_keys`. In OpenSSH, a **forced command** means that key can only ever execute one specific wrapper script on the host, with no interactive shell and no port forwarding. Inside that wrapper, a tiny `stdin`-EOF watchdog makes sure that if a triage job is stopped or the connection drops, the child process exits cleanly instead of leaving zombies behind.

## Wrapping Up the Series

That covers the whole custom homelab security stack:

- **[Part 1]({{ site.baseurl }}/posts/Building-My-Own-Homelab-Security-Stack/):** Why I built lightweight Python/SQLite tools instead of running heavy enterprise stacks at home
- **[Part 2]({{ site.baseurl }}/posts/Chainsaw-Lightweight-Homelab-SIEM/):** **Chainsaw** for Docker/syslog ingestion, WAL-mode tiered retention, and Sigma rules
- **[Part 3]({{ site.baseurl }}/posts/NetWatch-Hunting-Homelab-Egress-Traffic/):** **NetWatch** for hunting egress flows, foreign geos, DoH bypasses, and high-entropy DNS
- **[Part 4]({{ site.baseurl }}/posts/ARGUS-Local-Sensor-Fusion-Homelab/):** **ARGUS** for local RF, ADS-B, WiGLE, LoRa, and NVR sensor fusion
- **Part 5:** **Overwatch** to pull every alert into one triage pane

None of these are meant to compete with commercial enterprise platforms. They are small, tailored tools built around the exact blind spots I wanted to close at home, and honestly, building them has been half the fun of running a homelab in the first place.
