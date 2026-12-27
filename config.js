/*
 * ClientDesk cloud settings.
 *
 * Leave both values empty to run in local mode (data stays in this browser only).
 * Fill them in with your Supabase project's URL and "anon" / "publishable" key to turn on
 * sign-in and cloud storage. See SETUP-CLOUD.md.
 *
 * The anon / publishable key is designed to be public: your data is protected by the
 * row-level security rules in supabase/schema.sql plus your login.
 * NEVER put the "service_role" / "secret" key in this file.
 */
window.CLIENTDESK_CONFIG = {
  supabaseUrl: 'https://tsqbxdjwopojgufwyyfq.supabase.co',
  supabaseKey: 'sb_publishable_WKO7shb6lX2Ly1FYxloJaA_wIuPrpYi'
};
