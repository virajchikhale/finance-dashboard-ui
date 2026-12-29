/**
 * @OnlyCurrentDoc
 * (Limits the script to the spreadsheet it is attached to; it cannot open your other Drive files.)
 *
 * JSON API for the finance sheet: the dashboard reads through it, the Apple Shortcut writes through it.
 * Full setup guide: docs/apps-script.md
 *
 * Two keys, set in Project Settings > Script properties (never in this file or in git):
 *   READ_KEY   used by the dashboard. Can read the sheet, cannot add rows.
 *   WRITE_KEY  used by the Shortcut. Can add rows and read the dropdown lists, cannot read your records.
 * Generate each with `openssl rand -hex 24`. They must be different and 32+ characters.
 * Without both keys every request is refused (it fails closed).
 *
 *   GET  <web app URL>?key=<READ_KEY>                        -> Records, Instalments, Dropdowns
 *   GET  <web app URL>?key=<READ_KEY or WRITE_KEY>&action=lists -> dropdown lists for the Shortcut pickers,
 *                                                               most recently used first, with the
 *                                                               category list for each type
 *   POST <web app URL>?key=<WRITE_KEY>                       -> add one row to Records
 *
 * POST fields (form fields or a JSON body):
 *   date             YYYY-MM-DD (or anything Date() understands). Empty = today.
 *   description      required
 *   amount           required, positive number ("1,250" is fine)
 *   transactionType  Credit | Debit | Invest | Transfer | Owes | Owed | Settled
 *   category         from the list for the type (or "Opening Balance"); required for Debit
 *                      Debit: Dropdowns > Category, Credit: Credit Category, Invest: Investment Category,
 *                      Owes / Owed: Friend Category
 *                      Transfer / Settled: none (anything sent is dropped)
 *   accountName      must be in Dropdowns > Bank Accounts; optional for Owes, Settled and opening balances
 *                    of friends and investments
 *   toAccount        Transfer only; must be a different bank account
 *   name             Owes / Owed / Settled only; must be in Dropdowns > Friends
 *   id               optional but recommended: a UUID from the Shortcut. A repeated id is not saved twice.
 *
 * Opening balances (start of a fresh sheet):
 *   - account:  Credit (or Debit for a negative balance), category "Opening Balance", accountName set
 *   - friend:   Owes / Owed, category "Opening Balance", name set, accountName left empty
 *               (no account is touched, only the friend's balance)
 *   - investment: Invest, category "Opening Balance", accountName left empty (holdings you already had)
 */

const READ_SHEETS = ['Records', 'Instalments', 'Dropdowns'];
const RECORDS_SHEET = 'Records';
const DROPDOWNS_SHEET = 'Dropdowns';

const TYPES = ['Credit', 'Debit', 'Invest', 'Transfer', 'Owes', 'Owed', 'Settled'];
const FRIEND_TYPES = ['Owes', 'Owed', 'Settled'];
// Old spellings still sent by an older Shortcut are saved under the new names
const LEGACY_TYPES = { Transferd: 'Transfer', Setteled: 'Settled' };
const OPENING_CATEGORY = 'Opening Balance';

// Records sheet headers, in the order new sheets should have them. Matched by name, not position.
const COLUMNS = {
  date: 'Date',
  description: 'Description',
  name: 'Name',
  amount: 'Amount',
  transactionType: 'Transaction Type',
  category: 'Category',
  accountName: 'Account Name',
  toAccount: 'To Account',
  id: 'ID',
  enteredAt: 'Entered At',
};
// Added automatically to the header row if missing
const AUTO_COLUMNS = ['id', 'enteredAt'];

// Dropdowns sheet: list name -> header
const LISTS = {
  categories: 'Category', // Debit
  creditCategories: 'Credit Category',
  investCategories: 'Investment Category',
  friendCategories: 'Friend Category', // Owes and Owed
  accounts: 'Bank Accounts',
  friends: 'Friends',
};
// The category list each type picks from. Transfer and Settled have no category.
const CATEGORY_LIST = {
  Debit: 'categories', Credit: 'creditCategories', Invest: 'investCategories', Owes: 'friendCategories', Owed: 'friendCategories',
};

// ── helpers ──────────────────────────────────────────────────────────────────

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(message) {
  return json_({ success: false, error: message });
}

