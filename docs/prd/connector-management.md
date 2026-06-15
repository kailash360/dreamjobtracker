# Connector Management PRD (Admin)

## Objective
Monitor and control connector runtime health.

## Displays
- Status
- Last sync
- Error count/details

## Actions
- Force sync
- Pause/resume connector (recommended)

## Data Model
- `connector_runs`
- `connector_errors`

## Functional Requirements
- Show provider-level and company-level status.
- Error details include classification and retryability.
- Manual force sync writes run logs.

## Test Plan
- Health status rendering tests.
- Force sync execution tests.
