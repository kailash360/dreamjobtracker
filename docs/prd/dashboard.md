# Dashboard PRD (P3)

## Objective
Offer at-a-glance visibility into tracking health, recent opportunities, and notifications.

## Route
- `/dashboard`

## Widgets
- Tracked companies
- Recent matches
- Notifications
- Jobs found this week
- Average match score

## Functional Requirements
- Widget-level loading states using skeletons.
- Widgets fail independently without blocking full page.
- Show empty states with clear next action.

## Acceptance Criteria
- All widgets load independently.

## Test Plan
- Widget API isolation tests.
- Partial failure rendering tests.
