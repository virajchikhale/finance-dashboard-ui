// Checks a Dashboard link before saving it, and turns each way it can fail into a fix the user can act on.
import { isValidScriptUrl } from './helpers';

export const checkDashboardLink = async (link, fetchImpl = fetch) => {
  const url = String(link || '').trim();
  if (!url) return { ok: false, kind: 'empty', message: 'Paste the Dashboard link first.' };
  if (!isValidScriptUrl(url)) {
    return { ok: false, kind: 'format', message: 'This is not an Apps Script link. It should start with https://script.google.com/' };
  }
  const parsed = new URL(url);
  if (/\/dev$/.test(parsed.pathname)) {
    return { ok: false, kind: 'dev', message: 'This is the test link (it ends in /dev) and only works inside the editor. Use the Web app URL that ends in /exec: copy the Dashboard link from Finance → Connection details.' };
  }
  if (!parsed.searchParams.get('key')) {
    return { ok: false, kind: 'nokey', message: 'The link has no key. Copy the Dashboard link (not the plain Web app URL) from Finance → Connection details in your sheet.' };
  }

  let res;
  try {
    res = await fetchImpl(url);
  } catch {
    return { ok: false, kind: 'network', message: 'Could not reach your script. Check that it is deployed as a Web app with "Who has access: Anyone" (step 4). If you just deployed, wait a few seconds and try again.' };
  }
  if (!res.ok) return { ok: false, kind: 'http', message: `Google answered with an error (HTTP ${res.status}). Check the deployment in step 4.` };

  let json;
  try {
    json = await res.json();
  } catch {
    return { ok: false, kind: 'notjson', message: 'The link answered with a web page instead of data. Make sure "Who has access" is set to Anyone, not "Anyone with a Google account".' };
  }

  if (json && json.error) {
    if (/unauthori[sz]ed/i.test(json.error)) {
      return { ok: false, kind: 'key', message: 'The key was not accepted. Copy the Dashboard link again: it uses the READ_KEY. The WRITE_KEY (for the Shortcut) cannot read your data.' };
    }
    if (/not configured/i.test(json.error)) {
      return { ok: false, kind: 'setup', message: 'The script has no keys yet. Run setup (step 3), then copy the Dashboard link again.' };
    }
    return { ok: false, kind: 'other', message: json.error };
  }
  if (!json || !Array.isArray(json.Records)) {
    return { ok: false, kind: 'norecords', message: 'Connected, but the sheet has no Records tab. Run setup (step 3) to create it.' };
  }
  return { ok: true, records: json.Records.length, url };
};
