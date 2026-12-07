---
layout: post
title: "Chainsaw: A Lightweight Homelab SIEM on SQLite"
series: "Homelab Security Stack"
series_order: 2
image: /attachments/homelab-stack/chainsaw-triage.png
date: 2026-12-06 22:00:00 +0000
categories:
    - posts
tags:
    - homelab
    - security
    - python
    - siem
    - sigma
---

In [Part 1]({{ site.baseurl }}/posts/Building-My-Own-Homelab-Security-Stack/), I talked about why I stopped trying to run heavy enterprise SIEMs on a single homelab VM and started building my own tools.

First up in the stack is **Chainsaw**.

## The Problem

Once you have 30+ Docker containers, a firewall, a couple of hypervisors, and a NAS running at home, logs end up scattered everywhere. Something silently crashes at 2 AM, or a container gets stuck in a retry loop, and you do not notice until a service stops responding three days later.

Full SIEM platforms solve this, sure, but most of them want a dedicated server just to stay upright. I wanted something that fits in a single Python container ([FastAPI](https://fastapi.tiangolo.com/) + SQLite) capped at 1 GB of RAM, ingests Docker and syslog streams in real time, runs [Sigma](https://github.com/SigmaHQ/sigma)-style threat detections, and pages my phone via [Pushover](https://pushover.net/) only when something actually needs attention.

## Keeping SQLite Fast With WAL Mode and Tiered Retention

The fastest way to kill a SQLite-backed SIEM is writing every `INFO` and `DEBUG` log line to disk, or letting background writes lock out your web UI.

By default, SQLite uses a rollback journal that can cause readers and writers to block each other under load. Switching to [WAL (Write-Ahead Logging)](https://www.sqlite.org/wal.html) mode (`PRAGMA journal_mode=WAL`) fixes that by writing changes to a separate log file first, so the web dashboard can query incidents at the same time collectors are writing new alerts.

Paired with WAL mode, Chainsaw uses strict [RFC 5424](https://datatracker.ietf.org/doc/html/rfc5424) syslog severity tiers to control what actually hits disk:

```python
SYSLOG_SEVERITIES = {
    0: {"name": "EMERGENCY", "retention_days": 30, "db_store": True},
    1: {"name": "ALERT",     "retention_days": 30, "db_store": True},
    2: {"name": "CRITICAL",  "retention_days": 30, "db_store": True},
    3: {"name": "ERROR",     "retention_days": 7,  "db_store": True},
    4: {"name": "WARNING",   "retention_days": 7,  "db_store": True},
    5: {"name": "NOTICE",    "retention_days": 0,  "db_store": False},
    6: {"name": "INFO",      "retention_days": 0,  "db_store": False},
    7: {"name": "DEBUG",     "retention_days": 0,  "db_store": False},
}
```

Severities 0 through 4 persist to SQLite with automatic pruning. Severities 5 through 7 never touch disk at all. They live strictly in an in-memory ring buffer (`collections.deque(maxlen=20000)`) that feeds the live [Server-Sent Events (SSE)](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events) waterfall in the UI. SSE is just a one-way HTTP stream from server to browser, which makes it much simpler to maintain than WebSockets when you only need to push live log lines down to the client. That combination keeps the database small and fast even when a noisy container starts spamming logs.

## Collectors, Watchdog, and Traceback Coalescing

Chainsaw pulls logs from three main places:

1. **Docker log streams:** Uses the Docker SDK (`stream=True, follow=True`) with auto-discovery so new containers get picked up automatically without editing a config file.
2. **Docker lifecycle watchdog:** Subscribes to `client.events()` to catch silent failures like OOM kills, unhealthy containers, non-zero exit codes, and crash loops (3 or more exits in 5 minutes), while ignoring intentional restarts.
3. **UDP Syslog receiver:** Listens on UDP port `1514` (RFC 3164 / RFC 5424) for network gear, hypervisors, and NAS appliances.

One annoyance with basic line-by-line log ingestors is multi-line stack traces. If a Python app throws an exception, you do not want 15 separate alerts for 15 indented lines of a traceback. Chainsaw buffers consecutive traceback and PostgreSQL `ERROR:` / `STATEMENT:` / `DETAIL:` lines with a `250ms` idle flush timer and stitches them into one readable incident.

Here is what the triage queue looks like in practice, catching both an unexpected container exit from the Docker watchdog and the full coalesced Python traceback right underneath it:

![Chainsaw Incident Triage Queue]({{ site.baseurl }}/attachments/homelab-stack/chainsaw-triage.png)

## Sigma Detection Rules Without the Noise

Log collection is only half the job. I also wanted security detections for things like SSH brute forcing, unexpected root logins, unauthorized `sudo` attempts, web exploit probes, and privileged group changes.

Instead of inventing a detection format from scratch, I modeled Chainsaw's rules after [Sigma](https://github.com/SigmaHQ/sigma) (the open generic signature format for SIEMs) and bundled a curated set of pre-compiled rules in `sigma_engine.py`:

```python
{
    "id": "sigma_lnx_sshd_root_login",
    "title": "Direct Root SSH Login Accepted",
    "category": "linux/auth",
    "level": "high",
    "status": "stable",
    "description": "Detects successful remote SSH login as root.",
    "pattern": r"(?i)Accepted (?:password|publickey) for root from \S+",
    "detection_yaml": (
        "logsource:\n"
        "  product: linux\n"
        "  service: sshd\n"
        "detection:\n"
        "  keywords:\n"
        "    - 'Accepted password for root'\n"
        "    - 'Accepted publickey for root'\n"
        "  condition: 1 of keywords\n"
        "level: high"
    ),
}
```

A couple of guardrails turned out to be essential to keep rules useful instead of annoying:

- **Source-category gating:** Database containers do not get evaluated against `web/exploit` SQL injection rules, because normal SQL queries will trip them constantly.
- **Audit vs. Enforce mode:** Experimental rules run in audit mode first before graduating to active alerting.
- **Per-rule circuit breaker:** If a misbehaving rule starts firing nonstop in a loop, it auto-quarantines instead of melting down Pushover.

## Taming Alert Fatigue

The biggest lesson from running Chainsaw day to day is that a homelab SIEM is only as good as your tuning workflow. If a noisy container or benign network warning fires every hour and takes ten minutes to suppress, you will eventually mute notifications and stop looking at it.

To fix that, Chainsaw handles tuning in two ways:

1. **Normalized incident rollup:** Repetitive errors with changing IDs or timestamps roll up into a single incident with an `xN` counter instead of flooding the queue.
2. **Custom downgrade rules with dry-run preview:** When you mark an incident as a false positive, Chainsaw can extract the static error signature and pre-populate a scoped downgrade rule, then dry-run it against both the live ring buffer and existing SQLite incidents before you save it.

![Chainsaw Detection and Custom Downgrade Rules]({{ site.baseurl }}/attachments/homelab-stack/chainsaw-rules.png)

There is also a small cross-source correlation check when you click into an alert (`+/- 60s` across all containers and syslog targets). That has saved me a lot of guesswork when a firewall or DNS hiccup triggers cascading errors across three different containers at the exact same second.

## Next Up

Chainsaw gives me solid host, container, and syslog visibility, but logs alone do not always show what devices on the network are talking to outbound. In **Part 3**, I will cover **NetWatch**, the tool I built to hunt egress flows, rare ports, foreign geos, and DNS anomalies.
