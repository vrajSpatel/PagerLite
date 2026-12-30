# How to run PagerLite

## You need

- [Docker Desktop](https://www.docker.com/products/docker-desktop/), running (free for personal use)
- Node.js 22 or newer, only for the outage commands, drills and tests

No account, API key or credit card.

## Run

Windows: double-click `run.bat`. It builds everything the first time, opens http://localhost:4100, and stops PagerLite when you press a key.

Any system:

```
cp .env.example .env
docker compose up -d --build --wait
```

Then open http://localhost:4100. To stop: `docker compose stop`.

## Try an outage

With PagerLite running:

```
npm run chaos -- orders-down
```

After about 20 seconds an incident shows up on the dashboard. Open it, click **Acknowledge**, then **Restart the orders container**. When Prometheus sees that orders is back, the incident resolves and a postmortem draft appears.

The other two outages are `payments-slow` and `disk-full`.

## Connect Discord (optional, free)

Without Discord, pages are only written to the incident's timeline.

1. Create an application at https://discord.com/developers/applications, open **Bot**, and copy its token.
2. Under **OAuth2**, pick the `bot` scope with the **View Channels**, **Send Messages**, **Embed Links** and **Mention Everyone** permissions. Open the link it gives you to invite the bot to your server.
3. In Discord, turn on **Settings > Advanced > Developer Mode**. Right-click the channel for alerts and choose **Copy Channel ID**.
4. Put both in `.env` as `DISCORD_TOKEN` and `DISCORD_CHANNEL_ID`, then run `docker compose up -d`.
5. Right-click your own name, choose **Copy User ID**, and paste it next to a person on the **On call** page. The buttons only work for linked people.

## Send your own alert

```
curl -X POST http://localhost:4100/alerts/generic -H "Authorization: Bearer change-me" -H "Content-Type: application/json" -d "{\"service\":\"orders\",\"severity\":\"SEV2\",\"summary\":\"Checkout is slow\"}"
```

`change-me` is `WEBHOOK_SECRET` from `.env`. Send the same alert with `"status":"resolved"` to close it.

## Other commands

| Command | What it does |
|---|---|
| `npm run drill` | Runs the three outages twice and prints the results, about 9 minutes. Resolve open incidents first. |
| `npm ci`, then `cd server && npx prisma generate` | Installs the packages, needed once before the tests |
| `docker compose up -d --wait postgres redis`, then `npm test` | Runs the tests |
| `docker compose down -v --rmi local` | Removes the containers, images and saved incidents |

## Good to know

- Used ports: 4100 to 4102, 5433, 6380, 9090 and 9093, only reachable from your own computer.
- Prometheus is at http://localhost:9090 and Alertmanager at http://localhost:9093.
- To free up space, delete `node_modules` and run the last command in the table. `run.bat` builds everything again.
