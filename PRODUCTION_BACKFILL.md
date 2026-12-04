# Production Leaderboard Backfill Execution Guide

## Overview

The leaderboard backfill populates `leaderboard_global`, `leaderboard_weekly`, `leaderboard_seasons/entries`,
`leaderboard_quiz`, and `leaderboard_experiments` from server-authoritative sources:

- **`leaderboard_xp_events`** — write-protected ledger (only Firebase Admin SDK writes via `processXpEvent()`).
  Each event's `xpDelta` is pre-validated against `AUTHORITATIVE_CHALLENGE_XP` / `AUTHORITATIVE_MILESTONE_REWARDS`
  server-side catalogs before being recorded.
- **`users/`** — used for presence + displayName only. `users/{uid}.totalXP` is client-writable and NOT trusted.
- **`leaderboard_verified_completions`** — server-only completion records for experiments and challenges.

## Prerequisites

### 1. Firebase Admin Credentials (Required)

`isFirebaseAdminConfigured()` now validates PEM format, not just presence. A raw hex string or non-PEM key
will cause a 503 instead of a 500.

Required Vercel environment variables (one of the following):

**Option A — Individual vars (recommended):**
```
FIREBASE_PROJECT_ID=physix-d4860
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@physix-d4860.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
```

**Option B — Service account JSON:**
```
FIREBASE_SERVICE_ACCOUNT_KEY={"type":"service_account","project_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\n...","client_email":"..."}
```

### 2. Cron Secret

The backfill endpoint is protected by `cronAuthMiddleware`. Set:
```
CRON_SECRET=<your-secret>
```

Call with header: `x-cron-secret: <your-secret>` or `Authorization: Bearer <your-secret>`.

## How to Run

The backfill is **not automatically scheduled**. Trigger it manually:

```bash
curl -X POST https://physi-x-orcin.vercel.app/api/leaderboard/backfill \
  -H "Content-Type: application/json" \
  -H "x-cron-secret: $CRON_SECRET" \
  -d '{"pageSize": 200}'
```

Response example (first call, incomplete):
```json
{
  "success": true,
  "eventsCompleted": false,
  "usersCompleted": false,
  "quizCompleted": false,
  "experimentsCompleted": false,
  "reconciliationComplete": false,
  "completed": false,
  "backfilled": 200,
  "eventsCursor": "evt_...",
  "usersCursor": "uid_...",
  "message": "Backfill batch processed. Events: pending, Users: pending, Quiz: pending, Experiments: pending, Reconciliation: pending."
}
```

Call repeatedly until `"completed": true`. Pass cursors from the previous response to resume:

```bash
curl -X POST ... \
  -d '{"pageSize": 200, "eventsCursor": "evt_...", "usersCursor": "uid_..."}'
```

## Safety Features

| Feature | Behavior |
|---------|----------|
| **Exclusive lock** | 10-minute TTL prevents concurrent invocations from corrupting state. Lock released after each batch. |
| **Idempotent writes** | All leaderboard writes use `{ merge: true }`. Safe to re-run any batch. |
| **No XP regression** | Existing `leaderboard_global.totalXP` higher than backfilled value is preserved (skipped, not overwritten). |
| **Client XP never trusted** | `users/{uid}.totalXP` is never read as a source of XP. Only `leaderboard_xp_events` is trusted. |
| **Reconciliation pass** | After initial scans, re-scans `users/` to catch users registered during the backfill window. |

## Completion Criteria

`completed: true` when ALL of the following are true:
- `eventsCompleted` — all `leaderboard_xp_events` scanned
- `usersCompleted` — all `users/` scanned
- `quizCompleted` — all quiz events processed
- `experimentsCompleted` — all verified experiment completions processed
- `reconciliationComplete` — reconciliation pass found no new users

## Monitoring

Check progress via the backfill state document in Firestore:
```
leaderboard_backfill_state/backfill_progress
```

Fields: `eventsCursor`, `usersCursor`, `eventsCompleted`, `usersCompleted`, `quizCompleted`,
`experimentsCompleted`, `reconciliationComplete`, `completed`, `backfilled`, `skipped`,
`updatedAtMs`.

## Troubleshooting

| Error | Cause | Fix |
|-------|-------|-----|
| `503 Firebase Admin is not configured` | Missing or invalid PEM private key | Set valid PEM-formatted `FIREBASE_PRIVATE_KEY` or `FIREBASE_SERVICE_ACCOUNT_KEY` in Vercel env vars |
| `503 Backfill already in progress` | Lock held by another invocation | Wait for lock TTL (10 min) or check `leaderboard_backfill_state/backfill_progress` for stale lock |
| `500 Firestore unavailable` | `getAdminFirestore()` returned null | Check `isFirebaseAdminConfigured()` — verify credentials are valid PEM |
| `completed: false` after many calls | Backfill still in progress | Continue calling with cursors until `completed: true` |

## Rollback

There is no rollback — backfill writes are additive (`merge:true`) and never delete existing data.
To clear leaderboard data, manually delete documents from `leaderboard_global`, `leaderboard_weekly`,
`leaderboard_seasons/{seasonId}/entries`, `leaderboard_quiz`, and `leaderboard_experiments`.

## Local Testing

Run the full test suite:
```bash
npm test
```

Backfill-specific tests: `scripts/test-leaderboard-backfill.js` (16 tests).

Build:
```bash
npm run build
```
