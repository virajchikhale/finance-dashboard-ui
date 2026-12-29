# Security

## How your data is protected

- **The dashboard stores no data.** It is a static page; each visitor connects their own sheet, and their browser talks only to Google. Hosting it publicly shares nobody's finances.
- **The script answers only with a key.** Anyone can reach the web app URL, but without a valid key every request gets `Unauthorized`. Keys are 32+ random characters, far beyond guessing.
- **Two keys with separate powers.** `READ_KEY` (dashboard) can read but not write. `WRITE_KEY` (Shortcut) can add rows and read the dropdown lists, but cannot read your records. Text it sends is stored in the sheet as plain text, never as a formula, so a row cannot make the sheet send its contents elsewhere. **Export CSV** guards the file in the same way: text starting with `=`, `+`, `-`, `@`, a tab or a line break gets a leading apostrophe, so a spreadsheet app shows it instead of running it. Amounts stay numbers.
- **The script can only touch this spreadsheet.** The manifest asks for `spreadsheets.currentonly` (plus `script.container.ui`, which only lets it show its own dialog in the sheet), so even a mistaken edit to the code cannot reach your other Drive files.
- **The page is locked down.** Strict Content-Security-Policy (no outside scripts, connections only to Google's script hosts), `no-referrer`, no framing, no camera/microphone/location. React escapes everything shown from the sheet.

## Limits to know

- **The key is part of a URL.** It is stored in the browser that connects to the dashboard (scrambled, not encrypted) and appears in Google's own request logs. Anyone with access to that browser profile can recover it. Do not connect the dashboard on shared computers.
- **The keys are never in a cell.** **pai² → Connection details** shows them in a dialog, which only people who can run the script (you and anyone you give edit access) can open. Viewers of the sheet cannot see them. Editors can, so give edit access only to people you would give the keys.
- **The Shortcut keeps its link (with the WRITE_KEY) in iCloud Drive → Shortcuts → `pai2-link.txt`**, not inside the shortcut. Sharing the shortcut or its iCloud link does not share the key; sharing that file does.
- **Apps Script quotas are per Google account.** A stranger who knows the URL cannot get data, but could make many requests and use up your daily quota. Keep the URL private; it is not a secret, but there is no reason to publish it.
- **Public tunnels and demos** (for example Cloudflare quick tunnels) make a page reachable by anyone with the link. Only demo with sample data.

## If a key leaks

Run **pai² → New keys** in the sheet, or change it in **Apps Script → Project Settings → Script properties** (effective immediately), then reconnect the dashboard (`READ_KEY`) or paste the new Shortcut link when the Shortcut asks (`WRITE_KEY`). Check `Records` for rows you did not add; the `Entered At` column shows when each row arrived.

## Before making the repository public

- [ ] No key in any file: `git grep -nE '[0-9a-f]{40,}' $(git rev-list --all)` finds nothing that is yours.
- [ ] `shortcut/add-expense.plist` holds no `?key=` link (`python3 shortcut/make_shortcut.py` checks).
- [ ] Any key that ever appeared in the history no longer works. The old hard-coded `mypf2025` from early commits is refused by the current script.
- [ ] No exported transactions (`.csv`, `.xlsx`) or `.env` files in any commit: `git log --all --name-only --format= | sort -u`.
- [ ] The deployed script is the current `Code.gs` with `READ_KEY` and `WRITE_KEY` set.

## Build tooling

`react-scripts` (Create React App) has known advisories in its build toolchain. It is not part of the page that runs in the browser, which depends only on React and Recharts (`npm audit --omit=dev` is clean). Moving to Vite would remove those findings.
