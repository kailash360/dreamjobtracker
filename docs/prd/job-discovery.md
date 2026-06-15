# Job Discovery Engine PRD (P1)

## Objective
Ingest, deduplicate, normalize, and persist job postings from tracked companies.

## Pipeline
Connector -> Raw Job -> Normalize -> Store -> Trigger Matching

## Scope
### In
- Raw ingestion
- Dedup logic
- Job upsert strategy
- Historical tracking
- Match trigger enqueueing

### Out
- Real-time streaming ingestion (future)

## Data Model
- `jobs`
- `job_logs` (recommended)

## Functional Requirements
- No duplicate jobs for same external posting.
- Preserve historical job snapshots/status.
- Track ingestion source, run id, and timestamps.

## Acceptance Criteria
- No duplicate jobs.
- Historical jobs preserved.

## Test Plan
- Dedup key tests.
- Re-ingestion idempotency tests.
- Historical state transition tests.
