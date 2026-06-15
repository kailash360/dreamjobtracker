# AI Match Explanation PRD (P2)

## Objective
Generate concise, human-readable explanation for why a job matched.

## Inputs
- Resume summary
- Job summary
- Match score and breakdown

## Output
- Why matched
- Missing skills
- Summary

## Scope
### In
- Prompt templates
- Response length control
- Safety filtering

### Out
- Conversational chat follow-ups (future)

## Functional Requirements
- Explanation references score components.
- Output length < 500 chars.
- No raw model output shown to users.

## Acceptance Criteria
- Human readable.
- < 500 chars.

## Test Plan
- Content quality checks against rubric.
- Length-limit enforcement tests.
