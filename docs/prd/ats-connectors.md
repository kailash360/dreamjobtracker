# ATS Connector Framework PRD (P1)

## Objective
Provide a pluggable connector system to ingest jobs from multiple ATS providers.

## Scope
### In
- Base connector contract
- Providers: Greenhouse, Lever, Ashby, Workday
- Connector health status
- Error logging and last-sync metadata

### Out
- UI-based connector credential management (future)

## Architecture
Base Connector -> Greenhouse/Lever/Ashby/Workday implementations

## Interface
```ts
interface ATSConnector {
  syncJobs(company: Company): Promise<SyncResult>
}
```

## Data Model
- `companies` (provider metadata)
- `connector_runs` (recommended)
- `connector_errors` (recommended)

## Acceptance Criteria
- Connector health visible.
- Jobs synced.
- Errors logged.

## Operational Requirements
- Idempotent sync runs.
- Timeout protection per connector.
- Structured error classification (auth/network/parsing).

## Test Plan
- Contract tests per connector.
- Failure-mode tests with mocked ATS responses.
