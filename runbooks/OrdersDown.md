# The orders API is down

Prometheus could not reach orders for 10 seconds. Nobody can place an order.

1. Read the last log lines to see why it stopped.
2. If it crashed, restart it. The alert clears by itself in about 15 seconds.
3. If it goes down again within a few minutes, stop restarting and look at the last deploy.

## Steps you can run

- [run:orders-logs] Show the last 100 orders log lines
- [run:restart-orders] Restart the orders container
