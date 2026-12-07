import React, { useState, useEffect, useRef } from 'react';
import Icon from './Icon';
import { TX_TYPES } from '../utils/helpers';
import { loadWriteUrl, saveWriteUrl, clearWriteUrl } from '../utils/storage';
import {
  FRIEND_TYPES, NO_CATEGORY_TYPES, todayISO, newEntryId, fetchLists, checkWriteLink, validateForm, entryFields, postEntry,
} from '../utils/addEntry';

const blank = (keep = {}) => ({
  amount: '', description: '', date: todayISO(), transactionType: 'Debit',
  category: '', name: '', accountName: '', toAccount: '', ...keep,
});

// Adds one row to Records, like the Apple Shortcut: same pickers, same checks, same POST
const AddEntryModal = ({ isOpen, onClose, sheetUrl, onAdded }) => {
  const [writeUrl, setWriteUrl] = useState(loadWriteUrl);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState('');

  const [lists, setLists] = useState(null);
  const [listsError, setListsError] = useState('');
  const [form, setForm] = useState(blank);
  const [id, setId] = useState(newEntryId); // kept across retries, so a timed-out send is never saved twice
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(null);
  const amountRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !sheetUrl) return undefined;
    let live = true;
    setListsError('');
    fetchLists(sheetUrl)
      .then(l => { if (live) setLists(l); })
      .catch(err => { if (live) setListsError(err.message); });
    return () => { live = false; };
  }, [isOpen, sheetUrl]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setError(''); setAdded(null); setForm(f => ({ ...f, date: f.date || todayISO() }));
  }, [isOpen]);

  useEffect(() => { if (isOpen && writeUrl && lists) amountRef.current?.focus(); }, [isOpen, writeUrl, lists, added]);

  if (!isOpen) return null;

  const set = (k) => (e) => { setForm(f => ({ ...f, [k]: e.target.value })); setError(''); };
  const setType = (t) => { setForm(f => ({ ...f, transactionType: t, category: '' })); setError(''); };

  const saveLink = (e) => {
    e.preventDefault();
    const res = checkWriteLink(linkInput, sheetUrl);
    if (!res.ok) { setLinkError(res.message); return; }
    saveWriteUrl(res.url); setWriteUrl(res.url); setLinkInput(''); setLinkError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    const problem = validateForm(form);
    if (problem) { setError(problem); return; }
    setSending(true); setError('');
    const res = await postEntry(writeUrl, entryFields(form, id));
    setSending(false);
    if (!res.ok) {
      if (res.kind === 'key') { clearWriteUrl(); setWriteUrl(''); setLinkError(res.message); return; }
      setError(res.message);
      return;
    }
    setAdded({ ...form, row: res.row, duplicate: res.duplicate });
    setForm(f => blank({ transactionType: f.transactionType, accountName: f.accountName, date: f.date }));
    setId(newEntryId());
    onAdded?.();
  };

  const type = form.transactionType;
  const categories = NO_CATEGORY_TYPES.includes(type) ? null : (lists?.categoriesByType?.[type] || []);
  const isFriend = FRIEND_TYPES.includes(type);
  const accountOptional = ['Owes', 'Settled'].includes(type);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="add-title" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h2 id="add-title" className="section-title">Add entry</h2>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>

        {!writeUrl ? (
          <form className="modal-section" onSubmit={saveLink}>
            <label className="field">
              <span className="field-label">Shortcut link</span>
              <input className={`input${linkError ? ' invalid' : ''}`} type="url" autoFocus value={linkInput}
                placeholder="https://script.google.com/macros/s/…/exec?key=…"
                onChange={e => { setLinkInput(e.target.value); setLinkError(''); }} />
            </label>
            <span className="hint">
              The dashboard link can only read your sheet. To add rows, paste the Shortcut link once:
              in the sheet, <b>pai² → Connection details → Shortcut link → Copy</b>. It is saved in this browser only.
            </span>
            {linkError && <span className="small neg" role="alert">{linkError}</span>}
            <div className="modal-actions">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary">Continue</button>
            </div>
          </form>
        ) : (
          <form onSubmit={submit} noValidate>
            {added && (
              <div className="modal-section" role="status">
                <span className="small pos">
                  <Icon name="check" /> {added.duplicate ? 'Already saved' : 'Added'}: {added.description} ({added.transactionType}){added.row ? `, row ${added.row}` : ''}.
                </span>
              </div>
            )}

            <div className="modal-section">
              <span className="field-label">Type</span>
              <div className="type-picker" role="group" aria-label="Type">
                {TX_TYPES.map(t => (
                  <button key={t} type="button" className="btn" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>
                ))}
              </div>
            </div>

            <div className="modal-section">
              <div className="form-row">
                <label className="field">
                  <span className="field-label">Amount (₹)</span>
                  <input ref={amountRef} className="input num" type="text" inputMode="decimal" value={form.amount} onChange={set('amount')} placeholder="0" />
                </label>
                <label className="field">
                  <span className="field-label">Date</span>
                  <input className="input" type="date" value={form.date} onChange={set('date')} />
                </label>
              </div>
              <label className="field">
                <span className="field-label">Description</span>
                <input className="input" type="text" value={form.description} onChange={set('description')} placeholder="e.g. Groceries" />
              </label>

              {listsError && <span className="small neg" role="alert">Could not load your lists: {listsError}</span>}
              {!lists && !listsError && <span className="hint">Loading categories and accounts…</span>}

              {isFriend && (
                <label className="field">
                  <span className="field-label">Friend</span>
                  <select className="input" value={form.name} onChange={set('name')}>
                    <option value="">Pick a friend</option>
                    {(lists?.friends || []).map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              )}
              {categories && (
                <label className="field">
                  <span className="field-label">Category{type === 'Debit' ? '' : ' (optional)'}</span>
                  <select className="input" value={form.category} onChange={set('category')}>
                    <option value="">{type === 'Debit' ? 'Pick a category' : 'None'}</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
              )}
              <div className="form-row">
                <label className="field">
                  <span className="field-label">{type === 'Transfer' ? 'From account' : 'Account'}{accountOptional ? ' (optional)' : ''}</span>
                  <select className="input" value={form.accountName} onChange={set('accountName')}>
                    <option value="">{accountOptional ? 'None' : 'Pick an account'}</option>
                    {(lists?.accounts || []).map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </label>
                {type === 'Transfer' && (
                  <label className="field">
                    <span className="field-label">To account</span>
                    <select className="input" value={form.toAccount} onChange={set('toAccount')}>
                      <option value="">Pick an account</option>
                      {(lists?.accounts || []).filter(a => a !== form.accountName).map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {error && <span className="small neg" role="alert">{error}</span>}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn" onClick={onClose}>{added ? 'Done' : 'Cancel'}</button>
              <button type="submit" className="btn btn-primary" disabled={sending || !lists}>{sending ? 'Adding…' : 'Add'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default AddEntryModal;
