// localStorage can throw (private mode, blocked storage); the app must still work
import { obfuscate, deobfuscate, isValidScriptUrl } from './helpers';

export const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not persisted */ } },
  remove: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

// The connected script URL (with its READ_KEY), scrambled at rest
export const loadSheetUrl = () => {
  const stored = store.get('sheetUrl');
  if (!stored) return '';
  const decoded = deobfuscate(stored);
  return isValidScriptUrl(decoded) ? decoded : stored; // fallback for migration
};
export const saveSheetUrl = (url) => store.set('sheetUrl', obfuscate(url));
export const clearSheetUrl = () => { store.remove('sheetUrl'); store.remove('writeUrl'); };

// The Shortcut link (with its WRITE_KEY), asked for the first time an entry is added from the dashboard
export const loadWriteUrl = () => {
  const stored = store.get('writeUrl');
  if (!stored) return '';
  const decoded = deobfuscate(stored);
  return isValidScriptUrl(decoded) ? decoded : '';
};
export const saveWriteUrl = (url) => store.set('writeUrl', obfuscate(url));
export const clearWriteUrl = () => store.remove('writeUrl');

// Set when the sheet is first connected; the dashboard then offers its short tour once
export const TOUR_KEY = 'dashboardTour';
