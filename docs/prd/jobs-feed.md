# Job Feed PRD (P3)

## Objective
Provide fast, filterable job discovery with clear primary action: Apply For Job.

## Route
- `/jobs`

## Features
- Filters: company, location, role, score, date
- Search
- Sort
- Pagination

## Functional Requirements
- Show job cards and table variants (responsive).
- Match score color coding:
  - Green: 80+
  - Yellow: 60-79
  - Red: <60
- Job details drawer includes overview, match analysis, description.

## Acceptance Criteria
- < 2 second load time for first page.

## Test Plan
- Filter/sort correctness tests.
- Pagination tests.
- Performance test for P95 page load.
