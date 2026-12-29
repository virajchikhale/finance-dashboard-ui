# 2. Apps Script (the API)

A small script attached to your sheet turns it into a private JSON API, and sets the sheet up for you: one run creates the tabs and keys, then a dialog in the sheet shows the links and keys with Copy buttons. The dashboard reads through it and the Shortcut writes through it. Files: [`apps-script/Code.gs`](../apps-script/Code.gs), [`apps-script/Connection.html`](../apps-script/Connection.html) and [`apps-script/appsscript.json`](../apps-script/appsscript.json).

## Add the script

1. In the sheet: **Extensions → Apps Script**.
2. Replace the contents of `Code.gs` with [`apps-script/Code.gs`](../apps-script/Code.gs).
3. Add the dialog: **+** next to *Files* → **HTML**, name it `Connection` (the editor adds `.html`), and replace its contents with [`apps-script/Connection.html`](../apps-script/Connection.html).
4. **Project Settings** (gear icon) → tick **Show "appsscript.json" manifest file in editor**. Back in the editor, replace `appsscript.json` with [`apps-script/appsscript.json`](../apps-script/appsscript.json). Change `timeZone` if you are not in India. Dates in the sheet follow the spreadsheet's own zone (**File → Settings**), so check that one too.
5. Save (Ctrl/Cmd + S).

The manifest asks for two permissions: **this one spreadsheet** (`spreadsheets.currentonly`, so it cannot open any other file in your Drive) and **showing its own dialog** in the sheet (`script.container.ui`).

## Run setup (creates the tabs and the keys)

1. In the editor, pick **`setup`** in the function list at the top and click **Run**.
2. Authorise. Google lists the two permissions above; the second reads *display and run third-party web content in prompts and sidebars*, which is this script's own dialog. If it warns that the app isn't verified, choose **Advanced → Go to … (unsafe)**: it is your own script.
3. Back in the sheet: any missing `Records`, `Dropdowns` or `Instalments` tab now exists with example rows (tabs that were already there are not touched), `READ_KEY` and `WRITE_KEY` are created, and a **Setup** tab holds the web app URL and the steps.
4. Reload the sheet. A **pai²** menu appears:

| Menu item | Does |
|---|---|
| Connection details | opens a dialog with the Dashboard link, the web app URL and both keys, each with a **Copy** button |
| Set up / repair sheet | the same as running `setup`, then opens the dialog. Safe to repeat: keeps tabs, keys and the URL. |
| New keys | replaces both keys (asks first). Reconnect the dashboard afterwards; the Shortcut asks for its new link by itself. |

| Key | Used by | Can do |
|---|---|---|
| `READ_KEY` | the dashboard | read `Records`, `Instalments`, `Dropdowns` |
| `WRITE_KEY` | the Shortcut | add rows, read the dropdown lists (no amounts) |

Keeping them separate means a leaked dashboard link cannot add entries, and a leaked Shortcut cannot read your records. The keys are stored in **Project Settings → Script properties** and shown only in the dialog: they are never written into a cell, so sharing the spreadsheet as view-only does not share them. If a key is missing, shorter than 32 characters, or both are the same, every request is refused (and `setup` replaces them).

Prefer to make the keys yourself? Add `READ_KEY` and `WRITE_KEY` under **Script properties** (`openssl rand -hex 24`, twice) before running `setup`; it keeps keys that are already valid.

## Deploy

1. **Deploy → New deployment → Select type: Web app**.
2. **Execute as: Me**, **Who has access: Anyone**. (Anyone can reach the URL; only requests with a key get an answer.)
3. **Deploy**, then copy the **Web app URL** (ends in `/exec`).
4. In the sheet, **pai² → Connection details**, paste the URL and **Save** (or paste it into cell **B4** of the Setup tab).

The dialog now shows the **Dashboard link** (`<URL>?key=<READ_KEY>`), ready to paste into the dashboard, and two test links. Open them: you should see JSON.

## Check it

Replace the URL and keys, then run:

```bash
URL='https://script.google.com/macros/s/<id>/exec'
curl -sL "$URL?key=<READ_KEY>" | head -c 300; echo            # {"Records":[...],"Dropdowns":[...],...}
curl -sL "$URL?key=<WRITE_KEY>&action=lists"; echo             # {"categories":[...],"categoriesByType":{...},"accounts":[...],...}
curl -sL "$URL?key=<WRITE_KEY>"; echo                          # {"error":"Unauthorized"}: the write key cannot read records
curl -sL "$URL?key=<WRITE_KEY>" -d description=Test -d amount=1 -d transactionType=Debit -d category=Other -d accountName=Cash; echo
#                                                                {"success":true,"row":N}; delete that test row afterwards
```

No terminal? Open the first URL in a browser; you should see JSON, not an error.

## Updating the script later

Paste the new code (and `Connection.html` if it changed), then **Deploy → Manage deployments → (pencil) Edit → Version: New version → Deploy**. This keeps the same URL, so the dashboard and Shortcut keep working. A **New deployment** would create a different URL.

`setup` never changes a tab that already exists, so a sheet made before a new feature needs a small edit by hand. For the `Invest` type:

1. In `Dropdowns`, add a column headed `Investment Category` with your investments (SIP, FD, PPF…), and `Opening Balance` if you want to enter holdings you already have.
2. In `Records`, select the `Transaction Type` column, open **Data → Data validation**, and add `Invest` to the list.
3. Add `Invest` to the type list in the Shortcut, or install the new one ([shortcut.md](shortcut.md)).

## Changing a key

Use **pai² → New keys**, or edit the property under **Project Settings → Script properties** (the dialog shows the new value). Either applies immediately, no redeploy needed. Then update whatever used the old key:

- `READ_KEY` → in the dashboard, **Settings → Disconnect sheet** and connect again with the new URL.
- `WRITE_KEY` → run the Shortcut: it says the link failed, tap **Paste a new link** and paste the new Shortcut link ([shortcut.md](shortcut.md)).

Endpoint and field details: [api.md](api.md).

Next: [3. Dashboard](dashboard.md)
