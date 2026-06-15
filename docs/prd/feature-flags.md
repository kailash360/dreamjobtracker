# Feature Flag PRD (Admin)

## Objective
Gate feature rollout safely by environment, cohort, or plan.

## Flags
- AI Matching
- Resume Upload
- Telegram
- WhatsApp

## Functional Requirements
- Flag evaluation server-side.
- Optional client exposure for UI-only toggles.
- Audit changes with actor and timestamp.

## Data Model
- `feature_flags` (recommended)
- `feature_flag_audit` (recommended)

## Test Plan
- Flag on/off behavior tests.
- Targeted rollout tests.