// Compares in time proportional to the length only, so response timing does not leak a matching prefix
function safeEquals_(a, b) {
  a = String(a || '');
  b = String(b || '');
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

const MIN_KEY_LENGTH = 32;

// Returns an error message, or null when the request carries a key allowed for `scope`
// ('read', 'write' or 'lists': the lists are needed by the Shortcut and contain no amounts).
function authError_(params, scope) {
  const props = PropertiesService.getScriptProperties();
  const readKey = props.getProperty('READ_KEY') || '';
  const writeKey = props.getProperty('WRITE_KEY') || '';
  if (readKey.length < MIN_KEY_LENGTH || writeKey.length < MIN_KEY_LENGTH) {
    return `Server not configured: set the READ_KEY and WRITE_KEY script properties (${MIN_KEY_LENGTH}+ characters each).`;
  }
  if (readKey === writeKey) return 'Server not configured: READ_KEY and WRITE_KEY must be different.';
  const allowed = scope === 'read' ? [readKey] : scope === 'write' ? [writeKey] : [readKey, writeKey];
  // Compare against every allowed key so timing does not reveal which one matched
  let ok = false;
  allowed.forEach(k => { if (safeEquals_(params.key, k)) ok = true; });
  return ok ? null : 'Unauthorized';
}

// Header -> column index. When a header appears twice the first one wins, so a stray
// duplicate header (e.g. an empty second "Category") cannot overwrite the real column.
function headerIndex_(headers) {
  const idx = {};
  headers.forEach((h, i) => {
    const key = String(h).trim();
    if (key && !(key in idx)) idx[key] = i;
  });
  return idx;
}

// Written before any text: Google Sheets turns "=..." into a formula and "007" into a number, unless a leading
// apostrophe marks the cell as plain text. The apostrophe is not shown and is not part of the value read back.
function asText_(v) {
  return typeof v === 'string' && v ? `'${v}` : v;
}

// A sheet keeps dates in its own time zone, which can differ from the script's. Days are therefore handled as
// "YYYY-MM-DD" and only become a Date, or come from one, in the spreadsheet's zone (`tz`).
const DAY_FORMAT = 'yyyy-MM-dd';
function dayToDate_(day, tz) {
  return Utilities.parseDate(day, tz, DAY_FORMAT);
}
function dateToDay_(date, tz) {
  return Utilities.formatDate(date, tz, DAY_FORMAT);
}

function sheetToObjects_(sheet) {
  const [headers, ...rows] = sheet.getDataRange().getValues();
  const idx = headerIndex_(headers);
  const tz = sheet.getParent().getSpreadsheetTimeZone();
  return rows
    .filter(r => r.some(c => c !== '' && c !== null))
    .map(row => {
      const obj = {};
      Object.keys(idx).forEach(h => {
        const val = row[idx[h]];
        if (!(val instanceof Date)) obj[h] = val ?? '';
        else obj[h] = h === COLUMNS.date ? dateToDay_(val, tz) : val.toISOString();
      });
      return obj;
    });
}

function readLists_(ss) {
  const out = { types: TYPES.slice() };
  Object.keys(LISTS).forEach(list => { out[list] = []; });
  const sheet = ss.getSheetByName(DROPDOWNS_SHEET);
  if (!sheet) return out;
  const [headers, ...rows] = sheet.getDataRange().getValues();
  const idx = headerIndex_(headers);
  Object.keys(LISTS).forEach(list => {
    const col = idx[LISTS[list]];
    if (col === undefined) return;
    out[list] = rows.map(r => String(r[col]).trim()).filter(Boolean);
  });
  return out;
}

// Records columns that use each list. A transfer's target account counts as using that account.
// A category list only counts rows of the types that use it.
function typesUsing_(list) {
  return Object.keys(CATEGORY_LIST).filter(t => CATEGORY_LIST[t] === list);
}
const LIST_USAGE = {
  categories: { cols: [COLUMNS.category], types: typesUsing_('categories') },
  creditCategories: { cols: [COLUMNS.category], types: typesUsing_('creditCategories') },
  investCategories: { cols: [COLUMNS.category], types: typesUsing_('investCategories') },
  friendCategories: { cols: [COLUMNS.category], types: typesUsing_('friendCategories') },
  accounts: { cols: [COLUMNS.accountName, COLUMNS.toAccount] },
  friends: { cols: [COLUMNS.name] },
};

function typeOf_(rec) {
  const t = str_(rec[COLUMNS.transactionType]);
  return LEGACY_TYPES[t] || t;
}

// Puts the most recently used items first. Recency is the row position in Records (lower row = newer).
// Items never used keep their Dropdowns order after the used ones.
function sortByRecentUse_(lists, records) {
  const out = Object.assign({}, lists);
  Object.keys(LIST_USAGE).forEach(list => {
    const { cols, types } = LIST_USAGE[list];
    const lastUsed = {};
    records.forEach((rec, row) => {
      if (types && !types.includes(typeOf_(rec))) return;
      cols.forEach(col => {
        const v = str_(rec[col]);
        if (v) lastUsed[v] = row;
      });
    });
    out[list] = (lists[list] || [])
      .map((item, i) => ({ item, i, used: item in lastUsed ? lastUsed[item] : -1 }))
      .sort((a, b) => b.used - a.used || a.i - b.i)
      .map(x => x.item);
  });
  return out;
}

// The lists as the Shortcut gets them: `categoriesByType` holds the category list for each type that has one,
// so the Shortcut can look up the chosen type. `categories` (Debit) stays for older Shortcuts.
function listsResponse_(lists) {
  const categoriesByType = {};
  Object.keys(CATEGORY_LIST).forEach(t => { categoriesByType[t] = lists[CATEGORY_LIST[t]]; });
  return {
    categories: lists.categories,
    categoriesByType,
    accounts: lists.accounts,
    friends: lists.friends,
    types: lists.types,
  };
}

function str_(v) {
  return v === undefined || v === null ? '' : String(v).trim();
}

// Returns the calendar day as "YYYY-MM-DD", '' when empty (today, filled in when the row is written) or null when invalid
function parseDay_(value) {
  const s = str_(value);
  if (!s) return '';
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(s);
  if (isNaN(d.getTime()) || (m && d.getMonth() !== Number(m[2]) - 1)) return null; // the second part rejects 2026-02-31
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readParams_(e) {
  const params = Object.assign({}, (e && e.parameter) || {});
  const body = e && e.postData;
  if (body && body.contents && /json/i.test(body.type || '')) {
    try {
      Object.assign(params, JSON.parse(body.contents));
    } catch (err) {
      params.__badJson = true;
    }
  }
  return params;
}

// ── validation (pure: no sheet access, so it can be tested on its own) ──────

// Returns { row } with clean values, or { error }
function validateEntry_(p, lists) {
  const type = LEGACY_TYPES[str_(p.transactionType)] || str_(p.transactionType);
  if (!TYPES.includes(type)) {
    return { error: `Invalid transactionType "${str_(p.transactionType)}". Use one of: ${TYPES.join(', ')}` };
  }

  const description = str_(p.description);
  if (!description) return { error: 'Missing required field: description' };

  const amount = parseFloat(str_(p.amount).replace(/,/g, ''));
  if (!isFinite(amount) || amount <= 0) return { error: 'Invalid amount: must be a positive number' };

  const date = parseDay_(p.date);
  if (date === null) return { error: `Invalid date "${str_(p.date)}". Use YYYY-MM-DD` };

  const categoryList = CATEGORY_LIST[type];
  const category = categoryList ? str_(p.category) : ''; // Transfer and Settled have no category
  const isOpening = category === OPENING_CATEGORY;
  if (category && !isOpening && !lists[categoryList].includes(category)) {
    return { error: `Unknown category "${category}" for ${type}. Add it to Dropdowns > ${LISTS[categoryList]} first` };
  }
  if (type === 'Debit' && !category) return { error: 'category is required for Debit' };

  const isFriend = FRIEND_TYPES.includes(type);
  const name = str_(p.name);
  if (isFriend) {
    if (!name) return { error: `name is required for ${type}` };
    if (!lists.friends.includes(name)) return { error: `Unknown friend "${name}". Add them to Dropdowns first` };
  }

  // No account when no money moved: a friend's or investment's opening balance, a friend paying a shop for you (Owes),
  // or Settled. Owed (you paid) always moves money out of one of your accounts.
  const accountName = str_(p.accountName);
  const accountOptional = (isOpening && (isFriend || type === 'Invest')) || type === 'Owes' || type === 'Settled';
  if (!accountName && !accountOptional) return { error: 'Missing required field: accountName' };
  if (accountName && !lists.accounts.includes(accountName)) {
    return { error: `Unknown account "${accountName}". Add it to Dropdowns first` };
  }

  let toAccount = '';
  if (type === 'Transfer') {
    toAccount = str_(p.toAccount);
    if (!toAccount) return { error: 'toAccount is required for Transfer' };
    if (!lists.accounts.includes(toAccount)) return { error: `Unknown toAccount "${toAccount}"` };
    if (toAccount === accountName) return { error: 'toAccount must be different from accountName' };
  }

  return {
    row: {
      date,
      description,
      name, // also kept on non-friend rows (e.g. a shop or person), but only checked for friend types
      amount: Math.round(amount * 100) / 100,
      transactionType: type,
      category,
      accountName,
      toAccount,
      id: str_(p.id),
    },
  };
}

// ── one-click setup ──────────────────────────────────────────────────────────
// Run `setup` once from the editor (or pai² → Set up from the sheet menu). It:
//   - creates any missing Records / Dropdowns / Instalments tab, with headers and example rows
//   - creates READ_KEY and WRITE_KEY if they are not set yet (existing keys are kept)
//   - writes a Setup tab with the web app URL and the steps (never the keys)
//   - opens the Connection details dialog (Connection.html): URL, keys and Dashboard link with Copy buttons
// Safe to run again: it never touches a tab that already exists, apart from Setup.

const SETUP_SHEET = 'Setup';
const SETUP_URL_CELL = 'B4';

// Example rows, the same as docs/templates/*.csv. Instalments use formulas off the yearly amount.
const TEMPLATES = {
  Records: [
    [COLUMNS.date, COLUMNS.description, COLUMNS.name, COLUMNS.amount, COLUMNS.transactionType,
      COLUMNS.category, COLUMNS.accountName, COLUMNS.toAccount, COLUMNS.id, COLUMNS.enteredAt],
    ['2026-11-01', 'Opening balance', '', 25000, 'Credit', OPENING_CATEGORY, 'Bank', '', '', ''],
    ['2026-11-01', 'Opening balance', '', 2000, 'Credit', OPENING_CATEGORY, 'Cash', '', '', ''],
    ['2026-11-01', 'Card bill outstanding', '', 4500, 'Debit', OPENING_CATEGORY, 'Card', '', '', ''],
    ['2026-11-01', 'Concert tickets I paid for', 'Alex', 1200, 'Owed', OPENING_CATEGORY, '', '', '', ''],
  ],
  Dropdowns: [
    [LISTS.categories, LISTS.accounts, LISTS.friends, LISTS.creditCategories, LISTS.friendCategories, LISTS.investCategories],
    ['Rent & Housing', 'Bank', 'Alex', 'Salary', 'Trip Split', 'SIP'],
    ['Groceries', 'Cash', 'Sam', 'Refund', 'Food Split', 'FD / RD'],
    ['Eating Out', 'Card', '', 'Interest', 'Loan', 'PPF'],
    ['Transport', '', '', 'Cashback', 'Other', 'NPS'],
    ['Health & Insurance', '', '', 'Gift', '', 'Stocks'],
    ['Shopping', '', '', 'Other', '', 'Gold'],
    ['Subscriptions', '', '', OPENING_CATEGORY, '', OPENING_CATEGORY],
    ['Travel', '', '', '', '', ''],
    ['Other', '', '', '', '', ''],
    [OPENING_CATEGORY, '', '', '', '', ''],
  ],
  Instalments: [
    ['Category', 'Daily', 'Monthly', 'Quarterly', 'Half annually', 'Annually'],
    ['Health insurance', '=F2/365', '=F2/12', '=F2/4', '=F2/2', 12000],
    ['Life insurance', '=F3/365', '=F3/12', '=F3/4', '=F3/2', 9600],
    ['Cloud storage', '=F4/365', '=F4/12', '=F4/4', '=F4/2', 1300],
  ],
};

function newKey_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); // 64 hex characters
}

