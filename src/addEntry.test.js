import { checkWriteLink, validateForm, entryFields, postEntry, listsUrl } from './utils/addEntry';

const BASE = 'https://script.google.com/macros/s/abc/exec';
const READ = `${BASE}?key=read-key`;
const WRITE = `${BASE}?key=write-key`;

const debit = { amount: '1,250', description: ' Groceries ', date: '2026-12-07', transactionType: 'Debit', category: 'Food', name: '', accountName: 'BirchBank', toAccount: '' };

describe('checkWriteLink', () => {
  test('accepts the Shortcut link of the same web app', () => {
    expect(checkWriteLink(` ${WRITE} `, READ)).toEqual({ ok: true, url: WRITE });
  });
  test('refuses the Dashboard link, another web app, no key, or another host', () => {
    expect(checkWriteLink(READ, READ).message).toMatch(/Dashboard link/);
    expect(checkWriteLink('https://script.google.com/macros/s/other/exec?key=x', READ).message).toMatch(/different web app/);
    expect(checkWriteLink(BASE, READ).message).toMatch(/no key/);
    expect(checkWriteLink('https://evil.example/exec?key=x', READ).ok).toBe(false);
    expect(checkWriteLink('', READ).ok).toBe(false);
  });
});

describe('validateForm', () => {
  test('a complete debit passes', () => expect(validateForm(debit)).toBeNull());
  test('mirrors the script rules', () => {
    expect(validateForm({ ...debit, amount: '0' })).toMatch(/amount/);
    expect(validateForm({ ...debit, description: '  ' })).toMatch(/description/);
    expect(validateForm({ ...debit, category: '' })).toMatch(/category/);
    expect(validateForm({ ...debit, transactionType: 'Owed', name: '' })).toMatch(/friend/);
    expect(validateForm({ ...debit, transactionType: 'Owes', name: 'Alex', accountName: '' })).toBeNull();
    expect(validateForm({ ...debit, transactionType: 'Credit', category: '', accountName: '' })).toMatch(/account/);
    expect(validateForm({ ...debit, transactionType: 'Transfer', toAccount: '' })).toMatch(/went to/);
    expect(validateForm({ ...debit, transactionType: 'Transfer', toAccount: 'BirchBank' })).toMatch(/different/);
  });
});

describe('entryFields', () => {
  test('sends only the fields that apply to the type', () => {
    expect(entryFields(debit, 'id1')).toEqual({
      id: 'id1', date: '2026-12-07', description: 'Groceries', amount: '1250', transactionType: 'Debit', accountName: 'BirchBank', category: 'Food',
    });
    const t = entryFields({ ...debit, transactionType: 'Transfer', toAccount: 'MapleBank', name: 'x' }, 'id2');
    expect(t).toMatchObject({ toAccount: 'MapleBank' });
    expect(t).not.toHaveProperty('category');
    expect(t).not.toHaveProperty('name');
    expect(entryFields({ ...debit, transactionType: 'Settled', name: 'Alex' }, 'id3')).toMatchObject({ name: 'Alex' });
  });
});

describe('postEntry', () => {
  const reply = (json) => jest.fn().mockResolvedValue({ json: () => Promise.resolve(json) });

  test('posts a form body (no CORS preflight) and returns the row', async () => {
    const f = reply({ success: true, row: 42 });
    await expect(postEntry(WRITE, { a: '1' }, f)).resolves.toEqual({ ok: true, row: 42, duplicate: false });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(WRITE);
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(URLSearchParams);
  });
  test('turns Unauthorized into a key error and passes other errors on', async () => {
    expect((await postEntry(WRITE, {}, reply({ success: false, error: 'Unauthorized' }))).kind).toBe('key');
    expect((await postEntry(WRITE, {}, reply({ success: false, error: 'Unknown account "X"' }))).message).toMatch(/Unknown account/);
    expect((await postEntry(WRITE, {}, jest.fn().mockRejectedValue(new Error('x')))).kind).toBe('network');
  });
});

test('listsUrl adds action=lists to the dashboard link', () => {
  expect(listsUrl(READ)).toBe(`${READ}&action=lists`);
});
