/* HAAH server settings — see SETUP.md.
   Both values are on Supabase → Project Settings → API.
   The anon (public) key is meant to be public; never put the service_role key here. */
window.HAAH_CONFIG = {
  supabaseUrl: '',        // e.g. 'https://abcdefghijklm.supabase.co'
  supabaseAnonKey: '',    // the project's anon public key
  oauthProviders: []      // optional extra sign-in buttons, e.g. ['kakao', 'google'] (enable them in Supabase first)
};