function keysValid_(read, write) {
  return read.length >= MIN_KEY_LENGTH && write.length >= MIN_KEY_LENGTH && read !== write;
}

// Keeps existing keys unless `rotate` is set or they are missing / too short / equal
function ensureKeys_(rotate) {
  const props = PropertiesService.getScriptProperties();
  let read = props.getProperty('READ_KEY') || '';
  let write = props.getProperty('WRITE_KEY') || '';
  if (rotate || !keysValid_(read, write)) {
    read = newKey_();
    write = newKey_();
    props.setProperties({ READ_KEY: read, WRITE_KEY: write });
  }
  return { read, write };
}

// Template dates become real dates and formulas stay formulas; the rest is text or numbers
function templateCell_(v, tz) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return dayToDate_(v, tz);
  return typeof v === 'string' && v.startsWith('=') ? v : asText_(v);
}

// Creates a tab from TEMPLATES if it does not exist. Returns true when created.
function ensureTab_(ss, name) {
  if (ss.getSheetByName(name)) return false;
  const tz = ss.getSpreadsheetTimeZone();
  const rows = TEMPLATES[name].map(r => r.map(v => templateCell_(v, tz)));
  const sheet = ss.insertSheet(name);
  sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sheet.getRange(1, 1, 1, rows[0].length).setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (name === RECORDS_SHEET) addRecordsValidation_(sheet, rows.length);
  return true;
}

