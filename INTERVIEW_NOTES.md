# Interview notes

## Terms

- **On call:** the person who has to answer when something breaks, day or night. The turn rotates weekly.
- **Escalation policy:** who gets paged next, and after how long, when nobody answers.
- **MTTA:** mean time to acknowledge. How long until someone says "I've got it".
- **MTTR:** mean time to resolve. How long until the problem is gone.
- **Alert fatigue:** people who get too many alerts start ignoring them, including the important one.
- **Runbook:** written steps for a known problem, so nobody has to improvise at 2 a.m.
- **Blameless postmortem:** a write-up of what failed in the system, not of who made a mistake.

## Decisions

**Fingerprint from service, alert name and a few key labels.** Only `instance`, `region` and `volume` count, because they say which thing is broken. Using all labels would open three incidents when payments is slow for card, PayPal and gift cards. Grouping by time alone would mix unrelated problems.

**A unique column stops duplicate incidents.** Two alerts can arrive in the same millisecond, and "check, then insert" lets both through. While an incident is open, its fingerprint is in a unique column (`openKey`), so the second insert fails and that alert joins the first incident. On resolve it is set to null. I considered a Redis lock, but the database already gives this guarantee.

**BullMQ delayed jobs for escalation.** `setTimeout` is lost on a restart, which is exactly when an escalation matters. BullMQ keeps the timer in Redis, which writes it to disk. A cron job checking the database every minute would also work, but pages would be up to a minute late.

**Each step checks the status when it runs.** I don't cancel the timer on acknowledge. The job wakes up, sees the incident is no longer triggered, and stops. There is no race between cancelling and firing.

**The next step is queued before the page is sent.** If Discord is down, the page fails and is retried, and the escalation still goes on.

**Allow-list for runbook steps.** A runbook is a text file, so it must not be able to run shell commands. It can only name an action that exists in `actions.js`, and none of them take input. The step must also be in the runbook of that alert.

**The Docker socket is mounted into the server.** This is how a button restarts a container. It is also powerful: whoever controls the server controls Docker. For a demo on one laptop that is acceptable. In production I would call an orchestrator with a role that can only restart that one service.

**An incident closes by itself when all its alerts clear.** One incident can hold several alerts, so I keep the last state of each and wait for the final one.

**No login.** The dashboard lets you pick who you are, and all ports are only open to your own computer. Real use would need sign-in first.

## Ten questions

1. **What happens from the alert to the page?**
   Prometheus sees that orders does not answer for 10 seconds and tells Alertmanager. Alertmanager calls my webhook. I check the secret, compute the fingerprint, open an incident and queue the first page.

2. **How do you know the deduplication is safe under load?**
   A test sends ten identical alerts at once and expects one incident with ten alerts. The database enforces it.

3. **What if the server dies while an escalation is waiting?**
   The timer is in Redis. When the server is back, the worker picks it up, right away if it is overdue. A test stops the worker, lets the timer run out and starts a new one.

4. **And if it dies between saving the incident and queueing the page?**
   At startup it looks for triggered incidents that were never paged and queues them.

5. **Two people click Acknowledge at the same time. Who gets it?**
   The first. The update only matches while the status is still triggered, so the second changes nothing and gets a 409.

6. **How did you measure the improvement?**
   The drill script breaks the same three things with both features on and off. The alerts, incidents, detection and recovery are real. The reaction times of the people are fixed in the script, so the time to acknowledge shows how the policy works, not how fast real people are.

7. **How would you reduce alert fatigue further?**
   Page only for SEV1 and SEV2 at night, alert on what customers notice, and look every week at which alerts led to no action.

8. **What if PagerLite itself goes down?**
   Alertmanager retries for a while, so a short restart loses nothing. For longer outages I would add a second receiver, such as email, and an outside check on `/health`.

9. **Why Prometheus alerts with "for: 10s"?**
   One failed check is often noise. Waiting avoids false pages, at the cost of finding out later. In a real setup I would wait longer.

10. **What would change for a real team?**
    Sign-in, phone calls for SEV1, more than one server, and no Docker socket.
