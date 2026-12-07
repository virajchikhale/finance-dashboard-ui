// Adding a row from the dashboard: the same POST the Shortcut sends, with the same rules as the Apps Script.
// The dashboard link carries the READ_KEY, which cannot add rows, so adding needs the Shortcut link (WRITE_KEY) once.
import { TX_TYPES, isValidScriptUrl } from './helpers';

export const FRIEND_TYPES = ['Owes', 'Owed', 'Settled'];
export const NO_CATEGORY_TYPES = ['Transfer', 'Settled'];

const base = (url) => { const u = new URL(url); return u.origin + u.pathname; };

export const todayISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const newEntryId = () => (typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// The pickers are loaded with the dashboard link: action=lists accepts the READ_KEY too
export const listsUrl = (sheetUrl) => {
  const u = new URL(sheetUrl);
  u.searchParams.set('action', 'lists');
  return u.toString();
};

export const fetchLists = async (sheetUrl, fetchImpl = fetch) => {
  const res = await fetchImpl(listsUrl(sheetUrl));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (json && json.error) throw new Error(json.error);
  return {
    categoriesByType: json.categoriesByType || { Debit: json.categories || [] },
    accounts: json.accounts || [],
    friends: json.friends || [],
  };
};

// Checks a pasted Shortcut link against the connected dashboard link. Returns { ok, url } or { ok: false, message }.
export const checkWriteLink = (link, sheetUrl) => {
  const url = String(link || '').trim();
  if (!url) return { ok: false, message: 'Paste the Shortcut link first.' };
  if (!isValidScriptUrl(url)) return { ok: false, message: 'This is not an Apps Script link. It should start with https://script.google.com/' };
  const key = new URL(url).searchParams.get('key');
  if (!key) return { ok: false, message: 'The link has no key. Copy the Shortcut link from pai² → Connection details.' };
  if (sheetUrl) {
    if (base(url) !== base(sheetUrl)) {
      return { ok: false, message: 'This link is for a different web app than the one the dashboard reads. Copy both links again from pai² → Connection details.' };
    }
    if (key === new URL(sheetUrl).searchParams.get('key')) {
      return { ok: false, message: 'That is the Dashboard link, which can only read. Paste the Shortcut link (it has the WRITE_KEY).' };
    }
  }
  return { ok: true, url };
};

// Mirrors validateEntry_ in apps-script/Code.gs, so most mistakes are caught before the round trip
export const validateForm = (f) => {
  if (!TX_TYPES.includes(f.transactionType)) return 'Pick a type.';
  const amount = parseFloat(String(f.amount || '').replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter an amount above 0.';
  if (!String(f.description || '').trim()) return 'Enter a description.';
  if (!f.date) return 'Pick a date.';
  if (f.transactionType === 'Debit' && !f.category) return 'Pick a category.';
  if (FRIEND_TYPES.includes(f.transactionType) && !f.name) return 'Pick a friend.';
  if (!f.accountName && !['Owes', 'Settled'].includes(f.transactionType)) return 'Pick an account.';
  if (f.transactionType === 'Transfer') {
    if (!f.toAccount) return 'Pick the account the money went to.';
    if (f.toAccount === f.accountName) return 'The two accounts must be different.';
  }
  return null;
};

// The fields the script reads; fields that do not apply to the type are left out
export const entryFields = (f, id) => {
  const type = f.transactionType;
  const fields = {
    id,
    date: f.date,
    description: String(f.description).trim(),
    amount: String(f.amount).replace(/,/g, '').trim(),
    transactionType: type,
    accountName: f.accountName || '',
  };
  if (!NO_CATEGORY_TYPES.includes(type) && f.category) fields.category = f.category;
  if (FRIEND_TYPES.includes(type)) fields.name = f.name;
  if (type === 'Transfer') fields.toAccount = f.toAccount;
  return fields;
};

// Sent as a form body: a "simple" request, so the browser needs no CORS preflight (Apps Script cannot answer one)
export const postEntry = async (writeUrl, fields, fetchImpl = fetch) => {
  let res;
  try {
    res = await fetchImpl(writeUrl, { method: 'POST', body: new URLSearchParams(fields) });
  } catch {
    return { ok: false, kind: 'network', message: 'Could not reach your script. Check your connection and try again.' };
  }
  let json;
  try { json = await res.json(); } catch {
    return { ok: false, kind: 'notjson', message: 'The script answered with a web page instead of data. Check that the web app is deployed for "Anyone".' };
  }
  if (json && json.success) return { ok: true, row: json.row, duplicate: !!json.duplicate };
  const message = (json && json.error) || 'The entry was not saved.';
  if (/unauthori[sz]ed/i.test(message)) {
    return { ok: false, kind: 'key', message: 'The Shortcut link was not accepted (the keys may have been replaced). Paste the current Shortcut link.' };
  }
  return { ok: false, kind: 'other', message };
};
