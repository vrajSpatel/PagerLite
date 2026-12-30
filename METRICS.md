# Metrics

## Drills

Measured on 2026-12-29 with `npm run drill`, on a Windows 11 laptop with Docker Desktop. One run.

### With deduplication and escalation

| Drill | Raw alerts | Incidents | Pages sent | Time to page | Time to acknowledge | Time to resolve |
|---|---|---|---|---|---|---|
| Orders API down | 2 | 1 | 1 | 23 s | 11 s | 48 s |
| Payments slow | 12 | 1 | 2 | 20 s | 31 s | 80 s |
| Disk filling up | 5 | 1 | 3 | 19 s | 50 s | 89 s |

Total: 19 raw alerts, 3 incidents, 6 pages.

### Without

| Drill | Raw alerts | Incidents | Pages sent | Time to page | Time to acknowledge | Time to resolve |
|---|---|---|---|---|---|---|
| Orders API down | 2 | 2 | 2 | 21 s | 11 s | 46 s |
| Payments slow | 18 | 18 | 18 | 15 s | 60 s | 105 s |
| Disk filling up | 6 | 6 | 6 | 18 s | 61 s | 98 s |

Total: 26 raw alerts, 26 incidents, 26 pages.

### How to read this

- **Time to page** and **time to resolve** start when the script breaks the service. **Time to acknowledge** starts at the first page.
- **The reaction times are set in the script**, not measured on people: 10 seconds to react to a page, 10 seconds to read the runbook, and 60 seconds for someone who missed a page to notice alone. Escalation waits 20 seconds per step. In the payments drill the primary misses the page, in the disk drill the backup does too.
- Real teams wait minutes, not seconds, so the gap would be different.
- Alertmanager repeats alerts every 10 seconds here, so that a drill shows the noise. Its default is every 4 hours, which gives far fewer repeats.
- The raw alert counts differ between the runs because a longer outage sends more repeats.

## Tests

42 tests in 6 files passing, 2026-12-29, `npm test`.
