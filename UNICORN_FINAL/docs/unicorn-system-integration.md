# UNICORN integration and release checks

The backend uses the existing IAK registry. One instance may serve several files and aliases. The module census includes libraries and demand-driven handlers. Its size must never be treated as a count of running services.

## Evidence and operator access

An authenticated administrator can read `GET /api/iak/integration`. The no-store response contains relative paths, the registration owner, the latest observed lifecycle state, an explicit running signal where available, declared dependencies and observed Node module imports. Reading the inventory does not call lifecycle hooks. The atlas exposes only aggregate counts.

Declared runtime dependencies govern startup and recovery. Manifest libraries remain available to their callers without a background start. Observed imports provide diagnostics only. A passing status hook means the kernel accepted the returned status under its existing policy. A disabled or idle worker can answer a status probe. Check `running`, per-feature configuration, and a successful workload separately.

From a disposable checkout of `UNICORN_FINAL`, run the following.

```sh
export NODE_ENV=test DISABLE_SELF_MUTATION=1 UNICORN_RUNTIME_PROFILE=stable
npm run lint
npm test
node test/unicorn-fleet-load.test.js --health
node test/unicorn-fleet-load.test.js --continuum
```

The two optional commands write a JSON inventory in a fresh temporary directory. They load the files together in a child with a minimal environment, block ordinary Node TCP and fetch calls, and keep scheduled cron jobs disabled. The first leaves the master stop switch on. The second runs the existing harmony orchestrator in stable test mode, including OCC and EMC, before probing the registry. Run these checks outside production. They are separate from a real process boot and external provider acceptance tests.

## Operation

- The scheduled SAL loops check the master stop switch and primary worker policy. They use the existing shared-filesystem leader lock. Re-entrant ticks on the same loop are deferred. An overdue task remains visible until it settles. A process-local five-second result cache coalesces the same successful recovery or fulfillment cycle reached through SAL and AOSO.
- Startup observes pending dependencies and asynchronous initialization. `IAK_START_TIMEOUT_MS` defaults to 30000. A timeout blocks later startup stages while the unsettled hook retains its lock. An operator must investigate a hook that never settles.
- The repair controller verifies an eligible fault again before invoking the existing heal hook. It checks status afterwards, applies exponential backoff and stops after three consecutive failed attempts. It excludes commerce and code mutators. Recovery is confined to the current process.
- Public organism reads reuse the last completed heartbeat. A cold read has six unmeasured entries. No scheduled deliveries, evolution or recovery sweeps run on that read. A treasury snapshot does not claim settlement events.
- The 30-day decision uses retained USD settlements minus estimated rail fees, recorded affiliate liabilities and recorded AI costs. Missing cost evidence prevents a positive recommendation. Operating expenses outside these records remain outside the calculation. Recommendations do not authorize spending.
- The recurring watch scheduler accepts only explicit comma-separated `watchId@domain` entries in `ARRE_SCHEDULED_WATCHES`. Leave empty until the operator has a verified subscription, consent, approved public destination and monitored delivery path. Each tick processes up to five due watches. Registration alone cannot trigger a scheduled external scan.

## Release sequence

1. Confirm CI on the proposed commit, inspect the inventory diff, and keep code mutation and external publication disarmed in staging.
2. Run the existing server and site in staging with isolated ledgers. Verify guest checkout, settled payment, duplicate notification, reversal, signed fulfillment, referral credit and recovery against sandbox providers.
3. Exercise two workers sharing state, a primary-worker restart, lock expiry and an unavailable provider. Reconcile the resulting records independently. In-memory guards and expiring leases cannot guarantee exactly-once delivery across hosts or restarts.
4. For handlers reporting simulation, require a separately approved integration and evidence from its provider before treating it as live. For demand-driven libraries, test their caller contracts. Review scopes, costs, consent, and feature gates by integration.
5. Limit a release to proven paths, monitor errors, delivery receipts, reversals and costs, and retain the prior build for rollback. Stop new automatic work through the existing master switch if evidence diverges. Never replay a payment or delivery solely because a task timed out.
