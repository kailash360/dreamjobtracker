# Resume AI Parsing PRD (P0)

## Objective
Convert uploaded PDF/DOCX resumes into structured JSON and embedding vectors.

## Scope
### In
- PDF upload
- DOCX upload
- Text extraction
- OpenAI parsing
- JSON validation
- Embedding generation trigger

### Out
- OCR for scanned images (future)

## Processing Pipeline
Resume -> Text Extraction -> OpenAI Parse -> JSON Validation -> Embedding -> Store

## Data Model
- `profiles.resume_json`
- `profile_embeddings`
- `processing_logs` (recommended)

## Functional Requirements
- File type validation: PDF/DOCX only.
- Max file size: 10 MB.
- Parsing retries on transient failures.
- Invalid JSON responses are retried/fail-marked.

## Acceptance Criteria
- 95% parsing success rate.
- JSON validation enforced.
- Retries on failure.

## Reliability
- Retry policy: 3 attempts with backoff.
- Dead-letter or failure status for manual reprocess.

## Test Plan
- File validation tests.
- Parsing schema validation tests.
- Retry and failure-path integration tests.
