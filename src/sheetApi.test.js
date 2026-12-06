// Runs apps-script/Code.gs (the Apps Script) against an in-memory fake sheet, so the write API can be tested without Google.
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { normalizeType, isOpeningBalance } from './utils/helpers';

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
const KEY = 'write-key-0123456789abcdef0123456789'; // WRITE_KEY
const READ = 'read-key-0123456789abcdef01234567890';  // READ_KEY

function fakeSheet(rows) {
  const data = rows.map(r => r.slice());
  const width = () => Math.max(0, ...data.map(r => r.length));
  const range = (row, col, nr = 1, nc = 1) => ({
    getValues: () => Array.from({ length: nr }, (_, i) =>
      Array.from({ length: nc }, (_, j) => (data[row - 1 + i] || [])[col - 1 + j] ?? '')),
    setValues: (vals) => vals.forEach((v, i) => v.forEach((x, j) => {
      while (data.length < row + i) data.push([]);
      data[row - 1 + i][col - 1 + j] = x;
    })),
    setValue: (x) => { while (data.length < row) data.push([]); data[row - 1][col - 1] = x; },
    copyTo: () => {},
  });
  return {
    data,
    getLastRow: () => data.length,
    getLastColumn: width,
    getRange: range,
    getDataRange: () => range(1, 1, data.length, width()),
  };
}

function load(sheets, { keys = { READ_KEY: READ, WRITE_KEY: KEY } } = {}) {
  const book = {
    Records: fakeSheet([['Date', 'Description', 'Name', 'Amount', 'Transaction Type', 'Category', 'Account Name', 'To Account']]),
    Dropdowns: fakeSheet([
      // duplicate empty "Category", as in the real sheet
      ['Category', 'Bank Accounts', 'Friends', 'Category', 'Credit Category', 'Friend Category', 'Investment Category'],
      ['Rent & Housing', 'SBI', 'Mama', '', 'Salary', 'Trip Split', 'SIP'],
      ['Trip', 'HDFCCC', 'Rohan', '', 'Refund', 'Loan', 'FD'],
    ]),
    ...sheets,
  };
  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({ getSheetByName: n => book[n] || null }),
      CopyPasteType: { PASTE_DATA_VALIDATION: 1, PASTE_FORMAT: 2 },
      flush: () => {},
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => keys[k] ?? null }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  const post = (fields) => ctx.doPost({ parameter: { key: KEY, ...fields } });
  const get = (params) => ctx.doGet({ parameter: { key: READ, ...params } });
  return { book, post, get, ctx };
}

const debit = { date: '2026-11-01', description: 'Lunch', amount: '1,250', transactionType: 'Debit', category: 'Trip', accountName: 'SBI' };

