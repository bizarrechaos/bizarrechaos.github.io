---
layout: post
title: "Building My Own Homelab Security Stack"
series: "Homelab Security Stack"
series_order: 1
date: 2026-12-06 21:00:00 +0000
categories:
    - posts
tags:
    - homelab
    - security
    - python
    - tools
---

It has been quite a while since my last post.

Over the last few years, a lot of my spare time shifted away from malware challenges and toward building out my homelab. As a security analyst, once you start self-hosting services at home, it is pretty hard not to want real visibility into what is happening on your own network.

Naturally, I started with the usual enterprise and open-source tools. Things like ELK, Wazuh, and Security Onion are great, don't get me wrong. I use tools like that at work and they do their job well.

At home, though, they come with a heavy tax. Spinning up an Elasticsearch cluster or a full SIEM stack on a single modest Docker VM eats gigabytes of RAM just sitting idle. On top of that, you end up spending more time babysitting the monitoring stack than actually looking at alerts, and it still does not cover some of the weird, specific things I care about in a home environment.

Being me, I decided to just build my own tools instead.

## The Ground Rules I Set for Myself

Before writing any code, I wanted to keep the stack simple enough that I would actually maintain it:

- **Lightweight by default:** Python, FastAPI, and SQLite wherever possible. No giant JVM heaps or sprawling message brokers if a single container and a WAL-mode SQLite database will handle the load.
- **100% local:** Everything runs on-prem on my own hardware with zero cloud dependencies.
- **Built for hunting, not just pretty charts:** Most home dashboards only show you top talkers or CPU graphs. I wanted tools that surface outliers and the strange stuff hiding at the bottom of the list.
- **Mobile-friendly:** If an alert fires while I am away from my desk, I want to be able to triage it from my phone without pinching and zooming through a desktop table.

## The Four Apps

Over time, that turned into four custom apps that each own a specific slice of visibility:

```text
  [ Firewall / Syslog / Docker ] ──> Chainsaw (SIEM & Sigma rules)  ──┐
  [ Egress Flows / Local DNS   ] ──> NetWatch (Egress & DNS hunt)   ──┼──> Overwatch (Triage UI)
  [ Passive RF / Local NVR     ] ──> ARGUS    (Sensor correlation)  ──┘
```

### 1. Chainsaw
Chainsaw is my lightweight homelab SIEM. Instead of indexing everything into a massive search cluster, it pulls in firewall logs, SSH/auth events, host syslog, and container logs, then runs them against Sigma-style detection rules. Matching events get grouped into deduplicated incidents with severity levels so one noisy scanner does not flood my phone with fifty separate alerts.

### 2. NetWatch
NetWatch focuses on egress traffic and DNS. I already know my streaming boxes and phones talk to big CDNs all day, so top-talker charts are mostly noise. NetWatch looks at the bottom of the barrel: rare destination ports, unexpected foreign geos, long-tail or high-entropy domains, and devices trying to bypass local DNS with hardcoded DoH resolvers.

### 3. ARGUS
ARGUS is a local sensor-fusion engine. It correlates passive RF and wireless telemetry with local NVR events completely on-prem. The goal is simple: filter out normal everyday activity and surface repeat or unusual patterns without sending any data to a third-party cloud.

### 4. Overwatch
Once you build three or four custom monitoring apps, you immediately create a new problem: alert sprawl. Checking separate dashboards every time a notification comes in gets old fast. Overwatch sits on top of Chainsaw, NetWatch, ARGUS, and a few infrastructure checks to give me one dark-mode triage view where I can inspect what fired, check the context, and acknowledge or clear alerts in one tap.

## What Is Coming in This Series

In the next few posts, I am going to break down each of these four apps one by one, covering why I built them, how they work under the hood, and the tuning mistakes I ran into along the way:

- **Part 2:** Chainsaw (lightweight SIEM and Sigma rules on SQLite)
- **Part 3:** NetWatch (hunting egress anomalies and DNS bypasses)
- **Part 4:** ARGUS (local sensor correlation and cutting down false positives)
- **Part 5:** Overwatch (single-pane triage and wiring in a local AI console)

If you run a homelab and have ever felt like enterprise security tools are way too heavy for a handful of VMs, hopefully this series gives you some ideas worth stealing.
