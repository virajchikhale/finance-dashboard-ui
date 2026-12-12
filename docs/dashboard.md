# 3. Dashboard

A static React site. It has no server or database of its own: your browser calls the Apps Script URL directly, and nothing is sent anywhere else.

| Address | Page |
|---|---|
| `/` | landing page: what it is, how it works, privacy |
| `/setup` | guided setup: six steps with Copy buttons for the script files, and a connection test |
| `/app` | the dashboard. Until a sheet is connected it sends you to `/setup`. |

## Run it

Pick one.

**Docker (recommended for keeping it running):**
```bash
docker compose up -d --build     # http://localhost:8080, reachable from this machine only
```
The container is unprivileged nginx with a read-only filesystem, no Linux capabilities and a strict Content-Security-Policy that only allows connections to Google's script hosts.

**Node (for development):** Node 20+.
```bash
npm ci
npm start                        # http://localhost:3000, reloads on save
```

**Any static host** (Vercel, Netlify, Cloudflare Pages, your own nginx):
```bash
npm ci && npm run build          # upload the build/ folder
```
The host must answer unknown paths with `index.html` so `/setup` and `/app` work when opened directly: nginx does this with `try_files` ([`nginx.conf`](../nginx.conf)), Vercel with [`vercel.json`](../vercel.json), Netlify with a `_redirects` line `/* /index.html 200`. `npm run build` also copies the Apps Script files into the site (`scripts/copy-apps-script.js`) so the setup guide can offer them.
Copy the headers from [`security-headers.inc`](../security-headers.inc) into your host's settings if it supports custom headers, so the page keeps the same protections as the Docker image.

To open it on your phone, use a hosted copy over HTTPS, or the Docker one through a tunnel you control. On iPhone, open `/app` and **Share → Add to Home Screen** makes it open like an app, straight into the dashboard.

## Connect your sheet

Open `/setup` and go to **Connect the dashboard**, or follow the whole guide from step 1. Paste the **Dashboard link** from **pai² → Connection details** in your sheet:

```
https://script.google.com/macros/s/<id>/exec?key=<READ_KEY>
```

**Test connection** calls your script before anything is saved and explains what to fix: a `/dev` test link, a missing key, the WRITE_KEY instead of the READ_KEY, a script without keys, or a deployment that is not open to *Anyone*. The link is stored only in this browser (local storage) and sent only to Google. Each browser or device is connected separately.

After the first connection the dashboard offers a short tour (five steps, **Esc** skips it). **Settings → Show the tour** replays it.

## Add an entry

**Add** (top bar) records a transaction without opening the sheet or the Shortcut: the same fields, pickers and checks as the [Shortcut](shortcut.md), and the same POST, so the script's rules apply. Categories, accounts and friends come from `Dropdowns`, most recently used first. Pick the type first: Owes / Owed / Settled also ask for the friend, Transfer for the receiving account, and Transfer / Settled have no category. The dashboard refreshes after each entry; the dialog stays open for the next one.

The Dashboard link can only read, so the first time you add an entry the dashboard asks for the **Shortcut link** (**pai² → Connection details → Shortcut link → Copy**). It must belong to the same web app as the Dashboard link. It is kept only in this browser; if the keys are replaced (**pai² → New keys**) the next entry is refused and the dashboard asks for the new link. **Disconnect sheet** forgets both links.

## Settings (gear icon)

- **Monthly spending budget:** drives *Budget left* and the month-end projection. 0 hides them.
- **Credit cards and pay-later accounts:** ticked accounts are shown as money owed and subtracted from net worth. By default, names ending in `CC` or `PL` are ticked.
- **Light / dark** (moon or sun icon next to the gear, also on the landing and setup pages): follows your system until you pick one; the choice is remembered in this browser.
- **Help:** replay the tour, or open the setup guide.
- **Disconnect sheet:** removes the saved Dashboard and Shortcut links from this browser and returns to the setup guide.

## What you see

**Spending** (expenditure only, the page the dashboard opens on)
- **This month** (always the current month, ignores filters): spent so far, average per day, projection for the month (from day 7, once a single big purchase no longer dominates), budget left, and fixed monthly commitments from `Instalments`.
  - **Spending so far:** spending added up day by day this month, next to last month and an even line to your budget, so you see whether you are ahead or behind.
  - **Categories vs usual:** each category so far this month against the same days of the last 3 months (days 1–12 against days 1–12), marked ▲ when more than 10% higher and ▼ when lower.
- **Selected period** (follows the filters): total spending, average per month, top category, largest expense; spending by month; spending by category with a warning when over 20% is `Other` or uncategorised; largest expenses; spending by account; fixed commitments; expenses that repeat across months.

**Insights** (income, savings and what you are worth)
- **Net worth** (all entries, ignores filters), shown twice: *with investments* and *without*. Bank and cash − card and pay-later dues ± friends, plus what you have put into investments for the first figure.
  Below it: how many months of spending your bank and cash would cover, at your average over the last 3 complete months.
- **Net worth over time** (all entries, ignores filters): a line for net worth with investments and one without, at the end of each week (Sunday) or each month, with a Weekly / Monthly switch. The last point is today. It is rebuilt from your rows, so it covers everything since your first entry.
- **Investments** (all entries): the total put in, by category. Not market value.
- **Accounts:** each shows its balance and last entry date, and is flagged after 7 days without one, so you notice accounts you forgot to update.
- **Selected period** (follows the filters): income, spending, invested, and what is left over; the savings rate *with investments* ((income − spending) ÷ income, investing counts as saving) and *without* (left over ÷ income, only cash that stayed in your accounts); income, spending and investments by month; invested by category; income by category; money moved between accounts.
  - **Where income went:** one bar splitting the period's income into your top spending categories, the rest of spending, invested, and left over, with amounts and shares of income.

**Transactions:** sortable table (a simple list on phones) of the filtered rows, with CSV export.

**Friends:** what each person owes you or you owe them, and recent friend entries.

Opening balances and transfers never count as income or spending, and `Invest` never counts as spending. Months are grouped by year and month, so the same month in two years stays separate.

## Filters

The period buttons (This month, 3 months, 6 months, This year, All time) are always visible. **Filters** in the top bar opens month, type, account, category, date range and search. Filters affect the *Selected period* section, Transactions and Friends' recent entries; balances and net worth always use every entry.

Next (optional): [4. Apple Shortcut](shortcut.md)
