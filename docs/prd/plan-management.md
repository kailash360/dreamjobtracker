# Plan Management PRD (Admin)

## Objective
Configure plan definitions and assign usage limits without code changes.

## Data Model
- `plans`
- `user_plans`

## Actions
- Create plan
- Edit plan
- Delete/deactivate plan

## Functional Requirements
- Limits are DB-driven only (no hardcoded plan logic).
- Plans include company and notification caps, AI enablement.
- Historical user-plan records retained.

## Test Plan
- Plan CRUD tests.
- Runtime plan-limit enforcement tests.
