---
layout: post
title: "NetWatch: Hunting Homelab Egress and DNS Anomalies"
series: "Homelab Security Stack"
series_order: 3
image: /attachments/homelab-stack/netwatch-overview.png
date: 2026-12-06 22:30:00 +0000
categories:
    - posts
tags:
    - homelab
    - security
    - python
    - networking
    - dns
---

In [Part 2]({{ site.baseurl }}/posts/Chainsaw-Lightweight-Homelab-SIEM/), I covered **Chainsaw**, my lightweight SQLite SIEM for container and syslog monitoring.

Logs are great, but they only tell you what a host or container chooses to log. If an IoT box or compromised device starts phoning home to a strange IP or tunneling data over DNS, it is not going to politely write an error to syslog first.

That is why I built **NetWatch**.

## Hunting the Bottom of the Barrel

Most home network dashboards obsess over top talkers. I already know my streaming boxes and phones pull gigabytes from Netflix, YouTube, and Cloudflare every day. Looking at the top 10 domains or top bandwidth consumers rarely tells me anything interesting from a security perspective.

When I am threat hunting, I want the bottom of the barrel:

- Outbound connections to unexpected foreign countries
- Non-standard destination ports (anything outside normal web, DNS, and NTP)
- Rare or long-tail domains queried only once or twice
- Hardcoded DNS-over-HTTPS (DoH) or DNS-over-TLS (DoT) bypasses
- Metronomic periodic callbacks (beaconing)

![NetWatch Threat Overview Dashboard]({{ site.baseurl }}/attachments/homelab-stack/netwatch-overview.png)

## Zero-Agent Telemetry Collection

I did not want to install extra packages or heavy packet-capture agents on my firewall appliance. Instead, NetWatch runs as a single hardened Python container (`read_only: true` root filesystem, non-root user) and polls three existing sources on a short interval:

1. **Firewall state table ([pfSense](https://www.pfsense.org/) REST API):** Polls active outbound states every 20 seconds, attributes each source IP to a device using DHCP leases and [WatchYourLAN](https://github.com/aceberg/WatchYourLAN), and caches GeoIP/ASN lookups in SQLite WAL mode.
2. **Local DNS ([AdGuard Home](https://adguard.com/en/adguard-home/overview.html) API):** Polls the query log every 15 seconds to score every queried domain for frequency and entropy.
3. **WireGuard VPN:** Tracks peer handshakes and remote endpoint GeoIP so I know if a VPN session ever connects from outside the country.

## Spotting High-Entropy Domains and DNS Tunneling

One classic way malware hides command-and-control traffic or exfiltrates data is through **DGA (Domain Generation Algorithm)** domains or **DNS tunneling**, where encoded payloads get stuffed into subdomains (like `a9f3k2m8x1q7p4z0.evil.example`).

To catch those automatically, NetWatch calculates the [Shannon entropy](https://en.wikipedia.org/wiki/Entropy_(information_theory)) of each subdomain label. In plain English, Shannon entropy measures how random or unpredictable a string of characters is. Normal English words like `updates` or `api` have low entropy (around `2.0` to `3.0`), while random hex or base32 strings jump up near `3.8` to `4.5+`.

Here is the actual helper from `detector.py`:

```python
import math
from typing import Dict, Tuple

def shannon_entropy(text: str) -> float:
    if not text:
        return 0.0
    freq: Dict[str, int] = {}
    for ch in text:
        freq[ch] = freq.get(ch, 0) + 1
    length = len(text)
    return -sum((c / length) * math.log2(c / length) for c in freq.values())

def domain_label_entropy(domain: str) -> Tuple[float, int]:
    """Compute max Shannon entropy and max label length of non-TLD labels."""
    parts = [p for p in domain.lower().strip(".").split(".") if p]
    if len(parts) <= 2:
        label = parts[0] if parts else ""
        return shannon_entropy(label), len(label)
    sub_labels = parts[:-2]
    return max(shannon_entropy(lbl) for lbl in sub_labels), max(len(lbl) for lbl in sub_labels)
```

In the UI, I can filter the DNS table down to `Rare / Long-Tail (<= 3 hits)` and `High Entropy (>= 3.5)` in one click, while skipping known noisy CDN suffixes (like `.cloudfront.net` or `.amazonaws.com`) that legitimately use UUID subdomains.

![NetWatch DNS Intelligence Table]({{ site.baseurl }}/attachments/homelab-stack/netwatch-dns.png)

## Catching DoH Bypasses and Low-Jitter Beaconing

Two other checks have been surprisingly useful on a home network:

- **DoH / DoT Bypass Detection:** A lot of smart TVs and IoT devices ignore your DHCP DNS server and try to talk straight to hardcoded public resolvers over port `443` (DNS-over-HTTPS) or `853` (DNS-over-TLS). NetWatch watches infrastructure and watchlisted IoT devices against a list of known public resolver IPs so I can see when a device is sneaking around AdGuard Home.
- **Beaconing Detection:** Malware implants often check in on a fixed schedule (say, every 300 seconds) with very little timing variation. NetWatch tracks reconnect timestamps per `(src_ip, dst_ip, dst_port)` and checks the **coefficient of variation** (standard deviation divided by the mean interval). If a device reconnects 6+ times on a non-standard port with under 8% timing jitter, it raises a `BEACONING` alert:

```python
import statistics

deltas = [timestamps[i] - timestamps[i - 1] for i in range(1, len(timestamps))]
session_deltas = [d for d in deltas if d >= 90]

if len(session_deltas) >= 6:
    mean_d = statistics.mean(session_deltas)
    stdev_d = statistics.pstdev(session_deltas)
    cv = stdev_d / mean_d if mean_d > 0 else 1.0
    if mean_d >= 120 and cv < 0.08:
        # Flag low-jitter periodic callback
        ...
```

## Watchlists and Tuning

Just like with Chainsaw, raw detections without policy scoping will drown you in noise. NetWatch lets me assign devices into two watchlist policies:

- **`STRICT_BLOCK`:** Devices that should never touch the internet at all (like isolated cameras or local-only sensors). Any outbound flow fires a high-priority Pushover alert immediately.
- **`MONITOR_ANOMALIES`:** Chatty IoT and streaming devices. Normal US/EU CDN traffic gets ignored, while unexpected foreign countries or high-risk ports (`22`, `23`, `445`, `3389`, `4444`, `9050`, etc.) get flagged for review.

## Next Up

Chainsaw covers host and container logs, and NetWatch covers outbound network and DNS behavior. In **Part 4**, I will walk through **ARGUS**, a local sensor-fusion project that correlates passive RF/wireless telemetry with local NVR events completely on-prem.