// Sheet dropdowns for hand-typed rows. Warnings only: a sheet dropdown cannot change with the type.
function addRecordsValidation_(sheet, rows) {
  const headers = TEMPLATES.Records[0];
  const col = h => headers.indexOf(h) + 1;
  const n = Math.max(rows - 1, 1);
  const inRange = a1 => SpreadsheetApp.newDataValidation()
    .requireValueInRange(sheet.getParent().getRange(a1), true).setAllowInvalid(true).build();
  sheet.getRange(2, col(COLUMNS.date), n, 1).setNumberFormat('yyyy-mm-dd');
  sheet.getRange(2, col(COLUMNS.transactionType), n, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(TYPES, true).setAllowInvalid(false).build());
  sheet.getRange(2, col(COLUMNS.category), n, 1).setDataValidation(inRange(`${DROPDOWNS_SHEET}!A2:A`));
  sheet.getRange(2, col(COLUMNS.accountName), n, 1).setDataValidation(inRange(`${DROPDOWNS_SHEET}!B2:B`));
  sheet.getRange(2, col(COLUMNS.toAccount), n, 1).setDataValidation(inRange(`${DROPDOWNS_SHEET}!B2:B`));
  sheet.getRange(2, col(COLUMNS.name), n, 1).setDataValidation(inRange(`${DROPDOWNS_SHEET}!C2:C`));
}

