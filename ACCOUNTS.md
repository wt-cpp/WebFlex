# Accounts and administration

1. Create a dedicated Supabase project with email/password enabled. Set the Auth Site URL to your WebFlex origin and keep email confirmation enabled. For private deployments disable open signups after adding your household.
2. Run [the migration](supabase/migrations/202612170001_webflex.sql) once in SQL Editor. Keep the public schema available to the Data API. The migration grants authenticated users only their own profile state through [row level security](https://supabase.com/docs/guides/database/postgres/row-level-security). Only the server service role accesses permissions and source settings. The owner/key primary key indexes account reads and upserts.
3. In the Node server's private environment set `SUPABASE_URL` to the project URL, `SUPABASE_ANON_KEY` to the publishable or legacy anon key and `SUPABASE_SERVICE_ROLE_KEY` to the secret or legacy service role key. Never add a VITE prefix or commit credentials. Restart WebFlex. Without configuration guests use browser storage.
4. Open Account, create your account, confirm the email if required and sign in. Verify your UUID in Supabase Auth → Users. Bootstrap only your own trusted administrator by substituting that UUID in SQL Editor.

```sql
insert into public.wf_access (id,role) values ('YOUR-UUID','admin')
on conflict (id) do update set role = excluded.role;
```

Reopen WebFlex after 15 seconds. In Account, administrators can grant **media** access to the entire configured Jellyfin library, promote trusted administrators, revert permissions to **user** or mark an account **blocked**. A normal account has cloud sync only. Blocking denies WebFlex server access. To revoke Supabase access too, disable the user in Supabase Auth. Profile switches within one account are convenience controls and share one security boundary. Browser imports stay on that device and are shared locally.

The dashboard shows configured providers, process-local request and stream counts, and recent HTTP errors. Ready indicates a successful catalogue or library response, possibly cached. Set provider checkboxes and the featured catalogue ID, save and reload. Refresh clears caches. Sync refreshes up to 100 Jellyfin pages (6,000 items). It does not initiate a Jellyfin filesystem scan. To change the private server address or credentials, edit the server environment and restart. The dashboard never accepts arbitrary network destinations.

Use HTTPS outside localhost and preserve the original Host header through a reverse proxy. The server holds Supabase tokens in memory and sets a same-site HTTP-only random session cookie. Sessions last at most seven days and end on server restart. Run a single Node process. Profile changes are saved per key with last-write-wins across devices. Reload to pick up another device's changes. Sign out on shared devices.

Run `node --test tests/accounts.test.mjs` for the embedded PostgreSQL RLS test and mocked Auth/session checks. On a configured instance, create two separate users, save distinct lists, reload each, and verify only the administrator can change roles. Verify media access before and after granting permissions. Live signup, mail delivery and real project settings require your Supabase project.
