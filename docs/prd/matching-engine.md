# Matching Engine PRD (P2)

## Objective
Produce deterministic, explainable job-match scores without runtime AI dependency.

## Inputs
- Resume JSON
- Job JSON
- Resume embedding
- Job embedding

## Output
```json
{
  "score": 91,
  "reasons": []
}
```

## Scoring Formula
- Role Match: 25%
- Skill Match: 25%
- Experience Match: 20%
- Location Match: 15%
- Embedding Similarity: 15%

## Functional Requirements
- Deterministic output for same inputs.
- Component-level score breakdown persisted.
- Scores clamped to 0-100.

## Acceptance Criteria
- Score reproducible.
- No AI dependency.

## Data Model
- `job_matches` (recommended)
- `match_breakdowns` (recommended)

## Test Plan
- Unit tests for each score component.
- Golden dataset reproducibility tests.
