# User Management PRD (Admin)

## Objective
Allow admins to control user lifecycle and plan assignment safely.

## Actions
- Disable user
- Delete user
- Assign plan

## Data Model
- `users`
- `profiles`
- `user_plans`

## Functional Requirements
- Soft-disable users without deleting history.
- Hard-delete user behind explicit confirmation.
- Plan assignment audited with actor/timestamp.

## Security
- Admin-only route and action guards.
- Audit log for destructive actions.

## Test Plan
- Permission tests.
- Disable/delete side-effect tests.
