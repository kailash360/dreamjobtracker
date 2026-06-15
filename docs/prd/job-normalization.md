# AI Job Normalization PRD (P1)

## Objective
Convert unstructured raw job descriptions into normalized JSON schema for matching.

## Input
- Raw job title/description/location metadata.

## Output Schema
```json
{
  "role": "",
  "seniority": "",
  "skills": [],
  "locations": [],
  "experience_required": 0
}
```

## Scope
### In
- Prompting strategy
- Schema validation
- Retry on invalid output

### Out
- Domain-specific ontology mapping (future)

## Functional Requirements
- Only schema-valid JSON stored in `normalized_json`.
- Failed normalization marked with reason.
- Retry policy for malformed AI output.

## Acceptance Criteria
- Valid JSON always stored.

## Test Plan
- JSON schema tests.
- Prompt regression tests with sample job corpus.
- Retry/fallback path tests.
