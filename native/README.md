# Store apps (iPhone and Android)

This folder wraps the website into the App Store and Google Play apps with Capacitor.
The website itself does not use anything in here.

The iPhone app is built on Codemagic's Macs, so you do not need a Mac. Every build
copies the latest website files in, so new lyrics and fixes go into the next build.

## One-time setup

1. **Apple Developer Program** ($99/year): https://developer.apple.com/programs
2. **Apple sign-in**: developer.apple.com > Certificates, IDs & Profiles > Identifiers >
   add an App ID `com.mezmurdebter.app` and tick **Sign in with Apple**.
3. **App Store Connect** (appstoreconnect.apple.com):
   - My Apps > + > New App: iOS, name "Mezmur Debter", bundle ID `com.mezmurdebter.app`.
   - Copy the app's **Apple ID** number (App Information) into `APP_STORE_APPLE_ID` in `codemagic.yaml`.
   - Users and Access > Integrations > App Store Connect API > + : role **App Manager**.
     Download the .p8 key once and note the Issuer ID and Key ID.
4. **Firebase** (console.firebase.google.com), in the same project as the website:
   - Authentication > Sign-in method: turn on **Apple** and **Google**.
   - Project settings > Add app > iOS, bundle ID `com.mezmurdebter.app`. Download **GoogleService-Info.plist**.
5. **Codemagic** (codemagic.io):
   - Add the repo as an **Ionic** project and choose **codemagic.yaml**.
   - Settings (Team settings on a team) > Integrations > Developer Portal > Connect: paste the API key. Name it exactly `Mezmur Debter ASC`.
   - Settings > codemagic.yaml settings > Code signing identities:
     iOS certificates > Generate certificate (type Apple Distribution), then
     iOS provisioning profiles > Fetch profiles > pick the App Store profile for `com.mezmurdebter.app`.
   - App settings > Environment variables: add `GOOGLE_SERVICE_INFO_PLIST` in a group named `firebase`, marked Secure.
     The value is the plist file in base64. On Windows PowerShell:
     `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\GoogleService-Info.plist")) | Set-Clipboard`
     then paste.

## Each release

Codemagic > the app > **Start new build** > workflow "iPhone app to TestFlight".

**Free preview (no Apple account):** Start new build > workflow "iPhone preview (no Apple account)",
then open the build and press **App Preview** to try the app on a simulated iPhone in your browser.
About 15 minutes later the build shows up in TestFlight on your iPhone.
When it works, submit it for review in App Store Connect.
