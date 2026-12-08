# Supabase migrations

Apply the versioned migration with the Supabase CLI from the repository root:

```powershell
supabase link --project-ref <project-ref>
supabase db push
supabase db reset
```

`db reset` is for an isolated local/test database only. It applies the migration and then [seed.sql](../seed.sql). Never run destructive reset commands against production.

The existing migrations create user-owned tables, ownership-based RLS policies, the private `crop-images` storage bucket, and the auth profile trigger. The AgriSmart runtime migration additionally creates `farm_states`, `crop_analyses`, and `activities`, with owner-only RLS, and adds `farm_states` to the Supabase Realtime publication. The runtime-grants migration enables the required authenticated access for those tables. Advisor-history migrations create the conversation/message tables if needed, enable authenticated inserts and reads, preserve owner-only RLS, revoke `anon` access, and refresh the PostgREST schema cache. The profile migration ensures `profiles` exists and grants authenticated users only the access needed for their RLS-protected profile upserts. Apply all pending migrations with `supabase db push` before using cloud farm-state persistence, advisor history, or cross-session live updates.

If applying migration SQL manually in the Supabase dashboard, remember that the SQL Editor does not update the CLI migration history. Reconcile the migration history before a later `supabase db push` so the CLI does not attempt to replay already-applied migrations.

## Email and password authentication

The app uses Supabase email/password credentials. Local Supabase disables email confirmations in `config.toml`, so new accounts can sign in immediately without a verification message. Apply the same setting in the hosted project's Supabase Auth settings; the local config does not change hosted projects. Password recovery still sends a reset link, so configure SMTP and the deployed site's redirect allowlist if hosted password recovery is needed. Never commit SMTP credentials or place them in client-side environment variables.

Existing email-OTP accounts need a password before they can use password sign-in. They can set one through the password-recovery flow; this sends a reset link, not an email-verification challenge. The local demo button remains available on localhost and keeps data in the current browser without cloud sync.
