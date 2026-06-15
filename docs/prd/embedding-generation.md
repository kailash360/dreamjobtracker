# Embedding Generation PRD (P1)

## Objective
Generate and store vector embeddings for resumes and jobs to support semantic matching.

## Inputs
- Resume text/profile JSON
- Job text/normalized JSON

## Model
- `text-embedding-3-small`

## Data Model
- `profile_embeddings`
- `job_embeddings`

## Functional Requirements
- Generate embedding on initial parse/normalization.
- Support explicit re-generation for model upgrades.
- Store model version and generated timestamp (recommended).

## Acceptance Criteria
- Embedding stored.
- Re-generation supported.

## Reliability
- Retries on provider timeout/rate-limit.
- Queue-based processing for large batches.

## Test Plan
- Embedding persistence tests.
- Re-generation idempotency tests.
