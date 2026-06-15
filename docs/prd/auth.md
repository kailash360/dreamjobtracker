# Authentication PRD (P0)

## Objective
Deliver secure login and session management for users and admins.

## Scope
### In
- Google OAuth
- Email magic link login
- Forgot password
- Session persistence
- Protected routes
- Admin route guard

### Out
- SSO providers beyond Google
- Multi-factor auth (post-MVP)

## Routes
- `/login`
- `/signup`
- `/forgot-password`

## Data Model
- `users`
- `profiles`

## Functional Requirements
- User can sign in via Google OAuth.
- User can request email login link.
- Forgot password sends reset link and allows password update.
- Session persists across refresh and browser restart.
- Protected app pages redirect unauthenticated users to `/login`.
- `/admin` only accessible by admin role/email allowlist.

## API/Actions
- `signInWithGoogle()`
- `signInWithEmail(email)`
- `requestPasswordReset(email)`
- `signOut()`
- `getCurrentUser()`

## Acceptance Criteria
- User can login via Google.
- User session persists.
- Admin routes protected.

## Security
- Use Supabase Auth with secure httpOnly cookies.
- Validate redirect URLs.
- Rate-limit forgot-password endpoint.

## Test Plan
- Auth happy paths (Google, email).
- Invalid token and expired link cases.
- Route guard tests for protected/admin routes.
