# Saved Jobs PRD (P3)

## Objective
Enable users to track application lifecycle from saved to outcome.

## Scope
### In
- Save/unsave job
- Track status transitions
- Status-based filtering

### Out
- Team collaboration on job pipeline

## Data Model
- `saved_jobs`

## Statuses
- Saved
- Applied
- Interviewing
- Offer
- Rejected

## Functional Requirements
- One saved-job record per user-job pair.
- Status transition timestamps stored.
- Status change visible in jobs feed and saved jobs view.

## Test Plan
- Unique constraint tests.
- Status transition validation tests.
