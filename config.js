// Live syncing between phones. Leave both blank to keep everything on one phone.
// Supabase > Project Settings > API Keys: copy the Project URL and the PUBLISHABLE key (starts with sb_publishable_).
// The publishable key is meant to be public. Never put a secret key (sb_secret_...) here.
window.GOLFFELLAS_CONFIG = {
  supabaseUrl: "",
  supabaseKey: "",
  courseSearch: false, // true after you deploy the optional course-search function
};
