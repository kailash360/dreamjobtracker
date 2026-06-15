# User Profile PRD (P0)

## Objective
Capture and maintain user profile data required for matching and personalization.

## Scope
### In
- Profile creation/update
- Resume metadata management
- Skills management
- Experience and preferred role/location management

### Out
- Public profile sharing

## Routes
- `/complete-profile`
- `/profile`

## Data Model
- `profiles`
- `profile_embeddings` (aka resume embeddings)

## Functional Requirements
- First-time user is prompted to complete profile.
- User can edit skills, experience, preferred roles/locations.
- Resume upload status and last-updated timestamp shown.
- Profile updates are immediately reflected in matching inputs.

## API/Actions
- `createProfile(payload)`
- `updateProfile(payload)`
- `uploadResume(file)`
- `updateSkills(skills[])`

## Acceptance Criteria
- Resume uploaded.
- Profile generated.
- Skills editable.

## Test Plan
- Profile CRUD tests.
- Validation tests for fields and limits.
- Permissions tests: user can edit only own profile.
