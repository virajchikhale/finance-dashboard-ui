# 4. Apple Shortcut (optional)

Adds an entry from your iPhone in a few taps. Without it you can type rows straight into the sheet.

Files: [`shortcut/add-expense.plist`](../shortcut/add-expense.plist) (the shortcut as readable XML) and [`shortcut/make_shortcut.py`](../shortcut/make_shortcut.py). The shortcut contains **no URL and no key**: it asks for your link the first time it runs and keeps it on the phone, so you never have to open *Edit Shortcut*.

## Your Shortcut link

In the sheet: **pai² → Connection details → Shortcut link → Copy**. It is the web app URL with the `WRITE_KEY` on the end (`https://script.google.com/macros/s/<id>/exec?key=<WRITE_KEY>`). That key can add rows but cannot read them.

## What it does

1. **First run, or after a link stops working:** asks you to paste the Shortcut link. It checks the link looks right, loads your lists with it, and only then saves it to **iCloud Drive → Shortcuts → `pai2-link.txt`**. If the link is wrong (typo, old key after *New keys*, web app not deployed for *Anyone*) it shows why and offers **Paste a new link** or **Cancel**, up to three tries. iOS asks once for permission to read and save that file: allow it.
2. Loads friends, categories and accounts from the sheet, most recently used first.
3. Asks for amount and description. The date is today.
4. Asks for the type. `Owes`, `Owed` and `Settled` also ask for the friend; `Transfer` also asks for the receiving account.
5. Asks for the category from the list for that type (none for `Transfer` and `Settled`), then the account, and shows a summary. The Name, Category and To Account lines appear only for the types that ask for them.
6. Sends the entry with a unique ID, so a retry after a timeout is never saved twice.
7. Shows **Added Successfully**, or the script's error message (for example *Unknown category "Food" for Debit. Add it to Dropdowns > Category first*).

**Switch to another sheet:** delete `pai2-link.txt` in the Files app (iCloud Drive → Shortcuts) and run the shortcut again. After **pai² → New keys** you need do nothing: the old link fails, and the shortcut asks for the new one.

## Install

Because the shortcut holds no secrets, it only has to be signed once, and the signed file (or an iCloud link to it) can be shared with anyone.

**From a signed file or iCloud link:** open it on the iPhone, tap **Add Shortcut**, run it, paste your Shortcut link. Done.

**Signing it yourself** needs a Mac (iPhones only import shortcuts signed by Apple, and only macOS can sign):

```bash
python3 shortcut/make_shortcut.py
cd shortcut
shortcuts sign --mode anyone -i "Add Expense (unsigned).shortcut" -o "Add Expense.shortcut"
```

Run `shortcuts sign` **inside the `shortcut/` folder**; from elsewhere it fails with *the file couldn't be opened because it isn't in the correct format*. It also needs the Mac to be signed in to iCloud. AirDrop `Add Expense.shortcut` to the iPhone, open it and tap **Add Shortcut**.

To give others a one-tap install, run it once on your iPhone and then **Share → Copy iCloud Link**: the link contains the shortcut only, not your saved link file.

Optional: on the iPhone, add it to the Home Screen or the Action Button, or say "Hey Siri, Add Expense".

## No Mac?

Build it by hand in the Shortcuts app. The simplest version skips the remember-the-link part:

1. **Text**: your Shortcut link → *Set Variable* `url`.
2. **Get Contents of URL**: `url` + `&action=lists` → *Set Variable* `lists`. If **Get Dictionary Value** `error` from `lists` has any value: **Show Alert** with it and **Stop This Shortcut**.
3. **Ask for Input** (Number) "Amount" → `txAmount`; **Ask for Input** (Text) "Description" → `txDescription`.
4. **Current Date** → **Format Date** custom `yyyy-MM-dd` → `txDate`.
5. **List** `Credit, Debit, Invest, Transfer, Owes, Owed, Settled` → **Choose from List** → `txTransactionType`.
6. **If** type is `Owed`, `Owes` or `Settled`: **Get Dictionary Value** `friends` from `lists` → **Choose from List** → `txName`.
7. **Get Dictionary Value** `categoriesByType` from `lists` → **Get Dictionary Value** with the key `txTransactionType` → `category`. **If** `category` has any value: **Choose from List** → `txCategory`. Then **Get Dictionary Value** `accounts` → **Choose from List** → `txFromAccount`.
8. **If** type is `Transfer`: **Choose from List** (accounts) → `txToAccount`.
9. **Get Contents of URL**: `url`, Method **POST**, Request Body **Form**, fields `date`, `description`, `amount`, `transactionType`, `name`, `category`, `accountName`, `toAccount`, `id` (for `id` use **Current Date** formatted `yyyyMMddHHmmssSSS` plus a **Random Number**).
10. **Get Dictionary Value** `row` from the response. **If** it has any value: **Show Alert** "Added Successfully"; **Otherwise**: show **Get Dictionary Value** `error`.

To make step 1 remember the link instead: **Get File** `pai2-link.txt` (turn off *Show Document Picker* and *Error If Not Found*); **If** it has no value, **Ask for Input** and **Save File** the answer to `pai2-link.txt` with *Ask Where to Save* off and *Overwrite* on.

## Changing the shortcut

Edit it on the phone, then turn your version back into the XML file so the repo stays current:

1. On the iPhone: **Share → Copy iCloud Link**.
2. Download and convert (replace `<id>` with the last part of the link):
   ```bash
   curl -s https://www.icloud.com/shortcuts/api/records/<id> \
     | python3 -c "import json,sys; print(json.load(sys.stdin)['fields']['shortcut']['value']['downloadURL'].replace('\${f}','x.shortcut'))" \
     | xargs curl -s -o downloaded.shortcut
   python3 -c "import plistlib,sys; d=plistlib.load(open('downloaded.shortcut','rb')); plistlib.dump(d, open('shortcut/add-expense.plist','wb'), sort_keys=True)"
   rm downloaded.shortcut
   ```
3. `python3 shortcut/make_shortcut.py` refuses to build if a key ended up in the file, for example from a hand-made Text step. Remove it before committing.

Day-to-day use: [usage.md](usage.md)
