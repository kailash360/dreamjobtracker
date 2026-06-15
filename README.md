# DreamJobTracker

MVP scaffold for tracking dream companies, ingesting jobs, and generating AI-powered match insights.

## Current Scaffold

- Next.js app route skeleton under `src/app`
- Core domain types under `src/types`
- ATS connector framework under `src/lib/ats`
- Matching utility under `src/lib/matching`
- OpenAI prompt templates under `src/lib/openai`
- Starter Server Actions under `src/actions`
- Initial Supabase SQL migration under `supabase/migrations`

## Next Steps

1. Initialize Next.js project dependencies.
2. Wire Supabase client and auth.
3. Implement real ATS API fetch logic.
4. Add resume parsing and embedding generation.
5. Connect scheduled ingestion via GitHub Actions.
