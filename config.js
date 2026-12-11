// Settings you can change. The OneSignal App ID is not secret, so it is safe to keep here.
// Leave it empty until you have created your OneSignal app (see the notification setup steps).
// "self" is the page when the app loads this file, and the service worker when sw.js loads it.
//
// firebase: turns on optional sign-in, which keeps saved hymns and playlists on every device.
// Paste the "firebaseConfig" values from Firebase (Project settings > Your apps > Web app).
// These values are meant to be public; the rules in firestore.rules are what keep each person's data private.
// Leave it as null and the app shows no sign-in at all.
self.APP_CONFIG = {
  oneSignalAppId: '',
  firebase: null,
  // appleSignIn: shows "Continue with Apple". Turn it on once Apple is set up in Firebase.
  // The App Store requires it in the iPhone app whenever Google sign-in is offered.
  appleSignIn: false
};