// A deployed web app URL: https://script.google.com/macros/s/<id>/exec
// (Google Workspace accounts get /a/macros/<domain>/s/<id>/exec)
const EXEC_URL = /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;

// The web app URL pasted into the Setup tab (or the dialog), or '' before it is deployed.
// ScriptApp.getService().getUrl() is not used: for a script bound to a sheet it often returns the /dev URL
// or an ID that is not the deployment's, so only the URL copied from Deploy → Manage deployments is trusted.
function webAppUrl_(ss) {
  const sheet = ss.getSheetByName(SETUP_SHEET);
  const pasted = sheet ? str_(sheet.getRange(SETUP_URL_CELL).getValue()) : '';
  return EXEC_URL.test(pasted) ? pasted : '';
}

// Rewrites the Setup tab: the URL and the steps. It never holds a key; the dialog shows them.
function writeSetupTab_(ss, url) {
  let sheet = ss.getSheetByName(SETUP_SHEET);
  if (!sheet) sheet = ss.insertSheet(SETUP_SHEET, 0);
  const rows = [
    ['pai² setup', ''],
    ['The keys are not stored on this tab. pai² → Connection details shows them, with Copy buttons.', ''],
    ['', ''],
    ['Web app URL', url],
    ['', ''],
    ['Steps', ''],
    ['1. Tabs and keys', 'Done. Run pai² → Set up again any time: existing tabs, keys and this URL are kept.'],
    ['2. Deploy', 'Extensions → Apps Script → Deploy → New deployment → Web app. Execute as: Me, Who has access: Anyone → Deploy.'],
    ['3. URL', `Paste the Web app URL (ends in /exec) into ${SETUP_URL_CELL}, or into pai² → Connection details.`],
    ['4. Dashboard', 'pai² → Connection details → copy the Dashboard link and paste it into the dashboard.'],
    ['5. Shortcut (optional)', 'Install the Add Expense Shortcut, run it once and paste the Shortcut link from pai² → Connection details.'],
    ['', ''],
    ['New keys', 'pai² → New keys. The old ones stop working at once: reconnect the dashboard, and paste the new Shortcut link when the Shortcut asks.'],
  ];
  sheet.clear();
  sheet.getRange(1, 1, rows.length, 2).setValues(rows.map(r => r.map(asText_)));
  sheet.getRange('A1').setFontSize(14).setFontWeight('bold');
  sheet.getRange('A2').setFontColor('#4b5563');
  sheet.getRange(`A4:A${rows.length}`).setFontWeight('bold');
  sheet.getRange(SETUP_URL_CELL).setFontFamily('Roboto Mono');
  sheet.setColumnWidth(1, 200);
  sheet.setColumnWidth(2, 720);
  return sheet;
}

