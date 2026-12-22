/* HAAH server settings — see SETUP.md.
   Both values are on Supabase → Project Settings → API.
   The anon (public) key is meant to be public; never put the service_role key here. */
window.HAAH_CONFIG = {
  supabaseUrl: 'https://bspaauqabumtjjjmdtck.supabase.co',        // e.g. 'https://abcdefghijklm.supabase.co'
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJzcGFhdXFhYnVtdGpqam1kdGNrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5MDU4NzMsImV4cCI6MjExMzQ4MTg3M30.TxZP9_SeynCUMShItGYvRJwgSmnIECeoT4Jv7lqVwpc',    // the project's anon public key
  oauthProviders: []      // optional extra sign-in buttons, e.g. ['kakao', 'google'] (enable them in Supabase first)
};
