# Company Tracking PRD (P0)

## Objective
Allow users to follow and manage dream companies for job monitoring.

## Scope
### In
- Search companies
- Follow company
- Unfollow company
- List tracked companies

### Out
- User-created custom companies (future moderation flow)

## Route
- `/companies`

## Data Model
- `companies`
- `user_companies`

## Functional Requirements
- Company search by name.
- Follow action creates `user_companies` record.
- Unfollow removes mapping.
- Prevent duplicate tracking at DB and API levels.

## Acceptance Criteria
- User can track company.
- Duplicate tracking prevented.

## API/Actions
- `searchCompanies(query)`
- `followCompany(companyId)`
- `unfollowCompany(companyId)`
- `listTrackedCompanies(userId)`

## Test Plan
- Duplicate constraint tests.
- Follow/unfollow authorization tests.
- Empty-state rendering tests.
