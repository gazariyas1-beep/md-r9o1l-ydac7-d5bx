// Copies the web app into ./www so Capacitor can wrap it for the App Store and Google Play.
// Run from the project folder:  node build-www.js   (then: npx cap sync)
// The store apps in native/ use:  node build-www.js native/www
const fs = require('fs'), path = require('path');
const root = fs.existsSync(path.join(__dirname, 'index.html')) ? __dirname : path.resolve(__dirname, '..');
const out = path.join(root, process.argv[2] || 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const files = ['index.html', 'app.js', 'data.js', 'lyrics-extra.js', 'config.js', 'calendar.js', 'enhance.js', 'manifest.json', 'videos.json', 'privacy.html'];
for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));
for (const d of ['icons', 's', 'b']) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true });
console.log('Built www/ with', fs.readdirSync(out).length, 'items');