describe('Code.gs doPost', () => {
  test('appends a row by header name, with real Date and number values', () => {
    const { book, post } = load();
    expect(post(debit)).toEqual({ success: true, row: 2 });
    const [headers, row] = book.Records.data;
    expect(headers.slice(8)).toEqual(['ID', 'Entered At']);
    expect(row[0]).toEqual(new Date(2026, 10, 1));
    expect(row[3]).toBe(1250);
    expect(row[4]).toBe('Debit');
  });

  test('still accepts the MM/dd/yyyy date the current Shortcut sends', () => {
    const { book, post } = load();
    post({ ...debit, date: '11/01/2026' });
    expect(book.Records.data[1][0]).toEqual(new Date(2026, 10, 1));
  });

  test('rejects a wrong key and a missing server key', () => {
    expect(load().ctx.doPost({ parameter: { ...debit, key: 'nope' } }).error).toBe('Unauthorized');
    expect(load({}, { keys: { READ_KEY: READ } }).post(debit).error).toMatch(/not configured/);
    expect(load({}, { keys: { READ_KEY: 'short', WRITE_KEY: KEY } }).post(debit).error).toMatch(/32\+ characters/);
    expect(load({}, { keys: { READ_KEY: KEY, WRITE_KEY: KEY } }).post(debit).error).toMatch(/must be different/);
  });

  test('the read key cannot add rows', () => {
    const { book, ctx } = load();
    expect(ctx.doPost({ parameter: { ...debit, key: READ } }).error).toBe('Unauthorized');
    expect(book.Records.data).toHaveLength(1);
  });

  test('does not block credit card spending (no balance check)', () => {
    expect(load().post({ ...debit, accountName: 'HDFCCC', amount: '999999' }).success).toBe(true);
  });

  test.each([
    [{ amount: '-5' }, /positive/],
    [{ amount: 'abc' }, /positive/],
    [{ date: '2026-02-31' }, /Invalid date/],
    [{ transactionType: 'Expense' }, /Invalid transactionType/],
    [{ category: 'Nope' }, /Unknown category/],
    [{ category: '' }, /required for Debit/],
    [{ accountName: 'Nope' }, /Unknown account/],
    [{ accountName: '' }, /accountName/],
    [{ description: ' ' }, /description/],
  ])('rejects %p', (change, msg) => {
    const res = load().post({ ...debit, ...change });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(msg);
  });

  test('each type checks its own category list', () => {
    expect(load().post({ ...debit, transactionType: 'Credit', category: 'Salary' }).success).toBe(true);
    expect(load().post({ ...debit, transactionType: 'Credit', category: 'Trip' }).error)
      .toMatch(/Unknown category "Trip" for Credit. Add it to Dropdowns > Credit Category/);
    expect(load().post({ ...debit, category: 'Salary' }).error).toMatch(/for Debit/);
    const owes = { ...debit, transactionType: 'Owes', name: 'Mama' };
    expect(load().post({ ...owes, category: 'Loan' }).success).toBe(true);
    expect(load().post({ ...owes, transactionType: 'Owed', category: 'Trip Split' }).success).toBe(true);
    expect(load().post({ ...owes, category: 'Trip' }).error).toMatch(/Friend Category/);
  });

  test('Invest uses the Investment Category list and needs an account, except as an opening balance', () => {
    const invest = { ...debit, transactionType: 'Invest', category: 'SIP' };
    expect(load().post(invest).success).toBe(true);
    expect(load().post({ ...invest, category: 'Trip' }).error).toMatch(/Investment Category/);
    expect(load().post({ ...invest, accountName: '' }).error).toMatch(/accountName/);
    expect(load().post({ ...invest, accountName: '', category: 'Opening Balance' }).success).toBe(true);
  });

  test('category is optional for Credit, Owes and Owed', () => {
    expect(load().post({ ...debit, transactionType: 'Credit', category: '' }).success).toBe(true);
    expect(load().post({ ...debit, transactionType: 'Owed', name: 'Mama', category: '' }).success).toBe(true);
  });

  test('Transfer and Settled are saved without a category', () => {
    const { book, post } = load();
    post({ ...debit, transactionType: 'Transfer', toAccount: 'HDFCCC', category: 'Trip' });
    post({ ...debit, transactionType: 'Settled', name: 'Mama', category: 'Anything' });
    expect(book.Records.data[1][5]).toBe('');
    expect(book.Records.data[2][5]).toBe('');
  });

  test('Opening Balance is allowed for every type with a category list', () => {
    expect(load().post({ ...debit, transactionType: 'Credit', category: 'Opening Balance' }).success).toBe(true);
    expect(load().post({ ...debit, category: 'Opening Balance' }).success).toBe(true);
  });

  test('transfers need a different, known target account', () => {
    const t = { ...debit, transactionType: 'Transfer', category: '' };
    expect(load().post(t).error).toMatch(/toAccount is required/);
    expect(load().post({ ...t, toAccount: 'SBI' }).error).toMatch(/different/);
    expect(load().post({ ...t, toAccount: 'HDFCCC' }).success).toBe(true);
  });

  test('old spellings are saved under the new names', () => {
    const { book, post } = load();
    post({ ...debit, transactionType: 'Transferd', toAccount: 'HDFCCC' });
    expect(book.Records.data[1][4]).toBe('Transfer');
  });

  test('friend types need a known friend', () => {
    const owes = { ...debit, transactionType: 'Owes', category: '' };
    expect(load().post(owes).error).toMatch(/name is required/);
    expect(load().post({ ...owes, name: 'Stranger' }).error).toMatch(/Unknown friend/);
    expect(load().post({ ...owes, name: 'Mama' }).success).toBe(true);
  });

  test('only Owed needs an account among friend rows, except as an opening balance', () => {
    const opening = { ...debit, transactionType: 'Owed', name: 'Mama', category: 'Opening Balance', accountName: '' };
    expect(load().post(opening).success).toBe(true);
    expect(load().post({ ...opening, category: '' }).error).toMatch(/accountName/);
    expect(load().post({ ...opening, category: '', transactionType: 'Owes' }).success).toBe(true);
    expect(load().post({ ...opening, category: '', transactionType: 'Settled' }).success).toBe(true);
  });

  test('a repeated id is saved once', () => {
    const { book, post } = load();
    expect(post({ ...debit, id: 'abc-1' })).toEqual({ success: true, row: 2 });
    expect(post({ ...debit, id: 'abc-1' })).toEqual({ success: true, duplicate: true, row: 2 });
    expect(book.Records.data).toHaveLength(2);
  });

  test('accepts a JSON body', () => {
    const { ctx } = load();
    const res = ctx.doPost({ parameter: { key: KEY }, postData: { type: 'application/json', contents: JSON.stringify(debit) } });
    expect(res.success).toBe(true);
  });
});

