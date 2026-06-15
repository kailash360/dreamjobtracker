# DreamJobTracker

MVP scaffold for tracking dream companies, ingesting jobs, and generating AI-powered match insights.

## Current Scaffold

- Next.js app route skeleton under `src/app`
- Core domain types under `src/types`
- ATS connector framework under `src/lib/ats`
- Matching utility under `src/lib/matching`
- OpenAI prompt templates under `src/lib/openai`
- Starter Server Actions under `src/actions`
- Initial Supabase SQL migration under `supabase/migrations`

## Next Steps

1. Initialize Next.js project dependencies.
2. Wire Supabase client and auth.
3. Implement real ATS API fetch logic.
4. Add resume parsing and embedding generation.
5. Connect and monitor scheduled ingestion via Trigger.dev.

## Trigger.dev Scheduler Setup

This project uses Trigger.dev for cloud schedulers:

- `scheduled-ingestion` runs every 5 minutes.
- `scheduled-notification-dispatch` runs every 5 minutes.

Task definitions are under `trigger/` and configured via `trigger.config.ts`.

### 1) Prerequisites

- Trigger.dev account and project
- Project ref (example: `proj_xxx`)

### 2) Required environment variables

Set these in Trigger.dev dashboard environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_FROM`
- Optional: `INGEST_MAX_COMPANIES`, `INGEST_LOOKBACK_MINUTES`

Local `.env.local` should also include:

- `TRIGGER_PROJECT_REF=proj_xxx`

### 3) Authenticate and deploy

```bash
npx trigger.dev@latest login
npm run trigger:deploy
```

### 4) Local development

```bash
npm run trigger:dev
```

### 5) Runtime notes

- Trigger runtime is pinned to Node 22 (`runtime: "node-22"` in `trigger.config.ts`) to avoid Supabase realtime WebSocket issues seen on Node 21.
- Company-level scraper failures are logged as non-fatal in ingestion so one broken scraper does not fail the whole run.

### 6) GitHub Actions status

- GitHub workflows for ingestion/notifications are now manual fallback (`workflow_dispatch`) only.
- Cron scheduling is handled by Trigger.dev cloud.
