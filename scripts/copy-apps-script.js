// Copies the Apps Script files into public/ so the setup tour can offer them with Copy buttons,
// always the same version as the app. Runs before `npm start` and `npm run build`.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'public', 'apps-script');
const FILES = ['Code.gs', 'Connection.html', 'appsscript.json'];

fs.mkdirSync(out, { recursive: true });
for (const f of FILES) {
  // Saved as .txt: served as plain text everywhere, and never rendered as a page
  fs.copyFileSync(path.join(root, 'apps-script', f), path.join(out, `${f}.txt`));
}
console.log(`Copied ${FILES.join(', ')} to public/apps-script/`);
