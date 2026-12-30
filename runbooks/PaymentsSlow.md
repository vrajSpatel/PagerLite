# Payments are slow

The slowest 5% of payments take more than half a second. Customers may give up or pay twice.

1. Check the payments log for a message about the cache.
2. If the cache is too big, clear it. The service fills it again, so this is safe.
3. If payments are still slow after a minute, check the payment provider's status page.

## Steps you can run

- [run:payments-logs] Show the last 100 payments log lines
- [run:clear-payments-cache] Clear the payments cache