describe('Code.gs doGet', () => {
  test('the write key gets the lists but not the records', () => {
    const { ctx } = load();
    expect(ctx.doGet({ parameter: { key: KEY, action: 'lists' } }).accounts).toEqual(['SBI', 'HDFCCC']);
    expect(ctx.doGet({ parameter: { key: KEY } }).error).toBe('Unauthorized');
    expect(ctx.doGet({ parameter: { key: READ } }).Records).toEqual([]);
  });

  test('the manifest limits the script to this spreadsheet (plus showing its own dialog)', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'appsscript.json'), 'utf8'));
    expect(manifest.oauthScopes).toEqual([
      'https://www.googleapis.com/auth/spreadsheets.currentonly',
      'https://www.googleapis.com/auth/script.container.ui',
    ]);
    expect(SOURCE).toMatch(/@OnlyCurrentDoc/);
  });

  test('lists come from Dropdowns, ignoring the duplicate empty Category column', () => {
    expect(load().get({ action: 'lists' })).toEqual({
      categories: ['Rent & Housing', 'Trip'],
      categoriesByType: {
        Debit: ['Rent & Housing', 'Trip'],
        Credit: ['Salary', 'Refund'],
        Owes: ['Trip Split', 'Loan'],
        Owed: ['Trip Split', 'Loan'],
        Invest: ['SIP', 'FD'],
      },
      accounts: ['SBI', 'HDFCCC'],
      friends: ['Mama', 'Rohan'],
      types: ['Credit', 'Debit', 'Invest', 'Transfer', 'Owes', 'Owed', 'Settled'],
    });
  });

  test('lists put the most recently used items first', () => {
    const { post, get } = load();
    post({ date: '2026-01-01', description: 'a', amount: '1', transactionType: 'Owes', name: 'Rohan', category: 'Loan', accountName: 'SBI' });
    post({ date: '2026-01-02', description: 'b', amount: '1', transactionType: 'Transfer', accountName: 'SBI', toAccount: 'HDFCCC' });
    post({ date: '2026-01-03', description: 'c', amount: '1', transactionType: 'Debit', category: 'Rent & Housing', accountName: 'SBI' });
    expect(get({ action: 'lists' })).toMatchObject({
      categories: ['Rent & Housing', 'Trip'],
      accounts: ['SBI', 'HDFCCC'],
      friends: ['Rohan', 'Mama'], // Mama is unused, so it goes after Rohan
    });
    post({ date: '2026-01-04', description: 'd', amount: '1', transactionType: 'Debit', category: 'Trip', accountName: 'HDFCCC' });
    expect(get({ action: 'lists' })).toMatchObject({ categories: ['Trip', 'Rent & Housing'], accounts: ['HDFCCC', 'SBI'] });
  });

  test('category recency only counts rows of the matching type', () => {
    const { book, get } = load();
    // an old Credit row that used a Debit category must not move it up the Debit list
    book.Records.data.push(['2026-01-01', 'x', '', 1, 'Credit', 'Trip', 'SBI', '']);
    book.Records.data.push(['2026-01-02', 'y', 'Mama', 1, 'Owed', 'Loan', 'SBI', '']);
    const lists = get({ action: 'lists' });
    expect(lists.categories).toEqual(['Rent & Housing', 'Trip']);
    expect(lists.categoriesByType.Owes).toEqual(['Loan', 'Trip Split']);
  });

  test('sheet dump keeps the first of two same-named columns', () => {
    expect(load().get({}).Dropdowns[0].Category).toBe('Rent & Housing');
  });
});