// Shows the dialog when run from the sheet. Run from the editor there is no window for it, so a toast says where to find it.
function showDialogOrToast_(ss, message) {
  try {
    showConnectionDetails();
  } catch (err) {
    ss.toast(`${message} Open pai² → Connection details in the sheet for the keys and links.`, 'pai² setup', 15);
  }
}

function runSetup_(rotate) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const created = [RECORDS_SHEET, DROPDOWNS_SHEET, 'Instalments'].filter(name => ensureTab_(ss, name));
  ensureKeys_(rotate);
  const url = webAppUrl_(ss);
  const sheet = writeSetupTab_(ss, url);
  // A fresh spreadsheet starts with an empty "Sheet1"; drop it once the real tabs exist
  const blank = ss.getSheetByName('Sheet1');
  if (blank && blank.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(blank);
  sheet.activate();
  showDialogOrToast_(ss, (created.length ? `Created ${created.join(', ')}.` : 'Setup is up to date.') +
    (rotate ? ' New keys made.' : ''));
  return { created, url };
}

/** Run this once: creates the tabs and keys, fills the Setup tab and shows the connection details. */
function setup() {
  return runSetup_(false);
}

/** Replaces both keys. The dashboard must reconnect and the Shortcut must be rebuilt. */
function newKeys() {
  try {
    const ui = SpreadsheetApp.getUi();
    const answer = ui.alert('Replace both keys?',
      'The dashboard and the Shortcut stop working until you reconnect them with the new keys.', ui.ButtonSet.OK_CANCEL);
    if (answer !== ui.Button.OK) return null;
  } catch (err) {
    // Run from the editor: there is no sheet window to ask in, and running it is the confirmation
  }
  return runSetup_(true);
}

// What the dialog shows. Only someone who can run this script (the owner or an editor) can open it.
function connectionDetails_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  const readKey = props.getProperty('READ_KEY') || '';
  const writeKey = props.getProperty('WRITE_KEY') || '';
  const url = webAppUrl_(ss);
  return {
    url,
    readKey,
    writeKey,
    keysOk: keysValid_(readKey, writeKey),
    dashboardLink: url ? `${url}?key=${readKey}` : '',
    shortcutLink: url ? `${url}?key=${writeKey}` : '', // pasted into the Shortcut on its first run
    testLink: url ? `${url}?key=${writeKey}&action=lists` : '',
  };
}

/** pai² → Connection details: the URL, both keys and the Dashboard link, each with a Copy button. */
function showConnectionDetails() {
  const ui = SpreadsheetApp.getUi(); // throws when run from the editor
  const tpl = HtmlService.createTemplateFromFile('Connection');
  tpl.d = connectionDetails_();
  ui.showModalDialog(tpl.evaluate().setWidth(520).setHeight(640), 'Connect pai²');
}

