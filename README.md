# PagerLite

PagerLite is an incident response tool for a small team. It turns a pile of alerts into one incident, calls the person on duty, calls someone else if nobody answers, and helps fix the problem.

**Result:** in a drill with three simulated outages, **19 alerts became 3 incidents**. When the person on duty slept through a page, someone else took over in **31 seconds instead of 60**.

![An incident with its timeline and postmortem draft](docs/incident.png)

## In plain words

Imagine an online shop that stops taking orders at 2 a.m. A monitoring system notices and starts sending warnings, often dozens for the same problem. Someone has to wake up, understand what is wrong and fix it, while every minute costs sales.

Three things tend to go wrong:

- **Too much noise.** Thirty messages about one problem hide what matters. People who get this every week start ignoring alerts, which is called alert fatigue.
- **Nobody answers.** The person on duty is asleep or has no signal, and no one else knows.
- **Nobody remembers.** The next day the team can't say what happened when, so it happens again.

PagerLite puts all messages about the same problem into one incident. It pages the person on duty, then the backup, then the whole team. Each incident comes with written instructions and buttons for safe fixes, such as restarting a service. Everything is saved on a timeline, which becomes a first draft of the report about what went wrong.

## Results

A script breaks a small demo shop in three ways and plays the team that responds. It runs once with grouping and escalation, and once without.

| | Without | With PagerLite |
|---|---|---|
| Alerts in, incidents out | 26 → 26 | **19 → 3** |
| Pages sent | 26 | **6** |
| Time to acknowledge, primary answers (orders down) | 11 s | 11 s |
| Time to acknowledge, primary asleep (payments slow) | 60 s | **31 s** |
| Time to acknowledge, primary and backup asleep (disk filling up) | 61 s | **50 s** |

The outages, alerts and repairs are real. The people are not: the script decides that they react 10 seconds after a page, and that someone who missed a page notices alone after 60 seconds. So the time to acknowledge shows what escalation does under those assumptions, not how fast a real team is. Details are in [METRICS.md](METRICS.md).

## How it works

```mermaid
flowchart LR
    A[Orders and payments] --> B[Prometheus] --> C[Alertmanager]
    C -->|webhook| D{Open incident with the same fingerprint?}
    D -->|yes| E[Attach the alert]
    D -->|no| F[New incident]
    F --> G[Page the person on call]
    G -->|no answer| H[Page the backup] -->|no answer| I[Page the channel]
    G --> J[Acknowledge]
    H --> J
    I --> J
    J --> K[Run a runbook step] --> L[Alerts clear, incident resolves] --> M[Postmortem draft]
```

- **Grouping:** alerts with the same service, name and place (instance, region or volume) belong together. The database makes sure two alerts arriving at once can't open two incidents.
- **Escalation:** the timers are stored in Redis, so they survive a restart of the server.
- **Runbook steps:** a runbook can only use actions from a fixed list in the code. Every run records who clicked and what came back.
- **Paging:** through a Discord bot with buttons to acknowledge, resolve and run steps. It is optional, and without it pages show on the timeline only.

| Folder | Contents |
|---|---|
| `server/` | Node.js, Express, PostgreSQL with Prisma, BullMQ with Redis, discord.js |
| `dashboard/` | React, Vite, Tailwind |
| `runbooks/` | One Markdown file per alert |
| `demo/` | Two small services, Prometheus and Alertmanager settings, and a script to break things |
| `drills/` | The three outages with a pretend team |

## Run it

On Windows, start Docker Desktop and double-click `run.bat`. On any system:

```
cp .env.example .env
docker compose up -d --build --wait
```

Open http://localhost:4100, then break something with `npm run chaos -- orders-down`. Everything is free and runs on your own computer. The drills, the tests and the Discord setup are in [HOW_TO_RUN.md](HOW_TO_RUN.md).

There is no login, so the ports are only open to your own machine. Don't put it on the internet as it is.

## What I'd build next

- Sign-in and roles
- Phone calls for SEV1
- Quiet hours for SEV3, so a filling disk can wait until morning
- A second alert receiver, for when PagerLite itself is down
