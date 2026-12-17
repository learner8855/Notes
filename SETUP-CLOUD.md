# Cloud setup (sign-in + your data in the cloud)

ClientDesk is a static page. For a login and shared storage it uses [Supabase](https://supabase.com) (free tier). Your data is one JSON document per user in a table protected by row-level security, so only the signed-in owner can read or write it.

## 1. Create the project
1. Sign up at supabase.com and click **New project**. Pick a name, a strong database password (save it in a password manager) and a region near you.
2. Wait until the project is ready.

## 2. Create the table
1. Open **SQL Editor -> New query**.
2. Paste the contents of `supabase/schema.sql` and click **Run**.

## 3. Create your user and close sign-ups
1. **Authentication -> Users -> Add user -> Create new user**. Enter your email and a password, and tick *Auto Confirm User*.
2. **Authentication -> Sign In / Providers** (older UI: *Settings*): turn **off** *Allow new users to sign up*. This keeps the app private to the accounts you create.

## 4. Connect the page
1. **Project Settings -> API** (or *Connect*): copy the **Project URL** and the **anon / publishable** key.
2. Put them in `config.js`. Never use the `service_role` / secret key.
3. Commit and push. With GitHub Pages the site updates in a minute.

## 5. Allow your site address
**Authentication -> URL Configuration**: set *Site URL* to your page address (for example `https://<user>.github.io/<repo>/`).

## How it behaves
- Opening the site shows a sign-in form. After signing in, data loads from the cloud and every change is saved automatically (see the status under the menu).
- The first sign-in stores the starting data (the sample data unless you cleared it) in your account.
- It is "last save wins": if you use two devices at once, reload before editing on the other one.
- Use **Backup / Import** now and then for a JSON backup.
