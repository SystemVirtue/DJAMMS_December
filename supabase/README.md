# Supabase Deployment (MVP)

This project uses a remote Supabase project as the single source of truth.

## Apply schema to your project
1. Ensure Supabase CLI is logged in:  
   `supabase login`
2. Link this folder to your project (replace `<project-ref>`):  
   `supabase link --project-ref <project-ref>`
3. Push the schema:  
   `supabase db push --db-url "$SUPABASE_DB_URL"`

If you prefer psql directly, run:  
`psql "$SUPABASE_DB_URL" -f supabase/schema.sql`

Required env for app runtime: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Environment variables (set locally, do not commit)
- `VITE_SUPABASE_URL=https://dnztadguzrmwczcdtrsp.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<publishable anon key>`
- `VITE_SUPABASE_SERVICE_ROLE_KEY=<service role key, server-side only>`
- `VITE_YOUTUBE_API_KEY=<YouTube API key>`

Create a local `.env.local` with these values; keep it out of git.