/** Called from the dialog when the URL is pasted there. Saves it to the Setup tab. */
function saveWebAppUrl(url) {
  const clean = str_(url);
  if (!EXEC_URL.test(clean)) {
    throw new Error('That is not a web app URL. It should look like https://script.google.com/macros/s/…/exec');
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  writeSetupTab_(ss, clean);
  return connectionDetails_();
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('pai²')
    .addItem('Connection details', 'showConnectionDetails')
    .addItem('Set up / repair sheet', 'setup')
    .addSeparator()
    .addItem('New keys (disconnects dashboard and Shortcut)', 'newKeys')
    .addToUi();
}

// ── endpoints ────────────────────────────────────────────────────────────────

function doGet(e) {
  const params = (e && e.parameter) || {};
  const isLists = params.action === 'lists';
  const auth = authError_(params, isLists ? 'lists' : 'read');
  if (auth) return json_({ error: auth });

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (isLists) {
    const records = ss.getSheetByName(RECORDS_SHEET);
    return json_(listsResponse_(sortByRecentUse_(readLists_(ss), records ? sheetToObjects_(records) : [])));
  }

  const output = {};
  READ_SHEETS.forEach(name => {
    const sheet = ss.getSheetByName(name);
    if (sheet) output[name] = sheetToObjects_(sheet);
  });
  return json_(output);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const params = readParams_(e);
    const auth = authError_(params, 'write');
    if (auth) return fail_(auth);
    if (params.__badJson) return fail_('Body is not valid JSON');

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(RECORDS_SHEET);
    if (!sheet) return fail_(`${RECORDS_SHEET} sheet not found`);

    const checked = validateEntry_(params, readLists_(ss));
    if (checked.error) return fail_(checked.error);
    const entry = checked.row;

    // One write at a time: two quick submissions must not land on the same row
    if (!lock.tryLock(15000)) return fail_('Sheet is busy, try again');

    // Make sure every expected header exists; add ID / Entered At at the end if missing
    const lastCol = Math.max(sheet.getLastColumn(), 1);
    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    const idx = headerIndex_(headers);
    const missing = Object.keys(COLUMNS).filter(k => !(COLUMNS[k] in idx));
    const notAuto = missing.filter(k => !AUTO_COLUMNS.includes(k));
    if (notAuto.length) {
      return fail_(`Records sheet is missing column(s): ${notAuto.map(k => COLUMNS[k]).join(', ')}`);
    }
    let width = headers.length;
    missing.forEach(k => {
      width += 1;
      sheet.getRange(1, width).setValue(COLUMNS[k]);
      idx[COLUMNS[k]] = width - 1;
    });

    const lastRow = sheet.getLastRow();

    // Skip a repeat of an id we already saved (the Shortcut retried after a timeout)
    if (entry.id && lastRow > 1) {
      const idCol = idx[COLUMNS.id] + 1;
      const ids = sheet.getRange(2, idCol, lastRow - 1, 1).getValues();
      const pos = ids.findIndex(r => String(r[0]) === entry.id);
      if (pos !== -1) return json_({ success: true, duplicate: true, row: pos + 2 });
    }

    const values = new Array(width).fill('');
    const now = new Date();
    const tz = ss.getSpreadsheetTimeZone();
    const date = dayToDate_(entry.date || dateToDay_(now, tz), tz);
    const toWrite = Object.assign({}, entry, { date, enteredAt: now });
    Object.keys(COLUMNS).forEach(k => { values[idx[COLUMNS[k]]] = asText_(toWrite[k]); });

    const newRow = lastRow + 1;
    // In a column formatted as "Plain text" the apostrophe of asText_ could stay visible and become part of the value
    Object.keys(COLUMNS).filter(k => typeof toWrite[k] === 'string')
      .forEach(k => sheet.getRange(newRow, idx[COLUMNS[k]] + 1).setNumberFormat('General'));
    sheet.getRange(newRow, 1, 1, width).setValues([values]);
    if (lastRow > 1) {
      // Keep the dropdowns and number/date formats of the row above
      sheet.getRange(lastRow, 1, 1, width).copyTo(
        sheet.getRange(newRow, 1, 1, width), SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
      sheet.getRange(lastRow, 1, 1, width).copyTo(
        sheet.getRange(newRow, 1, 1, width), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    }
    SpreadsheetApp.flush();

    return json_({ success: true, row: newRow });
  } catch (err) {
    return fail_(String(err));
  } finally {
    lock.releaseLock();
  }
}
