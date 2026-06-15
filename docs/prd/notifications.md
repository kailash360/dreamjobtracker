# Notification Engine PRD (P2)

## Objective
Notify users about high-relevance jobs and track delivery lifecycle.

## Scope
### In
- Notification record creation
- Email composition
- Delivery via Resend
- Delivery status tracking
- Dedup protection

### Out
- WhatsApp/Telegram (future)

## Provider
- Resend

## Data Model
- `notifications`

## Functional Requirements
- Create one notification per user-job-event key.
- Send branded email with score and explanation.
- Persist status: pending/sent/failed.
- Retry transient delivery failures.

## Acceptance Criteria
- No duplicate emails.
- Delivery logged.

## Test Plan
- Dedup tests.
- Provider failure retry tests.
- Template rendering tests.
