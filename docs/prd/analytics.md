# Analytics PRD (Infrastructure)

## Objective
Track user behavior and conversion funnel for product decisions.

## Providers
- Google Analytics
- Microsoft Clarity

## Key Events
- Signup
- Resume Upload
- Company Follow
- Job Click
- Apply Click

## Functional Requirements
- Unified event naming convention.
- Track event source page and user id (where permitted).
- Respect privacy and consent requirements.

## Data Governance
- No sensitive resume content in analytics payloads.
- Use pseudonymous identifiers where possible.

## Test Plan
- Event firing tests on key flows.
- Event payload schema validation tests.