describe('type helpers', () => {
  test('old spellings map to new ones', () => {
    expect(normalizeType('Transferd')).toBe('Transfer');
    expect(normalizeType('Setteled')).toBe('Settled');
    expect(normalizeType('Debit')).toBe('Debit');
  });
  test('opening balance rows are recognised by category', () => {
    expect(isOpeningBalance({ Category: 'Opening Balance' })).toBe(true);
    expect(isOpeningBalance({ Category: 'Trip' })).toBe(false);
  });
});

describe('Code.gs setup', () => {
  // A spreadsheet fake that records cell values; formatting calls are accepted and ignored.
  // `ui: false` behaves like running from the editor, where SpreadsheetApp.getUi() throws.
  function loadBook({ props = {}, url = '', tabs = {}, ui = true } = {}) {
    const book = {};
    const shown = [];
    const toasts = [];
    const makeSheet = (name, rows = []) => {
      const s = fakeSheet(rows);
      const chain = new Proxy({}, { get: () => () => chain });
      const baseRange = s.getRange;
      s.getRange = (a, ...rest) => {
        if (typeof a === 'string') {
          const m = a.match(/^([A-Z])(\d+)/);
          const r = baseRange(Number(m[2]), m[1].charCodeAt(0) - 64);
          return Object.assign(Object.create(chain), r, { getValue: () => r.getValues()[0][0] });
        }
        return Object.assign(Object.create(chain), baseRange(a, ...rest));
      };
      Object.assign(s, {
        name,
        clear: () => { s.data.length = 0; },
        setFrozenRows: () => {}, setColumnWidth: () => {}, activate: () => {},
        getParent: () => ss,
      });
      book[name] = s;
      return s;
    };
    const ss = {
      getSheetByName: n => book[n] || null,
      insertSheet: n => makeSheet(n),
      getSheets: () => Object.values(book),
      deleteSheet: s => { delete book[s.name]; },
      getRange: () => ({}),
      toast: m => toasts.push(m),
    };
    Object.entries(tabs).forEach(([n, rows]) => makeSheet(n, rows));
    const validation = new Proxy({}, { get: () => () => validation });
    const fakeUi = {
      showModalDialog: (html) => shown.push(html.d),
      alert: () => 'OK',
      Button: { OK: 'OK' },
      ButtonSet: { OK_CANCEL: 1 },
    };
    let uuid = 0;
    const ctx = {
      SpreadsheetApp: {
        getActiveSpreadsheet: () => ss,
        newDataValidation: () => validation,
        getUi: () => { if (!ui) throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); return fakeUi; },
      },
      HtmlService: {
        createTemplateFromFile: () => {
          const tpl = { evaluate: () => ({ setWidth: () => ({ setHeight: () => ({ d: tpl.d }) }) }) };
          return tpl;
        },
      },
      PropertiesService: { getScriptProperties: () => ({
        getProperty: k => props[k] ?? null,
        setProperties: o => Object.assign(props, o),
      }) },
      Utilities: { getUuid: () => `0000000${++uuid}-aaaa-4bbb-8ccc-dddddddddddd` },
      ScriptApp: { getService: () => ({ getUrl: () => url }) },
    };
    vm.createContext(ctx);
    vm.runInContext(SOURCE, ctx);
    return { ctx, book, props, shown, toasts };
  }
  const cell = (sheet, a1) => sheet.getRange(a1).getValue();
  const EXEC = 'https://script.google.com/macros/s/AKfy-abc_123/exec';

  test('creates the tabs and keys, and shows the keys in the dialog but never on the sheet', () => {
    const { ctx, book, props, shown } = loadBook({ tabs: { Sheet1: [] } });
    const result = ctx.setup();
    expect(result.created).toEqual(['Records', 'Dropdowns', 'Instalments']);
    expect(book.Sheet1).toBeUndefined();
    expect(book.Records.data[0]).toContain('Transaction Type');
    expect(Object.prototype.toString.call(book.Records.data[1][0])).toBe('[object Date]'); // a real date, not text
    expect(book.Records.data[1][0].getDate()).toBe(1);
    expect(props.READ_KEY).toHaveLength(64);
    expect(props.WRITE_KEY).toHaveLength(64);
    expect(props.READ_KEY).not.toBe(props.WRITE_KEY);

    const everyCell = Object.values(book).flatMap(sh => sh.data.flat()).map(String).join('\n');
    expect(everyCell).not.toContain(props.READ_KEY);
    expect(everyCell).not.toContain(props.WRITE_KEY);

    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ readKey: props.READ_KEY, writeKey: props.WRITE_KEY, keysOk: true, url: '', dashboardLink: '' });
  });

  test('run from the editor it shows a toast instead of the dialog', () => {
    const { ctx, shown, toasts } = loadBook({ ui: false });
    ctx.setup();
    expect(shown).toHaveLength(0);
    expect(toasts[0]).toMatch(/Connection details/);
  });

  test('the tabs it creates pass the API: the template lists are accepted', () => {
    const { ctx } = loadBook();
    ctx.setup();
    const lists = ctx.readLists_(ctx.SpreadsheetApp.getActiveSpreadsheet());
    expect(ctx.validateEntry_({ description: 'x', amount: '1', transactionType: 'Debit', category: 'Groceries', accountName: 'Bank' }, lists).row).toBeTruthy();
  });

  test('running again keeps existing tabs, keys and a pasted URL', () => {
    const records = [['Date', 'Description'], ['mine', 'row']];
    const keys = { READ_KEY: READ, WRITE_KEY: KEY };
    const { ctx, book, props, shown } = loadBook({ props: keys, tabs: { Records: records } });
    ctx.setup();
    expect(book.Records.data).toEqual(records);
    expect(props).toEqual({ READ_KEY: READ, WRITE_KEY: KEY });
    book.Setup.getRange('B4').setValue(EXEC);
    ctx.setup();
    expect(cell(book.Setup, 'B4')).toBe(EXEC);
    expect(shown[1]).toMatchObject({ url: EXEC, dashboardLink: `${EXEC}?key=${READ}`, shortcutLink: `${EXEC}?key=${KEY}`, testLink: `${EXEC}?key=${KEY}&action=lists` });
  });

  test('only trusts the pasted URL: getUrl() can name a different deployment', () => {
    const other = 'https://script.google.com/macros/s/NOT-THE-DEPLOYMENT/exec';
    const { ctx, book, shown } = loadBook({ url: other });
    ctx.setup();
    expect(cell(book.Setup, 'B4')).toBe('');
    expect(shown[0].url).toBe('');
    ctx.saveWebAppUrl(EXEC);
    ctx.setup();
    expect(cell(book.Setup, 'B4')).toBe(EXEC);
    expect(shown[shown.length - 1].dashboardLink).toBe(`${EXEC}?key=${shown[0].readKey}`);
  });

  test('a new URL replaces the old one', () => {
    const { ctx, book } = loadBook();
    ctx.setup();
    ctx.saveWebAppUrl(EXEC);
    const next = 'https://script.google.com/macros/s/AKfy-new_456/exec';
    expect(ctx.saveWebAppUrl(next).url).toBe(next);
    expect(cell(book.Setup, 'B4')).toBe(next);
  });

  test('the dialog saves a pasted URL, and refuses anything that is not a web app URL', () => {
    const { ctx, book } = loadBook();
    ctx.setup();
    expect(() => ctx.saveWebAppUrl('https://evil.example/macros/s/x/exec')).toThrow(/not a web app URL/);
    expect(() => ctx.saveWebAppUrl('https://script.google.com/macros/s/x/dev')).toThrow(/not a web app URL/);
    expect(ctx.saveWebAppUrl(` ${EXEC} `).url).toBe(EXEC);
    expect(cell(book.Setup, 'B4')).toBe(EXEC);
    const workspace = 'https://script.google.com/a/macros/example.com/s/abc/exec';
    expect(ctx.saveWebAppUrl(workspace).url).toBe(workspace);
  });

  test('replaces weak keys, and New keys replaces good ones', () => {
    const { ctx, props } = loadBook({ props: { READ_KEY: 'short', WRITE_KEY: 'short' } });
    ctx.setup();
    expect(props.READ_KEY).toHaveLength(64);
    const before = props.READ_KEY;
    ctx.newKeys();
    expect(props.READ_KEY).not.toBe(before);
    expect(props.READ_KEY).not.toBe(props.WRITE_KEY);
  });
});
