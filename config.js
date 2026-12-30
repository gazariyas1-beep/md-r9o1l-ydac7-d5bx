// Settings you can change. The OneSignal App ID is not secret, so it is safe to keep here.
// Leave it empty until you have created your OneSignal app (see the notification setup steps).
// "self" is the page when the app loads this file, and the service worker when sw.js loads it.
self.APP_CONFIG = {
  oneSignalAppId: '',

  // Optional sign-in (Supabase). While these are empty, the app shows no sign-in at all.
  // Both values are safe to be public. NEVER put the "secret" or "service_role" key here.
  supabaseUrl: 'https://awcsffoircmpskbovtvr.supabase.co',   // looks like https://abcdefgh.supabase.co
  supabaseKey: 'sb_publishable_b_KK4yjJuTfors4jxPgTcQ_DEu7iiPZ'    // the PUBLISHABLE key, starts with sb_publishable_
};

// Load the sign-in feature (only on the page, not in the service worker, and only once it is set up)
if (self.document && self.APP_CONFIG.supabaseUrl && self.APP_CONFIG.supabaseKey) {
  const s = document.createElement('script'); s.src = 'account.js'; document.head.append(s);
}
