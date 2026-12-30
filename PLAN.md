# Plan

1. Demo services (orders, payments) with Prometheus and Alertmanager
2. Alert intake with a shared secret, for Alertmanager and generic JSON
3. Deduplication into incidents, severity, timeline
4. On-call rotation with swaps
5. Escalation timers with BullMQ: primary, backup, team channel
6. Discord bot with buttons
7. Runbooks in Markdown, with steps from an allow-list
8. Postmortem draft on resolve
9. Dashboard
10. Drill script, with and without deduplication and escalation

## Layout

```
docker-compose.yml    PagerLite, its databases and the demo services
server/src/           API, escalation worker, Discord bot
server/prisma/        data model
server/test/          Jest and Supertest
dashboard/src/        React pages
runbooks/             one Markdown file per alert name
demo/                 orders, payments, monitoring config, chaos script
drills/run.js         three outages with a pretend team
```

## Data model

- **Team** has members in rotation order, services, and the wait before a page moves on
- **Override** puts one person on call between two times
- **Incident** belongs to a service and has a severity, a status and an owner
- **Alert** is one received message, linked to the incident it joined
- **Event** is one line on an incident's timeline
